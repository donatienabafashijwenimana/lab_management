# Current System Report — RP Karongi Computer Laboratory Management System

## 1. System overview

The Computer Laboratory Management System manages computers, laboratories,
software installations, reservations, maintenance, usage records, users, and
malfunction reports for RP Karongi College. It is a role-based web application
with a React single-page frontend, a PHP REST API, and a MariaDB/MySQL database.
The API is authoritative for validation, reservation conflicts, and access
control.

## 2. Technology and structure

| Layer | Implementation |
|---|---|
| Frontend | React 18, Vite, React Router, MUI, SCSS |
| Client state | Zustand cache, persisted theme preference |
| Tables and charts | MUI DataGrid and Recharts |
| Backend | PHP 8, PDO, JSON REST API |
| Database | MySQL/MariaDB, relational schema |
| Authentication | PHP sessions, HttpOnly cookie, CSRF tokens, role checks |

Important directories:

- `src/pages/` — dashboards and management pages.
- `src/components/` — shared layout, navigation, and dashboard components.
- `src/store/useStore.js` — API-backed application state.
- `backend/src/Controllers/` and `backend/src/Models/` — API behavior and
  database access.
- `backend/routes/api.php` — endpoint and middleware configuration.
- `backend/database/` — schema, seed data, and migrations.
- `backend/tests/` — API and browser integration tests.

## 3. Application modules

### Dashboard

- **Students** see their name, available-PC and own-reservation summary cards,
  available computers, and a countdown list of up to five PCs with the nearest
  upcoming reservation availability. Reservation-owner details are not exposed
  in that availability feed. The recent-usage panel is not shown.
- **Staff** see a 2-by-2 summary-card grid for upcoming lab availability,
  available labs, available PCs, and their computer-reservation count.
- **Administrators** see computer and operational metrics, recent usage logs,
  and maintenance/usage summary cards.
- Dashboard availability summaries refresh while the dashboard is open.

The general upcoming-reservations panel has been removed from all dashboards.

### Computers

The computer page provides a searchable, sortable, paginated DataGrid with
computer details, status, and reservation actions. Administrators manage
computer records, including image uploads. Students and staff cannot add, edit,
or delete computers. Staff computer listings are restricted to available
machines.

### Computer reservations

Reservations include a computer, the reserving person's name and email, date,
start/end times, purpose, and status (`Pending`, `Confirmed`, or `Cancelled`).
The table supports viewing details and role-appropriate actions.

- Students can list and view only their own reservations, create reservations
  for themselves, and edit, cancel, or delete their own pending reservations.
- Staff can create and cancel their own reservations; they cannot approve or
  reject reservations.
- Administrators can review and change reservation status, but cannot create
  computer reservations.
- New reservations and non-cancellation edits must start in the future.
- The API prevents overlapping active reservations on the same computer.
  Cancelled reservations do not hold a time slot.

### Laboratories and lab reservations

Administrators manage laboratory details, operating state, and lock status.
Staff can view laboratories, including availability and lock status.

Lab reservations record a laboratory, date, time range, purpose, status, and
the reserving staff account. The table displays the **Reserved By** column.
Only staff may create lab reservations. Administrators can confirm or cancel
them; staff can cancel their own. Students are allowed by the application route
and read API to request their own lab-reservation records, although the sidebar
does not currently show them a Lab Reservations link. Since creation is
staff-only, students do not have a normal workflow for creating such records.
Locked or non-operational laboratories cannot be reserved or confirmed.

### Maintenance

Maintenance records include computer, job type, technician, schedule,
completion, status, description, parts, and cost. The management page is
administrator-only in the frontend. The API validates required fields,
completion dates, and computer references.

### Usage logs

Usage records store computer, user, date, start/end time, purpose, and a
database-generated duration. The frontend route is available to administrators
and students; staff can create/update/delete logs through the API. Student
usage-log reads are filtered to records matching the student's account name.

### Software

Software installations are managed through an administrator-only frontend
page. The API supports listing for administrators and installation changes by
staff or administrators.

### Malfunction reports

Students and administrators can access the malfunction-report page. The API
accepts authenticated reports and allows staff or administrators to update or
delete them.

### Users and analytics

User administration is administrator-only. Analytics are available to
administrators and students and present usage, computer status, peak hours,
maintenance, and reservation trends.

### Password recovery

Users can request a password reset email from the sign-in page and set a new
password with the emailed link. Reset tokens are stored as hashes, expire after
one hour, are single-use, and requests receive a generic response that does not
reveal whether an account exists. Sending requires authenticated Gmail SMTP
credentials for PHPMailer and the additive `password_reset_migration.sql` on
existing databases.

## 4. Role summary

| Capability | Student | Staff | Administrator |
|---|---|---|---|
| View computers | Yes | Available computers | Yes |
| Manage computer records | No | No | Yes |
| Create computer reservation | Own account | Own account | No |
| Manage computer reservation | Own pending reservation | Cancel own | Review/change statuses |
| Create lab reservation | No | Yes | No |
| Manage lab reservation | Limited to own records | Cancel own | Confirm/cancel |
| Manage laboratory records | No | View | Yes |
| Manage users | No | No | Yes |
| View analytics | Yes | No | Yes |

Permissions are enforced by the API in addition to the frontend route and
navigation controls.

## 5. Data model

The database contains these principal tables:

- `users`
- `password_resets`
- `laboratories`
- `computers`
- `software`
- `computer_software`
- `computer_active_sessions`
- `reservations`
- `lab_reservations`
- `maintenance_jobs`
- `usage_logs`

Computer software uses a catalogue and junction table. Reservations and
maintenance/usage records reference computers. Database constraints and
foreign keys maintain relationships; usage duration is generated from the
stored time range.

## 6. Validation and security

- Password-authenticated sessions use an HttpOnly cookie; state-changing API
  requests require a CSRF token.
- Password reset uses cryptographically random, hashed, expiring tokens with
  per-account request throttling and generic account-enumeration-safe responses.
- API middleware and controller checks enforce roles and record ownership.
- User input is validated in the frontend for usability and again in PHP.
- Computer and lab reservation start times must be in the future.
- Reservation overlaps are checked server-side; lab reservations also check
  laboratory operating and lock status.
- Database reads and writes use PDO prepared statements.
- Computer images are validated by type and size and served through the API.

## 7. Running and validating the system

Development instructions and demo accounts are in `README.md`. Run the PHP API
on port `8000` and the Vite frontend on port `5173`.

Relevant checks:

```bash
npm run build
bash backend/tests/api_test.sh
node backend/tests/ui_e2e.mjs
```

API assertions and browser checks are maintained under `backend/tests/`.
