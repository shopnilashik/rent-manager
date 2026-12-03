import Link from "next/link";
import { db, getBuildings, type Tenant } from "@/lib/db";
import BuildingTabs from "../building-tabs";
import { saveTenant, toggleTenant } from "@/lib/actions";
import { getT } from "@/lib/lang";

export const dynamic = "force-dynamic";

const numIn = { type: "text", autoComplete: "off" } as const;

export default async function Tenants({ searchParams }: { searchParams: Promise<{ edit?: string; new?: string; b?: string }> }) {
  const sp = await searchParams;
  const { t, n, money } = await getT();
  const buildings = await getBuildings();
  const b = sp.b ?? "";
  const { results: all } = await db().prepare(
    `SELECT t.*, b.name AS building_name FROM tenants t LEFT JOIN buildings b ON b.id=t.building_id
     ORDER BY t.active DESC, t.building_id, t.flat, t.name`
  ).all<Tenant>();
  // payment summary per tenant: last payment + current due (latest bill)
  const { results: pay } = await db().prepare(
    `SELECT t.id,
       (SELECT amount FROM activity a WHERE a.tenant_id=t.id AND a.kind='payment' AND a.amount>0 ORDER BY a.created_at DESC, a.id DESC LIMIT 1) AS last_amt,
       (SELECT created_at FROM activity a WHERE a.tenant_id=t.id AND a.kind='payment' AND a.amount>0 ORDER BY a.created_at DESC, a.id DESC LIMIT 1) AS last_at,
       (SELECT detail FROM activity a WHERE a.tenant_id=t.id AND a.kind='payment' AND a.amount>0 ORDER BY a.created_at DESC, a.id DESC LIMIT 1) AS last_detail,
       (SELECT COALESCE(SUM(paid),0) FROM invoices i WHERE i.tenant_id=t.id) AS paid_sum,
       (SELECT rent+electricity+water+gas+service_charge+other+previous_due-paid FROM invoices i WHERE i.tenant_id=t.id ORDER BY month DESC LIMIT 1) AS due
     FROM tenants t`
  ).all<{ id: number; last_amt: number | null; last_at: string | null; last_detail: string | null; paid_sum: number; due: number | null }>();
  const payOf = (id: number) => pay.find((p) => p.id === id);
  const day = (s: string) => { const d = new Date(new Date(s.replace(" ", "T") + "Z").getTime() + 6 * 3600e3).toISOString(); return n(`${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`); };
  const results = b ? all.filter((x) => String(x.building_id) === b) : all;
  const tn = all.find((x) => String(x.id) === sp.edit);
  const defaultBuilding = tn?.building_id ?? (b ? Number(b) : buildings.length === 1 ? buildings[0].id : "");
  const showForm = !!tn || sp.new === "1" || results.length === 0;
  const active = results.filter((x) => x.active);
  const totalRent = active.reduce((a, x) => a + x.rent + x.service_charge, 0);
  const L = { flat: t("ফ্ল্যাট", "Flat"), name: t("নাম", "Name"), phone: t("মোবাইল", "Phone"), rent: t("ভাড়া", "Rent") };

  return (
    <>
      <BuildingTabs buildings={buildings} b={b} path="/tenants" allLabel={t("সব বিল্ডিং", "All buildings")} />
      <div className="card table-wrap">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
          <div>
            <h1 style={{ margin: 0 }}>{t("ভাড়াটিয়া তালিকা", "Tenants")}</h1>
            <div className="mut" style={{ fontSize: 14 }}>
              {t("সক্রিয়", "Active")} {n(active.length)} · {t("মাসিক মোট", "monthly total")} {money(totalRent)}
            </div>
          </div>
          {!showForm && <Link className="btn" href={`/tenants?new=1${b ? `&b=${b}` : ""}#form`}>+ {t("নতুন ভাড়াটিয়া", "New tenant")}</Link>}
        </div>
        {buildings.length === 0 && <p>{t("টিপস: দুই বা তার বেশি বাড়ি থাকলে আগে", "Tip: with two or more buildings, first")} <Link href="/settings">{t("সেটিংসে বিল্ডিং যোগ করুন", "add buildings in Settings")}</Link>.</p>}
        {results.length === 0 && <p>{t("এখনো কোনো ভাড়াটিয়া নেই।", "No tenants yet.")}</p>}
        {results.length > 0 && <table className="resp">
          <thead><tr><th>{L.flat}</th><th>{L.name}</th><th>{L.phone}</th><th className="r">{L.rent}</th><th>{t("পরিশোধ", "Payments")}</th><th></th></tr></thead>
          <tbody>
            {results.map((x) => (
              <tr key={x.id} style={{ opacity: x.active ? 1 : 0.5 }}>
                <td data-label={L.flat}>{x.flat}</td>
                <td data-label={L.name}>{x.name}{!b && x.building_name && buildings.length > 1 && <span className="tag">{x.building_name}</span>}</td>
                <td data-label={L.phone}>{x.phone ? <a href={`tel:${x.phone}`}>{x.phone}</a> : "—"}</td>
                <td data-label={L.rent} className="r">{money(x.rent)}{x.unit_rate > 0 && <div className="sm mut">⚡ ৳{n(x.unit_rate)}/{t("ইউনিট", "unit")}</div>}</td>
                <td data-label={t("পরিশোধ", "Payments")}>
                  {(() => {
                    const p = payOf(x.id);
                    if (!p || (p.last_amt == null && p.due == null)) return <span className="mut sm">—</span>;
                    return (
                      <Link href={`/history?tenant=${x.id}&kind=payment`} className="pay-sum">
                        {p.last_amt != null && <div className="sm">💰 {money(p.last_amt)} <span className="mut">· {p.last_detail === "old" ? t("আগে", "earlier") : day(p.last_at!)}</span></div>}
                        <div className="sm mut">{t("মোট", "Total")} {money(p.paid_sum)}</div>
                        {p.due != null && <div className="sm" style={{ color: p.due > 0 ? "var(--red)" : "#047857" }}>{p.due > 0 ? `${t("বকেয়া", "Due")} ${money(p.due)}` : `✔ ${t("বকেয়া নেই", "No due")}`}</div>}
                      </Link>
                    );
                  })()}
                </td>
                <td className="row act" style={{ justifyContent: "flex-end" }}>
                  <Link className="act-btn" href={`/history?tenant=${x.id}`}>📜 {t("হিস্ট্রি", "History")}</Link>
                  <Link className="act-btn" href={`/invoices/new?tenant=${x.id}`}>➕ {t("বিল", "Bill")}</Link>
                  <Link className="act-btn" href={`/tenants?edit=${x.id}#form`}>✏️ {t("এডিট", "Edit")}</Link>
                  <form action={toggleTenant}><input type="hidden" name="id" value={x.id} />
                    <button className="act-btn">{x.active ? t("নিষ্ক্রিয়", "Deactivate") : t("সক্রিয়", "Activate")}</button></form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>}
      </div>
      {showForm && (
        <div className="card" id="form">
          <h1>{tn ? t("ভাড়াটিয়া সম্পাদনা", "Edit tenant") : t("নতুন ভাড়াটিয়া", "New tenant")}</h1>
          <form action={saveTenant} className="grid" key={tn?.id ?? "new"}>
            {tn && <input type="hidden" name="id" value={tn.id} />}
            {buildings.length > 0 && (
              <label>{t("বিল্ডিং", "Building")} *
                <select name="building_id" required defaultValue={defaultBuilding}>
                  <option value="" disabled>— {t("নির্বাচন করুন", "Select")} —</option>
                  {buildings.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </label>
            )}
            <label>{L.name} *<input name="name" required defaultValue={tn?.name} /></label>
            <label>{L.phone}<input name="phone" defaultValue={tn?.phone} /></label>
            <label>{t("ফ্ল্যাট / ইউনিট", "Flat / unit")}<input name="flat" defaultValue={tn?.flat} placeholder={t("যেমন: ৩-বি", "e.g. 3-B")} /></label>
            <label>{t("মাসিক ভাড়া (৳)", "Monthly rent (৳)")}<input name="rent" {...numIn} defaultValue={tn?.rent} /></label>
            <label>{t("সার্ভিস চার্জ (৳)", "Service charge (৳)")}<input name="service_charge" {...numIn} defaultValue={tn?.service_charge} /></label>
            <fieldset style={{ gridColumn: "1/-1", border: "1px solid var(--line)", borderRadius: 8, padding: 12 }}>
              <legend style={{ padding: "0 6px", fontWeight: 500 }}>⚡ {t("বিদ্যুৎ (যে বিল্ডিংয়ে বিদ্যুৎ বিল নেই, সেখানে খালি রাখুন)", "Electricity (leave blank if the building has no electricity billing)")}</legend>
              <div className="grid">
                <label>{t("প্রতি ইউনিট রেট (৳)", "Rate per unit (৳)")}<input name="unit_rate" type="text" autoComplete="off" defaultValue={tn?.unit_rate || ""} placeholder={t("যেমন: ১০", "e.g. 10")} /></label>
                <label>{t("শুরুর মিটার রিডিং", "Starting meter reading")}<input name="meter_start" {...numIn} defaultValue={tn?.meter_start || ""} placeholder={t("প্রথম মাসের আগের রিডিং", "reading before first month")} /></label>
              </div>
            </fieldset>
            <div className="row">
              <button>{t("সংরক্ষণ", "Save")}</button>
              {results.length > 0 && <Link className="btn ghost" href={b ? `/tenants?b=${b}` : "/tenants"}>{t("বাতিল", "Cancel")}</Link>}
            </div>
          </form>
        </div>
      )}
    </>
  );
}
