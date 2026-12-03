# Testing and Verification Report

Two executable integration suites live in [`backend/tests/`](../backend/tests):

| Suite | File | What it covers |
|-------|------|----------------|
| REST API | `backend/tests/api_test.sh` | every endpoint, validation, roles, CSRF, conflicts, uploads, persistence |
| Browser E2E | `backend/tests/ui_e2e.mjs` | the real React UI → Vite proxy → PHP → MySQL, including role-based navigation |

## Environment used

- PHP 8.4.28 (PDO MySQL, fileinfo, mbstring)
- MariaDB 11.8.9 (MySQL compatible; schema uses only MySQL 8 / MariaDB 10.5 features)
- Chrome headless via `puppeteer-core`
- Vite 5.4.21 dev server, Node 24

## How to run

```bash
# 1. Reset the database to the seed state (the suites assert exact counts)
mysql -u root -p < backend/database/schema.sql
mysql -u root -p < backend/database/seed.sql

# 2. Terminal A – API
php -S 127.0.0.1:8000 -t backend/public backend/public/router.php

# 3. Terminal B – SPA
npm run dev

# 4. API suite
API_BASE_URL=http://127.0.0.1:8000 DB_PORT=3306 \
DB_USER=lab_user DB_PASS='lab_pass_2026' \
bash backend/tests/api_test.sh

# 5. Browser suite (needs a Chrome/Chromium binary)
npm install --no-save puppeteer-core
UI_BASE_URL=http://127.0.0.1:5173 DB_PORT=3306 \
DB_USER=lab_user DB_PASS='lab_pass_2026' \
node backend/tests/ui_e2e.mjs
```

## Results (actual runs)

| Check | Result |
|-------|--------|
| PHP syntax check (`php -l`, 30 files) | **0 errors** |
| Schema + seed import | **success** |
| DB row counts after seed | users 3 · computers 5 · software 13 · links 16 · reservations 3 · maintenance 7 · logs 7 |
| Generated duration column | verified (09:00–11:00 = 120, 08:00–09:30 = 90) |
| REST API suite | **PASS 116 / FAIL 0** |
| Browser E2E suite | **PASS 31 / FAIL 0** |
| Production frontend build (`npm run build`) | **success**, 2280 modules |

## What the API suite proves

### Authentication and session
- Guest access to computers, `/auth/me` and writes is rejected with 401.
- Login without a CSRF token is rejected with 419.
- Wrong password is 401; malformed e-mail is 422 with `errors.email`.
- Admin, staff and student logins succeed and return their role; the
  `HttpOnly` cookie restores the session on `/auth/me`.
- Five failed attempts in one session return 429.
- Logout clears the session (401 afterwards) and the old CSRF token is invalid (419).

### Computers
- Seeded list count, pagination (`per_page=2&page=2` → 2 items, page 2, total 5),
  free-text search, SQL-injection attempt (`' OR 1=1 --`) returns an empty,
  safe result, and 404/405 for missing records/wrong verbs.
- Create (JSON), unique inventory rejection, invalid format rejection, required
  field errors, update (including software replacement), delete.
- Multipart create with a real 1×1 PNG: 201, `/uploads/computers/…` URL, image
  served as `image/png` with identical bytes; a fake `.png` text file is
  rejected (422 `errors.image`); deleting the computer removes the file (404).
- XSS payload stored and returned as data (React escapes it on render).

### Reservations
- Student identity, e-mail and `Pending` status are forced server-side even when
  the payload claims another student and `Confirmed`.
- Overlapping slot → 409; adjacent slot → 201; end before start → 422.
- Under-maintenance computer → 422.
- Student cannot edit another student's booking (403), can edit their own pending
  one, and cannot edit it once an admin confirms it (403).
- Staff sees only their own bookings, cannot confirm or delete them, and can
  cancel their own booking; admins can confirm/reject bookings.
- Staff cannot create, update or delete computers; admin can manage all computers.

### Maintenance
- Student reads (needed by the dashboard) but cannot create (403).
- Staff create/update/delete; cost returned as a JSON number; empty
  `completedDate` returned as `""`; Completed without a date → 422;
  completed before scheduled → 422; unknown computer → 422.

### Usage logs
- Student reads but cannot write (403).
- Staff create → 201 with the duration computed by MySQL (90 for 08:00–09:30,
  75 after update to 07:00–08:15); staff delete.
- A client-supplied `duration: 999` is ignored.

### Header and role enforcement
- Student create/update/delete of computers → 403; read → 200.
- Missing and forged CSRF tokens → 419.

### Persistence
- Final DB counts after the suite: computers 5, reservations 3, maintenance 7,
  usage logs 7, software 13 — every created record was cleaned up and no
  orphaned rows were left.

## What the browser suite proves

### Admin
- Sign-in through the UI, full sidebar, dashboard “Available PCs” number equals
  the MySQL count (2 of 5) and the recent usage log comes from the database.
- Computers grid renders the 5 seeded rows, including maintenance history.
- Adding a computer through the dialog persists it in MySQL (including the two
  normalised software links) and the grid updates to 6 rows.
- Re-entering the same inventory ID shows the server error inside the dialog and
  inserts nothing.
- Deleting through the grid removes the row from MySQL and orphaned software is
  pruned; the grid returns to 5 rows.
- Sidebar logout returns to the login page.

### Student
- Sidebar hides Maintenance and Usage Logs.
- No “Add New Computer” button; only available computers (2) are listed with
  Reserve buttons.
- Direct URL `/maintenance` redirects to the dashboard; `/logs` stays reachable
  read-only per the README permission, with no “Add New Log” button.
- The reservation dialog prefills the signed-in student's name and e-mail.
- Booking through the UI is stored in MySQL as `Pending`, owned by the student,
  appears as a fourth row, and the dashboard shows it in “Upcoming Reservations”.

## Requirement coverage

| Requested verification | Covered by |
|------------------------|-----------|
| Test every API endpoint | API suite (all routes incl. 404/405) |
| Verify all CRUD operations | computers, reservations, maintenance, usage logs |
| Auth + permissions for each role | admin/staff/student matrix, 401/403/419/429, role-guarded routes |
| Data persists in MySQL | direct SQL assertions in both suites |
| Complete workflow between modules | browser suite (computers → dashboard, reservations → dashboard) |
| Frontend reflects database changes | create/delete in UI checked against MySQL |
| Integration errors fixed | see limitations and final results above |

## Limitations and honest notes

- These are live integration tests, not a unit-test framework; they need the API,
  MySQL and (for the UI suite) Chrome. They reset their own records but assert
  seeded counts, so run them on a freshly seeded database.
- Apache with `mod_rewrite` was configured but the automated runs used PHP's
  built-in server and the Vite dev proxy. The Apache configuration is provided
  in [`docs/DEPLOYMENT.md`](DEPLOYMENT.md) but was not exercised here.
- Concurrency was handled by transactional design; the suites test overlapping
  bookings sequentially, not with parallel load generators.
- Image validation checks MIME, decodability and size, not EXIF metadata.
- The seeded dates are fixed demo dates; the UI shows them regardless of the
  current date.
