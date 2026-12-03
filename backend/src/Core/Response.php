<?php

declare(strict_types=1);

namespace App\Core;

/**
 * JSON response helper. Every method terminates the request so that no output
 * can accidentally follow the payload.
 */
final class Response
{
    /** @param array<string, mixed> $payload */
    public static function json(array $payload, int $status = 200): never
    {
        if (!headers_sent()) {
            http_response_code($status);
            header('Content-Type: application/json; charset=utf-8');
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: no-store');
        }

        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    public static function success(mixed $data = null, ?string $message = null, int $status = 200): never
    {
        $payload = ['success' => true];

        if ($data !== null) {
            $payload['data'] = $data;
        }
        if ($message !== null) {
            $payload['message'] = $message;
        }

        self::json($payload, $status);
    }

    /** @param array<string, string> $errors */
    public static function error(string $message, int $status = 400, array $errors = []): never
    {
        $payload = ['success' => false, 'message' => $message];

        if ($errors !== []) {
            $payload['errors'] = $errors;
        }

        self::json($payload, $status);
    }

    /** Serve a binary file (uploaded image) without letting PHP run it. */
    public static function file(string $absolutePath, string $mimeType): never
    {
        if (!is_file($absolutePath)) {
            self::error('File not found.', 404);
        }

        if (!headers_sent()) {
            http_response_code(200);
            header('Content-Type: ' . $mimeType);
            header('Content-Length: ' . (string) filesize($absolutePath));
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: public, max-age=86400');
        }

        readfile($absolutePath);
        exit;
    }
}
