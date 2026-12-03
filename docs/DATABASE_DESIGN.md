# Database Design — RP Karongi Computer Laboratory Management System

Engine: InnoDB · Charset: utf8mb4 / utf8mb4_unicode_ci · Normal form: **3NF**

The executable scripts are [`backend/database/schema.sql`](../backend/database/schema.sql)
and [`backend/database/seed.sql`](../backend/database/seed.sql). The diagram is in
[`docs/ER_DIAGRAM.md`](ER_DIAGRAM.md).

## 1. Tables

| # | Table | Purpose |
|---|-------|---------|
| 1 | `users` | Accounts and roles (`admin`, `staff`, `student`) |
| 2 | `computers` | Hardware inventory |
| 3 | `software` | Software title catalogue |
| 4 | `computer_software` | Installed software (many-to-many junction) |
| 5 | `computer_active_sessions` | Optional current session per computer (1:1) |
| 6 | `reservations` | Bookings |
| 7 | `maintenance_jobs` | Maintenance schedule + history |
| 8 | `usage_logs` | Lab sessions |

No other tables were created: the frontend has no module for voters, voting,
candidates, results or audit logs (the files that exist are empty and unused),
so tables for them would be invented data structures.

## 2. Columns, keys and constraints

### users
| Column | Type | Constraints |
|--------|------|-------------|
| id | INT UNSIGNED | PK, auto increment |
| full_name | VARCHAR(120) | NOT NULL |
| email | VARCHAR(190) | NOT NULL, **UNIQUE** |
| password_hash | VARCHAR(255) | NOT NULL (bcrypt only) |
| role | ENUM(admin, staff, student) | NOT NULL, default student, indexed |
| is_active | TINYINT(1) | NOT NULL, default 1 |
| created_at / updated_at | TIMESTAMP | defaults |

### computers
| Column | Type | Constraints |
|--------|------|-------------|
| id | INT UNSIGNED | PK |
| inventory_id | VARCHAR(40) | NOT NULL, **UNIQUE** |
| name | VARCHAR(120) | NOT NULL |
| type | ENUM(Desktop, Laptop, Server, Workstation) | NOT NULL, indexed |
| os | VARCHAR(60) | NOT NULL |
| device_condition | ENUM(Excellent, Good, Fair, Poor) | NOT NULL (`condition` is a reserved word) |
| status | ENUM(Available, In Use, Under Maintenance) | NOT NULL, indexed |
| location | VARCHAR(120) | NOT NULL |
| processor / ram / storage | VARCHAR | NOT NULL |
| display | VARCHAR(60) | nullable |
| image_path | VARCHAR(255) | nullable, relative URL |
| purchase_date | DATE | nullable |
| created_by | INT UNSIGNED | FK → users.id, ON DELETE SET NULL |

### software / computer_software
- `software(id PK, name VARCHAR(80) UNIQUE)` — one row per title.
- `computer_software(computer_id, software_id)` — composite **PK**, FKs with
  ON DELETE CASCADE, index on `software_id`.

### computer_active_sessions
- `computer_id` is the **PK** (at most one active session per computer), FK with
  cascade, plus `user_name` and `started_at`.

### reservations
| Column | Type | Constraints |
|--------|------|-------------|
| id | INT UNSIGNED | PK |
| computer_id | INT UNSIGNED | FK → computers, ON DELETE CASCADE |
| student_name / student_email | VARCHAR | NOT NULL (booking details) |
| reserved_date | DATE | NOT NULL |
| start_time / end_time | TIME | NOT NULL |
| purpose | VARCHAR(255) | NOT NULL |
| status | ENUM(Pending, Confirmed, Cancelled) | NOT NULL, default Pending |
| created_by | INT UNSIGNED | FK → users, SET NULL |
| index | (computer_id, reserved_date, start_time) | conflict lookups |
| check | `end_time > start_time` | |

`student_email` is intentionally **not** a FK: staff can book a slot for a walk-in
student who has no account, exactly as the frontend allows.

### maintenance_jobs
- `computer_id` FK cascade, `job_type` ENUM, `technician`, `scheduled_date`,
  `completed_date` nullable, `status` ENUM, `description` TEXT, `parts`,
  `cost DECIMAL(12,2) DEFAULT 0`, `created_by` FK SET NULL.
- `CHECK (cost >= 0)`, `CHECK (completed_date IS NULL OR completed_date >= scheduled_date)`.

### usage_logs
- `computer_id` FK cascade, `user_name`, `log_date`, `start_time`, `end_time`,
  `purpose`, `created_by`.
