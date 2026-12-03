<?php

declare(strict_types=1);

namespace App\Models;

use App\Core\Database;
use PDO;

/**
 * Shared PDO helpers for the data-access layer.
 */
abstract class Model
{
    protected function db(): PDO
    {
        return Database::connection();
    }

    /** @param array<int|string, mixed> $bindings */
    protected function fetchAll(string $sql, array $bindings = []): array
    {
        $stmt = $this->db()->prepare($sql);
        $stmt->execute($bindings);

        return $stmt->fetchAll();
    }

    /** @param array<int|string, mixed> $bindings */
    protected function fetchOne(string $sql, array $bindings = []): ?array
    {
        $stmt = $this->db()->prepare($sql);
        $stmt->execute($bindings);
        $row = $stmt->fetch();

        return $row === false ? null : $row;
    }

    /** @param array<int|string, mixed> $bindings */
    protected function execute(string $sql, array $bindings = []): int
    {
        $stmt = $this->db()->prepare($sql);
        $stmt->execute($bindings);

        return $stmt->rowCount();
    }

    protected function like(string $value): string
    {
        return '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value) . '%';
    }

    /**
     * Add LIMIT/OFFSET only when the client asked for pagination.
     * Without it every row is returned and the UI paginates client-side.
     *
     * @param  array<string, mixed> $filters
     * @return array{0: string, 1: int|null, 2: int|null}
     */
    protected function applyPagination(string $sql, array $filters): array
    {
        $perPage = $filters['per_page'] ?? null;

        if ($perPage === null || $perPage === '') {
            return [$sql, null, null];
        }

        $perPage = max(1, min(500, (int) $perPage));
        $page = max(1, (int) ($filters['page'] ?? 1));
        $offset = ($page - 1) * $perPage;

        return [$sql . ' LIMIT ' . $perPage . ' OFFSET ' . $offset, $page, $perPage];
    }
}
