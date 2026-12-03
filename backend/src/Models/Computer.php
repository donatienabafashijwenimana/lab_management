<?php

declare(strict_types=1);

namespace App\Models;

use App\Core\Database;
use App\Support\Input;
use PDO;

/**
 * Computer inventory, its installed software, active session and maintenance
 * history.
 */
final class Computer extends Model
{
    private const SORT_MAP = [
        'id'          => 'id',
        'inventoryId' => 'inventory_id',
        'inventory_id' => 'inventory_id',
        'name'        => 'name',
        'type'        => 'type',
        'os'          => 'os',
        'condition'   => 'device_condition',
        'status'      => 'status',
        'location'    => 'location',
        'laboratoryId' => 'laboratory_id',
        'purchaseDate' => 'purchase_date',
    ];

    private const WRITABLE = [
        'inventory_id', 'name', 'type', 'os', 'device_condition', 'status',
        'location', 'laboratory_id', 'processor', 'ram', 'storage', 'display', 'purchase_date',
    ];

    /**
     * @param  array<string, mixed> $filters
     * @return array{items: list<array<string, mixed>>, meta: array<string, mixed>}
     */
    public function paginate(array $filters): array
    {
        [$whereSql, $bindings] = $this->buildFilters($filters);

        $total = (int) ($this->fetchOne(
            'SELECT COUNT(*) AS total FROM computers' . $whereSql,
            $bindings
        )['total'] ?? 0);

        $sortColumn = self::SORT_MAP[(string) ($filters['sort'] ?? '')] ?? 'id';
        $direction = strtolower((string) ($filters['dir'] ?? 'asc')) === 'desc' ? 'DESC' : 'ASC';

        $sql = 'SELECT * FROM computers' . $whereSql . ' ORDER BY ' . $sortColumn . ' ' . $direction . ', id ASC';

        [$sql, $page, $perPage] = $this->applyPagination($sql, $filters);
        $rows = $this->fetchAll($sql, $bindings);

        return [
            'items' => $this->hydrate($rows),
            'meta'  => [
                'total'    => $total,
                'page'     => $page,
                'per_page' => $perPage,
                'count'    => count($rows),
            ],
        ];
    }

    /** @return array<string, mixed>|null */
    public function find(int $id): ?array
    {
        $row = $this->fetchOne('SELECT * FROM computers WHERE id = ? LIMIT 1', [$id]);

        if ($row === null) {
            return null;
        }

        return $this->hydrate([$row])[0];
    }

    public function exists(int $id): bool
    {
        return $this->fetchOne('SELECT id FROM computers WHERE id = ? LIMIT 1', [$id]) !== null;
    }

    public function statusOf(int $id): ?string
    {
        $row = $this->fetchOne('SELECT status FROM computers WHERE id = ? LIMIT 1', [$id]);

        return $row === null ? null : (string) $row['status'];
    }

    /** @return array<string, mixed>|null */
    public function lockForReservation(int $id): ?array
    {
        return $this->fetchOne(
            'SELECT id, status FROM computers WHERE id = ? FOR UPDATE',
            [$id]
        );
    }

    public function inventoryExists(string $inventoryId, ?int $exceptId = null): bool
    {
        $sql = 'SELECT id FROM computers WHERE inventory_id = ?';
        $bindings = [$inventoryId];

        if ($exceptId !== null) {
            $sql .= ' AND id <> ?';
            $bindings[] = $exceptId;
        }

        return $this->fetchOne($sql . ' LIMIT 1', $bindings) !== null;
    }

    public function laboratoryExists(int $id): bool
    {
        return $this->fetchOne('SELECT id FROM laboratories WHERE id = ? LIMIT 1', [$id]) !== null;
    }

