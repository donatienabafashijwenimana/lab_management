<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Models\Computer;
use App\Models\Reservation;
use App\Support\Input;

/**
 * Booking endpoints.
 *
 * Rules carried over from the React store, now enforced authoritatively:
 *  - students book only for themselves and always start as "Pending";
 *  - students may edit/delete only their own pending bookings;
 *  - staff book and cancel their own bookings; admins manage all bookings;
 *  - two active bookings may never overlap on one computer.
 */
final class ReservationController extends Controller
{
    private readonly Reservation $reservations;
    private readonly Computer $computers;

    public function __construct()
    {
        $this->reservations = new Reservation();
        $this->computers = new Computer();
    }

    public function index(Request $request): void
    {
        $user = Auth::user();
        if ($user === null) {
            throw new ApiException('Authentication required. Please sign in.', 401);
        }

        $filters = [
            'search'       => $this->queryString($request, 'search'),
            'status'       => $this->queryString($request, 'status'),
            'computerId'   => $this->queryString($request, 'computerId'),
            'date'         => $this->queryString($request, 'date'),
            'studentEmail' => $this->queryString($request, 'studentEmail'),
            'from'         => $this->queryString($request, 'from'),
            'to'           => $this->queryString($request, 'to'),
            'sort'         => $this->queryString($request, 'sort'),
            'dir'          => $this->queryString($request, 'dir', 'asc'),
            'page'         => $this->queryString($request, 'page') ?: null,
            'per_page'     => $this->queryString($request, 'per_page') ?: null,
        ];
        if ($user['role'] === 'staff') {
            $filters['createdBy'] = (int) $user['id'];
        } elseif ($user['role'] === 'student') {
            $filters['studentEmail'] = (string) $user['email'];
        }

        $this->listResponse($this->reservations->paginate($filters));
    }

    public function availability(Request $request): void
    {
        $now = new \DateTimeImmutable('now', new \DateTimeZone('Africa/Kigali'));
        Response::success(['items' => $this->reservations->currentAvailability($now)]);
    }

    public function show(Request $request): void
    {
        $id = $this->idFrom($request);
        $reservation = $this->reservations->find($id);

        if ($reservation === null) {
            $this->notFound('Reservation');
        }

        $user = Auth::user();
        if ($user !== null && $user['role'] === 'student'
            && strtolower((string) $reservation['studentEmail']) !== strtolower((string) $user['email'])) {
            $this->notFound('Reservation');
        }
        if ($user !== null && $user['role'] === 'staff'
            && !$this->reservations->isCreatedBy($id, (int) $user['id'])) {
            $this->notFound('Reservation');
        }

        Response::success($reservation);
    }

    public function store(Request $request): void
    {
        $user = Auth::user();
        if ($user !== null && (string) $user['role'] === 'admin') {
            throw new ApiException('Administrators cannot create computer reservations.', 403);
        }
        $data = $this->payload($request, $user);

        $pdo = Database::connection();
        $pdo->beginTransaction();
        try {
            $this->assertReservableAndNoConflict($data);
            $id = $this->reservations->create($data, Auth::id());
            $pdo->commit();
        } catch (\Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }

        Response::success($this->reservations->find($id), 'Reservation created successfully.', 201);
    }

    public function update(Request $request): void
    {
        $id = $this->idFrom($request);
        $existing = $this->reservations->find($id);

        if ($existing === null) {
            $this->notFound('Reservation');
        }

        $user = Auth::user();
        $this->guardStudentChange($existing, $user);
        $this->guardStaffOwnership($id, $user);

        if ($user['role'] === 'staff') {
            if (($request->all()['status'] ?? null) !== 'Cancelled') {
                throw new ApiException('Staff may only cancel their own reservations.', 403);
            }
            $data = $this->staffCancellation($existing);
        } else {
            $data = $this->payload($request, $user, $existing);
        }

        if ($data['status'] === 'Cancelled') {
            $this->reservations->update($id, $data);
        } else {
            $pdo = Database::connection();
            $pdo->beginTransaction();
            try {
                $this->assertReservableAndNoConflict($data, $id);
                $this->reservations->update($id, $data);
                $pdo->commit();
            } catch (\Throwable $error) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $error;
            }
        }

