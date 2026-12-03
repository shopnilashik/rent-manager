import { db, getBuildings, type Building, type Settings } from "@/lib/db";
import { deleteBuilding, restoreBackup, saveBuilding, saveSettings } from "@/lib/actions";
import { getT } from "@/lib/lang";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const { err, ok } = await searchParams;
  const { t, n } = await getT();
  const s = (await db().prepare("SELECT * FROM settings WHERE id=1").first<Settings>())!;
  const buildings = await getBuildings();
  const { results: counts } = await db()
    .prepare("SELECT building_id, COUNT(*) AS c FROM tenants WHERE active=1 GROUP BY building_id")
    .all<{ building_id: number | null; c: number }>();
  const countOf = (id: number) => counts.find((x) => x.building_id === id)?.c ?? 0;
  const FLAGS = [
    ["has_electricity", `⚡ ${t("বিদ্যুৎ বিল (মিটার)", "Electricity (meter)")}`],
    ["has_water", `💧 ${t("পানি বিল", "Water")}`],
    ["has_gas", `🔥 ${t("গ্যাস বিল", "Gas")}`],
    ["has_service_charge", `🧹 ${t("সার্ভিস চার্জ", "Service charge")}`],
    ["has_other", `➕ ${t("অন্যান্য", "Other")}`],
  ] as const;
  const Flags = ({ b }: { b?: Building }) => (
    <fieldset className="flags">
      <legend>{t("এই বিল্ডিংয়ের বিলে যা থাকবে", "Charges on this building's bills")}</legend>
      {FLAGS.map(([k, label]) => (
        <label key={k} className="check"><input type="checkbox" name={k} defaultChecked={b ? !!b[k] : true} /> {label}</label>
      ))}
    </fieldset>
  );

  return (
    <>
      <div className="card">
        <h1>🏢 {t("বিল্ডিং", "Buildings")}</h1>
        {err === "inuse" && <p style={{ color: "var(--red)" }}>{t("এই বিল্ডিংয়ে ভাড়াটিয়া আছে — আগে তাদের অন্য বিল্ডিংয়ে সরান।", "This building has tenants — move them to another building first.")}</p>}
        {buildings.map((b) => (
          <form key={b.id} action={saveBuilding} className="grid" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 12, marginBottom: 12 }}>
            <input type="hidden" name="id" value={b.id} />
            <label>{t("বিল্ডিংয়ের নাম", "Building name")} <span className="tag">{n(countOf(b.id))} {t("ভাড়াটিয়া", "tenants")}</span><input name="name" required defaultValue={b.name} /></label>
            <label>{t("ঠিকানা", "Address")}<input name="address" defaultValue={b.address} /></label>
            <Flags b={b} />
            <div className="row">
              <button className="ghost">{t("সংরক্ষণ", "Save")}</button>
              <button className="danger" formAction={deleteBuilding}>{t("মুছুন", "Delete")}</button>
            </div>
          </form>
        ))}
        <h2 style={{ marginTop: 8 }}>+ {t("নতুন বিল্ডিং", "New building")}</h2>
        <form action={saveBuilding} className="grid">
          <label>{t("বিল্ডিংয়ের নাম", "Building name")} *<input name="name" required placeholder={t("যেমন: রহমান ভিলা", "e.g. Rahman Villa")} /></label>
          <label>{t("ঠিকানা", "Address")}<input name="address" placeholder={t("যেমন: বাড়ি ১২, রোড ৫, মিরপুর", "e.g. House 12, Road 5, Mirpur")} /></label>
          <Flags />
          <div><button>{t("যোগ করুন", "Add")}</button></div>
        </form>
      </div>
      <div className="card">
        <h1>{t("বাড়িওয়ালার তথ্য", "Landlord details")}</h1>
        <p className="mut sm" style={{ marginTop: -6 }}>{t("বিলে বাংলায় যেভাবে দেখাতে চান সেভাবে লিখুন।", "Write these the way they should appear on the (Bangla) bill.")}</p>
        <form action={saveSettings} className="grid">
          <label>{t("নাম", "Name")}<input name="owner_name" defaultValue={s.owner_name} /></label>
          <label>{t("মোবাইল", "Phone")}<input name="phone" defaultValue={s.phone} /></label>
          <label style={{ gridColumn: "1/-1" }}>{t("ঠিকানা (বিল্ডিংয়ের ঠিকানা না থাকলে বিলে এটা দেখাবে)", "Address (shown on bills when the building has none)")}<textarea name="address" rows={2} defaultValue={s.address} /></label>
          <div><button>{t("সংরক্ষণ করুন", "Save")}</button></div>
        </form>
      </div>
      <div className="card" id="backup">
        <h1>💾 {t("ব্যাকআপ", "Backup")}</h1>
        <p className="mut sm" style={{ marginTop: -6 }}>{t("নিয়মিত ডাউনলোড করে নিজের কাছে (ফোন/গুগল ড্রাইভ) রাখুন।", "Download regularly and keep a copy (phone / Google Drive).")}</p>
        <div className="backup-opts">
          <a className="btn" href="/backup/json" download>🗂 {t("পূর্ণ ব্যাকআপ (JSON)", "Full backup (JSON)")}<small>{t("সব তথ্য — এখান থেকে রিস্টোর করা যায়", "Everything — can be restored here")}</small></a>
          <a className="btn ghost" href="/backup/invoices" download>📊 {t("সব বিল (Excel/CSV)", "All bills (Excel/CSV)")}<small>{t("Excel-এ খুলে দেখার জন্য", "Open in Excel")}</small></a>
          <a className="btn ghost" href="/backup/tenants" download>👥 {t("ভাড়াটিয়া (Excel/CSV)", "Tenants (Excel/CSV)")}<small>{t("ভাড়াটিয়ার তালিকা", "Tenant list")}</small></a>
          <a className="btn ghost" href="/backup/sql" download>🛢 {t("ডাটাবেস (SQL)", "Database (SQL)")}<small>{t("wrangler দিয়ে রিস্টোরের জন্য", "Restore with wrangler")}</small></a>
        </div>
        <h2 style={{ marginTop: 20 }}>♻️ {t("রিস্টোর", "Restore")}</h2>
        {ok === "restored" && <p style={{ color: "var(--green, green)" }}>✅ {t("ব্যাকআপ থেকে সব তথ্য ফেরত আনা হয়েছে।", "All data restored from backup.")}</p>}
        {err === "badfile" && <p style={{ color: "var(--red)" }}>{t("ফাইলটা সঠিক ব্যাকআপ নয় — কিছু বদলানো হয়নি।", "Not a valid backup file — nothing changed.")}</p>}
        {err === "nofile" && <p style={{ color: "var(--red)" }}>{t("ফাইল বাছুন।", "Choose a file.")}</p>}
        {err === "confirm" && <p style={{ color: "var(--red)" }}>{t("নিশ্চিত করতে টিক দিন।", "Tick the box to confirm.")}</p>}
        <form action={restoreBackup} className="grid">
          <label style={{ gridColumn: "1/-1" }}>{t("পূর্ণ ব্যাকআপ ফাইল (.json)", "Full backup file (.json)")}<input type="file" name="file" accept=".json,application/json" /></label>
          <label className="check" style={{ gridColumn: "1/-1" }}><input type="checkbox" name="confirm" /> {t("বুঝেছি — এখনকার সব তথ্য মুছে ব্যাকআপের তথ্য বসবে। আগে একটা ব্যাকআপ নিয়ে রাখুন।", "I understand — all current data will be replaced. Take a backup first.")}</label>
          <div><button className="danger">{t("রিস্টোর করুন", "Restore")}</button></div>
        </form>
      </div>
    </>
  );
}
