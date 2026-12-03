import Link from "next/link";
import { db, getBuildings, invoiceTotal, type Invoice } from "@/lib/db";
import { createRentBills, setPaid } from "@/lib/actions";
import { getT } from "@/lib/lang";
import BuildingTabs from "./building-tabs";
import SubmitBtn from "./submit-btn";
import MonthPicker from "./month-picker";

export const dynamic = "force-dynamic";

type Row = {
  tid: number; name: string; flat: string; base_rent: number; building_id: number | null;
  building_name: string | null; has_electricity: number; t_rate: number; prev_reading: number;
  inv: Invoice | null;
};

const shiftMonth = (ym: string, d: number) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7);
};
// current month in Bangladesh time
const thisMonth = () => new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 7);

function Hidden({ v }: { v: Record<string, string | number> }) {
  return <>{Object.entries(v).map(([k, x]) => <input key={k} type="hidden" name={k} value={x} />)}</>;
}

export default async function Dashboard({
  searchParams,
}: { searchParams: Promise<{ month?: string; b?: string; err?: string; et?: string; f?: string }> }) {
  const sp = await searchParams;
  const T = await getT();
  const { t, n, num, money } = T;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : thisMonth();
  const b = sp.b ?? "";
  const buildings = await getBuildings();

  const { results: raw } = await db().prepare(
    `SELECT t.id AS tid, t.name, t.flat, t.rent AS base_rent, t.building_id, bl.name AS building_name,
            COALESCE(bl.has_electricity, 1) AS has_electricity, t.unit_rate AS t_rate,
            COALESCE((SELECT p.meter_curr FROM invoices p WHERE p.tenant_id=t.id AND p.month<?1 AND p.meter_curr>0
                      ORDER BY p.month DESC LIMIT 1), t.meter_start) AS prev_reading,
            i.id, i.month, i.rent, i.electricity, i.water, i.gas, i.service_charge, i.other, i.previous_due, i.paid,
            i.meter_prev, i.meter_curr, i.unit_rate
     FROM tenants t
     LEFT JOIN buildings bl ON bl.id = t.building_id
     LEFT JOIN invoices i ON i.tenant_id = t.id AND i.month = ?1
     WHERE t.active = 1 OR i.id IS NOT NULL
     ORDER BY t.building_id, t.flat, t.name`
  ).bind(month).all<Record<string, unknown>>();

  const all: Row[] = raw.map((r) => ({
    tid: r.tid as number, name: r.name as string, flat: r.flat as string, base_rent: r.base_rent as number,
    building_id: r.building_id as number | null, building_name: r.building_name as string | null,
    has_electricity: r.has_electricity as number, t_rate: r.t_rate as number, prev_reading: (r.prev_reading as number) ?? 0,
    inv: r.id ? (r as unknown as Invoice) : null,
  }));
  const inBuilding = b ? all.filter((r) => String(r.building_id) === b) : all;
  const isPaid = (r: Row) => !!r.inv && r.inv.paid >= invoiceTotal(r.inv);
  const FILTERS = {
    all: () => true,
    pending: (r: Row) => !r.inv,
    due: (r: Row) => !!r.inv && !isPaid(r),
    paid: isPaid,
  } as const;
  const f = (sp.f && sp.f in FILTERS ? sp.f : "all") as keyof typeof FILTERS;
  const rows = inBuilding.filter(FILTERS[f]);
  const pending = inBuilding.filter(FILTERS.pending);
  const cnt = { all: inBuilding.length, pending: pending.length, due: inBuilding.filter(FILTERS.due).length, paid: inBuilding.filter(isPaid).length };

  const stat = (rs: Row[]) => {
    const billed = rs.filter((r) => r.inv);
    const total = billed.reduce((a, r) => a + invoiceTotal(r.inv!), 0);
    const paid = billed.reduce((a, r) => a + r.inv!.paid, 0);
    return {
      total, paid, due: total - paid, billed: billed.length, count: rs.length,
      paidCount: billed.filter((r) => r.inv!.paid >= invoiceTotal(r.inv!)).length,
      rent: billed.reduce((a, r) => a + r.inv!.rent, 0),
      elec: billed.reduce((a, r) => a + r.inv!.electricity, 0),
    };
  };
  const s = stat(inBuilding);
  const perBuilding = !b && buildings.length > 1
    ? buildings.map((bl) => ({ bl, s: stat(all.filter((r) => r.building_id === bl.id)) }))
    : [];
  const needRentBills = inBuilding.some((r) => !r.inv && !r.has_electricity);
  const showBuilding = !b && buildings.length > 1;
  const pct = s.total ? Math.round((s.paid / s.total) * 100) : 0;
  const qs = (m: string) => `/?month=${m}${b ? `&b=${b}` : ""}`;
  const fq = (x: string) => `/?month=${month}${b ? `&b=${b}` : ""}${x === "all" ? "" : `&f=${x}`}#list`;
  const billPct = s.count ? Math.round((s.billed / s.count) * 100) : 0;

  return (
    <>
      <div className="dash-head">
        <h1 style={{ margin: 0 }}>📊 {t("ড্যাশবোর্ড", "Dashboard")}</h1>
        <form className="month-nav">
          {b && <input type="hidden" name="b" value={b} />}
          <Link className="act-btn" href={qs(shiftMonth(month, -1))} aria-label={t("আগের মাস", "Previous month")}>◀</Link>
          <MonthPicker value={month} lang={T.lang} autoSubmit />
          <Link className="act-btn" href={qs(shiftMonth(month, 1))} aria-label={t("পরের মাস", "Next month")}>▶</Link>
          {month !== thisMonth() && <Link className="act-btn" href={`/${b ? `?b=${b}` : ""}`}>{t("এই মাস", "This month")}</Link>}
        </form>
      </div>
      <p className="mut" style={{ margin: "-4px 0 12px" }}>
        {T.month(month)}{month === thisMonth() && t(" (চলতি মাস)", " (current month)")}
      </p>

      <BuildingTabs buildings={buildings} b={b} path="/" params={{ month }} allLabel={t("সব বিল্ডিং", "All buildings")} />

      <div className="grid kpis">
        <div className="card"><div className="mut sm">{t("মোট বিল", "Total billed")}</div><h2>{money(s.total)}</h2>
          <div className="sm mut">{t("ভাড়া", "Rent")} {money(s.rent)} · {t("বিদ্যুৎ", "Electricity")} {money(s.elec)}</div></div>
        <div className="card"><div className="mut sm">{t("আদায়", "Collected")}</div><h2 style={{ color: "var(--pri)" }}>{money(s.paid)}</h2>
          <div className="bar"><i style={{ width: `${pct}%` }} /></div><div className="sm mut">{n(pct)}% {t("আদায়", "collected")}</div></div>
        <div className="card"><div className="mut sm">{t("বকেয়া", "Due")}</div><h2 style={{ color: "var(--red)" }}>{money(s.due)}</h2></div>
        <Link href={fq("pending")} className="card bcard"><div className="mut sm">{t("এই মাসের বিল", "Bills this month")}</div>
          <h2>{n(s.billed)}/{n(s.count)} <span className="sm mut" style={{ fontWeight: 400 }}>{t("তৈরি", "made")}</span></h2>
          <div className="bar"><i style={{ width: `${billPct}%`, background: s.billed === s.count ? "var(--pri)" : "#d97706" }} /></div>
          <div className="sm" style={{ color: pending.length ? "#b45309" : "var(--pri)" }}>
            {pending.length ? `${n(pending.length)} ${t("টি বাকি", "remaining")}` : `✔ ${t("সবার বিল হয়েছে", "all billed")}`}
            {" · "}<span className="mut">{n(s.paidCount)} {t("জন পরিশোধ করেছে", "paid")}</span>
          </div></Link>
      </div>

      {perBuilding.length > 0 && (
        <div className="grid" style={{ marginBottom: 14 }}>
          {perBuilding.map(({ bl, s: x }) => (
            <Link key={bl.id} href={`/?month=${month}&b=${bl.id}`} className="card bcard">
              <b>🏢 {bl.name}</b> {!bl.has_electricity && <span className="tag">{t("বিদ্যুৎ নেই", "no electricity")}</span>}
              <div className="sm mut">{t("বিল", "Billed")} {money(x.total)} · {t("আদায়", "collected")} {money(x.paid)}</div>
              <div className="sm" style={{ color: x.due ? "var(--red)" : "var(--pri)" }}>
                {t("বকেয়া", "Due")} {money(x.due)} · {n(x.billed)}/{n(x.count)} {t("বিল", "billed")}
              </div>
            </Link>
          ))}
        </div>
      )}

      {pending.length > 0 && (
        <div className="card pending-box">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
            <b>⏳ {t("বিল বাকি", "Not billed yet")} — {n(pending.length)} {t("জন", "tenants")}</b>
            <Link className="act-btn" href={fq("pending")}>{t("শুধু এদের দেখাও", "Show only these")}</Link>
          </div>
          <div className="chips">
            {pending.map((r) => (
              <Link key={r.tid} className="chip" href={`/invoices/new?tenant=${r.tid}&month=${month}`}>
                {r.name}<span className="mut"> · {r.flat || "—"}{showBuilding && r.building_name ? ` · ${r.building_name}` : ""}</span>
                {r.has_electricity ? " ⚡" : ""}
              </Link>
            ))}
          </div>
          <div className="sm mut" style={{ marginTop: 6 }}>{t("⚡ = বিদ্যুৎ বিল আছে; নামে চাপলে নতুন বিল খুলবে।", "⚡ = has electricity; tap a name to make the bill.")}</div>
        </div>
      )}

      {sp.err === "reading" && <p className="alert">{t("বর্তমান রিডিং আগের রিডিংয়ের চেয়ে কম হতে পারে না।", "Current reading can't be lower than the previous reading.")}</p>}

      <div className="card" style={{ padding: 0 }} id="list">
        <div className="ftabs">
          {([["all", t("সব", "All")], ["pending", t("বিল বাকি", "Not billed")], ["due", t("বকেয়া", "Due")], ["paid", t("পরিশোধিত", "Paid")]] as const).map(([k, label]) => (
            <Link key={k} href={fq(k)} className={f === k ? "on" : ""}>{label} <span>{n(cnt[k])}</span></Link>
          ))}
        </div>
        <div className="list-head">
          <span>{t("ভাড়াটিয়া", "Tenants")} ({n(rows.length)})</span>
          <span className="acts">
            {needRentBills && (
              <form action={createRentBills}>
                <Hidden v={{ month, b }} />
                <button className="act-btn pri">{t("বিদ্যুৎ নেই এমনদের ভাড়ার বিল তৈরি", "Create rent bills (no-electricity)")}</button>
              </form>
            )}
            {s.billed > 0 && <Link className="act-btn" href={`/print?month=${month}${b ? `&b=${b}` : ""}`}>🖨 {t("সব বিল প্রিন্ট", "Print all bills")}</Link>}
            <Link className="act-btn" href={`/tenants?new=1${b ? `&b=${b}` : ""}#form`}>+ {t("ভাড়াটিয়া", "Tenant")}</Link>
          </span>
        </div>
        {rows.length === 0 && inBuilding.length > 0 && <p style={{ padding: 16 }} className="mut">{t("এই তালিকায় কেউ নেই।", "Nobody in this list.")}</p>}
        {inBuilding.length === 0 && <p style={{ padding: 16 }}>{t("কোনো ভাড়াটিয়া নেই।", "No tenants yet.")} <Link href="/tenants?new=1#form">{t("যোগ করুন", "Add one")}</Link></p>}
        <ol className="list">
          {rows.map((r, idx) => {
            const i = r.inv;
            const total = i ? invoiceTotal(i) : 0;
            const due = i ? total - i.paid : 0;
            const extra = i ? i.water + i.gas + i.service_charge + i.other + i.previous_due : 0;
            const h = { month, b, tenant_id: r.tid };
            return (
              <li key={r.tid} id={`t${r.tid}`} className={sp.et === String(r.tid) ? "hl" : ""}>
                <div className="li-main">
                  <span className="li-n">{n(idx + 1)}</span>
                  <div className="li-who">
                    <b>{r.name}</b>
                    <div className="mut sm">{[r.flat, showBuilding ? r.building_name : null].filter(Boolean).join(" · ") || "—"}</div>
                  </div>
                  <div className="li-sum">
                    {i ? (
                      <>
                        <div className="sm mut">{num(i.rent)}{r.has_electricity ? ` + ${num(i.electricity)}` : ""}{extra ? ` + ${num(extra)}` : ""} =</div>
                        <b>{money(total)}</b>
                      </>
                    ) : <span className="mut sm">{t("ভাড়া", "Rent")} {money(r.base_rent)}<br />{t("বিল হয়নি", "not billed")}</span>}
                  </div>
                </div>

                {!!r.has_electricity && i && (
                  <div className="elec-line">
                    <span>⚡ {t("বিদ্যুৎ বিল", "Electricity")}</span>
                    {i.meter_curr > 0 && <span className="sm mut">{n(i.meter_prev)} → {n(i.meter_curr)} = {n(i.meter_curr - i.meter_prev)} {t("ইউনিট", "units")}{i.unit_rate > 0 ? ` × ${money(i.unit_rate)}` : ""}</span>}
                    <b>{money(i.electricity)}</b>
                  </div>
                )}

                <div className="li-foot">
                  {i ? (
                    <form action={setPaid} className="paid-form">
                      <input type="hidden" name="id" value={i.id} />
                      <Hidden v={h} />
                      {due <= 0
                        ? <span className="badge paid">✔ {t("পরিশোধিত", "Paid")} {money(i.paid)}</span>
                        : <span className="badge due">{t("বকেয়া", "Due")} {money(due)}</span>}
                      <span className="paid-row">
                        <input name="paid" key={i.paid} defaultValue={i.paid || ""} autoComplete="off"
                          placeholder={t("পরিশোধ ৳", "Paid ৳")} aria-label={t("পরিশোধিত টাকা", "Amount paid")} />
                        <SubmitBtn>{t("আপডেট", "Update")}</SubmitBtn>
                      </span>
                    </form>
                  ) : <span />}
                  {i && due > 0 && (
                    <form action={setPaid}>
                      <input type="hidden" name="id" value={i.id} />
                      <input type="hidden" name="full" value="1" />
                      <Hidden v={h} />
                      <SubmitBtn className="act-btn pri">✔ {t("পুরো পরিশোধ", "Mark paid")}</SubmitBtn>
                    </form>
                  )}
                  <span className="acts">
                    {i ? (
                      <>
                        <Link className="act-btn" href={`/invoices/${i.id}`}>👁 {t("বিল", "Bill")}</Link>
                        <Link className="act-btn" href={`/invoices/${i.id}?print=1`} title={t("এই বিল প্রিন্ট", "Print this bill")}>🖨</Link>
                        <Link className="act-btn" href={`/invoices/${i.id}/edit`}>✏️ {t("বিল এডিট", "Edit bill")}</Link>
                      </>
                    ) : (
                      <Link className="act-btn" href={`/invoices/new?tenant=${r.tid}&month=${month}`}>➕ {t("বিল (বিস্তারিত)", "Bill (detailed)")}</Link>
                    )}
                    <Link className="act-btn" href={`/history?tenant=${r.tid}`} title={t("হিস্ট্রি", "History")}>📜</Link>
                    <Link className="act-btn" href={`/tenants?edit=${r.tid}#form`}>👤 {t("এডিট", "Edit")}</Link>
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
        {s.billed > 0 && (
          <div className="list-total">
            <span>{t("মোট", "Total")}: {t("ভাড়া", "rent")} {money(s.rent)} + {t("বিদ্যুৎ", "electricity")} {money(s.elec)}</span>
            <b>{money(s.total)}</b>
          </div>
        )}
      </div>
    </>
  );
}
