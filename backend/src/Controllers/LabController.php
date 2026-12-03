<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;

final class LabController extends Controller
{
    public function index(Request $request): void
    {
        $rows = Database::connection()->query(
            'SELECT l.*, (SELECT COUNT(*) FROM computers c WHERE c.laboratory_id = l.id) AS total_computers
             FROM laboratories l ORDER BY l.name'
        )->fetchAll();

        foreach ($rows as &$row) {
            $row['is_locked'] = (bool) $row['is_locked'];
        }
        unset($row);

        Response::success(['items' => $rows, 'meta' => ['total' => count($rows)]]);
    }

    public function store(Request $request): void
    {
        $this->save($request, null);
    }

    public function update(Request $request): void
    {
        $this->save($request, $this->idFrom($request));
    }

    public function setLock(Request $request): void
    {
        $id = $this->idFrom($request);
        $value = $request->all()['locked'] ?? null;
        if (!is_bool($value) && !in_array($value, [0, 1, '0', '1'], true)) {
            throw new ApiException('The given data was invalid.', 422, [
                'locked' => 'The lock value must be true or false.',
            ]);
        }

        $locked = (bool) filter_var($value, FILTER_VALIDATE_BOOLEAN);
        $stmt = Database::connection()->prepare('UPDATE laboratories SET is_locked = ? WHERE id = ?');
        $stmt->execute([(int) $locked, $id]);

        $stmt = Database::connection()->prepare('SELECT * FROM laboratories WHERE id = ?');
        $stmt->execute([$id]);
        $laboratory = $stmt->fetch();
        if ($laboratory === false) {
            $this->notFound('Laboratory');
        }

        Response::success($this->formatLaboratory($laboratory), $locked ? 'Laboratory locked.' : 'Laboratory unlocked.');
    }

    public function destroy(Request $request): void
    {
        $stmt = Database::connection()->prepare('DELETE FROM laboratories WHERE id = ?');
        $stmt->execute([$this->idFrom($request)]);
        Response::success(null, 'Laboratory deleted.');
    }

    private function save(Request $request, ?int $id): never
    {
        $data = $request->all();
        foreach (['name', 'building', 'room_number', 'capacity', 'opening_time', 'closing_time'] as $key) {
            if (!isset($data[$key]) || $data[$key] === '') {
                throw new ApiException('Required fields are missing.', 422);
            }
        }
        if ((int) $data['capacity'] < 1) {
            throw new ApiException('Capacity must be a positive number.', 422);
        }

        $sql = $id
            ? 'UPDATE laboratories SET name=?, building=?, room_number=?, description=?, capacity=?,
                 responsible_technician=?, opening_time=?, closing_time=?, operational_status=? WHERE id=?'
            : 'INSERT INTO laboratories(name, building, room_number, description, capacity, responsible_technician,
                 opening_time, closing_time, operational_status) VALUES(?,?,?,?,?,?,?,?,?)';
        $params = [
            trim((string) $data['name']),
            trim((string) $data['building']),
            trim((string) $data['room_number']),
            trim((string) ($data['description'] ?? '')),
            (int) $data['capacity'],
            trim((string) ($data['responsible_technician'] ?? '')),
            $data['opening_time'],
            $data['closing_time'],
            $data['operational_status'] ?? 'Operational',
        ];
        if ($id !== null) {
            $params[] = $id;
        }

        $pdo = Database::connection();
        $stmt = $pdo->prepare($sql);
        try {
            $stmt->execute($params);
        } catch (\PDOException $error) {
            throw new ApiException('A laboratory already exists for this building and room.', 409);
        }

        $savedId = $id ?? (int) $pdo->lastInsertId();
        $stmt = $pdo->prepare('SELECT * FROM laboratories WHERE id = ?');
        $stmt->execute([$savedId]);
        $laboratory = $stmt->fetch();
        if ($laboratory === false) {
            $this->notFound('Laboratory');
        }

        Response::success(
            $this->formatLaboratory($laboratory),
            $id !== null ? 'Laboratory updated.' : 'Laboratory added.',
            201
        );
    }

    /** @param array<string, mixed> $laboratory
     *  @return array<string, mixed>
     */
    private function formatLaboratory(array $laboratory): array
    {
        $laboratory['is_locked'] = (bool) $laboratory['is_locked'];

        return $laboratory;
    }
}
