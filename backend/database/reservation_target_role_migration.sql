USE lab_management;

ALTER TABLE reservations
  ADD COLUMN reserved_for_role ENUM('student', 'staff') NOT NULL DEFAULT 'student'
  AFTER student_email;

UPDATE reservations r
JOIN users u ON u.id = r.created_by
SET r.reserved_for_role = u.role
WHERE u.role IN ('student', 'staff');
