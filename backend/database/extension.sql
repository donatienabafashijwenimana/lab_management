USE lab_management;

CREATE TABLE IF NOT EXISTS laboratories (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  building VARCHAR(120) NOT NULL,
  room_number VARCHAR(40) NOT NULL,
  description TEXT NULL,
  capacity INT UNSIGNED NOT NULL DEFAULT 1,
  responsible_technician VARCHAR(120) NULL,
  opening_time TIME NOT NULL DEFAULT '08:00:00',
  closing_time TIME NOT NULL DEFAULT '17:00:00',
  operational_status ENUM('Operational','Under Maintenance','Closed') NOT NULL DEFAULT 'Operational',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_laboratories_room (building, room_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS software_installations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  computer_id INT UNSIGNED NOT NULL,
  software_name VARCHAR(120) NOT NULL,
  version VARCHAR(80) NOT NULL DEFAULT '',
  category VARCHAR(80) NOT NULL DEFAULT 'General',
  license_type VARCHAR(80) NOT NULL DEFAULT 'Open Source',
  installation_date DATE NOT NULL,
  license_expiry DATE NULL,
  status ENUM('Installed','Needs Update','Uninstalled') NOT NULL DEFAULT 'Installed',
  technician VARCHAR(120) NOT NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_software_installation (computer_id, software_name, version),
  KEY idx_si_created_by (created_by),
  CONSTRAINT fk_si_computer FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE,
  CONSTRAINT fk_si_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS incidents (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  computer_id INT UNSIGNED NOT NULL,
  problem_category VARCHAR(80) NOT NULL,
  description TEXT NOT NULL,
  incident_date DATE NOT NULL,
  severity ENUM('Low','Medium','High','Critical') NOT NULL DEFAULT 'Medium',
  status ENUM('Reported','Under Investigation','In Progress','Resolved','Closed') NOT NULL DEFAULT 'Reported',
  assigned_technician VARCHAR(120) NULL,
  resolution_details TEXT NULL,
  evidence_path VARCHAR(255) NULL,
  reported_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_incidents_computer (computer_id),
  KEY idx_incidents_status (status),
  CONSTRAINT fk_incidents_computer FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE,
  CONSTRAINT fk_incidents_reporter FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO laboratories (name, building, room_number, description, capacity, responsible_technician)
VALUES
 ('Main Laboratory','Administration Block','Lab A','Primary teaching laboratory',30,'SAFARI Cyprien'),
 ('Digital Skills Laboratory','ICT Block','Lab B','Programming and digital skills laboratory',24,'SAFARI Cyprien'),
 ('Server Room','ICT Block','Server Room','Systems and network infrastructure',10,'SAFARI Cyprien');

