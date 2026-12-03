<?php

declare(strict_types=1);

namespace App\Middleware;

use App\Core\ApiException;
use App\Core\Auth;

/**
 * Blocks anonymous requests and enforces role based access control.
 */
final class AuthMiddleware
{
    /**
     * @param  list<string> $roles Empty = any authenticated user.
     * @return array<string, mixed>
     */
    public static function requireAuth(array $roles = []): array
    {
        $user = Auth::user();

        if ($user === null) {
            throw new ApiException('Authentication required. Please sign in.', 401);
        }

        if ($roles !== [] && !in_array((string) $user['role'], $roles, true)) {
            throw new ApiException('You do not have permission to perform this action.', 403);
        }

        return $user;
    }
}
