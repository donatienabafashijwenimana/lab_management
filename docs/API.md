# REST API Reference

Base URL: `/api` on the PHP host (development: `http://127.0.0.1:8000/api`,
proxied by Vite from `http://localhost:5173/api`).

All requests/responses are JSON (except image uploads and image downloads).

## Conventions

### Response envelope

Success:

```json
{ "success": true, "data": { }, "message": "Optional message." }
```

Failure:

```json
{
  "success": false,
  "message": "Human readable explanation.",
  "errors": { "fieldName": "Field level message." }
}
```

`errors` is present for validation failures (422) and some business-rule
failures so the React dialogs can show messages under the right fields.

### Status codes

| Code | Meaning |
|------|---------|
| 200 | OK |
| 201 | Created |
| 400 | Bad request (malformed JSON) |
| 401 | Not signed in / bad credentials |
| 403 | Signed in but not allowed (role or ownership) |
| 404 | Unknown record or endpoint |
| 405 | Method not allowed for that endpoint (`Allow` header set) |
| 409 | Reservation time conflict |
| 419 | Missing/stale CSRF token |
| 422 | Validation failed (see `errors`) |
| 429 | Too many failed sign-ins (`Retry-After` header) |
| 500 | Unexpected server error (details hidden unless `APP_DEBUG`) |

### Authentication and CSRF

- Session cookie `LABSESSID` (`HttpOnly`, `SameSite=Lax`, `Secure` when
  `SESSION_SECURE=true`).
- Every `POST`, `PUT`, `PATCH`, `DELETE` must send
  `X-CSRF-Token: <token>`.
- Fetch a token with `GET /api/auth/csrf` (also created for guests), or read it
  from the login/me response.
- On `419` the SPA fetches a new token and retries once.
- Five failed sign-ins in five minutes for one session return `429`.

### Pagination and filtering

All list endpoints accept:

| Param | Default | Meaning |
|-------|---------|---------|
| `page` | *(none)* | Page number; without it every row is returned |
| `per_page` | *(none)* | 1–500; activates pagination together with `page` |
| `search` | – | Free-text search (LIKE, parameterised; `%`/`_` escaped) |
| `sort` | `id` | Whitelisted column; unknown values fall back to `id` |
| `dir` | `asc` | `asc` or `desc` |

List response data:

```json
{
  "items": [ ],
  "meta": { "total": 5, "page": 1, "per_page": 2, "count": 2 }
}
```

`page` and `per_page` are `null` when pagination is not requested.

## Authentication

### GET /api/auth/csrf

Returns a synchroniser token for a guest or signed-in session.

```json
{ "success": true, "data": { "csrf_token": "9f2c…" } }
```

### POST /api/auth/login

Body: `{ "email": "admin@rpk.ac.rw", "password": "admin123" }` (requires CSRF).

| Status | When |
|--------|------|
| 200 | session started; `data.user`, `data.csrf_token` (rotated) |
| 401 | wrong e-mail or password |
| 403 | account deactivated |
| 422 | missing/invalid e-mail or missing password |
| 429 | five failures in five minutes |

```json
{
  "success": true,
  "data": {
    "user": { "id": 1, "name": "Manager", "email": "admin@rpk.ac.rw", "role": "admin" },
    "csrf_token": "0a7e…"
  },
  "message": "Signed in successfully."
}
```

### POST /api/auth/logout

Destroys the session (requires CSRF). `200` even if the session already expired.

### GET /api/auth/me

`200` with `data.user` and `data.csrf_token`, or `401`. Used on every app boot to
restore the session.

## Computers

### GET /api/computers

