<?php

declare(strict_types=1);

namespace App\Core;

use App\Models\User;

/**
 * Session based authentication with per-session login throttling.
 */
final class Auth
{
    private const MAX_ATTEMPTS = 5;
    private const ATTEMPT_WINDOW_SECONDS = 300;

    /** @var array<string, mixed>|null */
    private static ?array $user = null;
    private static bool $loaded = false;

    /**
     * Verify credentials, start an authenticated session and return the user.
     *
     * @return array{id: int, name: string, email: string, role: string}
     */
    public static function attempt(string $email, string $password): array
    {
        self::guardThrottle();

        $row = (new User())->credentialsByEmail($email);

        if ($row === null || !password_verify($password, (string) $row['password_hash'])) {
            self::recordFailure();
            throw new ApiException('Invalid email or password.', 401);
        }

        if ((int) $row['is_active'] !== 1) {
            throw new ApiException('This account has been deactivated. Contact the administrator.', 403);
        }

        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $row['id'];
        unset($_SESSION['_login_attempts']);

        self::$user = null;
        self::$loaded = false;

        Csrf::rotate();

        return User::present($row);
    }

    public static function logout(): void
    {
        $_SESSION = [];

        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], (bool) $params['secure'], (bool) $params['httponly']);
        }

        session_destroy();

        self::$user = null;
        self::$loaded = true;
    }

    /** @return array<string, mixed>|null */
    public static function user(): ?array
    {
        if (self::$loaded) {
            return self::$user;
        }

        self::$loaded = true;

        $id = (int) ($_SESSION['user_id'] ?? 0);
        if ($id <= 0) {
            return null;
        }

        $row = (new User())->findPublic($id);

        if ($row === null || (int) $row['is_active'] !== 1) {
            unset($_SESSION['user_id']);
            return null;
        }

        self::$user = User::present($row);

        return self::$user;
    }

    public static function id(): ?int
    {
        $user = self::user();

        return $user === null ? null : (int) $user['id'];
    }

    public static function check(): bool
    {
        return self::user() !== null;
    }

    private static function guardThrottle(): void
    {
        $attempts = self::recentAttempts();

        if (count($attempts) >= self::MAX_ATTEMPTS) {
            $retryAfter = self::ATTEMPT_WINDOW_SECONDS - (time() - $attempts[0]);
            header('Retry-After: ' . max(1, $retryAfter));
            throw new ApiException('Too many failed sign-in attempts. Please wait a few minutes and try again.', 429);
        }
    }

    private static function recordFailure(): void
    {
        $attempts = self::recentAttempts();
        $attempts[] = time();
        $_SESSION['_login_attempts'] = $attempts;
    }

    /** @return list<int> */
    private static function recentAttempts(): array
    {
        $raw = $_SESSION['_login_attempts'] ?? [];
        $attempts = is_array($raw) ? $raw : [];
        $threshold = time() - self::ATTEMPT_WINDOW_SECONDS;

        return array_values(array_filter(
            $attempts,
            static fn ($timestamp): bool => is_int($timestamp) && $timestamp > $threshold
        ));
    }
}
