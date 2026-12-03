<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Input;

/**
 * Laboratory computer bookings. Overlap prevention is enforced here so it is
 * authoritative for every client.
 */
final class Reservation extends Model
{
    private const SORT_MAP = [
        'id'          => 'r.id',
        'computerName' => 'c.name',
        'studentName' => 'r.student_name',
        'studentEmail' => 'r.student_email',
        'date'        => 'r.reserved_date',
        'startTime'   => 'r.start_time',
        'status'      => 'r.status',
    ];

    /**
     * @param  array<string, mixed> $filters
     * @return array{items: list<array<string, mixed>>, meta: array<string, mixed>}
     */
    public function paginate(array $filters): array
    {
        [$whereSql, $bindings] = $this->buildFilters($filters);

        $total = (int) ($this->fetchOne(
            'SELECT COUNT(*) AS total FROM reservations r JOIN computers c ON c.id = r.computer_id' . $whereSql,
            $bindings
        )['total'] ?? 0);

        $sortColumn = self::SORT_MAP[(string) ($filters['sort'] ?? '')] ?? 'r.id';
        $direction = strtolower((string) ($filters['dir'] ?? 'asc')) === 'desc' ? 'DESC' : 'ASC';

        $sql = 'SELECT r.*, c.name AS computer_name
                FROM reservations r
                JOIN computers c ON c.id = r.computer_id'
            . $whereSql
            . ' ORDER BY ' . $sortColumn . ' ' . $direction . ', r.id ASC';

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
            'SELECT r.*, c.name AS computer_name
             FROM reservations r
             JOIN computers c ON c.id = r.computer_id
             WHERE r.id = ? LIMIT 1',
            [$id]
        );

