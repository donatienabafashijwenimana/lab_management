-- =============================================================================
--  RP Karongi – Computer Laboratory Management System
--  Seed data (mirrors the demo data that the React UI shipped with)
--  Run after schema.sql:  mysql -u root -p < backend/database/seed.sql
-- =============================================================================

USE lab_management;

-- -----------------------------------------------------------------------------
-- Demo accounts (documented in README.md / login screen)
--   admin@rpk.ac.rw   / admin123
--   staff@rpk.ac.rw   / staff123
--   student@rpk.ac.rw / student123
-- Hashes are bcrypt (cost 12) and were produced with PHP password_hash().
-- -----------------------------------------------------------------------------
INSERT INTO users (full_name, email, password_hash, role) VALUES
  ('Manager', 'admin@rpk.ac.rw',
   '$2y$12$iZ5R9GgqCU7Z8NDr8mBzlugfans0a/ffpjQ.LAy1pkW4m3mDBYaHq', 'admin'),
  ('SAFARI Cyprien', 'staff@rpk.ac.rw',
   '$2y$12$/SRxE2xJGRIHXJCTBuTZVeVtG5i0LlHfRiObzFCjVQ9fo30NGG0xa', 'staff'),
  ('NTAMAKEMWA DIOGENE', 'student@rpk.ac.rw',
   '$2y$12$0c1hPhYrCneHyhImwUhOl.mgP8e9wJy39csOvVM6tagSLuVKkHINC', 'student');

-- -----------------------------------------------------------------------------
-- Computers
-- -----------------------------------------------------------------------------
INSERT INTO computers
  (inventory_id, name, type, os, device_condition, status, location,
   processor, ram, storage, display, image_path, purchase_date, created_by)
VALUES
  ('INV-2024-001', 'PC Alpha 01', 'Desktop', 'Windows 11', 'Good', 'Available',
   'Lab A - Row 1', 'Intel Core i7-12700', '16 GB', '512 GB SSD', '24" FHD',
   NULL, '2023-09-01', 1),
  ('INV-2024-002', 'PC Alpha 02', 'Desktop', 'Windows 11', 'Good', 'In Use',
   'Lab A - Row 1', 'Intel Core i7-12700', '16 GB', '512 GB SSD', '24" FHD',
   NULL, '2023-09-01', 1),
  ('INV-2024-003', 'PC Beta 01', 'Desktop', 'Ubuntu 22.04', 'Fair', 'Under Maintenance',
   'Lab B - Row 2', 'AMD Ryzen 5 5600', '8 GB', '256 GB SSD', '22" FHD',
   NULL, '2022-06-15', 1),
  ('INV-2024-004', 'PC Beta 02', 'Laptop', 'Windows 10', 'Good', 'Available',
   'Lab B - Row 2', 'Intel Core i5-11400', '8 GB', '256 GB SSD', '15.6" FHD',
   NULL, '2023-01-20', 1),
  ('INV-2024-005', 'Server Node 01', 'Server', 'Ubuntu Server 22.04', 'Excellent', 'In Use',
   'Server Room', 'Intel Xeon E-2336', '64 GB', '2 TB NVMe', 'Headless',
   NULL, '2024-01-10', 1);

-- -----------------------------------------------------------------------------
-- Laboratories and computer assignments
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO laboratories
  (name, building, room_number, description, capacity)
VALUES
  ('Main Computer Laboratory', 'ICT Block', 'Lab A', 'Primary computer laboratory', 30),
  ('Digital Skills Laboratory', 'ICT Block', 'Lab B', 'Programming and digital skills laboratory', 24),
  ('Server Room', 'ICT Block', 'Server Room', 'Server and network equipment storage', 10);

UPDATE computers c
JOIN laboratories l ON BINARY l.room_number = BINARY 'Lab A'
SET c.laboratory_id = l.id
WHERE c.location LIKE 'Lab A%';

UPDATE computers c
JOIN laboratories l ON BINARY l.room_number = BINARY 'Lab B'
SET c.laboratory_id = l.id
WHERE c.location LIKE 'Lab B%';

UPDATE computers c
JOIN laboratories l ON BINARY l.room_number = BINARY 'Server Room'
SET c.laboratory_id = l.id
WHERE c.location = 'Server Room';

