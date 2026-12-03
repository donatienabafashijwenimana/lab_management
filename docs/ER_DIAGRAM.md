# Entity–Relationship Diagram

RP Karongi Computer Laboratory Management System · MySQL 3NF schema.

## Mermaid ER diagram

```mermaid
erDiagram
    users {
        INT id PK
        VARCHAR full_name
        VARCHAR email UK
        VARCHAR password_hash
        ENUM role
        TINYINT is_active
    }

    computers {
        INT id PK
        VARCHAR inventory_id UK
        VARCHAR name
        ENUM type
        VARCHAR os
        ENUM device_condition
        ENUM status
        VARCHAR location
        VARCHAR processor
        VARCHAR ram
        VARCHAR storage
        VARCHAR display
        VARCHAR image_path
        DATE purchase_date
        INT created_by FK
    }

    software {
        INT id PK
        VARCHAR name UK
    }

    computer_software {
        INT computer_id PK,FK
        INT software_id PK,FK
    }

    computer_active_sessions {
        INT computer_id PK,FK
        VARCHAR user_name
        DATETIME started_at
    }

    reservations {
        INT id PK
        INT computer_id FK
        VARCHAR student_name
        VARCHAR student_email
        DATE reserved_date
        TIME start_time
        TIME end_time
        VARCHAR purpose
        ENUM status
        INT created_by FK
    }

    maintenance_jobs {
        INT id PK
        INT computer_id FK
        ENUM job_type
        VARCHAR technician
        DATE scheduled_date
        DATE completed_date
        ENUM status
        TEXT description
        VARCHAR parts
        DECIMAL cost
        INT created_by FK
    }

    usage_logs {
        INT id PK
        INT computer_id FK
        VARCHAR user_name
        DATE log_date
        TIME start_time
        TIME end_time
        INT duration_minutes
        VARCHAR purpose
        INT created_by FK
    }

    users ||--o{ computers : "created_by (SET NULL)"
    users ||--o{ reservations : "created_by (SET NULL)"
    users ||--o{ maintenance_jobs : "created_by (SET NULL)"
    users ||--o{ usage_logs : "created_by (SET NULL)"

    computers ||--o{ computer_software : "has installed"
    software ||--o{ computer_software : "installed on"

    computers ||--o| computer_active_sessions : "has active session"
    computers ||--o{ reservations : "is booked"
    computers ||--o{ maintenance_jobs : "is serviced"
    computers ||--o{ usage_logs : "is used in"
```

## ASCII overview

```
                    +----------------------+
                    |        users         |
                    | id (PK)              |
                    | email (UNIQUE)       |
                    | role admin/staff/... |
                    +----------+-----------+
                               | 1
             created_by (SET NULL) on four tables
        +----------------------+----------------------+-----------------+
        |                      |                      |                 |
        v N                    v N                    v N               v N
+---------------+     +-----------------+     +------------------+  +--------------+
|   computers   |     |  reservations   |     | maintenance_jobs |  |  usage_logs  |
| id (PK)       |     | id (PK)         |     | id (PK)          |  | id (PK)      |
| inventory_id  |     | computer_id (FK)|     | computer_id (FK) |  | computer_id  |
|   UNIQUE      |     | reserved_date   |     | scheduled_date   |  | log_date     |
| status, type  |     | start/end_time  |     | completed_date   |  | start/end    |
+-------+-------+     | status          |     | status, cost     |  | duration     |
        |             +-----------------+     +------------------+  |  (generated) |
        | 1                                                      +--------------+
        |
        +-------------------+---------------------+
        |                   |                     |
        v N                 v N                   v 0..1
+-----------------+  +----------------------+  +-------------------------+
|computer_software|  |  (same computer via  |  | computer_active_sessions|
| PK(computer_id, |  |   the FKs above)     |  | computer_id (PK, FK)    |
|    software_id) |  |                      |  | user_name, started_at   |
+--------+--------+  +----------------------+  +-------------------------+
         | N
         v 1
   +-----------+
   | software  |
   | id (PK)   |
   | name (UK) |
   +-----------+
```

## Relationship summary

| Relationship | Cardinality | Implementation |
|--------------|-------------|----------------|
| user creates computers / bookings / jobs / logs | 1 : 0..N | nullable `created_by` FK, `ON DELETE SET NULL` (audit history survives) |
| computer ↔ software | M : N | `computer_software` junction, composite PK, cascade deletes |
| computer → active session | 1 : 0..1 | `computer_active_sessions.computer_id` is the primary key |
| computer → reservations | 1 : 0..N | `reservations.computer_id`, cascade |
| computer → maintenance jobs | 1 : 0..N | `maintenance_jobs.computer_id`, cascade |
| computer → usage logs | 1 : 0..N | `usage_logs.computer_id`, cascade |

## Business rules encoded in the schema

- `users.email`, `computers.inventory_id` and `software.name` are unique.
- `reservations.end_time > start_time` and `usage_logs.end_time > start_time` are
  CHECK constraints.
- `maintenance_jobs.cost >= 0`; `completed_date` cannot precede `scheduled_date`.
- A reservation may not double-book the same computer/date/overlapping time
  (checked transactionally by the API; the composite index
  `(computer_id, reserved_date, start_time)` makes it cheap).
- A computer can have at most one active session.
- Deleting a computer removes its dependent rows and its uploaded image.
