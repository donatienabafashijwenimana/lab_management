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
