"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, getTenant, invoiceTotal, previousDue, previousReading, syncTenant, type Invoice } from "./db";
import { parseNum } from "./bn";

// ---------- activity log ----------
type Kind = "bill_created" | "bill_updated" | "bill_deleted" | "payment" | "tenant_added" | "tenant_updated" | "tenant_active" | "tenant_inactive";
function logStmt(tenantId: number | null, kind: Kind, o: { invoiceId?: number | null; month?: string | null; amount?: number; detail?: string } = {}) {
  return db().prepare("INSERT INTO activity (tenant_id, invoice_id, month, kind, amount, detail) VALUES (?,?,?,?,?,?)")
    .bind(tenantId, o.invoiceId ?? null, o.month ?? null, kind, Math.round(o.amount ?? 0), o.detail ?? "");
}
const log = (...a: Parameters<typeof logStmt>) => logStmt(...a).run();
const billRow = (id: number) => db().prepare("SELECT * FROM invoices WHERE id=?").bind(id).first<Invoice>();
/** Log a change of paid amount on a bill (positive = money received). */
async function logPaid(before: Invoice | null, paidNow: number) {
  if (!before || paidNow === before.paid) return;
  await log(before.tenant_id, "payment", { invoiceId: before.id, month: before.month, amount: paidNow - before.paid, detail: `total:${paidNow}` });
}

const num = (f: FormData, k: string) => Math.max(0, Math.round(parseNum(f.get(k))));
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function saveSettings(f: FormData) {
  await db().prepare("UPDATE settings SET owner_name=?, address=?, phone=? WHERE id=1")
    .bind(str(f, "owner_name"), str(f, "address"), str(f, "phone")).run();
  revalidatePath("/", "layout");
  redirect("/");
}

export async function saveTenant(f: FormData) {
  const id = str(f, "id");
  const b = num(f, "building_id");
  const vals = [str(f, "name"), str(f, "phone"), str(f, "flat"), num(f, "rent"), num(f, "service_charge"), b || null,
    Math.max(0, parseNum(f.get("unit_rate"))), num(f, "meter_start")];
  if (!vals[0]) throw new Error("নাম দিন");
  if (id) {
    await db().prepare("UPDATE tenants SET name=?, phone=?, flat=?, rent=?, service_charge=?, building_id=?, unit_rate=?, meter_start=? WHERE id=?")
      .bind(...vals, Number(id)).run();
    await log(Number(id), "tenant_updated", { amount: vals[3] as number, detail: `rent:${vals[3]}` });
    await syncTenant(Number(id));
  } else {
    const r = await db().prepare("INSERT INTO tenants (name, phone, flat, rent, service_charge, building_id, unit_rate, meter_start) VALUES (?,?,?,?,?,?,?,?) RETURNING id")
      .bind(...vals).first<{ id: number }>();
    if (r) await log(r.id, "tenant_added", { amount: vals[3] as number, detail: `rent:${vals[3]}` });
  }
  revalidatePath("/tenants");
  redirect(b ? `/tenants?b=${b}` : "/tenants");
}

export async function toggleTenant(f: FormData) {
  const r = await db().prepare("UPDATE tenants SET active = 1 - active WHERE id=? RETURNING id, active").bind(num(f, "id")).first<{ id: number; active: number }>();
  if (r) await log(r.id, r.active ? "tenant_active" : "tenant_inactive");
  revalidatePath("/tenants");
}

export async function createInvoice(f: FormData) {
  const tenantId = num(f, "tenant_id");
  const month = str(f, "month");
  const exists = await db().prepare("SELECT id FROM invoices WHERE tenant_id=? AND month=?")
    .bind(tenantId, month).first<{ id: number }>();
  if (exists) redirect(`/invoices/${exists.id}`);
  if (badReading(f)) redirect(`/invoices/new?tenant=${tenantId}&month=${month}&err=reading`);
  const v = invoiceValues(f);
  const r = await db().prepare(
    `INSERT INTO invoices (tenant_id, month, ${INV_COLS.join(", ")}) VALUES (?,?,${INV_COLS.map(() => "?").join(",")}) RETURNING id`
  ).bind(tenantId, month, ...v).first<{ id: number }>();
  await syncTenant(tenantId);
  const made = await billRow(r!.id);
  if (made) {
    await log(tenantId, "bill_created", { invoiceId: made.id, month, amount: invoiceTotal(made) });
    if (made.paid > 0) await log(tenantId, "payment", { invoiceId: made.id, month, amount: made.paid, detail: `total:${made.paid}` });
  }
  revalidatePath("/");
  redirect(`/invoices/${r!.id}`);
}