    /**
     * Insert a computer and its software links atomically.
     *
     * @param array<string, mixed> $data
     * @param list<string> $software
     */
    public function create(array $data, array $software, ?int $userId): int
    {
        return Database::transaction(function (PDO $pdo) use ($data, $software, $userId): int {
            $stmt = $pdo->prepare(
                'INSERT INTO computers
                   (inventory_id, name, type, os, device_condition, status, location, laboratory_id,
                    processor, ram, storage, display, image_path, purchase_date, created_by)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $data['inventory_id'],
                $data['name'],
                $data['type'],
                $data['os'],
                $data['device_condition'],
                $data['status'],
                $data['location'],
                $data['laboratory_id'] ?? null,
                $data['processor'],
                $data['ram'],
                $data['storage'],
                $data['display'] ?? null,
                $data['image_path'] ?? null,
                $data['purchase_date'] ?? null,
                $userId,
            ]);

            $id = (int) $pdo->lastInsertId();
            $this->syncSoftware($pdo, $id, $software);

            return $id;
        });
    }

    /**
     * Update the editable columns. `image_path` is only touched when present
     * in $data, so editing without a new upload keeps the current image.
     *
     * @param array<string, mixed> $data
     * @param list<string> $software
     */
    public function update(int $id, array $data, array $software): void
    {
        Database::transaction(function (PDO $pdo) use ($id, $data, $software): void {
            $assignments = [];
            $bindings = [];

            foreach (self::WRITABLE as $column) {
                if (array_key_exists($column, $data)) {
                    $assignments[] = $column . ' = ?';
                    $bindings[] = $data[$column];
                }
            }

            if (array_key_exists('image_path', $data)) {
                $assignments[] = 'image_path = ?';
                $bindings[] = $data['image_path'];
            }

            if ($assignments !== []) {
                $bindings[] = $id;
                $stmt = $pdo->prepare('UPDATE computers SET ' . implode(', ', $assignments) . ' WHERE id = ?');
                $stmt->execute($bindings);
            }

            $this->syncSoftware($pdo, $id, $software);
        });
    }

    public function delete(int $id): void
    {
        Database::transaction(function (PDO $pdo) use ($id): void {
            $stmt = $pdo->prepare('DELETE FROM computers WHERE id = ?');
            $stmt->execute([$id]);

            // Keep the software catalogue free of titles nothing uses any more.
            $pdo->exec(
                'DELETE s FROM software s
                 LEFT JOIN computer_software cs ON cs.software_id = s.id
                 WHERE cs.software_id IS NULL'
            );
        });
    }

    /**
     * @param  list<array<string, mixed>> $rows
     * @return list<array<string, mixed>>
     */
    private function hydrate(array $rows): array
    {
        if ($rows === []) {
            return [];
        }

        $ids = array_map(static fn (array $row): int => (int) $row['id'], $rows);
        $placeholders = implode(', ', array_fill(0, count($ids), '?'));

        $softwareRows = $this->fetchAll(
            "SELECT cs.computer_id, s.name
             FROM computer_software cs
             JOIN software s ON s.id = cs.software_id
             WHERE cs.computer_id IN ($placeholders)
             ORDER BY s.name",
            $ids
        );
        $software = [];
        foreach ($softwareRows as $row) {
            $software[(int) $row['computer_id']][] = (string) $row['name'];
        }

        $sessionRows = $this->fetchAll(
            "SELECT computer_id, user_name, started_at
             FROM computer_active_sessions
             WHERE computer_id IN ($placeholders)",
            $ids
        );
        $sessions = [];
        foreach ($sessionRows as $row) {
            $sessions[(int) $row['computer_id']] = $row;
        }

        $historyRows = $this->fetchAll(
            "SELECT computer_id, job_type, description, completed_date, scheduled_date
             FROM maintenance_jobs
             WHERE status = 'Completed' AND computer_id IN ($placeholders)
             ORDER BY COALESCE(completed_date, scheduled_date) DESC, id DESC",
            $ids
        );
        $history = [];
        foreach ($historyRows as $row) {
            $history[(int) $row['computer_id']][] = [
                'date'  => Input::dateOut($row['completed_date'] ?? $row['scheduled_date']),
                'type'  => (string) $row['job_type'],
                'notes' => (string) $row['description'],
            ];
        }

        $laboratoryIds = array_values(array_unique(array_filter(array_map(
            static fn (array $row): ?int => $row['laboratory_id'] === null ? null : (int) $row['laboratory_id'],
            $rows
        ))));
        $laboratories = [];
        if ($laboratoryIds !== []) {
            $labPlaceholders = implode(', ', array_fill(0, count($laboratoryIds), '?'));
            foreach ($this->fetchAll(
                "SELECT id, name FROM laboratories WHERE id IN ($labPlaceholders)",
                $laboratoryIds
            ) as $laboratory) {
                $laboratories[(int) $laboratory['id']] = (string) $laboratory['name'];
            }
        }

        return array_map(function (array $row) use ($software, $sessions, $history, $laboratories): array {
            $id = (int) $row['id'];
            $session = $sessions[$id] ?? null;
            $laboratoryId = $row['laboratory_id'] === null ? null : (int) $row['laboratory_id'];

            return [
                'id'          => $id,
                'inventoryId' => (string) $row['inventory_id'],
                'name'        => (string) $row['name'],
                'type'        => (string) $row['type'],
                'os'          => (string) $row['os'],
                'condition'   => (string) $row['device_condition'],
                'status'      => (string) $row['status'],
                'location'    => (string) $row['location'],
                'laboratoryId' => $laboratoryId,
                'laboratoryName' => $laboratoryId === null
                    ? 'In Stock'
                    : ($laboratories[$laboratoryId] ?? 'Unknown Laboratory'),
                'processor'   => (string) $row['processor'],
                'ram'         => (string) $row['ram'],
                'storage'     => (string) $row['storage'],
                'display'     => (string) ($row['display'] ?? ''),
                'software'    => $software[$id] ?? [],
                'image'       => $row['image_path'] !== null ? (string) $row['image_path'] : null,
                'maintenanceHistory' => $history[$id] ?? [],
                'currentUser' => $session === null ? null : [
                    'name'         => (string) $session['user_name'],
                    'sessionStart' => date('Y-m-d H:i', strtotime((string) $session['started_at'])),
                ],
                'purchaseDate' => Input::dateOut($row['purchase_date']),
            ];
        }, $rows);
    }

    /**
     * Replace a computer's software links, reusing catalogue entries.
     *
     * @param list<string> $names
     */
    private function syncSoftware(PDO $pdo, int $computerId, array $names): void
    {
        $stmt = $pdo->prepare('DELETE FROM computer_software WHERE computer_id = ?');
        $stmt->execute([$computerId]);

        $unique = [];
        foreach ($names as $name) {
            $name = trim((string) $name);
            if ($name !== '') {
                $unique[mb_strtolower($name)] = $name;
            }
        }

        if ($unique === []) {
            return;
        }

        // LAST_INSERT_ID(id) returns the existing row id when the title exists.
        $insertSoftware = $pdo->prepare(
            'INSERT INTO software (name) VALUES (?)
             ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)'
        );
        $link = $pdo->prepare(
            'INSERT IGNORE INTO computer_software (computer_id, software_id) VALUES (?, ?)'
        );

        foreach ($unique as $name) {
            $insertSoftware->execute([$name]);
            $softwareId = (int) $pdo->lastInsertId();
            $link->execute([$computerId, $softwareId]);
        }
    }

    /**
     * @param  array<string, mixed> $filters
     * @return array{0: string, 1: list<mixed>}
     */
    private function buildFilters(array $filters): array
    {
        $conditions = [];
        $bindings = [];

        $search = trim((string) ($filters['search'] ?? ''));
        if ($search !== '') {
            $like = $this->like($search);
            $conditions[] = '(inventory_id LIKE ? OR name LIKE ? OR location LIKE ? OR os LIKE ? OR processor LIKE ?)';
            array_push($bindings, $like, $like, $like, $like, $like);
        }

        $status = trim((string) ($filters['status'] ?? ''));
        if ($status !== '') {
            $conditions[] = 'status = ?';
            $bindings[] = $status;
        }

        $type = trim((string) ($filters['type'] ?? ''));
        if ($type !== '') {
            $conditions[] = 'type = ?';
            $bindings[] = $type;
        }

        $condition = trim((string) ($filters['condition'] ?? ''));
        if ($condition !== '') {
            $conditions[] = 'device_condition = ?';
            $bindings[] = $condition;
        }

        return [
            $conditions === [] ? '' : ' WHERE ' . implode(' AND ', $conditions),
            $bindings,
        ];
    }
}