-- -----------------------------------------------------------------------------
-- Software catalogue + installed-software links
-- -----------------------------------------------------------------------------
INSERT INTO software (name) VALUES
  ('MS Office 2021'), ('VS Code'), ('Python 3.11'), ('Node.js'),
  ('Java JDK 17'), ('Python 3.10'), ('GCC'), ('MS Office 2019'),
  ('MATLAB'), ('Docker'), ('Nginx'), ('PostgreSQL'), ('Redis');

INSERT INTO computer_software (computer_id, software_id)
SELECT c.id, s.id
FROM computers c
JOIN software s
WHERE
  (c.inventory_id = 'INV-2024-001' AND s.name IN ('MS Office 2021', 'VS Code', 'Python 3.11', 'Node.js'))
  OR (c.inventory_id = 'INV-2024-002' AND s.name IN ('MS Office 2021', 'VS Code', 'Java JDK 17'))
  OR (c.inventory_id = 'INV-2024-003' AND s.name IN ('VS Code', 'Python 3.10', 'GCC'))
  OR (c.inventory_id = 'INV-2024-004' AND s.name IN ('MS Office 2019', 'MATLAB'))
  OR (c.inventory_id = 'INV-2024-005' AND s.name IN ('Docker', 'Nginx', 'PostgreSQL', 'Redis'));

-- -----------------------------------------------------------------------------
-- Active sessions (one per computer)
-- -----------------------------------------------------------------------------
INSERT INTO computer_active_sessions (computer_id, user_name, started_at)
SELECT id, 'Jean Baptiste', '2026-04-10 09:00:00'
FROM computers WHERE inventory_id = 'INV-2024-002';

INSERT INTO computer_active_sessions (computer_id, user_name, started_at)
SELECT id, 'System Daemon', '2026-04-01 00:00:00'
FROM computers WHERE inventory_id = 'INV-2024-005';

-- -----------------------------------------------------------------------------
-- Reservations
-- -----------------------------------------------------------------------------
INSERT INTO reservations
  (computer_id, student_name, student_email, reserved_date, start_time, end_time,
   purpose, status, created_by)
SELECT id, 'Marie Claire Uwimana', 'marie@student.rpk.ac.rw',
       '2026-04-11', '08:00:00', '10:00:00', 'Programming Assignment', 'Confirmed', NULL
FROM computers WHERE inventory_id = 'INV-2024-001';

INSERT INTO reservations
  (computer_id, student_name, student_email, reserved_date, start_time, end_time,
   purpose, status, created_by)
SELECT id, 'Eric Habimana', 'eric@student.rpk.ac.rw',
       '2026-04-11', '10:00:00', '12:00:00', 'Database Lab', 'Confirmed', NULL
FROM computers WHERE inventory_id = 'INV-2024-004';

INSERT INTO reservations
  (computer_id, student_name, student_email, reserved_date, start_time, end_time,
   purpose, status, created_by)
SELECT id, 'Alice Mukamana', 'alice@student.rpk.ac.rw',
       '2026-04-12', '14:00:00', '16:00:00', 'Web Development Project', 'Pending', 3
FROM computers WHERE inventory_id = 'INV-2024-001';