- `duration_minutes INT AS (TIMESTAMPDIFF(MINUTE, CONCAT(log_date,' ',start_time), CONCAT(log_date,' ',end_time))) STORED`
  — a **generated column**, so duration can never disagree with the time range.
- `CHECK (end_time > start_time)`.

## 3. Normalization to 3NF

### First normal form
Every column holds a single atomic value. The mock data's `software: [...]` array
and `maintenanceHistory: [...]` list were repeating groups; they were replaced by
`computer_software` rows and by `maintenance_jobs` rows respectively.

### Second normal form
Only `computer_software` has a composite key, and both of its attributes
(`computer_id`, `software_id`) are the key itself — no partial dependencies.

### Third normal form — functional dependencies

| Table | FDs | Transitive dependency? |
|-------|-----|------------------------|
| users | id → full_name, email, password_hash, role, is_active | none |
| computers | id → inventory_id, name, type, os, condition, status, location, processor, ram, storage, display, image_path, purchase_date, created_by | none |
| software | id → name; name → id (candidate key) | none |
| computer_software | (computer_id, software_id) → nothing else | none |
| computer_active_sessions | computer_id → user_name, started_at | none |
| reservations | id → computer_id, student_name, student_email, reserved_date, start_time, end_time, purpose, status, created_by | none |
| maintenance_jobs | id → computer_id, job_type, technician, scheduled_date, completed_date, status, description, parts, cost, created_by | none |
| usage_logs | id → computer_id, user_name, log_date, start_time, end_time, purpose, created_by | none |

Removed redundancies:

1. **`computerName` duplicated on reservations, maintenance jobs and usage logs.**
   The name depends on `computer_id`, so storing it would be a transitive
   dependency (`reservation → computer_id → computer name`). It is now joined.
2. **Software as a repeated array on each computer.** Normalised into a catalogue
   plus junction table, so a title is stored once and shared.
3. **`maintenanceHistory` on the computer.** It is the set of that computer's
   completed maintenance jobs, so a second copy would duplicate
   `maintenance_jobs`; the API derives it from the jobs table.
4. **`duration` on usage logs.** Derived from the date/time range; now a
   generated column that MySQL keeps in sync.
5. **Per-user e-mail duplicates.** Reservations keep the booking contact only;
   account e-mail lives once in `users`.

`condition`, `date`, `start_time` etc. use non-reserved names in SQL
(`device_condition`, `reserved_date`) to avoid quoting mistakes.

## 4. Referential integrity and deletion behaviour

| Parent action | Effect |
|---------------|--------|
| delete computer | cascades to `computer_software`, `computer_active_sessions`, `reservations`, `maintenance_jobs`, `usage_logs`; API also deletes the image file and prunes software rows that no computer uses |
| delete user | `created_by` becomes NULL (history stays) |
| delete software title | its links are removed |
| computer must exist | enforced by FK for reservations, jobs, logs, sessions |

Transactions are used for:
- creating/updating a computer together with its software links;
- deleting a computer together with catalogue cleanup;
- reservation overlap check (SELECT inside the transaction before INSERT/UPDATE).

## 5. Concurrency and conflict prevention

Reservation overlaps are rejected with HTTP **409** using:

```sql
SELECT id FROM reservations
WHERE computer_id = ?
  AND reserved_date = ?
  AND status <> 'Cancelled'
  AND start_time < ?   -- new end
  AND end_time > ?     -- new start
  [AND id <> ?]        -- when editing
LIMIT 1;
```

Cancelled bookings release the slot because they no longer hold time. Adjacent
slots (`10:00–11:00` after `09:00–10:00`) are allowed, matching the original
client logic. The check runs inside a transaction for create/update, so two
simultaneous requests cannot both pass.

## 6. Indexes

| Table | Index | Reason |
|-------|-------|--------|
| users | unique(email), role | sign-in lookup, role filters |
| computers | unique(inventory_id), status, type | duplicate check, filters |
| software | unique(name) | catalogue dedupe |
| computer_software | PK(computer_id, software_id), software_id | both join directions |
| reservations | (computer_id, reserved_date, start_time), student_email, status | conflict check and filters |
| maintenance_jobs | computer_id, status, scheduled_date | history, dashboard counts |
| usage_logs | computer_id, log_date | computer filters and daily charts |

## 7. Data volume conventions

- All IDs are `INT UNSIGNED`; money is `DECIMAL(12,2)` (RWF has no cents in the
  UI but decimal avoids float rounding); dates use `DATE`, clock times `TIME`.
- API JSON uses camelCase while columns use snake_case; the mapping lives in the
  models so the UI keeps its original property names.