Any signed-in user. Optional filters: `search`, `status`, `type`, `condition`,
`sort`, `dir`, `page`, `per_page`.

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": 1,
        "inventoryId": "INV-2024-001",
        "name": "PC Alpha 01",
        "type": "Desktop",
        "os": "Windows 11",
        "condition": "Good",
        "status": "Available",
        "location": "Lab A - Row 1",
        "processor": "Intel Core i7-12700",
        "ram": "16 GB",
        "storage": "512 GB SSD",
        "display": "24\" FHD",
        "software": ["MS Office 2021", "Node.js", "Python 3.11", "VS Code"],
        "image": null,
        "maintenanceHistory": [
          { "date": "2024-03-20", "type": "Repair", "notes": "RAM slot repaired" },
          { "date": "2024-01-15", "type": "Routine", "notes": "Dust cleaning, thermal paste replaced" }
        ],
        "currentUser": null,
        "purchaseDate": "2023-09-01"
      }
    ],
    "meta": { "total": 5, "page": null, "per_page": null, "count": 5 }
  }
}
```

`maintenanceHistory` contains that computer's **completed** jobs (newest first);
staff responses omit this field.
`currentUser` is the active session or `null`. `software` is sorted alphabetically.

### GET /api/computers/{id}

`200` with the same object, `404` if it does not exist.

### POST /api/computers — staff, admin

`application/json` or `multipart/form-data` (for an image).

| Field | Required | Rules |
|-------|----------|-------|
| `inventoryId` | yes | uppercased, `^[A-Z0-9-]+$`, max 40, **unique** |
| `name` | yes | max 120 |
| `type` | no | Desktop / Laptop / Server / Workstation (default Desktop) |
| `os` | no | max 60 (default Windows 11) |
| `condition` | no | Excellent / Good / Fair / Poor (default Good) |
| `status` | no | Available / In Use / Under Maintenance (default Available) |
| `location` | yes | max 120 |
| `processor` | yes | max 120 |
| `ram` | yes | max 40 |
| `storage` | yes | max 60 |
| `display` | no | max 60 |
| `purchaseDate` | no | `YYYY-MM-DD` |
| `software` | no | array of titles (max 40 × 80 chars); a comma-separated string is accepted |
| `image` | no | JPEG/PNG/WEBP/GIF, ≤ 5 MB |

```json
201
{ "success": true, "data": { ...computer }, "message": "Computer added successfully." }
```

Errors: `422` with `errors.inventoryId` (`This inventory ID is already registered.`,
`Use uppercase letters, numbers, hyphens only.`, …), `errors.image`
(`Invalid file type…`, `Image must be under 5 MB.`, `The file is not a readable image.`).

### PUT /api/computers/{id} — staff, admin

Same fields; `inventoryId` may equal the current one. Omit `image` to keep the
existing image; a new file replaces it and the old file is deleted.

For a multipart update send `POST` with the same body plus `_method=PUT`
(PHP only parses multipart bodies on POST).

### DELETE /api/computers/{id} — staff, admin

Deletes the computer, its cascade rows, its image file, and prunes catalogue
titles no computer uses. `200` on success, `404` if missing.

### GET /uploads/computers/{file}

Serves a stored image with the correct content type. Random 32-hex file names.
Uploads live outside the document root and are never executed.

## Reservations

### GET /api/reservations

Any signed-in user. Filters: `status`, `computerId`, `date`, `studentEmail`,
`from`, `to`, `search`, `sort`, `dir`, `page`, `per_page`.

```json
{
  "id": 1,
  "computerId": 1,
  "computerName": "PC Alpha 01",
  "studentName": "Marie Claire Uwimana",
  "studentEmail": "marie@student.rpk.ac.rw",
  "date": "2026-04-11",
  "startTime": "08:00",
  "endTime": "10:00",
  "purpose": "Programming Assignment",
  "status": "Confirmed"
}
```

### POST /api/reservations — staff or student

Body: `computerId`, `studentName`, `studentEmail`, `date`, `startTime`,
`endTime`, `purpose`, optional `status`.

Rules enforced by the server:

| Rule | Result |
|------|--------|
| required fields / e-mail format / valid date and times | 422 with `errors` |
| `endTime > startTime` | 422 |
| computer exists | 422 `computerId` |
| computer status is not "Available" | 422 `computerId` |
| no overlapping booking for that computer/date (`start < otherEnd AND end > otherStart`) | **409** |
| student session | name, e-mail forced from the session; `status` forced to `Pending`; cannot book for somebody else |
| staff or student session | allowed to create; admins may approve/manage but cannot create bookings |

`201` returns the stored reservation. `409` message:
`Time conflict! This computer is already booked on {date} for an overlapping slot.`
(Adjacent slots such as 09:00–10:00 and 10:00–11:00 are allowed.)

### PUT /api/reservations/{id} — signed-in users

- Student: only own reservation **and** status `Pending`; identity and status
  cannot be changed (403 otherwise).
- Staff: may cancel only their own reservation.
- Admin: may update any reservation, including its status.
- Conflict check runs again (excluding the edited row) with the same 409 response.

### Lab reservations

- `POST /api/lab-reservations` — **staff only**; admins can view, confirm, or cancel
  lab reservations, but cannot create them.
- `GET /api/lab-reservations` — staff see their own reservations; admins see all.
- `PUT /api/laboratories/{id}/lock` — **admin only**, body `{ "locked": true }`
  or `{ "locked": false }`. Locked labs are unavailable for new reservations and
  pending reservations cannot be confirmed until the lab is unlocked.

### DELETE /api/reservations/{id}

- Student: only own and pending (403 otherwise).
- Staff: deletion is forbidden; cancel their own reservation instead.
- Admin: may delete any reservation.

## Maintenance (`/api/maintenance`)

- `GET /api/maintenance` — **admin or student**. Staff are denied. Filters:
  `status`, `type`, `computerId`, `from`, `to`, `search`,
  `sort`, `dir`, `page`, `per_page`.
- `GET /api/maintenance/{id}` — **admin or student**.
- `POST /api/maintenance`, `PUT /api/maintenance/{id}`,
  `DELETE /api/maintenance/{id}` — **staff or admin only**.

Object:

```json
{
  "id": 1,
  "computerId": 3,
  "computerName": "PC Beta 01",
  "type": "Repair",
  "technician": "SAFARI Cyprien",
  "scheduledDate": "2026-04-10",
  "completedDate": "",
  "status": "In Progress",
  "description": "GPU fan replacement",
  "parts": "GPU Fan 80mm",
  "cost": 15000
}
```

| Field | Required | Rules |
|-------|----------|-------|
| `computerId` | yes | positive integer, must exist |
| `type` | no | Routine / Repair / Upgrade / Inspection (default Routine) |
| `technician` | yes | max 120 |
| `scheduledDate` | yes | `YYYY-MM-DD` |
| `completedDate` | no | `YYYY-MM-DD`; **required when status is Completed**; cannot be before `scheduledDate` |
| `status` | no | Scheduled / In Progress / Completed / Cancelled |
| `description` | yes | text |
| `parts` | no | max 255 |
| `cost` | no | number ≥ 0 (default 0, returned as a JSON number) |
| `completedDate` empty response | – | returned as `""` so the date input stays controlled |

## Usage logs (`/api/usage-logs`)

- `GET /api/usage-logs` and `/api/usage-logs/{id}` — **admin or student**;
  staff are denied.
- `POST /api/usage-logs`, `PUT /api/usage-logs/{id}`,
  `DELETE /api/usage-logs/{id}` — **staff or admin only**.

Object:

```json
{
  "id": 1,
  "computerId": 2,
  "computerName": "PC Alpha 02",
  "user": "Jean Baptiste",
  "date": "2026-04-10",
  "startTime": "09:00",
  "endTime": "11:00",
  "duration": 120,
  "purpose": "Lab exercise"
}
```

`duration` is **not accepted** from clients: MySQL derives it with a generated
column. `duration` ≤ 0 is impossible because `endTime > startTime` is validated.

## Malfunction reports and analytics

- `GET /api/incidents` and `GET /api/analytics` — **admin or student**;
  staff are denied.
- Existing report creation and staff-owned update/delete routes remain available
  according to their write permissions.

## Permission matrix

| Operation | Student | Staff | Admin |
|-----------|---------|-------|-------|
| Read computers | Available only | Available only | All |
| Read labs and availability status | ✅ | All statuses | ✅ |
| Read reservations | Own | Own | All |
| View maintenance jobs | Dashboard only | ❌ | All |
| View usage logs | ✅ | ❌ | ✅ |
| View malfunction reports | ✅ | ❌ | ✅ |
| View analytics | ✅ | ❌ | ✅ |
| Create/update/delete computer | ❌ | ❌ | ✅ |
| Create computer reservation | ✅ (self only) | ✅ | ❌ |
| Book for another student | ❌ | ✅ | ❌ |
| Cancel computer reservation | Own pending only | Own only | Any |
| Confirm/reject reservations | ❌ | ❌ | ✅ |
| Create lab reservation | ❌ | ✅ | ❌ |
| Cancel lab reservation | ❌ | Own only | Any |
| Confirm lab reservations | ❌ | ❌ | ✅ |
| Manage maintenance jobs | ❌ | Own jobs | All |
| Manage usage logs | ❌ | Own logs | All |

Staff do not receive the maintenance or usage-log collections during application
bootstrap, and the dashboard hides those summaries for them.

## Examples

```bash
# Token + sign-in
csrf=$(curl -s -c jar -b jar localhost:8000/api/auth/csrf | jq -r .data.csrf_token)
curl -s -c jar -b jar -H "X-CSRF-Token: $csrf" -H 'Content-Type: application/json' \
  -d '{"email":"staff@rpk.ac.rw","password":"staff123"}' localhost:8000/api/auth/login

# List with search and pagination
curl -s -b jar 'localhost:8000/api/computers?search=alpha&per_page=2&page=1'

# Conflict (409)
curl -s -b jar -H "X-CSRF-Token: $csrf" -H 'Content-Type: application/json' \
  -d '{"computerId":1,"studentName":"X","studentEmail":"x@y.com","date":"2026-04-11","startTime":"09:00","endTime":"11:00","purpose":"Overlap"}' \
  localhost:8000/api/reservations
```
