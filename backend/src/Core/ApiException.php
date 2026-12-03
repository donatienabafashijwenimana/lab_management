<?php

declare(strict_types=1);

namespace App\Core;

use Exception;

/**
 * An error that is safe to show to the API client.
 */
final class ApiException extends Exception
{
    /** @param array<string, string> $errors */
    public function __construct(
        string $message,
        private readonly int $statusCode = 400,
        private readonly array $errors = []
    ) {
        parent::__construct($message);
    }

    public function statusCode(): int
    {
        return $this->statusCode;
    }

    /** @return array<string, string> */
    public function errors(): array
    {
        return $this->errors;
    }
}
