<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Synchroniser-token CSRF protection.
 *
 * The SPA fetches a token from GET /api/auth/csrf and echoes it in the
 * X-CSRF-Token header for every state-changing request. Tokens live in the
 * server-side session and are rotated on login.
 */
final class Csrf
{
    private const SESSION_KEY = '_csrf_token';

    public static function token(): string
    {
        if (!isset($_SESSION[self::SESSION_KEY]) || !is_string($_SESSION[self::SESSION_KEY])) {
            $_SESSION[self::SESSION_KEY] = bin2hex(random_bytes(32));
        }

        return $_SESSION[self::SESSION_KEY];
    }

    public static function rotate(): void
    {
        $_SESSION[self::SESSION_KEY] = bin2hex(random_bytes(32));
    }

    public static function verify(Request $request): void
    {
        $header = $request->header('x-csrf-token');
        $bodyToken = $request->input('_csrf');
        $token = is_string($header) && $header !== '' ? $header : (is_string($bodyToken) ? $bodyToken : '');

        $stored = $_SESSION[self::SESSION_KEY] ?? null;

        if (!is_string($stored) || $stored === '' || $token === '' || !hash_equals($stored, $token)) {
            throw new ApiException(
                'Your session token is missing or invalid. Refresh the page and try again.',
                419
            );
        }
    }
}
