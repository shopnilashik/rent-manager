-- building-level switch: does this building bill electricity?
ALTER TABLE buildings ADD COLUMN has_electricity INTEGER NOT NULL DEFAULT 1;
-- per-tenant electricity unit rate and the meter reading to start from (used until first metered bill)
ALTER TABLE tenants ADD COLUMN unit_rate REAL NOT NULL DEFAULT 0;
ALTER TABLE tenants ADD COLUMN meter_start INTEGER NOT NULL DEFAULT 0;
