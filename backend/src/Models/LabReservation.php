<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Input;
use DateTimeImmutable;

final class LabReservation extends Model
{
    /** @return list<array<string, mixed>> */
    public function all(?int $createdBy = null): array
    {
        $sql = $this->selectSql();
        $bindings = [];
        if ($createdBy !== null) {
            $sql .= ' WHERE lr.created_by = ?';
            $bindings[] = $createdBy;
        }

        return array_map(
            [$this, 'present'],
            $this->fetchAll($sql . ' ORDER BY lr.reserved_date DESC, lr.start_time DESC, lr.id DESC', $bindings)
        );
    }

    /** @return list<array{laboratoryId: int, laboratoryName: string, availableNow: bool, availableAt: string, secondsRemaining: int}> */
    public function availability(DateTimeImmutable $now): array
    {
        $today = $now->format('Y-m-d');
        $time = $now->format('H:i:s');
        $rows = $this->fetchAll(
            "SELECT l.id AS laboratory_id, l.name AS laboratory_name,
                    lr.reserved_date, lr.start_time, lr.end_time
             FROM laboratories l
             LEFT JOIN lab_reservations lr
               ON lr.laboratory_id = l.id
               AND lr.status = 'Confirmed'
              AND (lr.reserved_date > ? OR (lr.reserved_date = ? AND lr.end_time > ?))
             WHERE l.operational_status = 'Operational' AND l.is_locked = 0
             ORDER BY l.id, lr.reserved_date, lr.start_time",
            [$today, $today, $time]
        );

        $byLaboratory = [];
        foreach ($rows as $row) {
            $byLaboratory[(int) $row['laboratory_id']][] = $row;
        }

        $availability = [];
        foreach ($byLaboratory as $laboratoryId => $laboratoryRows) {
            $availableAt = null;
            $name = (string) $laboratoryRows[0]['laboratory_name'];

            foreach ($laboratoryRows as $row) {
                if ($row['reserved_date'] === null) {
                    continue;
                }
                $start = new DateTimeImmutable(
                    $row['reserved_date'] . ' ' . $row['start_time'],
                    $now->getTimezone()
                );
                $end = new DateTimeImmutable(
                    $row['reserved_date'] . ' ' . $row['end_time'],
                    $now->getTimezone()
                );

                if ($availableAt === null) {
                    if ($start <= $now && $end > $now) {
                        $availableAt = $end;
                    }
                    continue;
                }

                if ($start <= $availableAt && $end > $availableAt) {
                    $availableAt = $end;
                } elseif ($start > $availableAt) {
                    break;
                }
            }

            $availableNow = $availableAt === null;
            $availableAt ??= $now;
            $availability[] = [
                'laboratoryId' => $laboratoryId,
                'laboratoryName' => $name,
                'availableNow' => $availableNow,
                'availableAt' => $availableAt->format('Y-m-d H:i:s'),
                'secondsRemaining' => max(0, $availableAt->getTimestamp() - $now->getTimestamp()),
            ];
        }

        usort(
            $availability,
            static fn (array $left, array $right): int => $left['secondsRemaining'] <=> $right['secondsRemaining']
        );

        return $availability;
    }

