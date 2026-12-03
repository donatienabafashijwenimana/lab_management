<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Models\Computer;
use App\Models\MaintenanceJob;
use App\Support\Input;

/**
 * Maintenance scheduling. Every signed-in user may read jobs (the dashboard
 * needs the pending count); only staff and admins may change them.
 */
final class MaintenanceController extends Controller
{
    private const TYPES = ['Routine', 'Repair', 'Upgrade', 'Inspection'];
    private const STATUSES = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];

    private readonly MaintenanceJob $jobs;
    private readonly Computer $computers;

    public function __construct()
    {
        $this->jobs = new MaintenanceJob();
        $this->computers = new Computer();
    }

    public function index(Request $request): void
    {
        $filters = [
            'search'     => $this->queryString($request, 'search'),
            'status'     => $this->queryString($request, 'status'),
            'type'       => $this->queryString($request, 'type'),
            'computerId' => $this->queryString($request, 'computerId'),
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
        }
        $this->listResponse($this->jobs->paginate($filters));
    }

    public function show(Request $request): void
    {
        $id = $this->idFrom($request);
        $job = $this->jobs->find($id);

        if ($job === null) {
            $this->notFound('Maintenance job');
        }
        $this->guardStaffOwnership($id, Auth::user());

        Response::success($job);
    }

    public function store(Request $request): void
    {
        $data = $this->payload($request);

        $id = $this->jobs->create($data, Auth::id());

        Response::success($this->jobs->find($id), 'Maintenance job created successfully.', 201);
    }

    public function update(Request $request): void
    {
        $id = $this->idFrom($request);

        if ($this->jobs->find($id) === null) {
            $this->notFound('Maintenance job');
        }
        $this->guardStaffOwnership($id, Auth::user());

        $this->jobs->update($id, $this->payload($request));

        Response::success($this->jobs->find($id), 'Maintenance job updated successfully.');
    }

    public function destroy(Request $request): void
    {
        $id = $this->idFrom($request);

        if ($this->jobs->find($id) === null) {
            $this->notFound('Maintenance job');
        }
        $this->guardStaffOwnership($id, Auth::user());

        $this->jobs->delete($id);

        Response::success(null, 'Maintenance job deleted successfully.');
    }

    /** @return array<string, mixed> */
    private function payload(Request $request): array
    {
        $input = $request->all();

        $validator = Validator::make($input)
            ->required('computerId', 'technician', 'scheduledDate', 'description')
            ->integer('computerId', 'Computer')
            ->in('type', self::TYPES, 'Job type')
            ->in('status', self::STATUSES, 'Status')
            ->string('technician', 120, 'Technician')
            ->date('scheduledDate', 'Scheduled date')
            ->date('completedDate', 'Completed date')
            ->string('description', 5000, 'Description')
            ->string('parts', 255, 'Parts')
            ->numeric('cost', 'Cost', 0);

        $validator->throwIfFails();

        $status = (string) ($input['status'] ?? 'Scheduled');
        $scheduled = Input::date($input['scheduledDate']);
        $completed = Input::date($input['completedDate'] ?? null);
        $errors = [];

        if ($status === 'Completed' && $completed === null) {
            $errors['completedDate'] = 'Completed date is required when the job is completed.';
        }

        if ($completed !== null && $scheduled !== null && $completed < $scheduled) {
            $errors['completedDate'] = 'Completed date cannot be before the scheduled date.';
        }

        if ($errors !== []) {
            throw new ApiException('The given data was invalid.', 422, $errors);
        }

        if (!$this->computers->exists((int) $input['computerId'])) {
            throw new ApiException('The given data was invalid.', 422, [
                'computerId' => 'The selected computer does not exist.',
            ]);
        }

        return [
            'computer_id'    => (int) $input['computerId'],
            'job_type'       => (string) ($input['type'] ?? 'Routine'),
            'technician'     => trim((string) $input['technician']),
            'scheduled_date' => $scheduled,
            'completed_date' => $completed,
            'status'         => $status,
            'description'    => trim((string) $input['description']),
            'parts'          => Input::trimOrNull($input['parts'] ?? null),
            'cost'           => is_numeric($input['cost'] ?? null) ? (float) $input['cost'] : 0.0,
        ];
    }

    /** @param array<string, mixed>|null $user */
    private function guardStaffOwnership(int $id, ?array $user): void
    {
        if ($user !== null && $user['role'] === 'staff'
            && !$this->jobs->isCreatedBy($id, (int) $user['id'])) {
            $this->notFound('Maintenance job');
        }
    }
}
