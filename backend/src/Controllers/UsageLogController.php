<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Models\Computer;
use App\Models\UsageLog;
use App\Support\Input;

/**
 * Session logging. Everyone may read (the dashboard shows recent sessions),
 * staff and admins record and remove entries.
 */
final class UsageLogController extends Controller
{
    private readonly UsageLog $logs;
    private readonly Computer $computers;

    public function __construct()
    {
        $this->logs = new UsageLog();
        $this->computers = new Computer();
    }

    public function index(Request $request): void
    {
        $filters = [
            'search'     => $this->queryString($request, 'search'),
            'computerId' => $this->queryString($request, 'computerId'),
            'date'       => $this->queryString($request, 'date'),
            'from'       => $this->queryString($request, 'from'),
            'to'         => $this->queryString($request, 'to'),
            'sort'       => $this->queryString($request, 'sort'),
            'dir'        => $this->queryString($request, 'dir', 'asc'),
            'page'       => $this->queryString($request, 'page') ?: null,
            'per_page'   => $this->queryString($request, 'per_page') ?: null,
        ];
        $user = Auth::user();
        if ($user !== null && $user['role'] === 'staff') {
            $filters['createdBy'] = (int) $user['id'];
        } elseif ($user !== null && $user['role'] === 'student') {
            $filters['userName'] = (string) $user['name'];
        }
        $this->listResponse($this->logs->paginate($filters));
    }

    public function show(Request $request): void
    {
        $id = $this->idFrom($request);
        $log = $this->logs->find($id);

        if ($log === null) {
            $this->notFound('Usage log');
        }
        $this->guardStaffOwnership($id, Auth::user());

        Response::success($log);
    }

    public function store(Request $request): void
    {
        $id = $this->logs->create($this->payload($request), Auth::id());

        Response::success($this->logs->find($id), 'Usage log created successfully.', 201);
    }

    public function update(Request $request): void
    {
        $id = $this->idFrom($request);

        if ($this->logs->find($id) === null) {
            $this->notFound('Usage log');
        }
        $this->guardStaffOwnership($id, Auth::user());

        $this->logs->update($id, $this->payload($request));

        Response::success($this->logs->find($id), 'Usage log updated successfully.');
    }

    public function destroy(Request $request): void
    {
        $id = $this->idFrom($request);

        if ($this->logs->find($id) === null) {
            $this->notFound('Usage log');
        }
        $this->guardStaffOwnership($id, Auth::user());

        $this->logs->delete($id);

        Response::success(null, 'Usage log deleted successfully.');
    }

    /**
     * Duration is not read from the client: the database derives it from the
     * date and time range.
     *
     * @return array<string, mixed>
     */
    private function payload(Request $request): array
    {
        $input = $request->all();

        Validator::make($input)
            ->required('computerId', 'user', 'date', 'startTime', 'endTime', 'purpose')
            ->integer('computerId', 'Computer')
            ->string('user', 120, 'User name')
            ->date('date', 'Date')
            ->time('startTime', 'Start time')
            ->time('endTime', 'End time')
            ->timeAfter('startTime', 'endTime')
            ->string('purpose', 255, 'Purpose')
            ->throwIfFails();

        if (!$this->computers->exists((int) $input['computerId'])) {
            throw new ApiException('The given data was invalid.', 422, [
                'computerId' => 'The selected computer does not exist.',
            ]);
        }

        return [
            'computer_id' => (int) $input['computerId'],
            'user_name'   => trim((string) $input['user']),
            'log_date'    => Input::date($input['date']),
            'start_time'  => Input::time($input['startTime']),
            'end_time'    => Input::time($input['endTime']),
            'purpose'     => trim((string) $input['purpose']),
        ];
    }

    /** @param array<string, mixed>|null $user */
    private function guardStaffOwnership(int $id, ?array $user): void
    {
        if ($user !== null && $user['role'] === 'staff'
            && !$this->logs->isCreatedBy($id, (int) $user['id'])) {
            $this->notFound('Usage log');
        }
    }
}
