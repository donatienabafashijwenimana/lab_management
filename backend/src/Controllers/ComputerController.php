<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Support\ImageUploader;
use App\Support\Input;
use App\Models\Computer;
use Throwable;

/**
 * Computer inventory CRUD. Reads are open to every signed-in user; writes are
 * restricted to staff and admins by the route middleware.
 */
final class ComputerController extends Controller
{
    private readonly Computer $computers;

    public function __construct()
    {
        $this->computers = new Computer();
    }

    public function index(Request $request): void
    {
        $filters = [
            'search'    => $this->queryString($request, 'search'),
            'status'    => $this->queryString($request, 'status'),
            'type'      => $this->queryString($request, 'type'),
            'condition' => $this->queryString($request, 'condition'),
            'sort'      => $this->queryString($request, 'sort'),
            'dir'       => $this->queryString($request, 'dir', 'asc'),
            'page'      => $this->queryString($request, 'page') ?: null,
            'per_page'  => $this->queryString($request, 'per_page') ?: null,
        ];
        $role = (string) Auth::user()['role'];
        if ($role === 'staff') {
            $filters['status'] = 'Available';
        }
        $result = $this->computers->paginate($filters);
        if ($role !== 'admin') {
            $result['items'] = array_map(static function (array $computer) use ($role): array {
                unset($computer['software']);
                if ($role === 'staff') {
                    unset($computer['maintenanceHistory']);
                } elseif ($role === 'student') {
                    unset($computer['laboratoryId'], $computer['laboratoryName']);
                }

                return $computer;
            }, $result['items']);
        }
        $this->listResponse($result);
    }

    public function show(Request $request): void
    {
        $computer = $this->computers->find($this->idFrom($request));

        if ($computer === null || (Auth::user()['role'] === 'staff' && $computer['status'] !== 'Available')) {
            $this->notFound('Computer');
        }

        $role = (string) Auth::user()['role'];
        if ($role !== 'admin') {
            unset($computer['software']);
        }
        if ($role === 'staff') {
            unset($computer['maintenanceHistory']);
        } elseif ($role === 'student') {
            unset($computer['laboratoryId'], $computer['laboratoryName']);
        }
        Response::success($computer);
    }

    public function store(Request $request): void
    {
        [$data, $software] = $this->payload($request, null);

        $image = null;

        try {
            $image = $this->uploadedImage($request);
            if ($image !== null) {
                $data['image_path'] = $image;
            }

            $id = $this->computers->create($data, $software, Auth::id());
        } catch (Throwable $e) {
            // Do not leave an orphaned file behind if the insert fails.
            ImageUploader::delete($image);
            throw $e;
        }

        Response::success($this->computers->find($id), 'Computer added successfully.', 201);
    }

    public function update(Request $request): void
    {
        $id = $this->idFrom($request);
        $existing = $this->computers->find($id);

        if ($existing === null) {
            $this->notFound('Computer');
        }

        [$data, $software] = $this->payload($request, $id);

        $newImage = $this->uploadedImage($request);
        if ($newImage !== null) {
            $data['image_path'] = $newImage;
        }

        try {
            $this->computers->update($id, $data, $software);
        } catch (Throwable $e) {
            ImageUploader::delete($newImage);
            throw $e;
        }

        // Remove the superseded file only after the new one is committed.
        if ($newImage !== null) {
            ImageUploader::delete($existing['image']);
        }

        Response::success($this->computers->find($id), 'Computer updated successfully.');
    }

    public function destroy(Request $request): void
    {
        $id = $this->idFrom($request);
        $existing = $this->computers->find($id);

        if ($existing === null) {
            $this->notFound('Computer');
        }

        $this->computers->delete($id);
        ImageUploader::delete($existing['image']);

        Response::success(null, 'Computer deleted successfully.');
    }

    /**
     * @return array{0: array<string, mixed>, 1: list<string>}
     */
    private function payload(Request $request, ?int $exceptId): array
    {
        $input = $request->all();

        // Accept software as an array or as the comma separated form field.
        $software = $input['software'] ?? [];
        if (is_string($software)) {
            $software = array_values(array_filter(
                array_map('trim', explode(',', $software)),
                static fn (string $item): bool => $item !== ''
            ));
        }
        $input['software'] = $software;

        $input['inventoryId'] = strtoupper(trim((string) ($input['inventoryId'] ?? '')));

        $validator = Validator::make($input)
            ->required('inventoryId', 'name', 'location', 'processor', 'ram', 'storage')
            ->string('inventoryId', 40, 'Inventory ID')
            ->regex('inventoryId', '/^[A-Z0-9\-]+$/', 'Use uppercase letters, numbers, hyphens only.')
            ->string('name', 120, 'Computer name')
            ->in('type', ['Desktop', 'Laptop', 'Server', 'Workstation'], 'Type')
            ->string('os', 60, 'Operating system')
            ->in('condition', ['Excellent', 'Good', 'Fair', 'Poor'], 'Condition')
            ->in('status', ['Available', 'In Use', 'Under Maintenance'], 'Status')
            ->string('location', 120, 'Location')
            ->string('processor', 120, 'Processor')
            ->string('ram', 40, 'RAM')
            ->string('storage', 60, 'Storage')
            ->string('display', 60, 'Display')
            ->date('purchaseDate', 'Purchase date')
            ->softwareList('software');

        $validator->throwIfFails();

        $inventoryId = (string) $input['inventoryId'];

        if ($this->computers->inventoryExists($inventoryId, $exceptId)) {
            throw new ApiException('The given data was invalid.', 422, [
                'inventoryId' => 'This inventory ID is already registered.',
            ]);
        }

        $laboratoryValue = $input['laboratoryId'] ?? 'stock';
        $laboratoryId = null;
        if ($laboratoryValue !== null && $laboratoryValue !== '' && $laboratoryValue !== 'stock') {
            $validatedId = filter_var($laboratoryValue, FILTER_VALIDATE_INT);
            if ($validatedId === false || $validatedId <= 0 || !$this->computers->laboratoryExists($validatedId)) {
                throw new ApiException('The given data was invalid.', 422, [
                    'laboratoryId' => 'Select a valid laboratory or In Stock.',
                ]);
            }
            $laboratoryId = $validatedId;
        }

        $data = [
            'inventory_id'     => $inventoryId,
            'name'             => trim((string) $input['name']),
            'type'             => (string) ($input['type'] ?? 'Desktop'),
            'os'               => Input::trimOrNull($input['os'] ?? null) ?? 'Windows 11',
            'device_condition' => (string) ($input['condition'] ?? 'Good'),
            'status'           => (string) ($input['status'] ?? 'Available'),
            'location'         => trim((string) $input['location']),
            'laboratory_id'    => $laboratoryId,
            'processor'        => trim((string) $input['processor']),
            'ram'              => trim((string) $input['ram']),
            'storage'          => trim((string) $input['storage']),
            'display'          => Input::trimOrNull($input['display'] ?? null),
            'purchase_date'    => Input::date($input['purchaseDate'] ?? null),
        ];

        $softwareNames = array_values(array_unique(array_map(
            static fn ($item): string => trim((string) $item),
            $software
        )));

        return [$data, $softwareNames];
    }

    private function uploadedImage(Request $request): ?string
    {
        $file = $request->file('image');

        if ($file === null || (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
            return null;
        }

        return ImageUploader::store($file);
    }
}
