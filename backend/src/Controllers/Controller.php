<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Request;
use App\Core\Response;

/**
 * Shared helpers for the HTTP layer.
 */
abstract class Controller
{
    protected function idFrom(Request $request): int
    {
        $id = (int) $request->param('id');

        if ($id <= 0) {
            throw new ApiException('Record not found.', 404);
        }

        return $id;
    }

    /** Emit a list payload with pagination metadata. */
    protected function listResponse(array $result): never
    {
        Response::success([
            'items' => $result['items'],
            'meta'  => $result['meta'],
        ]);
    }

    protected function notFound(string $resource = 'Record'): never
    {
        throw new ApiException($resource . ' not found.', 404);
    }

    /** Safely read a scalar query string value. */
    protected function queryString(Request $request, string $key, string $default = ''): string
    {
        $value = $request->query($key, $default);

        return is_scalar($value) ? trim((string) $value) : $default;
    }
}
