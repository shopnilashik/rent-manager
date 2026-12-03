import Link from "next/link";
import { notFound } from "next/navigation";
import { db, getTenant, previousReading, tenantFields, type Invoice, type Tenant } from "@/lib/db";
import { updateInvoice } from "@/lib/actions";
import { getT } from "@/lib/lang";
import InvoiceFields from "../../invoice-fields";

export const dynamic = "force-dynamic";

export default async function EditInvoice({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  const T = await getT();
  const { t } = T;
  const i = await db().prepare(
    `SELECT i.*, t.name AS tenant_name, t.flat, COALESCE(b.has_electricity, 1) AS has_electricity,
            COALESCE(b.has_water, 1) AS has_water, COALESCE(b.has_gas, 1) AS has_gas,
            COALESCE(b.has_service_charge, 1) AS has_service_charge, COALESCE(b.has_other, 1) AS has_other,
            EXISTS (SELECT 1 FROM invoices e WHERE e.tenant_id=i.tenant_id AND e.month<i.month) AS has_earlier
     FROM invoices i JOIN tenants t ON t.id=i.tenant_id LEFT JOIN buildings b ON b.id=t.building_id WHERE i.id=?`
  ).bind(Number(id)).first<Invoice & Partial<Tenant> & { has_earlier: number }>();
  if (!i) notFound();
  // bill saved without readings (direct amount): pre-fill previous reading & rate from the tenant
  if (!i.meter_curr) {
    const tn = await getTenant(i.tenant_id);
    if (tn) { i.meter_prev = await previousReading(tn, i.month); i.unit_rate = i.unit_rate || tn.unit_rate; }
  }
  return (
    <div className="card">
      <h1>{t("বিল এডিট", "Edit bill")}</h1>
      <p style={{ marginTop: -6, color: "var(--mut)" }}>{i.tenant_name} · {i.flat} · {T.month(i.month)}</p>
      {err === "reading" && <p style={{ color: "var(--red)" }}>{t("বর্তমান রিডিং আগের রিডিংয়ের চেয়ে কম — সংরক্ষণ হয়নি।", "Current reading is lower than the previous one — not saved.")}</p>}
      <form action={updateInvoice} className="grid">
        <input type="hidden" name="id" value={i.id} />
        <InvoiceFields d={i} T={T} dueLocked={!!i.has_earlier} fields={(() => {
          // never hide a charge this bill already has, even if the building switched it off later
          const f = tenantFields(i);
          return { electricity: f.electricity || i.electricity > 0 || i.meter_curr > 0, water: f.water || i.water > 0,
            gas: f.gas || i.gas > 0, service_charge: f.service_charge || i.service_charge > 0, other: f.other || i.other > 0 };
        })()} />
        <div className="row">
          <button>{t("সংরক্ষণ", "Save")}</button>
          <Link className="btn ghost" href={`/invoices/${i.id}`}>{t("বাতিল", "Cancel")}</Link>
        </div>
      </form>
    </div>
  );
}
