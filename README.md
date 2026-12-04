# RP Karongi – Computer Lab Management System

TVET Certificate VI in IT · Module: ITLDF601 – Frontend Development  
Trainer: SAFARI Cyprien · April 10, 2026

A React + MUI frontend backed by a **PHP 8 REST API** and a **normalised MySQL
database**. The frontend design, pages, navigation and behaviour are unchanged;
the data now comes from MySQL instead of `localStorage`.

---

## 🚀 Quick Start (development)

```bash
# 1. Install frontend dependencies
npm install

# 2. Install PHP dependencies
composer install --working-dir=backend --no-dev

# 3. Create the database (schema + demo data)
mysql -u root -p < backend/database/schema.sql
mysql -u root -p < backend/database/seed.sql

# 4. Create the least-privilege database user (see docs/DEPLOYMENT.md)
mysql -u root -p -e "CREATE USER 'lab_user'@'localhost' IDENTIFIED BY 'lab_pass_2026'; \
GRANT SELECT, INSERT, UPDATE, DELETE ON lab_management.* TO 'lab_user'@'localhost';"

# 5. Terminal A – PHP API on :8000
php -S 127.0.0.1:8000 -t backend/public backend/public/router.php

# 6. Terminal B – React app on :5173 (proxies /api and /uploads to :8000)
npm run dev
```

Open <http://localhost:5173>. Production and Apache instructions are in
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

## 🔐 Demo Login Credentials

| Role    | Email                     | Password   |
|---------|---------------------------|------------|
| Staff   | staff@rpk.ac.rw           | staff123   |
| Student | student@rpk.ac.rw         | student123 |
| Admin   | admin@rpk.ac.rw           | admin123   |

Passwords are stored as bcrypt hashes in MySQL; sessions are server-side with an
`HttpOnly` cookie. Change these credentials before any real deployment.

---

## 📦 Tech Stack

| Technology | Purpose |
|-----------|---------|
| **React 18** | Component-based UI |
| **Vite** | Build tool & dev server (proxies the API) |
| **Zustand** | Client cache of the API data + theme preference |
| **MUI v5** | UI components & theming |
| **MUI DataGrid** | Tables with sort/filter/paginate |
| **MUI Dialog** | Modals for view/edit/delete |
| **Recharts** | Analytics charts |
| **React Router v6** | Client-side routing with role guards |
| **SCSS** | Custom global styles |
| **PHP 8** | REST API (PDO, sessions, CSRF, RBAC) |
| **PHPMailer** | Authenticated Gmail SMTP for password reset |
| **MySQL 8 / MariaDB 10.5+** | Normalised 3NF relational database |

---

## 🗂️ Project Structure

```
src/                          # React frontend (design unchanged)
├── api/client.js             # fetch wrapper: cookies, CSRF, error mapping
├── store/useStore.js         # Zustand cache + async API actions
├── utils/theme.js            # MUI dark/light theme builder
├── styles/global.scss        # Global SCSS styles
├── components/
│   ├── layout/
│   │   ├── AppShell.jsx     # Root layout with sidebar + outlet
│   │   ├── Sidebar.jsx      # Collapsible sidebar with theme toggle
│   │   └── Topbar.jsx       # Top bar with theme toggle & user info
│   └── StatCard.jsx         # Reusable KPI card
├── pages/
│   ├── LoginPage.jsx        # Auth page with role selector
│   ├── ForgotPasswordPage.jsx # Email-based password recovery request
│   ├── ResetPasswordPage.jsx # Set a password with a reset link
│   ├── DashboardPage.jsx    # Overview with stats + recent data
│   ├── ComputersPage.jsx    # Full CRUD, DataGrid, image upload
│   ├── ReservationsPage.jsx # Booking with conflict prevention
│   ├── MaintenancePage.jsx  # Maintenance job scheduling
│   ├── UsageLogsPage.jsx    # Session logging
│   └── AnalyticsPage.jsx    # 6 Recharts visualizations
├── App.jsx                  # Router + ThemeProvider + bootstrapping
└── main.jsx                 # Entry point

backend/                      # PHP API
├── config/config.php        # DB, session, CORS, upload configuration
├── database/
│   ├── schema.sql           # Normalised 3NF schema
│   └── seed.sql             # Demo data
├── src/
│   ├── Core/                # PDO, Router, Request, Response, Auth, CSRF, Validator
│   ├── Middleware/          # Auth + CSRF middleware
│   ├── Models/              # User, Computer, Reservation, MaintenanceJob, UsageLog
│   ├── Controllers/         # Auth, Computer, Reservation, Maintenance, UsageLog, Upload
│   └── Support/             # Input normalisers, secure image uploader
├── routes/api.php           # REST routes + middleware annotations
├── bootstrap.php            # Autoload, errors, CORS, sessions, routing
├── public/                  # Document root (index.php, .htaccess, router.php)
├── storage/uploads/         # Uploaded images (outside the web root)
└── tests/                   # API and browser integration suites

docs/                         # Project analysis, DB design, ER diagram, API, testing
```

---

## 🗄️ Database

