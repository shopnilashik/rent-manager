-- Activity log: every bill / payment / tenant change, per tenant.
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER,
  invoice_id INTEGER,
  month TEXT,
  kind TEXT NOT NULL,          -- bill_created | bill_updated | bill_deleted | payment | tenant_added | tenant_updated | tenant_active | tenant_inactive
  amount INTEGER NOT NULL DEFAULT 0,   -- payment: change in paid (can be negative); bill: bill total
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_activity_tenant ON activity(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_activity_time ON activity(created_at);

-- Backfill from existing data (exact payment dates unknown → bill date, marked as old)
INSERT INTO activity (tenant_id, kind, detail, created_at)
  SELECT id, 'tenant_added', '', created_at FROM tenants;
INSERT INTO activity (tenant_id, invoice_id, month, kind, amount, detail, created_at)
  SELECT tenant_id, id, month, 'bill_created',
         rent+electricity+water+gas+service_charge+other+previous_due, '', created_at FROM invoices;
INSERT INTO activity (tenant_id, invoice_id, month, kind, amount, detail, created_at)
  SELECT tenant_id, id, month, 'payment', paid, 'old', created_at FROM invoices WHERE paid > 0;
