# Deployment and Run Instructions

## 1. Requirements

| Component | Minimum |
|-----------|---------|
| PHP | 8.1 (tested on 8.4) with `pdo_mysql`, `fileinfo`, `mbstring`, `json` |
| Composer | 2.x, to install PHPMailer |
| MySQL | 8.0 or MariaDB 10.5+ (tested on MariaDB 11.8) |
| Node.js | 18+ (only to build/serve the SPA) |
| Web server | Apache 2.4 + `mod_rewrite` (+ `mod_headers`), or PHP's built-in server for development |

## 2. Database setup

```bash
# 1. Create the schema and demo data
mysql -u root -p < backend/database/schema.sql
mysql -u root -p < backend/database/seed.sql
```

This creates the `lab_management` database, 10 tables, indexes, constraints and
the demo rows (3 users, 5 computers, 13 software titles, 3 reservations,
7 maintenance jobs, 7 usage logs).

For an existing database, apply the additive migrations as a database
administrator before starting the updated API:

```bash
mariadb -u root -p < backend/database/lab_reservations_migration.sql
mariadb -u root -p < backend/database/staff_data_ownership_migration.sql
mariadb -u root -p < backend/database/lab_lock_migration.sql
mariadb -u root -p < backend/database/password_reset_migration.sql
```

The application database user does not have permission to alter the schema.

Create a least-privilege application user (matches the config defaults):

```sql
CREATE USER 'lab_user'@'localhost' IDENTIFIED BY 'lab_pass_2026';
GRANT SELECT, INSERT, UPDATE, DELETE ON lab_management.* TO 'lab_user'@'localhost';
FLUSH PRIVILEGES;
```

Change the password before any real deployment.

## 3. Configuration

The backend reads environment variables (defaults in `backend/config/config.php`):

| Variable | Default | Purpose |
|----------|---------|---------|
| `DB_HOST` | `127.0.0.1` | MySQL host |
| `DB_PORT` | `3306` | MySQL port |
| `DB_NAME` | `lab_management` | Database |
| `DB_USER` | `lab_user` | Database user |
| `DB_PASS` | `lab_pass_2026` | Database password |
| `APP_ENV` | `production` | Environment name |
| `APP_DEBUG` | `false` | Include exception text in 500 responses (development only) |
| `SESSION_SECURE` | `false` | Set `true` behind HTTPS |
| `CLINIC_APP_URL` | `http://localhost:5713` | Frontend origin used in password reset links |
| `CLINIC_MAIL_FROM` | `ishdeveloper001@gmail.com` | Sender address |
| `CLINIC_MAIL_HOST` | `smtp.gmail.com` | SMTP server |
| `CLINIC_MAIL_PORT` | `587` | SMTP server port |
| `CLINIC_MAIL_USERNAME` | `ishdeveloper001@gmail.com` | SMTP account |
| `CLINIC_MAIL_PASSWORD` | *(unset)* | SMTP app password; required to send reset links |
| `CLINIC_MAIL_ENCRYPTION` | `tls` | SMTP encryption (`tls` or `ssl`) |
| `CLINIC_MAIL_FROM_NAME` | `RP Karongi Lab` | Sender name shown in reset emails |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Only used when the SPA is on another origin |
| `UPLOAD_DIR` | `backend/storage/uploads/computers` | Where images are stored |
| `UPLOAD_URL_PREFIX` | `/uploads/computers` | Public URL prefix for images (change for sub-directory installs) |

The SPA reads at build time:

| Variable | Default | Purpose |
|----------|---------|---------|
| `VITE_API_BASE_URL` | `/api` | API base URL. Keep `/api` when a reverse proxy serves both from one origin |

Install backend dependencies with `composer install --working-dir=backend --no-dev`.
Password reset uses authenticated Gmail SMTP through PHPMailer.
Set `CLINIC_MAIL_PASSWORD` to a Gmail app password in the API server's
environment; do not put it in source control or use an account's regular
password. Also set `CLINIC_APP_URL` to the public frontend URL and apply
`password_reset_migration.sql` to existing databases. Reset tokens are
single-use, expire after one hour, and are stored only as SHA-256 hashes.

## 4. Development

```bash
# 1. Dependencies
npm install
composer install --working-dir=backend --no-dev

# Set these in the API process environment; use a Gmail app password.
export CLINIC_MAIL_PASSWORD="your-gmail-app-password"
export CLINIC_APP_URL="http://localhost:5713"

# 2. Terminal A – API (port 8000)
DB_HOST=127.0.0.1 DB_PORT=3306 DB_NAME=lab_management \
DB_USER=lab_user DB_PASS=lab_pass_2026 APP_DEBUG=true \
php -S 127.0.0.1:8000 -t backend/public backend/public/router.php

# 3. Terminal B – SPA (port 5173, proxies /api and /uploads to :8000)
npm run dev
```

