-- per-building switches for which charges appear on bills (electricity already has has_electricity)
ALTER TABLE buildings ADD COLUMN has_water INTEGER NOT NULL DEFAULT 1;
ALTER TABLE buildings ADD COLUMN has_gas INTEGER NOT NULL DEFAULT 1;
ALTER TABLE buildings ADD COLUMN has_service_charge INTEGER NOT NULL DEFAULT 1;
ALTER TABLE buildings ADD COLUMN has_other INTEGER NOT NULL DEFAULT 1;