const INV_COLS = ["rent", "electricity", "water", "gas", "service_charge", "other", "other_note",
  "previous_due", "paid", "note", "meter_prev", "meter_curr", "unit_rate"];

/** A current reading below the previous one would be silently dropped — refuse instead. */
const badReading = (f: FormData) => num(f, "meter_curr") > 0 && num(f, "meter_curr") < num(f, "meter_prev");

function invoiceValues(f: FormData) {
  const meterPrev = num(f, "meter_prev"), meterCurr = num(f, "meter_curr");
  const rate = Math.max(0, parseNum(f.get("unit_rate")));
  const hasReading = meterCurr > 0 && meterCurr >= meterPrev;   // keep readings even with no rate, so next month's "previous" is right
  const metered = hasReading && rate > 0;
  const electricity = metered ? Math.round((meterCurr - meterPrev) * rate) : num(f, "electricity");
  return [num(f, "rent"), electricity, num(f, "water"), num(f, "gas"), num(f, "service_charge"),
    num(f, "other"), str(f, "other_note"), num(f, "previous_due"), num(f, "paid"), str(f, "note"),
    hasReading ? meterPrev : 0, hasReading ? meterCurr : 0, metered ? rate : 0];
}

export async function updateInvoice(f: FormData) {
  const id = num(f, "id");
  if (badReading(f)) redirect(`/invoices/${id}/edit?err=reading`);
  const before = await billRow(id);
  await db().prepare(`UPDATE invoices SET ${INV_COLS.map((c) => `${c}=?`).join(", ")} WHERE id=?`)
    .bind(...invoiceValues(f), id).run();
  if (before) {
    await syncTenant(before.tenant_id);
    const after = await billRow(id);
    if (after) {
      if (invoiceTotal(after) !== invoiceTotal(before) || after.electricity !== before.electricity)
        await log(after.tenant_id, "bill_updated", { invoiceId: id, month: after.month, amount: invoiceTotal(after), detail: `old:${invoiceTotal(before)}` });
      await logPaid(before, after.paid);
    }
  }
  revalidatePath("/");
  redirect(`/invoices/${id}`);
}

async function syncInvoiceTenant(id: number) {
  const row = await db().prepare("SELECT tenant_id FROM invoices WHERE id=?").bind(id).first<{ tenant_id: number }>();
  if (row) await syncTenant(row.tenant_id);
}

export async function updatePaid(f: FormData) {
  const id = num(f, "id");
  const before = await billRow(id);
  await db().prepare("UPDATE invoices SET paid=? WHERE id=?").bind(num(f, "paid"), id).run();
  await logPaid(before, num(f, "paid"));
  await syncInvoiceTenant(id);
  revalidatePath(`/invoices/${id}`);
  revalidatePath("/");
}

export async function deleteInvoice(f: FormData) {
  const row = await billRow(num(f, "id"));
  if (row) await log(row.tenant_id, "bill_deleted", { invoiceId: row.id, month: row.month, amount: invoiceTotal(row), detail: row.paid ? `paid:${row.paid}` : "" });
  await db().prepare("DELETE FROM invoices WHERE id=?").bind(num(f, "id")).run();
  if (row) await syncTenant(row.tenant_id);
  revalidatePath("/");
  redirect("/");
}

const FLAG_NAMES = ["has_electricity", "has_water", "has_gas", "has_service_charge", "has_other"] as const;
const flags = (f: FormData) => FLAG_NAMES.map((k) => (f.get(k) ? 1 : 0));

