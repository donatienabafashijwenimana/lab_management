#!/usr/bin/env bash
# Live API test suite for the lab management backend.
#
# Start the API first, then run:
#   API_BASE_URL=http://127.0.0.1:8000 DB_HOST=127.0.0.1 DB_PORT=3306 \
#   DB_USER=lab_user DB_PASS=lab_pass_2026 DB_NAME=lab_management \
#   bash backend/tests/api_test.sh
#
# The suite expects a freshly seeded database (schema.sql + seed.sql) because it
# asserts exact row counts and creates/removes its own records.
set -uo pipefail

BASE="${API_BASE_URL:-http://127.0.0.1:8000}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
DB_USER="${DB_USER:-lab_user}"
DB_PASS="${DB_PASS:-lab_pass_2026}"
DB_NAME="${DB_NAME:-lab_management}"
TMP="$(mktemp -d)"
RESET_TEST_USER_ID=""
cleanup() {
  if [ -n "$RESET_TEST_USER_ID" ]; then
    mysql --protocol=TCP -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" \
      -e "DELETE FROM users WHERE id=$RESET_TEST_USER_ID;" >/dev/null 2>&1
  fi
  rm -rf "$TMP"
}
trap cleanup EXIT
PASS=0
FAIL=0
CODE=""
BODY=""
ADMIN_CSRF=""
STAFF_CSRF=""
STUDENT_CSRF=""

say() { printf '\n=== %s ===\n' "$*"; }
ok() { PASS=$((PASS + 1)); printf '  ok   %s\n' "$*"; }
bad() { FAIL=$((FAIL + 1)); printf '  FAIL %s\n' "$*"; }
check() {
  if [ "$2" = "$3" ]; then ok "$1 => $3"; else bad "$1 => expected [$2] got [$3]"; fi
}
field() { jq -r "$1" <<<"$BODY" 2>/dev/null; }

req() { # METHOD PATH ROLE [JSON]
  local method="$1" path="$2" role="$3" data="${4:-}"
  local jar="$TMP/jar-$role.txt" token=""
  case "$role" in
    admin) token="$ADMIN_CSRF" ;;
    staff) token="$STAFF_CSRF" ;;
    student) token="$STUDENT_CSRF" ;;
  esac
  local args=(-s -b "$jar" -c "$jar" -X "$method" -w $'\n%{http_code}')
  [ -n "$token" ] && args+=(-H "X-CSRF-Token: $token")
  [ -n "$data" ] && args+=(-H 'Content-Type: application/json' --data "$data")
  local out
  out=$(curl "${args[@]}" "$BASE$path")
  CODE=$(printf '%s' "$out" | tail -n1)
  BODY=$(printf '%s' "$out" | sed '$d')
}

new_session() { # ROLE -> echoes csrf token, leaves jar on disk
  local role="$1"
  local jar="$TMP/jar-$role.txt"
  rm -f "$jar"
  curl -s -c "$jar" -b "$jar" "$BASE/api/auth/csrf" | jq -r '.data.csrf_token'
}

login() { # ROLE EMAIL PASSWORD
  local role="$1" email="$2" password="$3"
  local token
  token=$(new_session "$role")
  CODE=$(curl -s -b "$TMP/jar-$role.txt" -c "$TMP/jar-$role.txt" \
    -H 'Content-Type: application/json' -H "X-CSRF-Token: $token" \
    -d "{\"email\":\"$email\",\"password\":\"$password\"}" \
    -o "$TMP/login-$role.json" -w '%{http_code}' "$BASE/api/auth/login")
  BODY=$(cat "$TMP/login-$role.json")
  local rotated
  rotated=$(jq -r '.data.csrf_token // empty' <<<"$BODY")
  case "$role" in
    admin) ADMIN_CSRF="$rotated" ;;
    staff) STAFF_CSRF="$rotated" ;;
    student) STUDENT_CSRF="$rotated" ;;
  esac
}

# ── 0. Guest access ──────────────────────────────────────────────────────────
say "Guest access"
req GET /api/computers guest
check "guest read computers blocked" 401 "$CODE"
req GET /api/auth/me guest
check "guest me blocked" 401 "$CODE"
req POST /api/computers guest '{}'
check "guest write blocked" 401 "$CODE"
CODE=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' "$BASE/api/auth/login")
check "login without CSRF rejected" 419 "$CODE"

