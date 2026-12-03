-- Add room booking support to an existing lab_management database.
USE lab_management;

CREATE TABLE IF NOT EXISTS lab_reservations (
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