        Response::success($this->reservations->find($id), 'Reservation updated successfully.');
    }

    public function destroy(Request $request): void
    {
        $id = $this->idFrom($request);
        $existing = $this->reservations->find($id);

        if ($existing === null) {
            $this->notFound('Reservation');
        }

        $user = Auth::user();
        if ($user['role'] === 'staff') {
            throw new ApiException('Staff must cancel their reservation instead of deleting it.', 403);
        }
        $this->guardStudentChange($existing, $user);

        $this->reservations->delete($id);

        Response::success(null, 'Reservation deleted successfully.');
    }

    /**
     * @param  array<string, mixed>      $user
     * @param  array<string, mixed>|null $existing
     * @return array<string, mixed>
     */
    private function payload(Request $request, array $user, ?array $existing = null): array
    {
        $input = $request->all();
        $isStudent = (string) $user['role'] === 'student';
        $isStaff = (string) $user['role'] === 'staff';
        $reservedForRole = (string) ($existing['reservedForRole'] ?? '');

        if ($isStudent || $isStaff) {
            $reservedForRole = (string) $user['role'];
            $input['studentName'] = (string) $user['name'];
            $input['studentEmail'] = (string) $user['email'];
            if ($existing !== null) {
                $input = array_merge([
                    'computerId' => $existing['computerId'],
                    'date' => $existing['date'],
                    'startTime' => $existing['startTime'],
                    'endTime' => $existing['endTime'],
                    'purpose' => $existing['purpose'],
                ], $input);
            }
            if ($isStudent && $existing !== null && (string) ($input['status'] ?? '') === 'Cancelled') {
                $input['status'] = 'Cancelled';
            } else {
                $input['status'] = $existing['status'] ?? 'Pending';
            }
            $input['reservedForRole'] = $reservedForRole;
        } elseif ($existing === null) {
            $reservedForRole = (string) ($input['reservedForRole'] ?? '');
            $targetUserId = (int) ($input['reservedForUserId'] ?? 0);
            if (!in_array($reservedForRole, ['student', 'staff'], true) || $targetUserId <= 0) {
                throw new ApiException('Select a student or staff member for this reservation.', 422, [
                    'reservedForRole' => 'Select a reservation role.',
                    'reservedForUserId' => 'Select a reservation user.',
                ]);
            }

            $targetQuery = Database::connection()->prepare(
                'SELECT full_name, email, role FROM users WHERE id = ? AND is_active = 1'
            );
            $targetQuery->execute([$targetUserId]);
            $targetUser = $targetQuery->fetch();
            if ($targetUser === false || $targetUser['role'] !== $reservedForRole) {
                throw new ApiException('The selected user does not match the reservation role.', 422, [
                    'reservedForUserId' => 'Choose an active user with the selected role.',
                ]);
            }
            $input['studentName'] = (string) $targetUser['full_name'];
            $input['studentEmail'] = (string) $targetUser['email'];
        } else {
            $input['reservedForRole'] = $reservedForRole;
        }

        $validator = Validator::make($input)
            ->required('computerId', 'studentName', 'studentEmail', 'date', 'startTime', 'endTime', 'purpose')
            ->integer('computerId', 'Computer')
            ->string('studentName', 120, 'Student name')
            ->email('studentEmail', 'Student email')
            ->date('date', 'Reservation date')
            ->time('startTime', 'Start time')
            ->time('endTime', 'End time')
            ->timeAfter('startTime', 'endTime')
            ->string('purpose', 255, 'Purpose')
            ->in('status', ['Pending', 'Confirmed', 'Cancelled'], 'Status')
            ->throwIfFails();

        if ((string) ($input['status'] ?? 'Pending') !== 'Cancelled'
            && !Input::isFutureDateTime((string) $input['date'], (string) $input['startTime'])) {
            throw new ApiException('The given data was invalid.', 422, [
                'date' => 'Choose a future reservation date and time.',
            ]);
        }

        if (!in_array($reservedForRole, ['student', 'staff'], true)) {
            throw new ApiException('The reservation role is invalid.', 422, [
                'reservedForRole' => 'Select a student or staff member.',
            ]);
        }

        return [
            'computer_id'   => (int) $input['computerId'],
            'student_name'  => trim((string) $input['studentName']),
            'student_email' => trim((string) $input['studentEmail']),
            'reserved_for_role' => $reservedForRole,
            'reserved_date' => Input::date($input['date']),
            'start_time'    => Input::time($input['startTime']),
            'end_time'      => Input::time($input['endTime']),
            'purpose'       => trim((string) $input['purpose']),
            'status'        => (string) ($input['status'] ?? 'Pending'),
        ];
    }

    /** @param array<string, mixed> $existing
     *  @return array<string, mixed>
     */
    private function staffCancellation(array $existing): array
    {
        return [
            'computer_id' => (int) $existing['computerId'],
            'student_name' => (string) $existing['studentName'],
            'student_email' => (string) $existing['studentEmail'],
            'reserved_for_role' => (string) $existing['reservedForRole'],
            'reserved_date' => Input::date($existing['date']),
            'start_time' => Input::time($existing['startTime']),
            'end_time' => Input::time($existing['endTime']),
            'purpose' => (string) $existing['purpose'],
            'status' => 'Cancelled',
        ];
    }

    /** @param array<string, mixed> $data */
    private function assertReservableAndNoConflict(array $data, ?int $exceptId = null): void
    {
        $computerId = (int) $data['computer_id'];
        $computer = $this->computers->lockForReservation($computerId);

        if ($computer === null) {
            throw new ApiException('The given data was invalid.', 422, [
                'computerId' => 'The selected computer does not exist.',
            ]);
        }
        if ($computer['status'] !== 'Available') {
            $message = $computer['status'] === 'Under Maintenance'
                ? 'This computer is under maintenance and cannot be reserved.'
                : 'This computer is not available for reservations.';
            throw new ApiException('The given data was invalid.', 422, [
                'computerId' => $message,
            ]);
        }

        if ($this->reservations->hasConflict(
            $computerId,
            (string) $data['reserved_date'],
            (string) $data['start_time'],
            (string) $data['end_time'],
            $exceptId
        )) {
            throw new ApiException(
                sprintf(
                    'Time conflict! This computer is already booked on %s for an overlapping slot.',
                    $data['reserved_date']
                ),
                409,
                ['startTime' => 'The selected slot overlaps an existing reservation.']
            );
        }
    }

    /**
     * @param array<string, mixed> $existing
     * @param array<string, mixed> $user
     */
    private function guardStudentChange(array $existing, array $user): void
    {
        if ((string) $user['role'] !== 'student') {
            return;
        }

        $owner = strtolower((string) $existing['studentEmail']);
        $self = strtolower((string) $user['email']);

        if (!hash_equals($owner, $self)) {
            throw new ApiException('You can only change your own reservations.', 403);
        }

        if ((string) $existing['status'] !== 'Pending') {
            throw new ApiException('Only pending reservations can be changed or cancelled.', 403);
        }
    }

    /** @param array<string, mixed>|null $user */
    private function guardStaffOwnership(int $id, ?array $user): void
    {
        if ($user !== null && $user['role'] === 'staff'
            && !$this->reservations->isCreatedBy($id, (int) $user['id'])) {
            $this->notFound('Reservation');
        }
    }
}
