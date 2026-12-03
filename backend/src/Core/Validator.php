<?php

declare(strict_types=1);

namespace App\Core;

use DateTimeImmutable;

/**
 * Small fluent validator that mirrors the rules already implemented in the
 * React forms, so client and server reject the same input with the same
 * field-level messages.
 */
final class Validator
{
    /** @var array<string, string> */
    private array $errors = [];

    /** @param array<string, mixed> $data */
    public function __construct(private readonly array $data)
    {
    }

    /** @param array<string, mixed> $data */
    public static function make(array $data): self
    {
        return new self($data);
    }

    public function required(string ...$fields): self
    {
        foreach ($fields as $field) {
            if ($this->isBlank($this->data[$field] ?? null)) {
                $this->addError($field, 'This field is required.');
            }
        }

        return $this;
    }

    public function string(string $field, int $maxLength, string $label): self
    {
        $value = $this->data[$field] ?? null;

        if ($this->isBlank($value)) {
            return $this;
        }

        if (!is_string($value) && !is_numeric($value)) {
            $this->addError($field, $label . ' must be text.');
            return $this;
        }

        $length = mb_strlen(trim((string) $value));
        if ($length > $maxLength) {
            $this->addError($field, sprintf('%s may not exceed %d characters.', $label, $maxLength));
        }

        return $this;
    }

    /** @param list<string> $allowed */
    public function in(string $field, array $allowed, string $label): self
    {
        $value = $this->data[$field] ?? null;

        if ($this->isBlank($value)) {
            return $this;
        }

        if (!in_array((string) $value, $allowed, true)) {
            $this->addError($field, $label . ' is not a valid option.');
        }

        return $this;
    }

    public function email(string $field, string $label): self
    {
        $value = trim((string) ($this->data[$field] ?? ''));

        if ($value === '') {
            return $this;
        }

        if (filter_var($value, FILTER_VALIDATE_EMAIL) === false) {
            $this->addError($field, 'Invalid email format.');
        } elseif (mb_strlen($value) > 190) {
            $this->addError($field, $label . ' is too long.');
        }

        return $this;
    }

    public function date(string $field, string $label): self
    {
        $value = $this->data[$field] ?? null;

        if ($this->isBlank($value)) {
            return $this;
        }

        if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
            $this->addError($field, $label . ' must use the YYYY-MM-DD format.');
            return $this;
        }

        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
        if ($parsed === false || $parsed->format('Y-m-d') !== $value) {
            $this->addError($field, $label . ' is not a real calendar date.');
        }

        return $this;
    }

    public function time(string $field, string $label): self
    {
        $value = $this->data[$field] ?? null;

        if ($this->isBlank($value)) {
            return $this;
        }

        if (!is_string($value) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/', $value)) {
            $this->addError($field, $label . ' must use the HH:MM format.');
        }

        return $this;
    }

    public function regex(string $field, string $pattern, string $message): self
    {
        $value = $this->data[$field] ?? null;

        if ($this->isBlank($value)) {
            return $this;
        }

        if (is_string($value) && preg_match($pattern, $value) !== 1) {
            $this->addError($field, $message);
        }

        return $this;
    }

    public function numeric(string $field, string $label, ?float $min = null): self
    {
        $value = $this->data[$field] ?? null;

        if ($this->isBlank($value)) {
            return $this;
        }

        if (!is_numeric($value)) {
            $this->addError($field, $label . ' must be a number.');
            return $this;
        }

        if ($min !== null && (float) $value < $min) {
            $this->addError($field, sprintf('%s may not be less than %s.', $label, $min));
        }

        return $this;
    }

    public function integer(string $field, string $label): self
    {
        $value = $this->data[$field] ?? null;

        if ($this->isBlank($value)) {
            return $this;
        }

        if (filter_var($value, FILTER_VALIDATE_INT) === false || (int) $value <= 0) {
            $this->addError($field, $label . ' must be a positive whole number.');
        }

        return $this;
    }

    public function timeAfter(string $startField, string $endField): self
    {
        $start = $this->data[$startField] ?? null;
        $end = $this->data[$endField] ?? null;

        if ($this->isBlank($start) || $this->isBlank($end)) {
            return $this;
        }

        if (is_string($start) && is_string($end)) {
            if (self::toMinutes($end) <= self::toMinutes($start)) {
                $this->addError($endField, 'End time must be after start time.');
            }
        }

        return $this;
    }

    /** @param list<string> $allowed */
    public function softwareList(string $field): self
    {
        $value = $this->data[$field] ?? null;

        if ($value === null || $value === '') {
            return $this;
        }

        if (!is_array($value)) {
            $this->addError($field, 'Software must be a list of titles.');
            return $this;
        }

        if (count($value) > 40) {
            $this->addError($field, 'A computer can have at most 40 software titles.');
            return $this;
        }

        foreach ($value as $item) {
            if (!is_string($item) && !is_numeric($item)) {
                $this->addError($field, 'Software titles must be text.');
                return $this;
            }
            if (mb_strlen(trim((string) $item)) > 80) {
                $this->addError($field, 'Each software title may not exceed 80 characters.');
                return $this;
            }
        }

        return $this;
    }

    public function fails(): bool
    {
        return $this->errors !== [];
    }

    /** @return array<string, string> */
    public function errors(): array
    {
        return $this->errors;
    }

    public function throwIfFails(string $message = 'The given data was invalid.'): void
    {
        if ($this->fails()) {
            throw new ApiException($message, 422, $this->errors);
        }
    }

    private function addError(string $field, string $message): void
    {
        // Keep the first error per field, which is what the UI renders.
        $this->errors[$field] ??= $message;
    }

    private function isBlank(mixed $value): bool
    {
        return $value === null || (is_string($value) && trim($value) === '');
    }

    public static function toMinutes(string $time): int
    {
        $parts = array_map('intval', explode(':', $time));
        $hours = $parts[0] ?? 0;
        $minutes = $parts[1] ?? 0;

        return ($hours * 60) + $minutes;
    }
}
