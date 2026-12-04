<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Core\Auth;
use App\Core\ApiException;
use App\Core\Csrf;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Core\Database;
use App\Core\Config;
use App\Support\PasswordResetMailer;

/**
 * Sign-in, sign-out and session introspection.
 */
final class AuthController extends Controller
{
    public function csrf(Request $request): void
    {
        Response::success(['csrf_token' => Csrf::token()]);
    }

    public function login(Request $request): void
    {
        $validator = Validator::make($request->all())
            ->required('email', 'password')
            ->email('email', 'Email')
            ->string('password', 200, 'Password');

        $validator->throwIfFails('Please check the sign-in details.');

        $user = Auth::attempt(
            (string) $request->input('email'),
            (string) $request->input('password')
        );

        Response::success([
            'user'       => $user,
            'csrf_token' => Csrf::token(),
        ], 'Signed in successfully.');
    }

    public function logout(Request $request): void
    {
        Auth::logout();

        Response::success(null, 'Signed out successfully.');
    }

    public function register(Request $request): void
    {
        $data = $request->all();
        $required = ['full_name', 'email', 'password'];
        foreach ($required as $key) {
            if (!isset($data[$key]) || trim((string) $data[$key]) === '') {
                throw new ApiException('Name, email and password are required.', 422);
            }
        }
        if (!filter_var((string) $data['email'], FILTER_VALIDATE_EMAIL)) {
            throw new ApiException('Invalid email address.', 422);
        }
        if (strlen((string) $data['password']) < 8) {
            throw new ApiException('Password must be at least 8 characters.', 422);
        }

        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'INSERT INTO users (full_name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)'
        );
        try {
            $stmt->execute([
                trim((string) $data['full_name']),
                strtolower(trim((string) $data['email'])),
                password_hash((string) $data['password'], PASSWORD_BCRYPT),
                'student',
            ]);
        } catch (\PDOException $e) {
            throw new ApiException('This email address is already registered.', 409);
        }

        Response::success(null, 'Account created. You can now sign in.', 201);
    }

    public function forgotPassword(Request $request): void
    {
        $input = $request->all();
        Validator::make($input)
            ->required('email')
            ->email('email', 'Email')
            ->throwIfFails();

        $mailer = new PasswordResetMailer();
        $mailer->assertConfigured();
        $this->ensurePasswordResetSchema();

        $email = strtolower(trim((string) $input['email']));
        $query = Database::connection()->prepare(
            'SELECT id, full_name, email FROM users WHERE email = ? AND is_active = 1 LIMIT 1'
        );
        $query->execute([$email]);
        $user = $query->fetch();

        if ($user !== false) {
            $pdo = Database::connection();
            $token = null;
            $pdo->beginTransaction();
            try {
                $lockUser = $pdo->prepare('SELECT id FROM users WHERE id = ? AND is_active = 1 FOR UPDATE');
                $lockUser->execute([(int) $user['id']]);
                if ($lockUser->fetch() !== false) {
                    $recent = $pdo->prepare(
                        'SELECT user_id FROM password_resets
                         WHERE user_id = ? AND created_at > DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 60 SECOND)
                         LIMIT 1'
                    );
                    $recent->execute([(int) $user['id']]);

                    if ($recent->fetch() === false) {
                        $token = bin2hex(random_bytes(32));
                        $save = $pdo->prepare(
                            'INSERT INTO password_resets (user_id, token_hash, expires_at)
                             VALUES (?, ?, TIMESTAMPADD(SECOND, ?, CURRENT_TIMESTAMP))
                             ON DUPLICATE KEY UPDATE
                               token_hash = VALUES(token_hash),
                               expires_at = VALUES(expires_at),
                               created_at = CURRENT_TIMESTAMP'
                        );
                        $save->execute([
                            (int) $user['id'],
                            hash('sha256', $token),
                            (int) Config::get('password_reset.token_lifetime_seconds', 3600),
                        ]);
                    }
                }
                $pdo->commit();
            } catch (\Throwable $error) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $error;
            }

            if ($token !== null) {
                try {
                    if (!$mailer->send((string) $user['email'], (string) $user['full_name'], $token)) {
                        error_log('Password reset email delivery failed.');
                    }
                } catch (\Throwable $error) {
                    error_log('Password reset email delivery failed (' . $error::class . ').');
                }
            }
        }

        Response::success(
            null,
            'If an active account matches that email, a password reset link will be sent.'
        );
    }

    public function resetPassword(Request $request): void
    {
        $input = $request->all();
        Validator::make($input)
            ->required('token', 'password', 'passwordConfirmation')
            ->regex('token', '/^[a-f0-9]{64}$/i', 'The reset link is invalid or has expired.')
            ->string('password', 200, 'Password')
            ->string('passwordConfirmation', 200, 'Password confirmation')
            ->throwIfFails();

        $password = (string) $input['password'];
        if (strlen($password) < 8) {
            throw new ApiException('The given data was invalid.', 422, [
                'password' => 'Password must be at least 8 characters.',
            ]);
        }
        if (!hash_equals($password, (string) $input['passwordConfirmation'])) {
            throw new ApiException('The given data was invalid.', 422, [
                'passwordConfirmation' => 'Passwords do not match.',
            ]);
        }

        $this->ensurePasswordResetSchema();

        $pdo = Database::connection();
        $pdo->beginTransaction();
        try {
            $query = $pdo->prepare(
                'SELECT pr.user_id, pr.token_hash
                 FROM password_resets pr
                 JOIN users u ON u.id = pr.user_id
                 WHERE pr.token_hash = ? AND pr.expires_at > CURRENT_TIMESTAMP
                   AND u.is_active = 1
                 LIMIT 1 FOR UPDATE'
            );
            $query->execute([hash('sha256', strtolower((string) $input['token']))]);
            $reset = $query->fetch();

            if ($reset === false) {
                throw new ApiException('This password reset link is invalid or has expired.', 422);
            }

            $update = $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?');
            $update->execute([
                password_hash($password, PASSWORD_BCRYPT),
                (int) $reset['user_id'],
            ]);
            $delete = $pdo->prepare('DELETE FROM password_resets WHERE user_id = ?');
            $delete->execute([(int) $reset['user_id']]);
            $pdo->commit();
        } catch (\Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }

        Response::success(null, 'Password reset successfully. You can now sign in.');
    }

    private function ensurePasswordResetSchema(): void
    {
        $query = Database::connection()->prepare(
            'SELECT COUNT(*) FROM information_schema.tables
             WHERE table_schema = DATABASE() AND table_name = ?'
        );
        $query->execute(['password_resets']);

        if ((int) $query->fetchColumn() !== 1) {
            throw new ApiException('Password reset is unavailable until its database migration is applied.', 503);
        }
    }

    public function me(Request $request): void
    {
        $user = Auth::user();

        if ($user === null) {
            throw new ApiException('Authentication required. Please sign in.', 401);
        }

        Response::success([
            'user'       => $user,
            'csrf_token' => Csrf::token(),
        ]);
    }
}
