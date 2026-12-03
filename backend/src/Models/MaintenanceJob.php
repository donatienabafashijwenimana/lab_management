<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Input;

/**
 * Maintenance scheduling. Completed jobs also form the history shown in the
 * computer details dialog, which is why no separate history table exists.
 */
final class MaintenanceJob extends Model
{
    private const SORT_MAP = [
        'id'            => 'm.id',
        'computerName'  => 'c.name',
        'type'          => 'm.job_type',
        'technician'    => 'm.technician',
        'scheduledDate' => 'm.scheduled_date',
        'completedDate' => 'm.completed_date',
        'status'        => 'm.status',
        'cost'          => 'm.cost',
    ];

    /**
     * @param  array<string, mixed> $filters
     * @return array{items: list<array<string, mixed>>, meta: array<string, mixed>}
     */
    public function paginate(array $filters): array
    {
        [$whereSql, $bindings] = $this->buildFilters($filters);

        $total = (int) ($this->fetchOne(
            'SELECT COUNT(*) AS total FROM maintenance_jobs m JOIN computers c ON c.id = m.computer_id' . $whereSql,
            $bindings
        )['total'] ?? 0);

        $sortColumn = self::SORT_MAP[(string) ($filters['sort'] ?? '')] ?? 'm.id';
        $direction = strtolower((string) ($filters['dir'] ?? 'asc')) === 'desc' ? 'DESC' : 'ASC';

        $sql = 'SELECT m.*, c.name AS computer_name
                FROM maintenance_jobs m
                JOIN computers c ON c.id = m.computer_id'
            . $whereSql
            . ' ORDER BY ' . $sortColumn . ' ' . $direction . ', m.id ASC';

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
            'SELECT m.*, c.name AS computer_name
             FROM maintenance_jobs m
             JOIN computers c ON c.id = m.computer_id
             WHERE m.id = ? LIMIT 1',
            [$id]
        );

        return $row === null ? null : $this->present($row);
    }

    public function isCreatedBy(int $id, int $userId): bool
    {
        return $this->fetchOne(
            'SELECT id FROM maintenance_jobs WHERE id = ? AND created_by = ? LIMIT 1',
            [$id, $userId]
        ) !== null;
    }

    /** @param array<string, mixed> $data */
    public function create(array $data, ?int $userId): int
    {
        $this->execute(
            'INSERT INTO maintenance_jobs
               (computer_id, job_type, technician, scheduled_date, completed_date,
                status, description, parts, cost, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $data['computer_id'],
                $data['job_type'],
                $data['technician'],
                $data['scheduled_date'],
                $data['completed_date'],
                $data['status'],
                $data['description'],
                $data['parts'],
                $data['cost'],
                $userId,
            ]
        );

        return (int) $this->db()->lastInsertId();
    }

    /** @param array<string, mixed> $data */
    public function update(int $id, array $data): void
    {
        $this->execute(
            'UPDATE maintenance_jobs
             SET computer_id = ?, job_type = ?, technician = ?, scheduled_date = ?,
                 completed_date = ?, status = ?, description = ?, parts = ?, cost = ?
             WHERE id = ?',
            [
                $data['computer_id'],
                $data['job_type'],
                $data['technician'],
                $data['scheduled_date'],
                $data['completed_date'],
                $data['status'],
                $data['description'],
                $data['parts'],
                $data['cost'],
                $id,
            ]
        );
    }

    public function delete(int $id): void
    {
        $this->execute('DELETE FROM maintenance_jobs WHERE id = ?', [$id]);
    }

    /**
     * @param  array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function present(array $row): array
    {
        return [
            'id'            => (int) $row['id'],
            'computerId'    => (int) $row['computer_id'],
            'computerName'  => (string) $row['computer_name'],
            'type'          => (string) $row['job_type'],
            'technician'    => (string) $row['technician'],
            'scheduledDate' => Input::dateOut($row['scheduled_date']),
            'completedDate' => Input::dateOut($row['completed_date'] ?? null),
            'status'        => (string) $row['status'],
            'description'   => (string) $row['description'],
            'parts'         => $row['parts'] !== null ? (string) $row['parts'] : '',
            'cost'          => (float) $row['cost'],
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
            $conditions[] = '(m.technician LIKE ? OR m.description LIKE ? OR c.name LIKE ?)';
            array_push($bindings, $like, $like, $like);
        }

        $status = trim((string) ($filters['status'] ?? ''));
        if ($status !== '') {
            $conditions[] = 'm.status = ?';
            $bindings[] = $status;
        }

        $type = trim((string) ($filters['type'] ?? ''));
        if ($type !== '') {
            $conditions[] = 'm.job_type = ?';
            $bindings[] = $type;
        }

        $computerId = (int) ($filters['computerId'] ?? 0);
        if ($computerId > 0) {
            $conditions[] = 'm.computer_id = ?';
            $bindings[] = $computerId;
        }

        $from = trim((string) ($filters['from'] ?? ''));
        if ($from !== '') {
            $conditions[] = 'm.scheduled_date >= ?';
            $bindings[] = substr($from, 0, 10);
        }

        $to = trim((string) ($filters['to'] ?? ''));
        if ($to !== '') {
            $conditions[] = 'm.scheduled_date <= ?';
            $bindings[] = substr($to, 0, 10);
        }

        $createdBy = (int) ($filters['createdBy'] ?? 0);
        if ($createdBy > 0) {
            $conditions[] = 'm.created_by = ?';
            $bindings[] = $createdBy;
        }

        return [
            $conditions === [] ? '' : ' WHERE ' . implode(' AND ', $conditions),
            $bindings,
        ];
    }
}
