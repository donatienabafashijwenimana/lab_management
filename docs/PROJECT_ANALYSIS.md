# Project Analysis — RP Karongi Computer Laboratory Management System

This document records what the existing React frontend actually does, so the
database and PHP API were designed from observed behaviour rather than assumptions.

## 1. Source inventory (before the change)

| Area | Files | Notes |
|------|-------|-------|
| Routing / theme | `src/App.jsx`, `src/main.jsx`, `src/utils/theme.js` | BrowserRouter, MUI `ThemeProvider`, dark/light theme |
| Layout | `src/components/layout/AppShell.jsx`, `Sidebar.jsx`, `Topbar.jsx` | Collapsible sidebar, role-filtered navigation, theme switches, user chip |
| Shared components | `src/components/StatCard.jsx` | KPI card used by the dashboard |
| Pages | `DashboardPage`, `ComputersPage`, `ReservationsPage`, `MaintenancePage`, `UsageLogsPage`, `AnalyticsPage`, `LoginPage` | 6 working modules + sign-in |
| State | `src/store/useStore.js` | Zustand + `persist` to `localStorage`, seeded arrays |
| Mock data | `src/data/seedData.js` | 5 computers, 3 reservations, 3 maintenance jobs, 7 usage logs |
| Styles | `src/styles/global.scss` | Layout, chips, upload area, login card |
| Dead files | `VotersPage.jsx`, `VotingPage.jsx`, `CandidatesPage.jsx`, `ResultsDashboardPage.jsx`, `AuditLogsPage.jsx` | **0 bytes, never imported or routed** — leftovers from another module, left untouched |

`README.md` described 7 pages, but the build only routed 6 modules plus login.
The five empty pages were not part of the system, so they were excluded from the
data model rather than inventing tables for them.

## 2. Modules and operations observed

### Computers
- MUI DataGrid with sorting, quick filtering, pagination (10/25/50).
- "Add New Computer" dialog: inventory ID, name, type, OS, condition, status,
  location, processor, RAM, storage, display, purchase date, comma-separated
  software, image upload with preview.
- View dialog: specs, installed software chips, current session, maintenance
  history.
- Edit and delete with confirmation dialog.
- Students: see **only Available** computers and get a **Reserve** button instead
  of view/edit/delete. Staff/admin: full table and buttons.
- Client validation: required fields, inventory ID `[A-Z0-9-]+`, email, option
  lists, image type (JPEG/PNG/WEBP/GIF) and 5 MB limit.

### Reservations
- DataGrid with ID, computer, student, email, date, time slot, purpose, status.
- Add dialog: computer (excludes "Under Maintenance"), student name/email,
  date, start/end, purpose, status (status control disabled for students).
- Overlap check: same computer + same date + `start < otherEnd && end > otherStart`.
- Students can edit/delete **only their own Pending** reservations (row click
  opens edit; delete button appears only in that case). Staff/admin manage all.
- Statuses: Pending, Confirmed, Cancelled.

### Maintenance
- DataGrid with computer, type (Routine/Repair/Upgrade/Inspection), technician,
  scheduled/completed dates, status, cost in RWF.
- Staff/admin only (sidebar hides it for students and the page has no write UI
  for them).
- Validation: computer, technician, scheduled date, description required; cost
  numeric.

### Usage logs
- DataGrid with computer, user, date, time slot, duration in minutes, purpose.
- "Add New Log" dialog; duration computed from start/end (`end - start` minutes).
- Delete with confirmation. Available in the sidebar to staff/admin; students can
  still reach the route and the dashboard uses the data.
- Validation: computer, user, date, start/end (end after start), purpose.

### Dashboard
- Derived metrics: available / in use / under maintenance counts, today's
  reservation count, pending maintenance jobs, total usage sessions.
- Computer status list, five most recent usage logs, first four reservations.

### Analytics
- Six charts derived entirely from the loaded collections: daily sessions/minutes
  (7 days), computer status donut, peak hours (7 AM–7 PM), sessions per
  computer, maintenance by type, reservation trend.

### Login
- Role toggle with demo accounts (student and admin were the only two in code;
  the README also documents a staff account).
