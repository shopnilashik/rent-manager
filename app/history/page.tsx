import Link from "next/link";
import { db, getBuildings, invoiceTotal, type Invoice, type Tenant } from "@/lib/db";
import { getT } from "@/lib/lang";
import AutoSelect from "../auto-select";

export const dynamic = "force-dynamic";

type Act = {
  id: number; tenant_id: number | null; invoice_id: number | null; month: string | null; kind: string;
  amount: number; detail: string; created_at: string; tenant_name: string | null; flat: string | null;
};

/** Activity log + payment history, all tenants or one. */
export default async function History({ searchParams }: { searchParams: Promise<{ tenant?: string; b?: string; kind?: string }> }) {
  const sp = await searchParams;
  const T = await getT();
  const { t, n, num, money, month } = T;
  const buildings = await getBuildings();
  const { results: tenants } = await db().prepare("SELECT * FROM tenants ORDER BY active DESC, building_id, flat, name").all<Tenant>();
  const tenant = tenants.find((x) => String(x.id) === sp.tenant);
  const b = sp.b ?? (tenant ? String(tenant.building_id ?? "") : "");
  const list = b ? tenants.filter((x) => String(x.building_id) === b) : tenants;
  const onlyPay = sp.kind === "payment";

  const where: string[] = [], binds: (string | number)[] = [];
  if (tenant) { where.push("a.tenant_id=?"); binds.push(tenant.id); }
  else if (b) { where.push("t.building_id=?"); binds.push(Number(b)); }
  if (onlyPay) where.push("a.kind='payment'");
  const { results: acts } = await db().prepare(
    `SELECT a.*, t.name AS tenant_name, t.flat FROM activity a LEFT JOIN tenants t ON t.id=a.tenant_id
     ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY a.created_at DESC, a.id DESC LIMIT 300`
  ).bind(...binds).all<Act>();

  let bills: Invoice[] = [];
  if (tenant) bills = (await db().prepare("SELECT * FROM invoices WHERE tenant_id=? ORDER BY month DESC").bind(tenant.id).all<Invoice>()).results;
  const newCharges = bills.reduce((s, i) => s + invoiceTotal(i) - i.previous_due, 0);
  const paidSum = bills.reduce((s, i) => s + i.paid, 0);
  const latest = bills[0];
  const balance = latest ? invoiceTotal(latest) - latest.paid : 0;

  // UTC "YYYY-MM-DD HH:MM:SS" → Dhaka time
  const when = (s: string) => {
    const d = new Date(new Date(s.replace(" ", "T") + "Z").getTime() + 6 * 3600e3).toISOString();
    return { day: n(`${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`), time: n(d.slice(11, 16)) };
  };
  const tot = (d: string) => Number(/total:(-?\d+)/.exec(d)?.[1] ?? 0);
  const old = (d: string) => Number(/old:(-?\d+)/.exec(d)?.[1] ?? 0);
  const describe = (a: Act): [string, string, string] => {
    const m = a.month ? month(a.month) : "";
    switch (a.kind) {
      case "payment": return a.amount >= 0
        ? ["💰", t(`${money(a.amount)} পরিশোধ`, `${money(a.amount)} paid`), t(`${m} বিল`, `${m} bill`) + (a.detail.startsWith("total:") ? t(` · মোট পরিশোধ ${money(tot(a.detail))}`, ` · total paid ${money(tot(a.detail))}`) : "") + (a.detail === "old" ? t(" · পুরনো তথ্য, তারিখ আনুমানিক", " · old data, date approximate") : "")]
        : ["↩️", t(`পরিশোধ ${money(-a.amount)} কমানো`, `Payment reduced by ${money(-a.amount)}`), t(`${m} বিল · মোট পরিশোধ ${money(tot(a.detail))}`, `${m} bill · total paid ${money(tot(a.detail))}`)];
      case "bill_created": return ["🧾", t(`${m} বিল তৈরি`, `${m} bill created`), t(`মোট ${money(a.amount)}`, `Total ${money(a.amount)}`)];
      case "bill_updated": return ["✏️", t(`${m} বিল বদলানো`, `${m} bill edited`), `${money(old(a.detail))} → ${money(a.amount)}`];
      case "bill_deleted": return ["🗑", t(`${m} বিল মুছে ফেলা`, `${m} bill deleted`), t(`মোট ছিল ${money(a.amount)}`, `Total was ${money(a.amount)}`)];
      case "tenant_added": return ["👤", t("ভাড়াটিয়া যোগ করা হয়েছে", "Tenant added"), a.amount ? t(`ভাড়া ${money(a.amount)}`, `Rent ${money(a.amount)}`) : ""];
      case "tenant_updated": return ["👤", t("ভাড়াটিয়ার তথ্য বদলানো", "Tenant details edited"), a.amount ? t(`ভাড়া ${money(a.amount)}`, `Rent ${money(a.amount)}`) : ""];
      case "tenant_active": return ["✅", t("আবার সক্রিয়", "Activated"), ""];
      case "tenant_inactive": return ["⏸", t("নিষ্ক্রিয় করা হয়েছে", "Deactivated"), ""];
      default: return ["•", a.kind, ""];
    }
  };

  const q = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ b, tenant: tenant ? String(tenant.id) : undefined, kind: sp.kind, ...o }).filter(([, v]) => v) as [string, string][]);
    return `/history${p.size ? "?" + p : ""}`;
  };

  // group by day
  const days: { day: string; items: Act[] }[] = [];
  for (const a of acts) {
    const d = when(a.created_at).day;
    if (days.at(-1)?.day !== d) days.push({ day: d, items: [] });
    days.at(-1)!.items.push(a);
  }

  return (
    <>
      <div className="card">
        <h1>📜 {t("হিস্ট্রি / অ্যাক্টিভিটি", "History / activity")}</h1>
        <form className="row hist-filter">
          <label>{t("বিল্ডিং", "Building")}
            <AutoSelect name="b" defaultValue={b} key={`b${b}`}>
              <option value="">{t("সব বিল্ডিং", "All buildings")}</option>
              {buildings.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </AutoSelect>
          </label>
          <label>{t("ভাড়াটিয়া", "Tenant")}
            <AutoSelect name="tenant" defaultValue={tenant?.id ?? ""} key={`t${tenant?.id}${b}`}>
              <option value="">{t("সব ভাড়াটিয়া", "All tenants")}</option>
              {list.map((x) => <option key={x.id} value={x.id}>{x.flat ? `${x.flat} — ` : ""}{x.name}{x.active ? "" : t(" (নিষ্ক্রিয়)", " (inactive)")}</option>)}
            </AutoSelect>
          </label>
          {sp.kind && <input type="hidden" name="kind" value={sp.kind} />}
        </form>
        <div className="tabs" style={{ marginTop: 10 }}>
          <Link href={q({ kind: undefined })} className={onlyPay ? "" : "on"}>{t("সব কাজ", "Everything")}</Link>
          <Link href={q({ kind: "payment" })} className={onlyPay ? "on" : ""}>💰 {t("শুধু পরিশোধ", "Payments only")}</Link>
        </div>
      </div>

      {tenant && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{tenant.name} {tenant.flat && <span className="mut sm">· {tenant.flat}</span>}</h2>
          <div className="kpis hist-kpis">
            <div className="card"><div className="mut sm">{t("মোট বিল (সব মাস)", "Total billed")}</div><h2>{money(newCharges)}</h2></div>
            <div className="card"><div className="mut sm">{t("মোট পরিশোধ", "Total paid")}</div><h2>{money(paidSum)}</h2></div>
            <div className="card"><div className="mut sm">{t("এখন বকেয়া", "Due now")}</div><h2 style={{ color: balance > 0 ? "var(--red)" : undefined }}>{money(Math.max(0, balance))}</h2></div>
          </div>
          {bills.length > 0 && (
            <div className="tbl-wrap">
              <table className="hist-table">
                <thead><tr><th>{t("মাস", "Month")}</th><th className="r">{t("এই মাসের বিল", "This month")}</th><th className="r">{t("আগের বকেয়া", "Prev. due")}</th><th className="r">{t("মোট", "Total")}</th><th className="r">{t("পরিশোধ", "Paid")}</th><th className="r">{t("বাকি", "Left")}</th></tr></thead>
                <tbody>
                  {bills.map((i) => {
                    const tt = invoiceTotal(i), left = tt - i.paid;
                    return (
                      <tr key={i.id}>
                        <td><Link href={`/invoices/${i.id}`}>{month(i.month)}</Link></td>
                        <td className="r">{num(tt - i.previous_due)}</td>
                        <td className="r">{num(i.previous_due)}</td>
                        <td className="r"><b>{num(tt)}</b></td>
                        <td className="r">{num(i.paid)}</td>
                        <td className="r" style={{ color: left > 0 ? "var(--red)" : "var(--pri)" }}>{left > 0 ? num(left) : "✔"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>{t("সময় অনুযায়ী", "Timeline")} <span className="mut sm">({n(acts.length)})</span></h2>
        {acts.length === 0 && <p className="mut">{t("এখনো কিছু নেই।", "Nothing yet.")}</p>}
        {days.map((d) => (
          <div key={d.day} className="hist-day">
            <div className="hist-date">{d.day}</div>
            <ul className="hist-list">
              {d.items.map((a) => {
                const [icon, title, sub] = describe(a);
                return (
                  <li key={a.id} className={`k-${a.kind}${a.kind === "payment" && a.amount < 0 ? " neg" : ""}`}>
                    <span className="hi">{icon}</span>
                    <div className="hb">
                      <div><b>{title}</b>{!tenant && a.tenant_name && <> · <Link href={q({ tenant: String(a.tenant_id) })}>{a.tenant_name}</Link></>}</div>
                      {sub && <div className="sm mut">{sub}</div>}
                    </div>
                    <span className="sm mut ht">{when(a.created_at).time}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}
