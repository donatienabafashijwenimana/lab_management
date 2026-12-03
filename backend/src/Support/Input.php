<?php

declare(strict_types=1);

namespace App\Support;

use DateTimeImmutable;
use DateTimeZone;

/**
 * Normalisers that convert API input into the exact shapes the database stores.
 */
final class Input
{
    public static function trimOrNull(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
    }

    public static function date(mixed $value): ?string
    {
        $value = self::trimOrNull($value);

        return $value === null ? null : substr($value, 0, 10);
    }

    /** Normalise "08:00" or "08:00:00" to "08:00:00" for TIME columns. */
    public static function time(mixed $value): ?string
    {
        $value = self::trimOrNull($value);

        if ($value === null) {
            return null;
        }

        return strlen($value) === 5 ? $value . ':00' : substr($value, 0, 8);
    }

    /** "08:00:00" -> "08:00" for JSON responses. */
    public static function timeOut(?string $value): string
    {
        return $value === null ? '' : substr($value, 0, 5);
    }

    public static function dateOut(?string $value): string
    {
        return $value === null ? '' : substr($value, 0, 10);
    }

    public static function isFutureDateTime(string $date, string $time): bool
    {
        $timezone = new DateTimeZone('Africa/Kigali');
        $start = DateTimeImmutable::createFromFormat('!Y-m-d H:i:s', $date . ' ' . self::time($time), $timezone);

        return $start !== false && $start > new DateTimeImmutable('now', $timezone);
    }

    public static function csv(array $values): string
    {
        return implode(',', array_map(
            static fn ($value): string => trim((string) $value),
            $values
        ));
    }
}