# ── 1. Authentication ────────────────────────────────────────────────────────
say "Authentication"
BADTOKEN=$(new_session badlogin)
CODE=$(curl -s -b "$TMP/jar-badlogin.txt" -c "$TMP/jar-badlogin.txt" -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $BADTOKEN" -d '{"email":"admin@rpk.ac.rw","password":"wrong-password"}' \
  -o "$TMP/badlogin.json" -w '%{http_code}' "$BASE/api/auth/login")
BODY=$(cat "$TMP/badlogin.json")
check "wrong password rejected" 401 "$CODE"

BADTOKEN=$(new_session badformat)
CODE=$(curl -s -b "$TMP/jar-badformat.txt" -c "$TMP/jar-badformat.txt" -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $BADTOKEN" -d '{"email":"not-an-email","password":"x"}' \
  -o "$TMP/badformat.json" -w '%{http_code}' "$BASE/api/auth/login")
BODY=$(cat "$TMP/badformat.json")
check "invalid email format rejected" 422 "$CODE"
check "field error returned" "Invalid email format." "$(field '.errors.email')"

login admin admin@rpk.ac.rw admin123
check "admin login" 200 "$CODE"
check "admin role" "admin" "$(field '.data.user.role')"
check "admin display name" "Manager" "$(field '.data.user.name')"

login staff staff@rpk.ac.rw staff123
check "staff login" 200 "$CODE"
check "staff role" "staff" "$(field '.data.user.role')"

login student student@rpk.ac.rw student123
check "student login" 200 "$CODE"
check "student role" "student" "$(field '.data.user.role')"

req GET /api/auth/me admin
check "session persisted via cookie" 200 "$CODE"
check "me returns admin email" "admin@rpk.ac.rw" "$(field '.data.user.email')"

# ── 1a. Software visibility ──────────────────────────────────────────────────
say "Software visibility"
req GET /api/software staff
check "staff cannot view software" 403 "$CODE"
req GET /api/software admin
check "admin can view software" 200 "$CODE"
req GET /api/software student
check "student cannot view software" 403 "$CODE"

say "Staff read restrictions"
req GET /api/maintenance staff
check "staff cannot view maintenance jobs" 403 "$CODE"
req GET /api/maintenance/1 staff
check "staff cannot view a maintenance job" 403 "$CODE"
req GET /api/usage-logs staff
check "staff cannot view usage logs" 403 "$CODE"
req GET /api/usage-logs/1 staff
check "staff cannot view a usage log" 403 "$CODE"
req GET /api/incidents staff
check "staff cannot view malfunction reports" 403 "$CODE"
req GET /api/analytics staff
check "staff cannot view analytics" 403 "$CODE"

# ── 2. Computer reads ────────────────────────────────────────────────────────
say "Computer reads"
req GET /api/computers admin
check "computer list" 200 "$CODE"
check "seeded computer count" 5 "$(field '.data.items | length')"
check "meta total" 5 "$(field '.data.meta.total')"
check "alpha 01 software count" 4 "$(field '[.data.items[] | select(.inventoryId=="INV-2024-001")][0].software | length')"
check "alpha 01 maintenance history" 2 "$(field '[.data.items[] | select(.inventoryId=="INV-2024-001")][0].maintenanceHistory | length')"
check "active session owner" "Jean Baptiste" "$(field '[.data.items[] | select(.inventoryId=="INV-2024-002")][0].currentUser.name')"
check "purchase date passthrough" "2023-09-01" "$(field '[.data.items[] | select(.inventoryId=="INV-2024-001")][0].purchaseDate')"
check "condition mapped" "Good" "$(field '[.data.items[] | select(.inventoryId=="INV-2024-001")][0].condition')"

req GET /api/computers student
check "student computer list hides software" false "$(field '.data.items[0] | has("software")')"
check "student computer list hides lab association" false "$(field '.data.items[0] | has("laboratoryName")')"

req GET "/api/computers?per_page=2&page=2" admin
check "pagination page size" 2 "$(field '.data.items | length')"
check "pagination page number" 2 "$(field '.data.meta.page')"
check "pagination total" 5 "$(field '.data.meta.total')"

req GET "/api/computers?search=alpha&status=Available" admin
check "filtered search" 1 "$(field '.data.items | length')"

req GET "/api/computers?search=%27%20OR%201%3D1%20--%20" admin
check "SQL injection attempt is inert" 0 "$(field '.data.items | length')"

req GET /api/computers/1 admin
check "single computer" 200 "$CODE"
req GET /api/computers/99999 admin
check "missing computer" 404 "$CODE"
req PATCH /api/computers admin '{}'
check "method not allowed" 405 "$CODE"
req GET /api/does-not-exist admin
check "unknown endpoint" 404 "$CODE"

# ── 3. Computer CRUD ─────────────────────────────────────────────────────────
say "Computer CRUD"
req POST /api/computers admin '{"inventoryId":"INV-TEST-900","name":"PC Test 01","type":"Desktop","os":"Windows 11","condition":"Good","status":"Available","location":"Lab T - Row 1","processor":"Intel Core i5","ram":"8 GB","storage":"256 GB SSD","software":["VS Code","Python 3.11"],"purchaseDate":"2025-01-15"}'
check "create computer" 201 "$CODE"
NEW_ID=$(field '.data.id')
check "inventory id stored" "INV-TEST-900" "$(field '.data.inventoryId')"
check "software attached" 2 "$(field '.data.software | length')"

req POST /api/computers staff '{}'
check "staff cannot add computers" 403 "$CODE"
req PUT "/api/computers/$NEW_ID" staff '{}'
check "staff cannot update computers" 403 "$CODE"
req DELETE "/api/computers/$NEW_ID" staff
check "staff cannot delete computers" 403 "$CODE"

req POST /api/computers admin '{"inventoryId":"INV-TEST-900","name":"Duplicate","location":"Lab T","processor":"i5","ram":"8 GB","storage":"256 GB SSD"}'
check "duplicate inventory rejected" 422 "$CODE"
check "duplicate field error" "This inventory ID is already registered." "$(field '.errors.inventoryId')"

req POST /api/computers admin '{"inventoryId":"BAD_ID!","name":"Bad","location":"Lab T","processor":"i5","ram":"8 GB","storage":"256 GB SSD"}'
check "invalid inventory format rejected" 422 "$CODE"

req POST /api/computers admin '{"inventoryId":"INV-TEST-902","name":"","location":"","processor":"","ram":"","storage":""}'
check "required fields rejected" 422 "$CODE"
check "required field message" "This field is required." "$(field '.errors.name')"

req PUT "/api/computers/$NEW_ID" admin '{"inventoryId":"INV-TEST-900","name":"PC Test 01 Renamed","type":"Workstation","os":"Ubuntu 22.04","condition":"Excellent","status":"In Use","location":"Lab T - Row 2","processor":"Intel Core i7","ram":"16 GB","storage":"512 GB SSD","software":["MATLAB"],"purchaseDate":"2025-01-15"}'
check "update computer" 200 "$CODE"
check "renamed" "PC Test 01 Renamed" "$(field '.data.name')"
check "software replaced" "MATLAB" "$(field '.data.software[0]')"
check "updated condition" "Excellent" "$(field '.data.condition')"

# XSS payload is stored verbatim and returned as JSON; React escapes on render.
req POST /api/computers admin '{"inventoryId":"INV-TEST-XSS","name":"<script>alert(1)</script>","location":"Lab X","processor":"i5","ram":"8 GB","storage":"256 GB SSD"}'
check "XSS payload accepted as plain data" 201 "$CODE"
XSS_ID=$(field '.data.id')
check "XSS payload stored verbatim" "<script>alert(1)</script>" "$(field '.data.name')"
req DELETE "/api/computers/$XSS_ID" admin
check "xss test computer removed" 200 "$CODE"

# Image upload
printf 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' | base64 -d > "$TMP/pixel.png"
IMG_OUT=$(curl -s -b "$TMP/jar-admin.txt" -c "$TMP/jar-admin.txt" -H "X-CSRF-Token: $ADMIN_CSRF" \
  -F "inventoryId=INV-TEST-901" -F "name=PC Image Test" -F "type=Laptop" -F "os=Windows 11" \
  -F "condition=Good" -F "status=Available" -F "location=Lab T" -F "processor=i5" \
  -F "ram=8 GB" -F "storage=256 GB SSD" -F "software=VS Code, Python 3.11" \
  -F "image=@$TMP/pixel.png;type=image/png" \
  -w $'\n%{http_code}' "$BASE/api/computers")
CODE=$(printf '%s' "$IMG_OUT" | tail -n1)
BODY=$(printf '%s' "$IMG_OUT" | sed '$d')
check "multipart create with image" 201 "$CODE"
IMG_URL=$(field '.data.image')
IMG_ID=$(field '.data.id')
check "image url returned" "/uploads/computers/" "${IMG_URL:0:19}"
check "multipart software split" 2 "$(field '.data.software | length')"
IMG_CODE=$(curl -s -o "$TMP/download.png" -w '%{http_code}' "$BASE$IMG_URL")
IMG_TYPE=$(curl -s -o /dev/null -w '%{content_type}' "$BASE$IMG_URL")
check "uploaded image served" 200 "$IMG_CODE"
check "image content type" "image/png" "$IMG_TYPE"
check "image bytes match" "$(wc -c < "$TMP/pixel.png")" "$(wc -c < "$TMP/download.png")"

printf 'this is not an image' > "$TMP/fake.png"
FAKE_OUT=$(curl -s -b "$TMP/jar-admin.txt" -c "$TMP/jar-admin.txt" -H "X-CSRF-Token: $ADMIN_CSRF" \
  -F "inventoryId=INV-TEST-903" -F "name=Fake Image" -F "location=Lab T" -F "processor=i5" \
  -F "ram=8 GB" -F "storage=256 GB SSD" -F "image=@$TMP/fake.png;type=image/png" \
  -w $'\n%{http_code}' "$BASE/api/computers")
CODE=$(printf '%s' "$FAKE_OUT" | tail -n1)
BODY=$(printf '%s' "$FAKE_OUT" | sed '$d')
check "fake image rejected" 422 "$CODE"
check "image validation message" "Invalid file type. Use JPEG, PNG, WEBP or GIF." "$(field '.errors.image')"

req DELETE "/api/computers/$IMG_ID" admin
check "delete computer with image" 200 "$CODE"
check "image file removed after delete" 404 "$(curl -s -o /dev/null -w '%{http_code}' "$BASE$IMG_URL")"

req DELETE "/api/computers/$NEW_ID" admin
check "delete computer" 200 "$CODE"
req GET "/api/computers/$NEW_ID" admin
check "deleted computer gone" 404 "$CODE"

# ── 4. Reservation rules ─────────────────────────────────────────────────────
say "Reservations"
req POST /api/reservations student '{"computerId":1,"date":"2000-01-01","startTime":"09:00","endTime":"10:00","purpose":"Past reservation"}'
check "past computer reservation rejected" 422 "$CODE"
check "past computer reservation date error" "Choose a future reservation date and time." "$(field '.errors.date')"
req GET /api/reservations student
check "student can read reservations" 200 "$CODE"
check "student sees only own reservations" 0 "$(field '.data.items | length')"
req GET /api/reservations/availability student
check "student can view reserved PC availability" 200 "$CODE"
check "availability hides reservation owner details" true "$(field '.data.items | all(has("computerName") and has("availableAt") and has("secondsRemaining") and (has("studentEmail") | not))')"

req POST /api/reservations student '{"computerId":1,"studentName":"Someone Else","studentEmail":"other@example.com","date":"2026-12-10","startTime":"09:00","endTime":"10:00","purpose":"Student booking","status":"Confirmed"}'
check "student can book" 201 "$CODE"
RID=$(field '.data.id')
check "student identity enforced" "NTAMAKEMWA DIOGENE" "$(field '.data.studentName')"
check "student email enforced" "student@rpk.ac.rw" "$(field '.data.studentEmail')"
check "student cannot self-confirm" "Pending" "$(field '.data.status')"

req POST /api/reservations student '{"computerId":1,"studentName":"X","studentEmail":"x@example.com","date":"2026-12-10","startTime":"09:30","endTime":"10:30","purpose":"Overlap"}'
check "overlapping slot rejected" 409 "$CODE"

req POST /api/reservations student '{"computerId":1,"studentName":"X","studentEmail":"x@example.com","date":"2026-12-10","startTime":"10:00","endTime":"11:00","purpose":"Adjacent slot"}'
check "adjacent slot allowed" 201 "$CODE"
RID2=$(field '.data.id')
req PUT "/api/reservations/$RID2" student '{"status":"Cancelled"}'
check "student cancels own pending reservation" 200 "$CODE"
check "student cancellation status" "Cancelled" "$(field '.data.status')"

req POST /api/reservations student '{"computerId":1,"studentName":"X","studentEmail":"x@example.com","date":"2026-12-10","startTime":"12:00","endTime":"11:00","purpose":"Bad times"}'
check "end before start rejected" 422 "$CODE"
check "time error field" "End time must be after start time." "$(field '.errors.endTime')"

req POST /api/reservations staff '{"computerId":3,"studentName":"Walk In","studentEmail":"walkin@example.com","date":"2026-12-11","startTime":"09:00","endTime":"10:00","purpose":"Maintenance PC"}'
check "maintenance computer not bookable" 422 "$CODE"
req POST /api/reservations staff '{"computerId":2,"studentName":"Walk In","studentEmail":"walkin@example.com","date":"2026-12-11","startTime":"09:00","endTime":"10:00","purpose":"In-use PC"}'
check "in-use computer not bookable" 422 "$CODE"

req POST /api/reservations staff '{"computerId":1,"studentName":"Staff Member","studentEmail":"staff@rpk.ac.rw","date":"2026-12-20","startTime":"09:00","endTime":"10:00","purpose":"Staff booking","status":"Confirmed"}'
check "staff can book a computer" 201 "$CODE"
STAFF_RID=$(field '.data.id')
check "staff booking starts pending" "Pending" "$(field '.data.status')"
req POST /api/reservations admin '{"computerId":1,"studentName":"Administrator","studentEmail":"admin@rpk.ac.rw","date":"2026-12-21","startTime":"09:00","endTime":"10:00","purpose":"Admin booking"}'
check "admin cannot book a computer" 403 "$CODE"
req GET /api/reservations staff
check "staff sees only own reservations" 1 "$(field '.data.items | length')"
check "staff sees their booking" "$STAFF_RID" "$(field '.data.items[0].id')"
req PUT /api/reservations/1 staff '{"status":"Cancelled"}'
check "staff cannot cancel another user's reservation" 404 "$CODE"
req PUT "/api/reservations/$STAFF_RID" staff '{"status":"Confirmed"}'
check "staff cannot confirm reservation" 403 "$CODE"
req DELETE "/api/reservations/$STAFF_RID" staff
check "staff cannot delete reservation" 403 "$CODE"
req PUT "/api/reservations/$STAFF_RID" staff '{"status":"Cancelled"}'
check "staff can cancel own reservation" 200 "$CODE"
check "staff reservation cancelled" "Cancelled" "$(field '.data.status')"

req PUT /api/reservations/1 student '{"computerId":1,"studentName":"Marie Claire Uwimana","studentEmail":"marie@student.rpk.ac.rw","date":"2026-04-11","startTime":"08:00","endTime":"09:00","purpose":"Hijack attempt"}'
check "student cannot edit other booking" 403 "$CODE"

req PUT "/api/reservations/$RID" student '{"computerId":1,"studentName":"NTAMAKEMWA DIOGENE","studentEmail":"student@rpk.ac.rw","date":"2026-12-10","startTime":"09:00","endTime":"10:00","purpose":"Updated purpose","status":"Pending"}'
check "student updates own pending booking" 200 "$CODE"
check "purpose updated" "Updated purpose" "$(field '.data.purpose')"

req PUT "/api/reservations/$RID" admin '{"computerId":1,"studentName":"NTAMAKEMWA DIOGENE","studentEmail":"student@rpk.ac.rw","date":"2026-12-10","startTime":"09:00","endTime":"10:00","purpose":"Updated purpose","status":"Confirmed"}'
check "admin can confirm" 200 "$CODE"
check "status confirmed" "Confirmed" "$(field '.data.status')"

req PUT "/api/reservations/$RID" student '{"computerId":1,"studentName":"NTAMAKEMWA DIOGENE","studentEmail":"student@rpk.ac.rw","date":"2026-12-10","startTime":"09:00","endTime":"10:00","purpose":"Nope"}'
check "student cannot edit confirmed booking" 403 "$CODE"

req DELETE "/api/reservations/$RID2" student
check "student cannot delete cancelled booking" 403 "$CODE"
req DELETE "/api/reservations/$RID" admin
check "admin deletes any booking" 200 "$CODE"
req DELETE "/api/reservations/$STAFF_RID" admin
check "admin cleans up staff test reservation" 200 "$CODE"

# ── 4a. Lab room reservations ────────────────────────────────────────────────
say "Lab reservations"
req GET /api/laboratories student
check "student can view laboratories" 200 "$CODE"
LAB_ID=$(field '[.data.items[] | select(.room_number=="Lab A")][0].id')
req POST /api/lab-reservations staff "{\"laboratoryId\":$LAB_ID,\"date\":\"2000-01-01\",\"startTime\":\"09:00\",\"endTime\":\"10:00\",\"purpose\":\"Past lab reservation\"}"
check "past lab reservation rejected" 422 "$CODE"
check "past lab reservation date error" "Choose a future reservation date and time." "$(field '.errors.date')"
req GET /api/laboratories student
check "student can still view laboratories" 200 "$CODE"
req GET /api/laboratories staff
check "staff can view laboratories" 200 "$CODE"
check "staff sees all laboratories" 3 "$(field '.data.items | length')"
req PUT "/api/laboratories/$LAB_ID" admin '{"name":"Main Computer Laboratory","building":"ICT Block","room_number":"Lab A","capacity":30,"opening_time":"08:00","closing_time":"17:00","operational_status":"Closed"}'
check "admin can close laboratory" 201 "$CODE"
req GET /api/laboratories staff
check "staff can still see closed laboratory" true "$(field ".data.items | any(.id==$LAB_ID)")"
req PUT "/api/laboratories/$LAB_ID" admin '{"name":"Main Computer Laboratory","building":"ICT Block","room_number":"Lab A","capacity":30,"opening_time":"08:00","closing_time":"17:00","operational_status":"Operational"}'
check "admin reopens laboratory" 201 "$CODE"
req POST /api/lab-reservations staff "{\"laboratoryId\":$LAB_ID,\"date\":\"2026-12-22\",\"startTime\":\"09:00\",\"endTime\":\"10:00\",\"purpose\":\"Staff lab booking\"}"
check "staff can reserve an operational lab" 201 "$CODE"
LAB_RID=$(field '.data.id')
req GET /api/lab-reservations staff
check "staff sees own lab booking" "$LAB_RID" "$(field ".data.items[] | select(.id==$LAB_RID) | .id")"
req PUT "/api/lab-reservations/$LAB_RID" staff '{"status":"Confirmed"}'
check "staff cannot confirm lab reservation" 403 "$CODE"
req PUT "/api/lab-reservations/$LAB_RID" staff '{"status":"Cancelled"}'
check "staff can cancel own lab reservation" 200 "$CODE"
req POST /api/lab-reservations admin "{\"laboratoryId\":$LAB_ID,\"date\":\"2026-12-22\",\"startTime\":\"13:00\",\"endTime\":\"14:00\",\"purpose\":\"Admin booking\"}"
check "admin cannot reserve a lab" 403 "$CODE"
req POST /api/lab-reservations student "{\"laboratoryId\":$LAB_ID,\"date\":\"2026-12-23\",\"startTime\":\"09:00\",\"endTime\":\"10:00\",\"purpose\":\"Student lab booking\"}"
check "student cannot reserve a lab" 403 "$CODE"
req POST /api/lab-reservations staff "{\"laboratoryId\":$LAB_ID,\"date\":\"2026-12-22\",\"startTime\":\"09:00\",\"endTime\":\"10:00\",\"purpose\":\"Rebook cancelled slot\"}"
check "staff can rebook cancelled lab slot" 201 "$CODE"
LAB_RID2=$(field '.data.id')
req PUT "/api/laboratories/$LAB_ID/lock" staff '{"locked":true}'
check "staff cannot lock a laboratory" 403 "$CODE"
req PUT "/api/laboratories/$LAB_ID/lock" admin '{"locked":true}'
check "admin can lock a laboratory" 200 "$CODE"
check "laboratory reports locked state" "true" "$(field '.data.is_locked')"
req GET /api/laboratories staff
check "staff can see locked laboratory" true "$(field ".data.items | any(.id==$LAB_ID)")"
req POST /api/lab-reservations staff "{\"laboratoryId\":$LAB_ID,\"date\":\"2026-12-23\",\"startTime\":\"09:00\",\"endTime\":\"10:00\",\"purpose\":\"Booking a locked lab\"}"
check "locked laboratory cannot be reserved" 422 "$CODE"
req PUT "/api/lab-reservations/$LAB_RID2" admin '{"status":"Confirmed"}'
check "locked laboratory reservation cannot be confirmed" 422 "$CODE"
req PUT "/api/laboratories/$LAB_ID/lock" admin '{"locked":false}'
check "admin can unlock a laboratory" 200 "$CODE"
check "laboratory reports unlocked state" "false" "$(field '.data.is_locked')"
req POST /api/lab-reservations staff "{\"laboratoryId\":$LAB_ID,\"date\":\"2026-12-22\",\"startTime\":\"09:30\",\"endTime\":\"10:30\",\"purpose\":\"Overlapping lab booking\"}"
check "overlapping lab reservation rejected" 409 "$CODE"
req PUT "/api/lab-reservations/$LAB_RID2" admin '{"status":"Cancelled"}'
check "admin cancels lab test reservation" 200 "$CODE"

# ── 5. Maintenance ───────────────────────────────────────────────────────────
say "Maintenance"
req GET /api/maintenance student
check "student may read jobs (dashboard)" 200 "$CODE"
check "seeded jobs" 7 "$(field '.data.items | length')"
req GET /api/maintenance staff
check "staff maintenance list remains restricted" 403 "$CODE"

req POST /api/maintenance staff '{"computerId":1,"technician":"SAFARI Cyprien","scheduledDate":"2026-12-15","description":"Fan cleaning","type":"Routine","status":"Scheduled","parts":"Thermal paste","cost":"5000"}'
check "student got forbidden earlier / staff creates" 201 "$CODE"
MID=$(field '.data.id')
check "cost returned as number" "5000" "$(field '.data.cost')"
check "completed date empty string" "" "$(field '.data.completedDate')"

req POST /api/maintenance staff '{"computerId":1,"technician":"T","scheduledDate":"2026-12-15","description":"Completed without date","status":"Completed"}'
check "completed without date rejected" 422 "$CODE"
check "completed date error" "Completed date is required when the job is completed." "$(field '.errors.completedDate')"

req POST /api/maintenance staff '{"computerId":1,"technician":"T","scheduledDate":"2026-12-15","completedDate":"2026-12-14","description":"Bad order","status":"Completed"}'
check "completed before scheduled rejected" 422 "$CODE"

req POST /api/maintenance staff '{"computerId":999,"technician":"T","scheduledDate":"2026-12-15","description":"Ghost pc"}'
check "unknown computer rejected" 422 "$CODE"

req PUT "/api/maintenance/$MID" staff '{"computerId":1,"technician":"SAFARI Cyprien","scheduledDate":"2026-12-15","completedDate":"2026-12-15","description":"Fan cleaning done","type":"Routine","status":"Completed","parts":"Thermal paste","cost":"7500.5"}'
check "update maintenance job" 200 "$CODE"
check "job completed" "Completed" "$(field '.data.status')"
check "decimal cost preserved" "7500.5" "$(field '.data.cost')"

req DELETE "/api/maintenance/$MID" staff
check "delete maintenance job" 200 "$CODE"

req POST /api/maintenance student '{"computerId":1,"technician":"T","scheduledDate":"2026-12-15","description":"Nope"}'
check "student cannot create jobs" 403 "$CODE"

# ── 6. Usage logs ────────────────────────────────────────────────────────────
say "Usage logs"
req GET /api/usage-logs student
check "student may read logs (dashboard)" 200 "$CODE"
check "student sees only own usage logs" 0 "$(field '.data.items | length')"

req POST /api/usage-logs staff '{"computerId":1,"user":"Test User","date":"2026-12-10","startTime":"08:00","endTime":"09:30","purpose":"Manual test","duration":999}'
check "create usage log" 201 "$CODE"
LOG_ID=$(field '.data.id')
check "duration computed server side" 90 "$(field '.data.duration')"

req PUT "/api/usage-logs/$LOG_ID" staff '{"computerId":1,"user":"Test User","date":"2026-12-10","startTime":"07:00","endTime":"08:15","purpose":"Manual test"}'
check "update usage log" 200 "$CODE"
check "duration recomputed" 75 "$(field '.data.duration')"

req POST /api/usage-logs student '{"computerId":1,"user":"X","date":"2026-12-10","startTime":"08:00","endTime":"09:00","purpose":"Y"}'
check "student cannot add logs" 403 "$CODE"
req DELETE "/api/usage-logs/$LOG_ID" student
check "student cannot delete logs" 403 "$CODE"
req DELETE "/api/usage-logs/$LOG_ID" staff
check "staff deletes log" 200 "$CODE"

# ── 7. Computer permission matrix ────────────────────────────────────────────
say "Role permissions"
req POST /api/computers student '{"inventoryId":"INV-STU-1","name":"Nope","location":"L","processor":"i5","ram":"8 GB","storage":"256 GB"}'
check "student cannot create computer" 403 "$CODE"
req PUT /api/computers/1 student '{"inventoryId":"INV-2024-001","name":"Hacked","location":"L","processor":"i5","ram":"8 GB","storage":"256 GB"}'
check "student cannot update computer" 403 "$CODE"
req DELETE /api/computers/1 student
check "student cannot delete computer" 403 "$CODE"
req GET /api/computers student
check "student can read computers" 200 "$CODE"
req GET /api/computers/1 staff
check "staff cannot view computer maintenance history" "false" "$(field '.data | has("maintenanceHistory")')"

CODE=$(curl -s -b "$TMP/jar-admin.txt" -c "$TMP/jar-admin.txt" -H 'Content-Type: application/json' \
  -d '{"inventoryId":"INV-NOCSRF","name":"No CSRF","location":"L","processor":"i5","ram":"8 GB","storage":"256 GB"}' \
  -o /dev/null -w '%{http_code}' "$BASE/api/computers")
check "missing CSRF token rejected" 419 "$CODE"

CODE=$(curl -s -b "$TMP/jar-admin.txt" -c "$TMP/jar-admin.txt" -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: deadbeef" -d '{"inventoryId":"INV-NOCSRF","name":"No CSRF","location":"L","processor":"i5","ram":"8 GB","storage":"256 GB"}' \
  -o /dev/null -w '%{http_code}' "$BASE/api/computers")
check "forged CSRF token rejected" 419 "$CODE"

# ── 8. Login throttling (isolated session) ───────────────────────────────────
say "Login throttling"
TH=$(new_session throttle)
for i in 1 2 3 4 5; do
  curl -s -b "$TMP/jar-throttle.txt" -c "$TMP/jar-throttle.txt" -H 'Content-Type: application/json' \
    -H "X-CSRF-Token: $TH" -d '{"email":"admin@rpk.ac.rw","password":"nope"}' \
    -o /dev/null "$BASE/api/auth/login"
done
CODE=$(curl -s -b "$TMP/jar-throttle.txt" -c "$TMP/jar-throttle.txt" -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $TH" -d '{"email":"admin@rpk.ac.rw","password":"nope"}' \
  -o /dev/null -w '%{http_code}' "$BASE/api/auth/login")
check "throttled after 5 failures" 429 "$CODE"

# ── 9. Logout ────────────────────────────────────────────────────────────────
say "Logout"
req POST /api/auth/logout staff
check "logout" 200 "$CODE"
req GET /api/auth/me staff
check "session ended" 401 "$CODE"
CODE=$(curl -s -b "$TMP/jar-staff.txt" -c "$TMP/jar-staff.txt" -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $STAFF_CSRF" -d '{}' -o /dev/null -w '%{http_code}' "$BASE/api/auth/logout")
check "old token invalid after logout" 419 "$CODE"

# ── 9a. Password recovery ────────────────────────────────────────────────────
say "Password recovery"
RESET_EMAIL="password-reset-test-$$@example.invalid"
mysql --protocol=TCP -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" \
  -e "INSERT INTO users (full_name, email, password_hash, role, is_active)
      VALUES ('Password Reset Test', '$RESET_EMAIL', 'not-a-hash', 'student', 1);" 2>/dev/null
RESET_TEST_USER_ID=$(mysql --protocol=TCP -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" -N -B "$DB_NAME" \
  -e "SELECT id FROM users WHERE email='$RESET_EMAIL' LIMIT 1;" 2>/dev/null)
RESET_TOKEN="$(printf '%064x' "$$")"
mysql --protocol=TCP -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" \
  -e "INSERT INTO password_resets (user_id, token_hash, expires_at)
      VALUES ($RESET_TEST_USER_ID, SHA2('$RESET_TOKEN', 256), DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 1 HOUR));" 2>/dev/null
STUDENT_CSRF=$(new_session student)
req POST /api/auth/reset-password student "{\"token\":\"$RESET_TOKEN\",\"password\":\"Resetpass123\",\"passwordConfirmation\":\"Resetpass123\"}"
check "valid reset token changes password" 200 "$CODE"
req POST /api/auth/reset-password student "{\"token\":\"$RESET_TOKEN\",\"password\":\"Resetpass456\",\"passwordConfirmation\":\"Resetpass456\"}"
check "reset token is single-use" 422 "$CODE"
login student "$RESET_EMAIL" Resetpass123
check "new password can sign in" 200 "$CODE"

EXPIRED_TOKEN="$(printf '%064x' "$(( $$ + 1 ))")"
mysql --protocol=TCP -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" \
  -e "INSERT INTO password_resets (user_id, token_hash, expires_at)
      VALUES ($RESET_TEST_USER_ID, SHA2('$EXPIRED_TOKEN', 256), DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 1 MINUTE))
      ON DUPLICATE KEY UPDATE token_hash=VALUES(token_hash), expires_at=VALUES(expires_at), created_at=CURRENT_TIMESTAMP;" 2>/dev/null
req POST /api/auth/reset-password student "{\"token\":\"$EXPIRED_TOKEN\",\"password\":\"Resetpass456\",\"passwordConfirmation\":\"Resetpass456\"}"
check "expired reset token rejected" 422 "$CODE"
mysql --protocol=TCP -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" \
  -e "DELETE FROM users WHERE id=$RESET_TEST_USER_ID;" 2>/dev/null
RESET_TEST_USER_ID=""

# ── 10. Database persistence check ───────────────────────────────────────────
say "Persistence"
DB_COUNTS=$(mysql --protocol=TCP -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" -N -B "$DB_NAME" -e \
  "SELECT (SELECT COUNT(*) FROM computers), (SELECT COUNT(*) FROM reservations), (SELECT COUNT(*) FROM maintenance_jobs), (SELECT COUNT(*) FROM usage_logs), (SELECT COUNT(*) FROM software);" 2>/dev/null)
check "final row counts (computers reservations jobs logs software)" "5	4	7	7	13" "$DB_COUNTS"

say "Result"
printf 'PASS=%d FAIL=%d\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
