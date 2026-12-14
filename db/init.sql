-- SmartPark : schéma + données initiales.
-- Idempotent : peut être relancé sans erreur ni doublon (npm run init-db).

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS zones (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code CHAR(1) NOT NULL UNIQUE,
  nom VARCHAR(100) NOT NULL,
  tarif_jour DECIMAL(6,2) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS places (
  id INT AUTO_INCREMENT PRIMARY KEY,
  zone_id INT NOT NULL,
  code VARCHAR(5) NOT NULL UNIQUE,
  type ENUM('Standard', 'Électrique', 'PMR') NOT NULL DEFAULT 'Standard',
  CONSTRAINT fk_place_zone FOREIGN KEY (zone_id) REFERENCES zones(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reservations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  place_id INT NOT NULL,
  nom VARCHAR(100) NOT NULL,
  immatriculation VARCHAR(20) NOT NULL,
  email VARCHAR(150),
  date DATE NOT NULL,
  montant DECIMAL(6,2) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reservation_place FOREIGN KEY (place_id) REFERENCES places(id),
  CONSTRAINT uq_place_date UNIQUE (place_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Données initiales
INSERT IGNORE INTO zones (id, code, nom, tarif_jour) VALUES
  (1, 'A', 'Niveau A — Couvert', 12.00),
  (2, 'B', 'Niveau B — Couvert', 10.00),
  (3, 'C', 'Extérieur', 6.00);

-- 12 places par zone : A1 … A12, B1 … B12, C1 … C12
INSERT IGNORE INTO places (zone_id, code, type)
WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < 12)
SELECT z.id, CONCAT(z.code, n.i),
       CASE WHEN n.i = 1 THEN 'PMR' WHEN n.i >= 11 THEN 'Électrique' ELSE 'Standard' END
FROM zones z CROSS JOIN n;