    /** @return list<array{laboratoryId: int, laboratoryName: string, reservationStartsAt: string, availableAt: string, secondsRemaining: int, isCurrentlyReserved: bool}> */
    public function upcomingReservations(DateTimeImmutable $now): array
    {
        $today = $now->format('Y-m-d');
        $time = $now->format('H:i:s');
        $rows = $this->fetchAll(
            "SELECT lr.laboratory_id, l.name AS laboratory_name,
                    lr.reserved_date, lr.start_time, lr.end_time
             FROM lab_reservations lr
             JOIN laboratories l ON l.id = lr.laboratory_id
             WHERE lr.status = 'Confirmed'
               AND l.operational_status = 'Operational'
               AND l.is_locked = 0
               AND (lr.reserved_date > ? OR (lr.reserved_date = ? AND lr.end_time > ?))
             ORDER BY lr.reserved_date, lr.end_time, lr.laboratory_id
             LIMIT 5",
            [$today, $today, $time]
        );

        return array_map(static function (array $row) use ($now): array {
            $start = new DateTimeImmutable(
                $row['reserved_date'] . ' ' . $row['start_time'],
                $now->getTimezone()
            );
            $end = new DateTimeImmutable(
                $row['reserved_date'] . ' ' . $row['end_time'],
                $now->getTimezone()
            );

            return [
                'laboratoryId' => (int) $row['laboratory_id'],
                'laboratoryName' => (string) $row['laboratory_name'],
                'reservationStartsAt' => $start->format('Y-m-d H:i:s'),
                'availableAt' => $end->format('Y-m-d H:i:s'),
                'secondsRemaining' => max(0, $end->getTimestamp() - $now->getTimestamp()),
                'isCurrentlyReserved' => $start <= $now,
            ];
        }, $rows);
    }

    /** @return array<string, mixed>|null */
    public function find(int $id): ?array
    {
        $row = $this->fetchOne($this->selectSql() . ' WHERE lr.id = ?', [$id]);

        return $row === null ? null : $this->present($row);
    }

    /** @return array<string, mixed>|null */
    public function lockLaboratory(int $laboratoryId): ?array
    {
        return $this->fetchOne(
            'SELECT id, operational_status, is_locked FROM laboratories WHERE id = ? FOR UPDATE',
            [$laboratoryId]
        );
    }

    public function hasConflict(
        int $laboratoryId,
        string $date,
        string $startTime,
        string $endTime,
        ?int $exceptId = null
    ): bool {
        $sql = "SELECT id FROM lab_reservations
                WHERE laboratory_id = ?
                  AND reserved_date = ?
                  AND status <> 'Cancelled'
                  AND start_time < ?
                  AND end_time > ?";
        $bindings = [$laboratoryId, $date, $endTime, $startTime];

        if ($exceptId !== null) {
            $sql .= ' AND id <> ?';
            $bindings[] = $exceptId;
        }

        return $this->fetchOne($sql . ' LIMIT 1', $bindings) !== null;
    }

    /** @param array<string, mixed> $data */
    public function create(array $data, int $userId): int
    {
        $this->execute(
            'INSERT INTO lab_reservations
                (laboratory_id, reserved_date, start_time, end_time, purpose, status, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
                $data['laboratory_id'],
                $data['reserved_date'],
                $data['start_time'],
                $data['end_time'],
                $data['purpose'],
                'Pending',
                $userId,
            ]
        );

        return (int) $this->db()->lastInsertId();
    }

    public function updateStatus(int $id, string $status): void
    {
        $this->execute('UPDATE lab_reservations SET status = ? WHERE id = ?', [$status, $id]);
    }

    public function isCreatedBy(int $id, int $userId): bool
    {
        return $this->fetchOne(
            'SELECT id FROM lab_reservations WHERE id = ? AND created_by = ? LIMIT 1',
            [$id, $userId]
        ) !== null;
    }

    private function selectSql(): string
    {
        return 'SELECT lr.*, l.name AS laboratory_name, l.building, l.room_number,
                       u.full_name AS reserved_by
                FROM lab_reservations lr
                JOIN laboratories l ON l.id = lr.laboratory_id
                LEFT JOIN users u ON u.id = lr.created_by';
    }

    /** @param array<string, mixed> $row
     *  @return array<string, mixed>
     */
    private function present(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'laboratoryId' => (int) $row['laboratory_id'],
            'laboratoryName' => (string) $row['laboratory_name'],
            'building' => (string) $row['building'],
            'roomNumber' => (string) $row['room_number'],
            'date' => Input::dateOut($row['reserved_date']),
            'startTime' => Input::timeOut($row['start_time']),
            'endTime' => Input::timeOut($row['end_time']),
            'purpose' => (string) $row['purpose'],
            'status' => (string) $row['status'],
            'reservedBy' => (string) ($row['reserved_by'] ?? 'Former user'),
        ];
    }
}