Open <http://localhost:5173>. Demo accounts:

| Role | E-mail | Password |
|------|--------|----------|
| Admin | admin@rpk.ac.rw | admin123 |
| Staff | staff@rpk.ac.rw | staff123 |
| Student | student@rpk.ac.rw | student123 |

Uploads need a writable directory:

```bash
mkdir -p backend/storage/uploads/computers backend/storage/logs
chmod -R u+rwX backend/storage
```

## 5. Production on Apache / XAMPP

### Option A — recommended: one origin, SPA reverse-proxied

1. Build the SPA:
   ```bash
   npm run build
   ```
2. Serve `dist/` (Apache, Nginx or any static host).
3. Run the API behind the same host, e.g. Apache `VirtualHost`:

   ```apache
   <VirtualHost *:80>
       ServerName lab.rpk.ac.rw
       DocumentRoot "/var/www/lab/backend/public"

       <Directory "/var/www/lab/backend/public">
           AllowOverride All
           Require all granted
       </Directory>

       # PHP API + uploads stay under /api and /uploads; everything else is
       # the built SPA.
       Alias "/app" "/var/www/lab/dist"
       <Directory "/var/www/lab/dist">
           Require all granted
           FallbackResource /app/index.html
       </Directory>
   </VirtualHost>
   ```

   Point the SPA at `VITE_API_BASE_URL=/api` and serve it under `/app`, or set
   `VITE_API_BASE_URL=http://lab.rpk.ac.rw/api` when the API shares the host.
   `public/.htaccess` already contains the rewrite to `index.php`, the security
   headers and `Options -Indexes`.
4. Make sure Apache can read the app and write uploads/logs:
   ```bash
   sudo chown -R www-data:www-data backend/storage
   sudo chmod -R 750 backend
   ```

### Option B — SPA on a different origin

- Build with `VITE_API_BASE_URL=https://api.example.org/api` (the upload URLs
  become `https://api.example.org/uploads/computers/...` — adjust
  `UPLOAD_URL_PREFIX` to an absolute URL if the API is on a different host).
- On the API, set:
  ```
  CORS_ALLOWED_ORIGINS=https://lab.example.org
  SESSION_SECURE=true
  ```
- Cookies are `SameSite=Lax`. Keep both origins on the **same site** (same
  registrable domain, e.g. `lab.example.org` + `api.example.org`) or terminate
  TLS at the same host so the session cookie is sent. If that is impossible,
  put the SPA behind the same origin with a reverse proxy instead.

### Option C — XAMPP sub-directory

- Copy `backend/public` to `htdocs/lab-api` and build the SPA to `htdocs/lab`
  with `VITE_API_BASE_URL=/lab-api/api`.
- Set `UPLOAD_URL_PREFIX=/lab-api/uploads/computers`.
- No CORS is needed because both are on the same origin.

## 6. Security checklist before going live

- [ ] Change the demo passwords and the database password.
- [ ] `APP_DEBUG=false`; `display_errors` is already off in `bootstrap.php`.
- [ ] `SESSION_SECURE=true` and HTTPS only.
- [ ] Database user has only `SELECT, INSERT, UPDATE, DELETE` on `lab_management`.
- [ ] `backend/storage` is not under the document root (uploads are streamed by PHP).
- [ ] Directory listing is disabled (`Options -Indexes` in `public/.htaccess`).
- [ ] `backend/storage/logs` permissions limit reading of PHP error logs.
- [ ] Back up the database regularly, e.g.
      `mysqldump --single-transaction lab_management > backup.sql`.
- [ ] The five empty `src/pages/*` files from the previous module can be deleted
      from the repository if they are not going to be used (they are not imported).

## 7. Troubleshooting

| Symptom | Cause / fix |
|---------|-------------|
| `Database connection failed` in the API log | Check `DB_*` values; the API deliberately hides details from clients. |
| Login works but every request is 401 | Cookies not sent: use the Vite proxy (`npm run dev`) or configure CORS + `SameSite` as in Option B. |
| 419 on every save | The SPA did not fetch a CSRF token; reload the page (the API client fetches it automatically and retries once). |
| 429 after signing in and out repeatedly | Five failed attempts in five minutes per session; wait or start a new browser session. |
| Images return 404 | `UPLOAD_DIR` is wrong or not writable, or the record was deleted (the file is removed with the computer). |
| Images upload but do not display | `UPLOAD_URL_PREFIX` does not match the URL the SPA is proxying. |
| 403 for staff/admin actions | Check the seeded `role` value; only `staff` and `admin` may write. |
