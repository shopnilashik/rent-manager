import { ALL_FIELDS, db, getBuildings, getTenant, invoiceTotal, previousReading, tenantFields, type Invoice, type Tenant } from "@/lib/db";
import { createInvoice } from "@/lib/actions";
import InvoiceFields from "../invoice-fields";
import { getT } from "@/lib/lang";
import MonthPicker from "../../month-picker";
import AutoSelect from "../../auto-select";

export const dynamic = "force-dynamic";

export default async function NewInvoice({ searchParams }: { searchParams: Promise<{ tenant?: string; month?: string; b?: string; err?: string }> }) {
  const sp = await searchParams;
  const T = await getT();
  const { t: tr } = T;
  const month = sp.month || new Date().toISOString().slice(0, 7);
  const { results: tenants } = await db().prepare("SELECT * FROM tenants WHERE active=1 ORDER BY flat, name").all<Tenant>();
  const buildings = await getBuildings();
  const picked = tenants.find((x) => String(x.id) === sp.tenant);
  // building first: from URL, else the picked tenant's, else the only one
  const b = sp.b ?? (picked ? String(picked.building_id ?? "0") : buildings.length === 1 ? String(buildings[0].id) : "");
  const inB = (x: Tenant) => b === "0" ? !buildings.some((y) => y.id === x.building_id) : String(x.building_id) === b;
  const list = b ? tenants.filter(inB) : [];
  const t = picked && inB(picked) ? picked : undefined;
  const orphans = tenants.some((x) => !buildings.some((y) => y.id === x.building_id));

  let prevDue = 0, meterPrev = 0, unitRate = 0, fields = ALL_FIELDS, dueLocked = false;
  if (t) {
    const full = (await getTenant(t.id))!;
    fields = tenantFields(full);
    meterPrev = await previousReading(full, month);
    unitRate = full.unit_rate;
    const last = await db().prepare("SELECT * FROM invoices WHERE tenant_id=? AND month<? ORDER BY month DESC LIMIT 1")
      .bind(t.id, month).first<Invoice>();
    if (last) {
      prevDue = Math.max(0, invoiceTotal(last) - last.paid);
      dueLocked = true;
      unitRate = unitRate || last.unit_rate;
    }
  }

  return (
    <div className="card">
      <h1>{tr("নতুন বিল", "New bill")}</h1>
      <form className="row" style={{ marginBottom: 18 }}>
        <label>{tr("বিল্ডিং", "Building")}
          <AutoSelect name="b" defaultValue={b} required key={b}>
            <option value="" disabled>— {tr("বিল্ডিং বাছুন", "Pick building")} —</option>
            {buildings.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            {orphans && <option value="0">{tr("বিল্ডিং ছাড়া", "No building")}</option>}
          </AutoSelect>
        </label>
        <label>{tr("ভাড়াটিয়া", "Tenant")}
          <AutoSelect name="tenant" defaultValue={t?.id ?? ""} required disabled={!b} key={`${b}-${t?.id}`}>
            <option value="" disabled>— {b ? tr("নির্বাচন করুন", "Select") : tr("আগে বিল্ডিং বাছুন", "Pick building first")} —</option>
            {list.map((x) => <option key={x.id} value={x.id}>{x.flat ? `${x.flat} — ` : ""}{x.name}</option>)}
          </AutoSelect>
        </label>
        <label>{tr("মাস", "Month")}<MonthPicker value={month} lang={T.lang} /></label>
        <button className="ghost">{tr("লোড করুন", "Load")}</button>
      </form>
      {b && list.length === 0 && tenants.length > 0 && <p className="muted">{tr("এই বিল্ডিংয়ে কোনো সক্রিয় ভাড়াটিয়া নেই", "No active tenants in this building")}</p>}
      {sp.err === "reading" && <p style={{ color: "var(--red)" }}>{tr("বর্তমান রিডিং আগের রিডিংয়ের চেয়ে কম — বিল তৈরি হয়নি।", "Current reading is lower than the previous one — bill not created.")}</p>}
      {tenants.length === 0 && <p><a href="/tenants">{tr("আগে ভাড়াটিয়া যোগ করুন", "Add a tenant first")}</a></p>}
      {t && (
        <form action={createInvoice} className="grid" key={`${t.id}-${month}`}>
          <input type="hidden" name="tenant_id" value={t.id} />
          <input type="hidden" name="month" value={month} />
          <InvoiceFields d={{
            rent: t.rent, electricity: 0, water: 0, gas: 0, service_charge: fields.service_charge ? t.service_charge : 0, other: 0,
            other_note: "", previous_due: prevDue, paid: 0, note: "", meter_prev: meterPrev, meter_curr: 0, unit_rate: unitRate,
          }} fields={fields} dueLocked={dueLocked} T={T} />
          <div><button>{tr("বিল তৈরি করুন", "Create bill")}</button></div>
        </form>
      )}
    </div>
  );
}