The schema, normalisation rationale and ER diagram are documented in
[`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md) and
[`docs/ER_DIAGRAM.md`](docs/ER_DIAGRAM.md).

Tables include `users`, `password_resets`, `computers`, `software` (catalogue), `computer_software`
(junction), `computer_active_sessions`, `reservations`, `maintenance_jobs`,
`usage_logs`.

Key design points:

- 3NF: software is a catalogue + junction table; computer names are joined, not
  duplicated; maintenance history is derived from completed jobs; session duration
  is a generated column.
- Unique constraints on user e-mail, inventory ID and software title.
- Foreign keys with cascade for computer-owned rows and `SET NULL` for “created by”.
- Reservation overlaps are rejected transactionally (`409`), cancelled bookings do
  not hold a slot, and adjacent slots are allowed.
- Images are stored outside the web root with random names; only JPEG/PNG/WEBP/GIF
  up to 5 MB are accepted and they are served through PHP.

---

## ✅ Assessment Checklist Compliance

| Indicator | Status |
|-----------|--------|
| React component-based structure | ✅ |
| SCSS properly organized | ✅ |
| Dark/Light mode via MUI ThemeProvider | ✅ |
| Header theme toggle | ✅ |
| Sidebar theme toggle | ✅ |
| React Router implemented | ✅ |
| Pages load without crash | ✅ |
| DataGrid sorting | ✅ |
| DataGrid filtering | ✅ |
| DataGrid pagination | ✅ |
| View Dialog with full computer details | ✅ |
| Delete confirmation dialog | ✅ |
| "Add New" in all modules | ✅ |
| Image upload with preview | ✅ |
| Email validation | ✅ |
| Numeric validation (inventory ID, cost) | ✅ |
| Required field validation | ✅ |
| Image type validation | ✅ |
| Image size validation (max 5 MB) | ✅ |
| Recharts — 2+ charts (6 implemented) | ✅ |
| Reservation conflict logic | ✅ |
| Responsive UI | ✅ |
| Clean and modular code | ✅ |
| REST API with PDO + prepared statements | ✅ |
| Authentication + sessions + RBAC | ✅ |
| Database schema normalised to 3NF | ✅ |
| Data persists in MySQL | ✅ |
| Server-side validation mirrors the forms | ✅ |
| SQL injection / XSS / CSRF protection | ✅ |

---

## 🎭 Role Permissions

These rules are enforced in the PHP API, not only in the UI.

| Feature | Student | Staff | Admin |
|---------|---------|-------|-------|
| View computers | ✅ (available) | ✅ (available) | ✅ (all) |
| Add/Edit/Delete computer | ❌ | ❌ | ✅ |
| Computer reservations | ✅ (own; create/cancel own pending) | ✅ (own; create/cancel own) | ✅ (all; approve/reject, no creation) |
| Lab reservations | ❌ | ✅ (create/own; cancel own) | ✅ (all; confirm/cancel, lock/unlock labs) |
| View maintenance jobs | Dashboard only | ❌ | ✅ (all) |
| Manage maintenance jobs | ❌ | ✅ (own) | ✅ (all) |
| View usage logs | ✅ | ❌ | ✅ (all) |
| Manage usage logs | ❌ | ✅ (own) | ✅ (all) |
| View malfunction reports | ✅ | ❌ | ✅ (all) |
| Software installations | ✅ | ❌ | ✅ (all) |
| View analytics | ✅ | ❌ | ✅ (all) |

Staff can view only available computers and all laboratories, including their
availability status. They can reserve only operational, unlocked laboratories,
create computer reservations, see only their own reservations, and cancel their
own; only admins can approve or reject reservations or add, edit, and delete computers. Students see
only available computers and can create and cancel only their own pending computer
reservations. Only staff can create lab reservations.
Staff cannot view maintenance, usage logs, malfunction reports, or analytics;
their dashboard also hides maintenance and usage-log summaries. Direct URL access
to these pages and the corresponding read APIs is blocked for staff. Students
retain read access to usage logs and analytics.

---

## 📊 Analytics Charts

1. **Daily Usage (Area Chart)** — Sessions & minutes over the last 7 days
2. **Computer Status (Donut)** — Available / In Use / Maintenance breakdown
3. **Peak Hours (Bar Chart)** — Usage by hour of day (7 AM–7 PM)
4. **Sessions per Computer (Horizontal Bar)** — Which PCs get the most use
5. **Maintenance by Type (Pie)** — Routine vs Repair vs Upgrade
6. **Reservation Trend (Line Chart)** — Bookings over time

---

## 🧪 Testing

Live integration suites are in [`backend/tests/`](backend/tests) and reported in
[`docs/TESTING.md`](docs/TESTING.md):

```bash
bash backend/tests/api_test.sh     # 116 assertions
node backend/tests/ui_e2e.mjs      # 31 browser assertions
```

Both passed on PHP 8.4 + MariaDB 11.8 + headless Chrome, and `npm run build`
succeeds.

---

## 📚 Documentation

| Document | Contents |
|----------|----------|
| [`docs/PROJECT_ANALYSIS.md`](docs/PROJECT_ANALYSIS.md) | Analysis of the existing React app, modules, roles, decisions |
| [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md) | Schema, keys, 3NF normalisation, constraints |
| [`docs/ER_DIAGRAM.md`](docs/ER_DIAGRAM.md) | ER diagram (Mermaid + ASCII) |
| [`docs/API.md`](docs/API.md) | Complete REST API reference and permission matrix |
| [`docs/TESTING.md`](docs/TESTING.md) | Test plan, commands, results and limitations |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Database, PHP, Apache/XAMPP and SPA deployment, security checklist |
