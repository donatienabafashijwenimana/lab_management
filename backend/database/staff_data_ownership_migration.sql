-- Add ownership tracking to software installations in an existing database.
USE lab_management;

ALTER TABLE software_installations
  ADD COLUMN created_by INT UNSIGNED NULL AFTER technician,
  ADD KEY idx_si_created_by (created_by),
  ADD CONSTRAINT fk_si_created_by
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;