export async function saveBuilding(f: FormData) {
  const id = num(f, "id");
  const name = str(f, "name");
  if (!name) throw new Error("বিল্ডিংয়ের নাম দিন");
  if (id) {
    await db().prepare("UPDATE buildings SET name=?, address=?, has_electricity=?, has_water=?, has_gas=?, has_service_charge=?, has_other=? WHERE id=?").bind(name, str(f, "address"), ...flags(f), id).run();
  } else {
    await db().prepare("INSERT INTO buildings (name, address, has_electricity, has_water, has_gas, has_service_charge, has_other) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(name, str(f, "address"), ...flags(f)).run();
  }
  revalidatePath("/", "layout");
  redirect("/settings");
}

export async function deleteBuilding(f: FormData) {
  const id = num(f, "id");
  const used = await db().prepare("SELECT COUNT(*) AS c FROM tenants WHERE building_id=?").bind(id).first<{ c: number }>();
  if (used && used.c > 0) redirect("/settings?err=inuse");
  await db().prepare("DELETE FROM buildings WHERE id=?").bind(id).run();
  revalidatePath("/", "layout");
  redirect("/settings");
}

// ---------- dashboard quick actions ----------

const back = (f: FormData, err?: string) => {
  const q = new URLSearchParams();
  if (err) { q.set("err", err); q.set("et", str(f, "tenant_id")); }
  if (str(f, "month")) q.set("month", str(f, "month"));
  if (str(f, "b")) q.set("b", str(f, "b"));
  return `/?${q}#t${str(f, "tenant_id")}`;
};

async function createBasicInvoice(tenantId: number, month: string, extra: Partial<Invoice> = {}) {
  const t = await getTenant(tenantId);
  if (!t) throw new Error("ভাড়াটিয়া পাওয়া যায়নি");
  const due = await previousDue(t.id, month);
  const v = { rent: t.rent, service_charge: t.has_service_charge === 0 ? 0 : t.service_charge, previous_due: due, electricity: 0,
    meter_prev: 0, meter_curr: 0, unit_rate: 0, ...extra };
  const made = await db().prepare(
    `INSERT INTO invoices (tenant_id, month, rent, service_charge, previous_due, electricity, meter_prev, meter_curr, unit_rate)
     VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(tenant_id, month) DO NOTHING RETURNING *`
  ).bind(t.id, month, v.rent, v.service_charge, v.previous_due, v.electricity, v.meter_prev, v.meter_curr, v.unit_rate).first<Invoice>();
  if (made) await log(t.id, "bill_created", { invoiceId: made.id, month, amount: invoiceTotal(made) });
}

/** Dashboard: type current meter reading → electricity = (curr − prev) × tenant rate; creates bill if missing. */
export async function saveReading(f: FormData) {
  const tenantId = num(f, "tenant_id"), month = str(f, "month"), curr = num(f, "reading");
  const t = await getTenant(tenantId);
  if (!t) throw new Error("ভাড়াটিয়া পাওয়া যায়নি");
  const existing = await db().prepare("SELECT * FROM invoices WHERE tenant_id=? AND month=?").bind(tenantId, month).first<Invoice>();
  const prev = await previousReading(t, month);
  const rate = existing?.unit_rate || t.unit_rate;
  if (curr < prev) redirect(back(f, "reading"));
  const electricity = Math.round((curr - prev) * rate);
  if (existing) {
    await db().prepare("UPDATE invoices SET meter_prev=?, meter_curr=?, unit_rate=?, electricity=? WHERE id=?")
      .bind(prev, curr, rate, electricity, existing.id).run();
  } else {
    await createBasicInvoice(tenantId, month, { meter_prev: prev, meter_curr: curr, unit_rate: rate, electricity });
  }
  await syncTenant(tenantId);
  revalidatePath("/");
  redirect(back(f));
}

/** Dashboard: set paid amount; "full" marks whole bill paid. */
export async function setPaid(f: FormData) {
  const id = num(f, "id");
  const before = await billRow(id);
  const amount = f.get("full") && before ? invoiceTotal(before) : num(f, "paid");
  await db().prepare("UPDATE invoices SET paid=? WHERE id=?").bind(amount, id).run();
  await logPaid(before, amount);
  await syncInvoiceTenant(id);
  revalidatePath("/"); // re-renders the dashboard in place — no reload, scroll kept
}

/** Dashboard: create rent-only bills for everyone without one this month in buildings that don't bill electricity. */
export async function createRentBills(f: FormData) {
  const month = str(f, "month"), b = str(f, "b");
  const { results } = await db().prepare(
    `SELECT t.id FROM tenants t LEFT JOIN buildings bl ON bl.id=t.building_id
     WHERE t.active=1 AND COALESCE(bl.has_electricity,1)=0 ${b ? "AND t.building_id=?" : ""}
       AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.tenant_id=t.id AND i.month=?)`
  ).bind(...(b ? [Number(b), month] : [month])).all<{ id: number }>();
  for (const r of results) { await createBasicInvoice(r.id, month); await syncTenant(r.id); }
  revalidatePath("/");
  redirect(back(f).replace(/#.*$/, ""));
}

// ---------- backup ----------

export async function restoreBackup(f: FormData) {
  const { restoreAll } = await import("./backup");
  const file = f.get("file");
  if (!f.get("confirm")) redirect("/settings?err=confirm#backup");
  if (!(file instanceof File) || file.size === 0) redirect("/settings?err=nofile#backup");
  let ok = true;
  try { await restoreAll(JSON.parse(await file.text())); } catch { ok = false; }
  revalidatePath("/", "layout");
  redirect(ok ? "/settings?ok=restored#backup" : "/settings?err=badfile#backup");
}