-- -----------------------------------------------------------------------------
-- Maintenance jobs (completed rows double as each computer's history)
-- -----------------------------------------------------------------------------
INSERT INTO maintenance_jobs
  (computer_id, job_type, technician, scheduled_date, completed_date, status,
   description, parts, cost, created_by)
SELECT id, 'Routine', 'SAFARI Cyprien', '2024-01-15', '2024-01-15', 'Completed',
       'Dust cleaning, thermal paste replaced', 'Thermal paste', 0.00, 2
FROM computers WHERE inventory_id = 'INV-2024-001';

INSERT INTO maintenance_jobs
  (computer_id, job_type, technician, scheduled_date, completed_date, status,
   description, parts, cost, created_by)
SELECT id, 'Repair', 'SAFARI Cyprien', '2024-03-20', '2024-03-20', 'Completed',
       'RAM slot repaired', 'RAM slot', 12000.00, 2
FROM computers WHERE inventory_id = 'INV-2024-001';

INSERT INTO maintenance_jobs
  (computer_id, job_type, technician, scheduled_date, completed_date, status,
   description, parts, cost, created_by)
SELECT id, 'Routine', 'SAFARI Cyprien', '2024-02-10', '2024-02-10', 'Completed',
       'System update, driver refresh', 'None', 0.00, 2
FROM computers WHERE inventory_id = 'INV-2024-002';

INSERT INTO maintenance_jobs
  (computer_id, job_type, technician, scheduled_date, completed_date, status,
   description, parts, cost, created_by)
SELECT id, 'Routine', 'SAFARI Cyprien', '2026-03-01', '2026-03-01', 'Completed',
       'Firmware update, backups verified', 'None', 0.00, 2
FROM computers WHERE inventory_id = 'INV-2024-005';

INSERT INTO maintenance_jobs
  (computer_id, job_type, technician, scheduled_date, completed_date, status,
   description, parts, cost, created_by)
SELECT id, 'Repair', 'SAFARI Cyprien', '2026-04-10', NULL, 'In Progress',
       'GPU fan replacement', 'GPU Fan 80mm', 15000.00, 2
FROM computers WHERE inventory_id = 'INV-2024-003';

INSERT INTO maintenance_jobs
  (computer_id, job_type, technician, scheduled_date, completed_date, status,
   description, parts, cost, created_by)
SELECT id, 'Routine', 'SAFARI Cyprien', '2026-04-15', NULL, 'Scheduled',
       'Quarterly cleaning and software update', 'Thermal paste', 5000.00, 2
FROM computers WHERE inventory_id = 'INV-2024-001';

INSERT INTO maintenance_jobs
  (computer_id, job_type, technician, scheduled_date, completed_date, status,
   description, parts, cost, created_by)
SELECT id, 'Routine', 'SAFARI Cyprien', '2026-03-20', '2026-03-20', 'Completed',
       'System drivers update, disk cleanup', 'None', 0.00, 2
FROM computers WHERE inventory_id = 'INV-2024-002';

-- -----------------------------------------------------------------------------
-- Usage logs (duration_minutes is computed by the database)
-- -----------------------------------------------------------------------------
INSERT INTO usage_logs
  (computer_id, user_name, log_date, start_time, end_time, purpose, created_by)
SELECT id, 'Jean Baptiste', '2026-04-10', '09:00:00', '11:00:00', 'Lab exercise', 2
FROM computers WHERE inventory_id = 'INV-2024-002';

INSERT INTO usage_logs
  (computer_id, user_name, log_date, start_time, end_time, purpose, created_by)
SELECT id, 'Marie Claire', '2026-04-09', '10:00:00', '12:00:00', 'Assignment', 2
FROM computers WHERE inventory_id = 'INV-2024-001';

INSERT INTO usage_logs
  (computer_id, user_name, log_date, start_time, end_time, purpose, created_by)
SELECT id, 'Eric Habimana', '2026-04-09', '13:00:00', '15:00:00', 'MATLAB practice', 2
FROM computers WHERE inventory_id = 'INV-2024-004';

INSERT INTO usage_logs
  (computer_id, user_name, log_date, start_time, end_time, purpose, created_by)
SELECT id, 'Alice Mukamana', '2026-04-08', '08:00:00', '09:30:00', 'React project', 2
FROM computers WHERE inventory_id = 'INV-2024-001';

INSERT INTO usage_logs
  (computer_id, user_name, log_date, start_time, end_time, purpose, created_by)
SELECT id, 'Jean Baptiste', '2026-04-08', '14:00:00', '16:00:00', 'Database lab', 2
FROM computers WHERE inventory_id = 'INV-2024-002';

INSERT INTO usage_logs
  (computer_id, user_name, log_date, start_time, end_time, purpose, created_by)
SELECT id, 'Solange Nyiraneza', '2026-04-07', '09:00:00', '11:30:00', 'Programming', 2
FROM computers WHERE inventory_id = 'INV-2024-004';

INSERT INTO usage_logs
  (computer_id, user_name, log_date, start_time, end_time, purpose, created_by)
SELECT id, 'Jean Baptiste', '2026-04-07', '13:00:00', '14:00:00', 'Quick test', 2
FROM computers WHERE inventory_id = 'INV-2024-001';
