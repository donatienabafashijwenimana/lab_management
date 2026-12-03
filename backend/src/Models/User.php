<?php

declare(strict_types=1);

namespace App\Models;

/**
 * Data access for application accounts.
 */
final class User extends Model
{
    /** @return array<string, mixed>|null Includes the password hash for verification. */
    public function credentialsByEmail(string $email): ?array
    {
        return $this->fetchOne(
            'SELECT id, full_name, email, role, is_active, password_hash
             FROM users
             WHERE email = ?
             LIMIT 1',
            [mb_strtolower(trim($email))]
        );
    }

    /** @return array<string, mixed>|null */
    public function findPublic(int $id): ?array
    {
        return $this->fetchOne(
            'SELECT id, full_name, email, role, is_active FROM users WHERE id = ? LIMIT 1',
            [$id]
        );
    }

    /**
     * @param  array<string, mixed> $row
     * @return array{id: int, name: string, email: string, role: string}
     */
    public static function present(array $row): array
    {
        return [
            'id'    => (int) $row['id'],
            'name'  => (string) $row['full_name'],
            'email' => (string) $row['email'],
            'role'  => (string) $row['role'],
        ];
    }
}