        return $row === null ? null : $this->present($row);
    }

    /**
     * Return the next reservation per computer as a minimal availability view.
     *
     * @return list<array{computerId: int, computerName: string, reservationStartsAt: string, availableAt: string, secondsRemaining: int, isCurrentlyReserved: bool}>
     */
    public function currentAvailability(\DateTimeImmutable $now): array
    {
        $today = $now->format('Y-m-d');
        $time = $now->format('H:i:s');
        $rows = $this->fetchAll(
            "SELECT r.computer_id, c.name AS computer_name, r.reserved_date, r.start_time, r.end_time
             FROM reservations r
             JOIN computers c ON c.id = r.computer_id
             WHERE r.status <> 'Cancelled'
               AND (r.reserved_date > ? OR (r.reserved_date = ? AND r.end_time > ?))
             ORDER BY r.computer_id, r.reserved_date, r.start_time",
            [$today, $today, $time]
        );

        $byComputer = [];
        foreach ($rows as $row) {
            $byComputer[(int) $row['computer_id']][] = $row;
        }

        $availability = [];
        foreach ($byComputer as $computerId => $computerRows) {
            $currentEnd = null;
            $reservationStart = null;
            $computerName = (string) $computerRows[0]['computer_name'];

            foreach ($computerRows as $row) {
                $start = new \DateTimeImmutable(
                    $row['reserved_date'] . ' ' . $row['start_time'],
                    $now->getTimezone()
                );
                $end = new \DateTimeImmutable(
                    $row['reserved_date'] . ' ' . $row['end_time'],
                    $now->getTimezone()
                );

                if ($currentEnd === null) {
                    if ($end <= $now) {
                        continue;
                    }
                    $reservationStart = $start;
                    $currentEnd = $end;
                    continue;
                }

                if ($start <= $currentEnd && $end > $currentEnd) {
                    $currentEnd = $end;
                } elseif ($start > $currentEnd) {
                    break;
                }
            }

            if ($currentEnd !== null) {
                $availability[] = [
                    'computerId' => $computerId,
                    'computerName' => $computerName,
                    'reservationStartsAt' => $reservationStart->format('Y-m-d H:i:s'),
                    'availableAt' => $currentEnd->format('Y-m-d H:i:s'),
                    'secondsRemaining' => max(0, $currentEnd->getTimestamp() - $now->getTimestamp()),
                    'isCurrentlyReserved' => $reservationStart <= $now,
                ];
            }
        }

        usort(
            $availability,
            static fn (array $left, array $right): int => $left['secondsRemaining'] <=> $right['secondsRemaining']
        );

        return array_slice($availability, 0, 5);
    }

    public function isCreatedBy(int $id, int $userId): bool
    {
        return $this->fetchOne(
            'SELECT id FROM reservations WHERE id = ? AND created_by = ? LIMIT 1',
            [$id, $userId]
        ) !== null;
    }

    /** @param array<string, mixed> $data */
    public function create(array $data, ?int $userId): int
    {
        $this->execute(
            'INSERT INTO reservations
               (computer_id, student_name, student_email, reserved_for_role, reserved_date, start_time,
                end_time, purpose, status, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $data['computer_id'],
                $data['student_name'],
                $data['student_email'],
                $data['reserved_for_role'],
                $data['reserved_date'],
                $data['start_time'],
                $data['end_time'],
                $data['purpose'],
                $data['status'],
                $userId,
            ]
        );

        return (int) $this->db()->lastInsertId();
    }

    /** @param array<string, mixed> $data */
    public function update(int $id, array $data): void
    {
        $this->execute(
            'UPDATE reservations
             SET computer_id = ?, student_name = ?, student_email = ?, reserved_for_role = ?, reserved_date = ?,
                 start_time = ?, end_time = ?, purpose = ?, status = ?
             WHERE id = ?',
            [
                $data['computer_id'],
                $data['student_name'],
                $data['student_email'],
                $data['reserved_for_role'],
                $data['reserved_date'],
                $data['start_time'],
                $data['end_time'],
                $data['purpose'],
                $data['status'],
                $id,
            ]
        );
    }

    public function delete(int $id): void
    {
        $this->execute('DELETE FROM reservations WHERE id = ?', [$id]);
    }

    /**
     * True when another active booking for the same computer overlaps the slot.
     * Cancelled bookings do not hold a time slot.
     */
    public function hasConflict(
        int $computerId,
        string $date,
        string $startTime,
        string $endTime,
        ?int $exceptId = null
    ): bool {
        $sql = "SELECT id FROM reservations
                WHERE computer_id = ?
                  AND reserved_date = ?
                  AND status <> 'Cancelled'
                  AND start_time < ?
                  AND end_time > ?";
        $bindings = [$computerId, $date, $endTime, $startTime];

        if ($exceptId !== null) {
            $sql .= ' AND id <> ?';
            $bindings[] = $exceptId;
        }

        return $this->fetchOne($sql . ' LIMIT 1', $bindings) !== null;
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
            'studentName'  => (string) $row['student_name'],
            'studentEmail' => (string) $row['student_email'],
            'reservedForRole' => (string) $row['reserved_for_role'],
            'date'         => Input::dateOut($row['reserved_date']),
            'startTime'    => Input::timeOut($row['start_time']),
            'endTime'      => Input::timeOut($row['end_time']),
            'purpose'      => (string) $row['purpose'],
            'status'       => (string) $row['status'],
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
            $conditions[] = '(r.student_name LIKE ? OR r.student_email LIKE ? OR r.purpose LIKE ? OR c.name LIKE ?)';
            array_push($bindings, $like, $like, $like, $like);
        }

        $status = trim((string) ($filters['status'] ?? ''));
        if ($status !== '') {
            $conditions[] = 'r.status = ?';
            $bindings[] = $status;
        }

        $computerId = (int) ($filters['computerId'] ?? 0);
        if ($computerId > 0) {
            $conditions[] = 'r.computer_id = ?';
            $bindings[] = $computerId;
        }

        $date = trim((string) ($filters['date'] ?? ''));
        if ($date !== '') {
            $conditions[] = 'r.reserved_date = ?';
            $bindings[] = substr($date, 0, 10);
        }

        $email = trim((string) ($filters['studentEmail'] ?? ''));
        if ($email !== '') {
            $conditions[] = 'r.student_email = ?';
            $bindings[] = $email;
        }

        $createdBy = (int) ($filters['createdBy'] ?? 0);
        if ($createdBy > 0) {
            $conditions[] = 'r.created_by = ?';
            $bindings[] = $createdBy;
        }

        $from = trim((string) ($filters['from'] ?? ''));
        if ($from !== '') {
            $conditions[] = 'r.reserved_date >= ?';
            $bindings[] = substr($from, 0, 10);
        }

        $to = trim((string) ($filters['to'] ?? ''));
        if ($to !== '') {
            $conditions[] = 'r.reserved_date <= ?';
            $bindings[] = substr($to, 0, 10);
        }

        return [
            $conditions === [] ? '' : ' WHERE ' . implode(' AND ', $conditions),
            $bindings,
        ];
    }
}
