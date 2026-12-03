import Link from "next/link";
import { notFound } from "next/navigation";
import { db, type Invoice, type Settings } from "@/lib/db";
import { deleteInvoice, updatePaid } from "@/lib/actions";
import Bill, { BILL_SELECT } from "../../bill";
import PrintButton from "./print-button";
import { getT } from "@/lib/lang";
import { bnMonth } from "@/lib/bn";

export const dynamic = "force-dynamic";

/** Page title = default file name in "Save as PDF". */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const i = await db().prepare("SELECT i.month, t.name, t.flat FROM invoices i JOIN tenants t ON t.id=i.tenant_id WHERE i.id=?")
    .bind(Number(id)).first<{ month: string; name: string; flat: string }>();
  if (!i) return {};
  return { title: ["ভাড়ার বিল", i.name, i.flat && `ফ্ল্যাট ${i.flat}`, bnMonth(i.month)].filter(Boolean).join(" - ") };
}

export default async function InvoicePage({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string }> }) {
  const { id } = await params;
  const { print } = await searchParams;
  const { t } = await getT();
  const i = await db().prepare(
    `SELECT ${BILL_SELECT} FROM invoices i JOIN tenants t ON t.id=i.tenant_id LEFT JOIN buildings b ON b.id=t.building_id WHERE i.id=?`
  ).bind(Number(id)).first<Invoice>();
  if (!i) notFound();
  const s = (await db().prepare("SELECT * FROM settings WHERE id=1").first<Settings>())!;

  return (
    <>
      <div className="row no-print" style={{ marginBottom: 14, justifyContent: "space-between" }}>
        <form action={updatePaid} className="row">
          <input type="hidden" name="id" value={i.id} />
          <label>{t("পরিশোধিত টাকা", "Amount paid")}<input name="paid" type="text" autoComplete="off" defaultValue={i.paid} /></label>
          <button className="ghost">{t("আপডেট", "Update")}</button>
        </form>
        <div className="row">
          <Link className="btn ghost" href={`/invoices/${i.id}/edit`}>✏️ {t("এডিট", "Edit")}</Link>
          <PrintButton label={`🖨 ${t("প্রিন্ট / PDF", "Print / PDF")}`} auto={print === "1"} />
          <form action={deleteInvoice}><input type="hidden" name="id" value={i.id} /><button className="danger">{t("মুছুন", "Delete")}</button></form>
        </div>
      </div>
      <Bill i={i} s={s} />
    </>
  );
}
