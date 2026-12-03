-- For existing databases created before laboratory assignments were added.
-- Fresh installations already create this column in schema.sql; do not run this
-- migration after a fresh schema import.
USE lab_management;

ALTER TABLE computers
  ADD COLUMN laboratory_id INT UNSIGNED DEFAULT NULL AFTER location,
  ADD KEY idx_computers_laboratory (laboratory_id),
  ADD CONSTRAINT fk_computers_laboratory
    FOREIGN KEY (laboratory_id) REFERENCES laboratories (id) ON DELETE SET NULL;

INSERT IGNORE INTO laboratories (name, building, room_number, description, capacity)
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
