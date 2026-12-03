import Link from "next/link";
import { db, getBuildings, invoiceTotal, type Invoice, type Settings } from "@/lib/db";
import { getT } from "@/lib/lang";
import Bill, { BILL_SELECT } from "../bill";
import MonthPicker from "../month-picker";
import PrintButton from "../invoices/[id]/print-button";
import { bnMonth } from "@/lib/bn";

/** Page title = default file name in "Save as PDF". */
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ month?: string; b?: string; only?: string }> }) {
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : thisMonth();
  const bName = sp.b ? (await getBuildings()).find((x) => String(x.id) === sp.b)?.name : "";
  return { title: ["ভাড়ার বিল", bnMonth(month), bName, sp.only === "due" ? "বকেয়া" : ""].filter(Boolean).join(" - ") };
}

export const dynamic = "force-dynamic";

const thisMonth = () => new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 7);
const PER = [1, 4, 6] as const;

/** Bulk print: every bill of a month, 1 / 4 / 6 per A4 page → browser "Save as PDF". */
export default async function BulkPrint({
  searchParams,
}: { searchParams: Promise<{ month?: string; b?: string; per?: string; only?: string }> }) {
  const sp = await searchParams;
  const T = await getT();
  const { t, n } = T;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : thisMonth();
  const b = sp.b ?? "";
  const per = (PER as readonly number[]).includes(Number(sp.per)) ? Number(sp.per) : 4;
  const onlyDue = sp.only === "due";
  const buildings = await getBuildings();
  const s = (await db().prepare("SELECT * FROM settings WHERE id=1").first<Settings>())!;

  const { results } = await db().prepare(
    `SELECT ${BILL_SELECT} FROM invoices i JOIN tenants t ON t.id=i.tenant_id LEFT JOIN buildings b ON b.id=t.building_id
     WHERE i.month=? ${b ? "AND t.building_id=?" : ""} ORDER BY t.building_id, t.flat, t.name`
  ).bind(...(b ? [month, Number(b)] : [month])).all<Invoice>();
  const bills = onlyDue ? results.filter((i) => invoiceTotal(i) > i.paid) : results;

  const sheets: Invoice[][] = [];
  for (let k = 0; k < bills.length; k += per) sheets.push(bills.slice(k, k + per));

  return (
    <>
      <div className="card no-print">
        <h1>🖨 {t("বিল প্রিন্ট", "Print bills")}</h1>
        <form className="print-bar">
          <label>{t("মাস", "Month")}<MonthPicker value={month} lang={T.lang} /></label>
          {buildings.length > 1 && (
            <label>{t("বিল্ডিং", "Building")}
              <select name="b" defaultValue={b}>
                <option value="">{t("সব বিল্ডিং", "All buildings")}</option>
                {buildings.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
          )}
          <label>{t("প্রতি পাতায়", "Per A4 page")}
            <select name="per" defaultValue={per}>
              {PER.map((p) => <option key={p} value={p}>{n(p)} {t("টি বিল", "bills")}</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" name="only" value="due" defaultChecked={onlyDue} /> {t("শুধু বকেয়া আছে এমন", "Only bills with dues")}</label>
          <button className="ghost">{t("দেখুন", "Preview")}</button>
        </form>
        <div className="row" style={{ marginTop: 12, justifyContent: "space-between" }}>
          <span className="mut">
            {n(bills.length)} {t("টি বিল", "bills")} · {n(sheets.length)} {t("পাতা", "pages")}
          </span>
          {bills.length > 0 && <PrintButton label={`🖨 ${t("প্রিন্ট / PDF সেভ", "Print / Save PDF")}`} />}
        </div>
        <p className="sm mut" style={{ marginBottom: 0 }}>
          {t("প্রিন্টের জানালায় Destination: “Save as PDF” বাছলে একটা PDF ফাইল হবে। কাগজ A4, Margins: None/Default।",
             "In the print dialog choose Destination “Save as PDF” to get one PDF. Paper A4, Margins None/Default.")}
        </p>
        {bills.length === 0 && (
          <p>{t("এই মাসে কোনো বিল নেই।", "No bills this month.")} <Link href={`/?month=${month}`}>{t("ড্যাশবোর্ডে যান", "Go to dashboard")}</Link></p>
        )}
      </div>

      <div className="sheets">
        {sheets.map((group, k) => (
          <section key={k} className={`sheet p${per}`}>
            {group.map((i) => <Bill key={i.id} i={i} s={s} compact={per > 1} />)}
          </section>
        ))}
      </div>
    </>
  );
}
