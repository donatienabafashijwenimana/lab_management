<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Models\LabReservation;
use App\Support\Input;

final class LabReservationController extends Controller
{
    private readonly LabReservation $reservations;

    public function __construct()
    {
        $this->reservations = new LabReservation();
    }

    public function index(Request $request): void
    {
        $user = Auth::user();
        if ($user === null) {
            throw new ApiException('Authentication required. Please sign in.', 401);
        }
        $createdBy = in_array($user['role'], ['staff', 'student'], true) ? (int) $user['id'] : null;
        $items = $this->reservations->all($createdBy);
        Response::success(['items' => $items, 'meta' => ['total' => count($items)]]);
    }

    public function availability(Request $request): void
    {
        $now = new \DateTimeImmutable('now', new \DateTimeZone('Africa/Kigali'));
        Response::success([
            'items' => $this->reservations->availability($now),
            'upcoming' => $this->reservations->upcomingReservations($now),
        ]);
    }

    public function store(Request $request): void
    {
        $user = Auth::user();
        if ($user === null) {
            throw new ApiException('Authentication required. Please sign in.', 401);
        }
        if ((string) $user['role'] !== 'staff') {
            throw new ApiException('Only staff can create lab reservations.', 403);
        }

        $data = $this->payload($request);
        $userId = (int) $user['id'];
        $pdo = Database::connection();
        $pdo->beginTransaction();

        try {
            $laboratory = $this->reservations->lockLaboratory($data['laboratory_id']);
            if ($laboratory === null) {
                throw new ApiException('The selected laboratory does not exist.', 422, [
                    'laboratoryId' => 'Select a valid laboratory.',
                ]);
            }
            if ($laboratory['operational_status'] !== 'Operational') {
                throw new ApiException('The selected laboratory is not operational.', 422, [
                    'laboratoryId' => 'This laboratory is not available for reservations.',
                ]);
            }
            if ((bool) $laboratory['is_locked']) {
                throw new ApiException('The selected laboratory is locked.', 422, [
                    'laboratoryId' => 'This laboratory is locked and cannot be reserved.',
                ]);
            }
            $this->assertNoConflict($data);
            $id = $this->reservations->create($data, $userId);
            $pdo->commit();
        } catch (\Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }

        Response::success($this->reservations->find($id), 'Lab reservation created.', 201);
    }

    public function update(Request $request): void
    {
        $id = $this->idFrom($request);
        $reservation = $this->reservations->find($id);
        if ($reservation === null) {
            $this->notFound('Lab reservation');
        }
        $user = Auth::user();
        if ($user === null) {
            throw new ApiException('Authentication required. Please sign in.', 401);
        }
        if ($user['role'] === 'staff' && !$this->reservations->isCreatedBy($id, (int) $user['id'])) {
            $this->notFound('Lab reservation');
        }

        $input = $request->all();
        Validator::make($input)
            ->required('status')
            ->in('status', ['Pending', 'Confirmed', 'Cancelled'], 'Status')
            ->throwIfFails();
        $status = (string) $input['status'];
        if ($user['role'] === 'staff' && $status !== 'Cancelled') {
            throw new ApiException('Staff may only cancel their own lab reservations.', 403);
        }
        if ($user['role'] === 'student' && $status !== 'Cancelled') {
            throw new ApiException('Students may only cancel their own pending lab reservations.', 403);
        }
        if ($user['role'] === 'student'
            && !$this->reservations->isCreatedBy($id, (int) $user['id'])) {
            $this->notFound('Lab reservation');
        }
        if ($user['role'] === 'student' && (string) $reservation['status'] !== 'Pending') {
            throw new ApiException('Only pending lab reservations can be cancelled.', 403);
        }
        if ($status !== 'Cancelled'
            && !Input::isFutureDateTime((string) $reservation['date'], (string) $reservation['startTime'])) {
            throw new ApiException('The given data was invalid.', 422, [
                'date' => 'Only future lab reservations can be confirmed.',
            ]);
        }

        if ($status !== 'Cancelled') {
            $pdo = Database::connection();
            $pdo->beginTransaction();
            try {
                $laboratory = $this->reservations->lockLaboratory($reservation['laboratoryId']);
                if ($laboratory === null
                    || $laboratory['operational_status'] !== 'Operational'
                    || (bool) $laboratory['is_locked']) {
                    throw new ApiException('The laboratory is locked or not operational.', 422);
                }
                $this->assertNoConflict([
                    'laboratory_id' => $reservation['laboratoryId'],
                    'reserved_date' => $reservation['date'],
                    'start_time' => $reservation['startTime'],
                    'end_time' => $reservation['endTime'],
                ], $id);
                $this->reservations->updateStatus($id, $status);
                $pdo->commit();
            } catch (\Throwable $error) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $error;
            }
        } else {
            $this->reservations->updateStatus($id, $status);
        }

        Response::success($this->reservations->find($id), 'Lab reservation status updated.');
    }

    /** @return array<string, mixed> */
    private function payload(Request $request): array
    {
        $input = $request->all();
        Validator::make($input)
            ->required('laboratoryId', 'date', 'startTime', 'endTime', 'purpose')
            ->integer('laboratoryId', 'Laboratory')
            ->date('date', 'Reservation date')
            ->time('startTime', 'Start time')
            ->time('endTime', 'End time')
            ->timeAfter('startTime', 'endTime')
            ->string('purpose', 255, 'Purpose')
            ->throwIfFails();

        if (!Input::isFutureDateTime((string) $input['date'], (string) $input['startTime'])) {
            throw new ApiException('The given data was invalid.', 422, [
                'date' => 'Choose a future reservation date and time.',
            ]);
        }

        return [
            'laboratory_id' => (int) $input['laboratoryId'],
            'reserved_date' => Input::date($input['date']),
            'start_time' => Input::time($input['startTime']),
            'end_time' => Input::time($input['endTime']),
            'purpose' => trim((string) $input['purpose']),
        ];
    }

    /** @param array<string, mixed> $data */
    private function assertNoConflict(array $data, ?int $exceptId = null): void
    {
        if ($this->reservations->hasConflict(
            (int) $data['laboratory_id'],
            (string) $data['reserved_date'],
            (string) $data['start_time'],
            (string) $data['end_time'],
            $exceptId
        )) {
            throw new ApiException(
                'This laboratory is already reserved during the selected time slot.',
                409,
                ['startTime' => 'The selected slot overlaps an existing lab reservation.']
            );
        }
    }
}
