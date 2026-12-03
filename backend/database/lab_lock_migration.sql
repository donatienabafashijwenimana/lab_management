USE lab_management;

ALTER TABLE laboratories
  ADD COLUMN is_locked BOOLEAN NOT NULL DEFAULT FALSE AFTER operational_status;