- Email format validation, password visibility toggle, theme toggle.

## 3. Roles actually used by the code

| Role | Evidence | Capabilities |
|------|----------|--------------|
| `admin` | login account, `canEdit` checks, sidebar roles | everything |
| `staff` | README account, `canEdit`, sidebar roles, `canManage` | manage computers, maintenance, usage logs; book for anybody |
| `student` | login account, sidebar filtering, reserve-only UI, delete guard | read computers/analytics/usage logs, book own pending slots, see dashboard |

`staff` existed in the code's permission logic but had no login button — the PHP
seed and login screen now expose it so the role is usable.

## 4. Data model observed in the mock data

- **Computer**: inventory ID, name, type, OS, condition, status, location,
  processor, RAM, storage, display, software list, image, purchase date, optional
  current session (`name`, `sessionStart`), maintenance history
  (`date`, `type`, `notes`).
- **Reservation**: computer reference **and duplicated `computerName`**, student
  name/email, date, start/end, purpose, status.
- **Maintenance job**: computer reference + `computerName`, type, technician,
  scheduled/completed date, status, description, parts, cost.
- **Usage log**: computer reference + `computerName`, user, date, start/end,
  duration, purpose.
- **User**: name, email, password, role.

## 5. Frontend operations that required a backend

| Frontend operation | Data touched |
|--------------------|--------------|
| Sign in / sign out / session restore | users |
| Load all tables | computers, reservations, maintenance_jobs, usage_logs |
| Add/update/delete computer (+ image) | computers, computer_software, software, filesystem |
| Book / edit / cancel reservation | reservations |
| Add/update/delete maintenance job | maintenance_jobs |
| Add/delete usage log | usage_logs |
| Dashboard + analytics (derived) | reads all of the above |

## 6. Information flow between modules

```
login ──> session cookie ──> every request ──> role check
computers ──> reservations (computer must exist and not be under maintenance)
computers ──> maintenance_jobs (history shown inside the computer dialog)
computers ──> computer_active_sessions (current session shown in the dialog)
computers ──> usage_logs (duration and usage charts)
reservations ──> dashboard "today" and "upcoming"
maintenance_jobs ──> dashboard "pending jobs" and analytics "by type"
usage_logs ──> dashboard "recent sessions" and analytics charts
deleting a computer ──> removes its reservations, jobs, logs, sessions and image
```

## 7. Design decisions taken during the migration

1. **Zustand stays, but as a cache.** Pages keep the same selectors and action
   names; the store now loads from and writes to the API.
2. **Server is authoritative.** Duplicate inventory IDs, reservation conflicts,
   role rules and maintenance-completion rules are enforced in PHP even though
   the dialogs also validate.
3. **`computerName` is no longer stored** — it is joined from `computers`, which
   removes the duplicate attribute the mock data carried.
4. **Software is normalised** into a catalogue plus junction table instead of an
   array repeated on every computer.
5. **Maintenance history is not a second table** — completed maintenance jobs
   already contain that history.
6. **Duration is a generated column** so it cannot drift from the time range.
7. **Dashboard/analytics remain client-side derivations** of the same API lists;
   adding separate analytics endpoints would have meant untested, duplicated logic
   and changed numbers.
8. **Route protection follows the documented permissions**: students may read
   usage logs (README explicitly grants this) so `/logs` stays reachable and
   read-only, while `/maintenance` is the staff management module and redirects
   students. The sidebar still hides both links, exactly as before, and the
   dashboard still shows pending maintenance counts for students.
9. **Cancelled reservations do not block a slot** (they no longer hold time).
10. **The five empty page files were left untouched** — they are not part of the
    app, and creating tables for them would have invented modules.

## 8. What was deliberately preserved

- All page layouts, MUI components, DataGrid columns, dialogs, chips, charts,
  fonts, colours, theme toggles, sidebar behaviour and navigation labels.
- The existing client-side validators (kept, with server errors layered on top).
- The student "Reserve" flow and student delete guard.
- Demo credentials for student and admin; staff credentials added because the
  role already existed in every permission check.
