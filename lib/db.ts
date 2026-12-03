import { getCloudflareContext } from "@opennextjs/cloudflare";

export function db(): D1Database {
  return getCloudflareContext().env.DB;
}

export type Settings = { owner_name: string; address: string; phone: string };
export type Building = {
  id: number; name: string; address: string;
  has_electricity: number; has_water: number; has_gas: number; has_service_charge: number; has_other: number;
};
/** Which charge fields a building uses (no building = all on). */
export type Fields = { electricity: boolean; water: boolean; gas: boolean; service_charge: boolean; other: boolean };
export const ALL_FIELDS: Fields = { electricity: true, water: true, gas: true, service_charge: true, other: true };
export type Tenant = {
  id: number; building_id: number | null; building_name?: string; name: string; phone: string; flat: string;
  rent: number; service_charge: number; active: number; unit_rate: number; meter_start: number;
  has_electricity?: number; has_water?: number; has_gas?: number; has_service_charge?: number; has_other?: number;
};

export function tenantFields(t: Partial<Tenant>): Fields {
  const on = (v: number | undefined) => v === undefined || v === null || v === 1;
  return { electricity: on(t.has_electricity), water: on(t.has_water), gas: on(t.has_gas),
    service_charge: on(t.has_service_charge), other: on(t.has_other) };
}
export type Invoice = {
  id: number; tenant_id: number; month: string; rent: number; electricity: number;
  water: number; gas: number; service_charge: number; other: number; other_note: string;
  previous_due: number; paid: number; meter_prev: number; meter_curr: number; unit_rate: number; note: string; created_at: string;
  tenant_name?: string; flat?: string; phone?: string; building_name?: string; building_address?: string;
};

export function invoiceTotal(i: Invoice) {
  return i.rent + i.electricity + i.water + i.gas + i.service_charge + i.other + i.previous_due;
}

export async function getBuildings() {
  const { results } = await db().prepare("SELECT * FROM buildings ORDER BY id").all<Building>();
  return results;
}

/** Tenant + whether their building bills electricity (no building = yes). */
export async function getTenant(id: number) {
  return db().prepare(
    `SELECT t.*, b.name AS building_name, COALESCE(b.has_electricity, 1) AS has_electricity,
            COALESCE(b.has_water, 1) AS has_water, COALESCE(b.has_gas, 1) AS has_gas,
            COALESCE(b.has_service_charge, 1) AS has_service_charge, COALESCE(b.has_other, 1) AS has_other
     FROM tenants t LEFT JOIN buildings b ON b.id=t.building_id WHERE t.id=?`
  ).bind(id).first<Tenant>();
}

/** Last bill strictly before `month`. */
export async function lastInvoice(tenantId: number, month: string) {
  return db().prepare("SELECT * FROM invoices WHERE tenant_id=? AND month<? ORDER BY month DESC LIMIT 1")
    .bind(tenantId, month).first<Invoice>();
}

/** Previous meter reading for `month`: last metered bill's current reading, else tenant's start reading. */
export async function previousReading(t: Tenant, month: string) {
  const r = await db().prepare(
    "SELECT meter_curr FROM invoices WHERE tenant_id=? AND month<? AND meter_curr>0 ORDER BY month DESC LIMIT 1"
  ).bind(t.id, month).first<{ meter_curr: number }>();
  return r?.meter_curr ?? t.meter_start ?? 0;
}

/** Unpaid amount carried from last month's bill. */
export async function previousDue(tenantId: number, month: string) {
  const last = await lastInvoice(tenantId, month);
  return last ? Math.max(0, invoiceTotal(last) - last.paid) : 0;
}

/**
 * Re-link a tenant's meter readings month by month so each bill's "previous reading" is the
 * prior metered bill's current reading (first one starts from tenant.meter_start).
 * Recomputes electricity for metered bills (rate > 0). Run after any reading/bill/tenant change.
 */
export async function syncMeterChain(tenantId: number) {
  const t = await db().prepare("SELECT meter_start FROM tenants WHERE id=?").bind(tenantId).first<{ meter_start: number }>();
  if (!t) return;
  const { results } = await db().prepare(
    "SELECT id, meter_prev, meter_curr, unit_rate, electricity FROM invoices WHERE tenant_id=? AND meter_curr>0 ORDER BY month"
  ).bind(tenantId).all<Pick<Invoice, "id" | "meter_prev" | "meter_curr" | "unit_rate" | "electricity">>();
  // start from tenant's starting reading; if none set, trust the first bill's own previous reading
  let prev = t.meter_start > 0 ? t.meter_start : (results[0]?.meter_prev ?? 0);
  const updates: D1PreparedStatement[] = [];
  for (const i of results) {
    const elec = i.unit_rate > 0 && i.meter_curr >= prev ? Math.round((i.meter_curr - prev) * i.unit_rate) : i.electricity;
    if (i.meter_prev !== prev || elec !== i.electricity) {
      updates.push(db().prepare("UPDATE invoices SET meter_prev=?, electricity=? WHERE id=?").bind(prev, elec, i.id));
    }
    prev = i.meter_curr;
  }
  if (updates.length) await db().batch(updates);
}

/**
 * Carry unpaid balances forward: each bill's previous_due = previous bill's (total − paid), never negative.
 * The tenant's first bill keeps its own previous_due (opening balance typed by the user).
 * Must run in month order because each total includes the carried amount.
 */
export async function syncDueChain(tenantId: number) {
  const { results } = await db().prepare("SELECT * FROM invoices WHERE tenant_id=? ORDER BY month").bind(tenantId).all<Invoice>();
  const updates: D1PreparedStatement[] = [];
  for (let k = 1; k < results.length; k++) {
    const before = results[k - 1];
    const carried = Math.max(0, invoiceTotal(before) - before.paid);
    if (results[k].previous_due !== carried) {
      results[k].previous_due = carried; // later bills use the corrected total
      updates.push(db().prepare("UPDATE invoices SET previous_due=? WHERE id=?").bind(carried, results[k].id));
    }
  }
  if (updates.length) await db().batch(updates);
}

/** Re-sync everything that flows month to month for a tenant: meter readings, then balances. */
export async function syncTenant(tenantId: number) {
  await syncMeterChain(tenantId);
  await syncDueChain(tenantId);
}
