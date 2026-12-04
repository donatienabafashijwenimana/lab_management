-- =============================================================================
--  RP Karongi – Computer Laboratory Management System
--  Database creation script (MySQL 8 / MariaDB 10.5+)
--  Normal form: 3NF
-- =============================================================================
--  Run with:  mysql -u root -p < backend/database/schema.sql
-- =============================================================================

DROP DATABASE IF EXISTS lab_management;
CREATE DATABASE lab_management
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE lab_management;

-- -----------------------------------------------------------------------------
-- 1. users
--    One row per person who can sign in. Role drives authorisation.
--    Passwords are stored only as bcrypt hashes (never plain text).
-- -----------------------------------------------------------------------------
CREATE TABLE users (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name      VARCHAR(120) NOT NULL,
  email          VARCHAR(190) NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,
  role           ENUM('admin', 'staff', 'student') NOT NULL DEFAULT 'student',
  is_active      TINYINT(1) NOT NULL DEFAULT 1,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE password_resets (
  user_id     INT UNSIGNED NOT NULL,
  token_hash  CHAR(64) NOT NULL,
  expires_at  DATETIME NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_password_resets_token_hash (token_hash),
  KEY idx_password_resets_expires (expires_at),
  CONSTRAINT fk_password_resets_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. laboratories
-- -----------------------------------------------------------------------------
CREATE TABLE laboratories (
  id                     INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name                   VARCHAR(120) NOT NULL,
  building               VARCHAR(120) NOT NULL,
  room_number            VARCHAR(40) NOT NULL,
  description            TEXT DEFAULT NULL,
  capacity               INT UNSIGNED NOT NULL DEFAULT 1,
  responsible_technician VARCHAR(120) DEFAULT NULL,
  opening_time           TIME NOT NULL DEFAULT '08:00:00',
  closing_time           TIME NOT NULL DEFAULT '17:00:00',
  operational_status     ENUM('Operational','Under Maintenance','Closed') NOT NULL DEFAULT 'Operational',
  is_locked              BOOLEAN NOT NULL DEFAULT FALSE,
  created_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_laboratories_room (building, room_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. computers
--    Hardware inventory. `device_condition` avoids the reserved word CONDITION.
-- -----------------------------------------------------------------------------
CREATE TABLE computers (
  id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  inventory_id      VARCHAR(40) NOT NULL,
  name              VARCHAR(120) NOT NULL,
  type              ENUM('Desktop', 'Laptop', 'Server', 'Workstation') NOT NULL DEFAULT 'Desktop',
  os                VARCHAR(60) NOT NULL DEFAULT 'Windows 11',
  device_condition  ENUM('Excellent', 'Good', 'Fair', 'Poor') NOT NULL DEFAULT 'Good',
  status            ENUM('Available', 'In Use', 'Under Maintenance') NOT NULL DEFAULT 'Available',
  location          VARCHAR(120) NOT NULL,
  laboratory_id     INT UNSIGNED DEFAULT NULL,
  processor         VARCHAR(120) NOT NULL,
  ram               VARCHAR(40) NOT NULL,
  storage           VARCHAR(60) NOT NULL,
  display           VARCHAR(60) DEFAULT NULL,
  image_path        VARCHAR(255) DEFAULT NULL,
  purchase_date     DATE DEFAULT NULL,
  created_by        INT UNSIGNED DEFAULT NULL,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_computers_inventory (inventory_id),
  KEY idx_computers_status (status),
  KEY idx_computers_type (type),
  KEY idx_computers_laboratory (laboratory_id),
  KEY idx_computers_created_by (created_by),
  CONSTRAINT fk_computers_laboratory
    FOREIGN KEY (laboratory_id) REFERENCES laboratories (id) ON DELETE SET NULL,
  CONSTRAINT fk_computers_created_by
    FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. software
--    Catalogue of software titles. Kept separate so a title is stored once and
--    can be installed on many computers (removes repeating-group redundancy).
-- -----------------------------------------------------------------------------
CREATE TABLE software (
  id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name  VARCHAR(80) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_software_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. computer_software  (junction: many computers <-> many software titles)
-- -----------------------------------------------------------------------------
CREATE TABLE computer_software (
  computer_id  INT UNSIGNED NOT NULL,
  software_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY (computer_id, software_id),
  KEY idx_cs_software (software_id),
  CONSTRAINT fk_cs_computer
    FOREIGN KEY (computer_id) REFERENCES computers (id) ON DELETE CASCADE,
  CONSTRAINT fk_cs_software
    FOREIGN KEY (software_id) REFERENCES software (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 6. computer_active_sessions
--    At most one active session per computer (1:1, primary key = computer_id).
--    Represented separately from `computers` because a session has its own
--    lifecycle (start / end) and is optional.
-- -----------------------------------------------------------------------------
CREATE TABLE computer_active_sessions (
  computer_id  INT UNSIGNED NOT NULL,
  user_name    VARCHAR(120) NOT NULL,
  started_at   DATETIME NOT NULL,
  PRIMARY KEY (computer_id),
  CONSTRAINT fk_cas_computer
    FOREIGN KEY (computer_id) REFERENCES computers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 7. reservations
--    student_name / student_email are booking details, not copies of `users`:
--    staff may book a slot for a walk-in student who has no account.
--    `reserved_date` avoids the DATE type name.
-- -----------------------------------------------------------------------------
CREATE TABLE reservations (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  computer_id    INT UNSIGNED NOT NULL,
  student_name   VARCHAR(120) NOT NULL,
  student_email  VARCHAR(190) NOT NULL,
  reserved_for_role ENUM('student', 'staff') NOT NULL DEFAULT 'student',
  reserved_date  DATE NOT NULL,
  start_time     TIME NOT NULL,
  end_time       TIME NOT NULL,
  purpose        VARCHAR(255) NOT NULL,
  status         ENUM('Pending', 'Confirmed', 'Cancelled') NOT NULL DEFAULT 'Pending',
  created_by     INT UNSIGNED DEFAULT NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_reservations_slot (computer_id, reserved_date, start_time),
  KEY idx_reservations_email (student_email),
  KEY idx_reservations_status (status),
  KEY idx_reservations_created_by (created_by),
  CONSTRAINT fk_reservations_computer
    FOREIGN KEY (computer_id) REFERENCES computers (id) ON DELETE CASCADE,
  CONSTRAINT fk_reservations_created_by
    FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT chk_reservations_time CHECK (end_time > start_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 8. lab_reservations
--    Room bookings are separate from computer reservations.
-- -----------------------------------------------------------------------------
CREATE TABLE lab_reservations (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  laboratory_id  INT UNSIGNED NOT NULL,
  reserved_date  DATE NOT NULL,
  start_time     TIME NOT NULL,
  end_time       TIME NOT NULL,
  purpose        VARCHAR(255) NOT NULL,
  status         ENUM('Pending', 'Confirmed', 'Cancelled') NOT NULL DEFAULT 'Pending',
  created_by     INT UNSIGNED DEFAULT NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_lab_reservations_slot (laboratory_id, reserved_date, start_time),
  KEY idx_lab_reservations_status (status),
  KEY idx_lab_reservations_created_by (created_by),
  CONSTRAINT fk_lab_reservations_laboratory
    FOREIGN KEY (laboratory_id) REFERENCES laboratories (id) ON DELETE CASCADE,
  CONSTRAINT fk_lab_reservations_created_by
    FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT chk_lab_reservations_time CHECK (end_time > start_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 9. maintenance_jobs
--    Also serves as the per-computer maintenance history shown in the UI, so no
--    duplicate "maintenance_history" table is needed.
-- -----------------------------------------------------------------------------
CREATE TABLE maintenance_jobs (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  computer_id     INT UNSIGNED NOT NULL,
  job_type        ENUM('Routine', 'Repair', 'Upgrade', 'Inspection') NOT NULL DEFAULT 'Routine',
  technician      VARCHAR(120) NOT NULL,
  scheduled_date  DATE NOT NULL,
  completed_date  DATE DEFAULT NULL,
  status          ENUM('Scheduled', 'In Progress', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Scheduled',
  description     TEXT NOT NULL,
  parts           VARCHAR(255) DEFAULT NULL,
  cost            DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  created_by      INT UNSIGNED DEFAULT NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_maintenance_computer (computer_id),
  KEY idx_maintenance_status (status),
  KEY idx_maintenance_scheduled (scheduled_date),
  KEY idx_maintenance_created_by (created_by),
  CONSTRAINT fk_maintenance_computer
    FOREIGN KEY (computer_id) REFERENCES computers (id) ON DELETE CASCADE,
  CONSTRAINT fk_maintenance_created_by
    FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT chk_maintenance_cost CHECK (cost >= 0),
  CONSTRAINT chk_maintenance_dates CHECK (completed_date IS NULL OR completed_date >= scheduled_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 10. usage_logs
--    duration_minutes is derived from the date + time range, so it is a STORED
--    generated column: it can never drift out of sync with the source values.
-- -----------------------------------------------------------------------------
CREATE TABLE usage_logs (
  id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  computer_id       INT UNSIGNED NOT NULL,
  user_name         VARCHAR(120) NOT NULL,
  log_date          DATE NOT NULL,
  start_time        TIME NOT NULL,
  end_time          TIME NOT NULL,
  duration_minutes  INT AS (
                      TIMESTAMPDIFF(
                        MINUTE,
                        CONCAT(log_date, ' ', start_time),
                        CONCAT(log_date, ' ', end_time)
                      )
                    ) STORED,
  purpose           VARCHAR(255) NOT NULL,
  created_by        INT UNSIGNED DEFAULT NULL,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_usage_computer (computer_id),
  KEY idx_usage_date (log_date),
  KEY idx_usage_created_by (created_by),
  CONSTRAINT fk_usage_computer
    FOREIGN KEY (computer_id) REFERENCES computers (id) ON DELETE CASCADE,
  CONSTRAINT fk_usage_created_by
    FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT chk_usage_time CHECK (end_time > start_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
