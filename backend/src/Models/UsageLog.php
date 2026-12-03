<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Input;

/**
 * Session logs. duration_minutes is a generated column, so it is read but never
 * written.
 */
final class UsageLog extends Model
{
    private const SORT_MAP = [
        'id'       => 'u.id',
        'computerName' => 'c.name',
        'user'     => 'u.user_name',
        'date'     => 'u.log_date',
        'duration' => 'u.duration_minutes',
    ];

    /**
     * @param  array<string, mixed> $filters
     * @return array{items: list<array<string, mixed>>, meta: array<string, mixed>}
     */
    public function paginate(array $filters): array
    {
        [$whereSql, $bindings] = $this->buildFilters($filters);

        $total = (int) ($this->fetchOne(
            'SELECT COUNT(*) AS total FROM usage_logs u JOIN computers c ON c.id = u.computer_id' . $whereSql,
            $bindings
        )['total'] ?? 0);

        $sortColumn = self::SORT_MAP[(string) ($filters['sort'] ?? '')] ?? 'u.id';
        $direction = strtolower((string) ($filters['dir'] ?? 'asc')) === 'desc' ? 'DESC' : 'ASC';

        $sql = 'SELECT u.*, c.name AS computer_name
                FROM usage_logs u
                JOIN computers c ON c.id = u.computer_id'
            . $whereSql
            . ' ORDER BY ' . $sortColumn . ' ' . $direction . ', u.id ASC';

        [$sql, $page, $perPage] = $this->applyPagination($sql, $filters);
        $rows = $this->fetchAll($sql, $bindings);

        return [
            'items' => array_map([$this, 'present'], $rows),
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
        $row = $this->fetchOne(
            'SELECT u.*, c.name AS computer_name
             FROM usage_logs u
             JOIN computers c ON c.id = u.computer_id
             WHERE u.id = ? LIMIT 1',
            [$id]
        );

        return $row === null ? null : $this->present($row);
    }

    public function isCreatedBy(int $id, int $userId): bool
    {
        return $this->fetchOne(
            'SELECT id FROM usage_logs WHERE id = ? AND created_by = ? LIMIT 1',
            [$id, $userId]
        ) !== null;
    }

    /** @param array<string, mixed> $data */
    public function create(array $data, ?int $userId): int
    {
        $this->execute(
            'INSERT INTO usage_logs
               (computer_id, user_name, log_date, start_time, end_time, purpose, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
                $data['computer_id'],
                $data['user_name'],
                $data['log_date'],
                $data['start_time'],
                $data['end_time'],
                $data['purpose'],
                $userId,
            ]
        );

        return (int) $this->db()->lastInsertId();
    }

    /** @param array<string, mixed> $data */
    public function update(int $id, array $data): void
    {
        $this->execute(
            'UPDATE usage_logs
             SET computer_id = ?, user_name = ?, log_date = ?, start_time = ?, end_time = ?, purpose = ?
             WHERE id = ?',
            [
                $data['computer_id'],
                $data['user_name'],
                $data['log_date'],
                $data['start_time'],
                $data['end_time'],
                $data['purpose'],
                $id,
            ]
        );
    }

    public function delete(int $id): void
    {
        $this->execute('DELETE FROM usage_logs WHERE id = ?', [$id]);
    }

    /**
     * @param  array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function present(array $row): array
    {
        return [
            'id'           => (int) $row['id'],
            'computerId'   => (int) $row['computer_id'],
            'computerName' => (string) $row['computer_name'],
            'user'         => (string) $row['user_name'],
            'date'         => Input::dateOut($row['log_date']),
            'startTime'    => Input::timeOut($row['start_time']),
            'endTime'      => Input::timeOut($row['end_time']),
            'duration'     => (int) $row['duration_minutes'],
            'purpose'      => (string) $row['purpose'],
        ];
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
            $conditions[] = '(u.user_name LIKE ? OR u.purpose LIKE ? OR c.name LIKE ?)';
            array_push($bindings, $like, $like, $like);
        }

        $computerId = (int) ($filters['computerId'] ?? 0);
        if ($computerId > 0) {
            $conditions[] = 'u.computer_id = ?';
            $bindings[] = $computerId;
        }

        $date = trim((string) ($filters['date'] ?? ''));
        if ($date !== '') {
            $conditions[] = 'u.log_date = ?';
            $bindings[] = substr($date, 0, 10);
        }

        $from = trim((string) ($filters['from'] ?? ''));
        if ($from !== '') {
            $conditions[] = 'u.log_date >= ?';
            $bindings[] = substr($from, 0, 10);
        }

        $to = trim((string) ($filters['to'] ?? ''));
        if ($to !== '') {
            $conditions[] = 'u.log_date <= ?';
            $bindings[] = substr($to, 0, 10);
        }

        $createdBy = (int) ($filters['createdBy'] ?? 0);
        if ($createdBy > 0) {
            $conditions[] = 'u.created_by = ?';
            $bindings[] = $createdBy;
        }

        $userName = trim((string) ($filters['userName'] ?? ''));
        if ($userName !== '') {
            $conditions[] = 'LOWER(u.user_name) = LOWER(?)';
            $bindings[] = $userName;
        }

        return [
            $conditions === [] ? '' : ' WHERE ' . implode(' AND ', $conditions),
            $bindings,
        ];
    }
}
