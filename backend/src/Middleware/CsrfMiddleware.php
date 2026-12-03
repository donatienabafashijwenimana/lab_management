<?php

declare(strict_types=1);

namespace App\Middleware;

use App\Core\Csrf;
use App\Core\Request;

/**
 * Applies synchroniser-token verification to mutating requests.
 */
final class CsrfMiddleware
{
    public static function verify(Request $request): void
    {
        Csrf::verify($request);
    }
}
