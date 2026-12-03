CREATE TABLE IF NOT EXISTS buildings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
ALTER TABLE tenants ADD COLUMN building_id INTEGER REFERENCES buildings(id);
CREATE INDEX IF NOT EXISTS idx_tenants_building ON tenants(building_id);
