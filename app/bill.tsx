import { invoiceTotal, type Invoice, type Settings } from "@/lib/db";
import { bnMonth, bnNum, inWords, taka } from "@/lib/bn";

/** SQL select list for a printable bill (join tenants t, buildings b). */
export const BILL_SELECT = `i.*, t.name AS tenant_name, t.flat, t.phone, b.name AS building_name, b.address AS building_address`;

/**
 * The printed bill. Always Bangla, whatever the UI language.
 * `compact` = smaller layout for 4/6 bills per A4 page.
 */
export default function Bill({ i, s, compact = false }: { i: Invoice; s: Settings; compact?: boolean }) {
  const total = invoiceTotal(i);
  const due = total - i.paid;
  const metered = i.meter_curr > 0;
  const units = i.meter_curr - i.meter_prev;
  const lines: [string, number][] = [
    ["বাড়ি ভাড়া", i.rent],
    [metered ? `বিদ্যুৎ বিল (${bnNum(units)} ইউনিট)` : "বিদ্যুৎ বিল", i.electricity],
    ["পানি বিল", i.water], ["গ্যাস বিল", i.gas], ["সার্ভিস চার্জ", i.service_charge],
    [`অন্যান্য${i.other_note ? ` (${i.other_note})` : ""}`, i.other],
    ["পূর্বের বকেয়া", i.previous_due],
  ];

  return (
    <div className={`invoice${compact ? " compact" : ""}`} lang="bn">
      <div className="head">
        <div>
          <h1 style={{ margin: 0, color: "var(--pri)" }}>{i.building_name || s.owner_name || "বাড়ি ভাড়ার রসিদ"}</h1>
          {i.building_name && s.owner_name && <div>বাড়িওয়ালা: {s.owner_name}</div>}
          <div style={{ whiteSpace: "pre-line" }}>{i.building_address || s.address}</div>
          {s.phone && <div>মোবাইল: {s.phone}</div>}
        </div>
        <div className="r">
          <h2 style={{ margin: 0 }}>ভাড়ার বিল</h2>
          <div>বিল নং: {bnNum(String(i.id).padStart(4, "0"))}</div>
          <div>মাস: {bnMonth(i.month)}</div>
          <div>তারিখ: {bnNum(new Date(i.created_at + "Z").toLocaleDateString("en-GB"))}</div>
        </div>
      </div>
      <p className="who"><b>ভাড়াটিয়া:</b> <span className="tname">{i.tenant_name}</span> &nbsp; <b>ফ্ল্যাট:</b> {i.flat} {i.phone && <>&nbsp; <b>মোবাইল:</b> {i.phone}</>}</p>
      <table>
        <thead><tr><th>ক্রম</th><th>বিবরণ</th><th className="r">টাকা</th></tr></thead>
        <tbody>
          {lines.filter(([, v]) => v > 0).map(([k, v], n) => (
            <tr key={k}><td>{bnNum(n + 1)}</td><td>{k}</td><td className="r">{taka(v)}</td></tr>
          ))}
          <tr className="total"><td></td><td>সর্বমোট</td><td className="r">{taka(total)}</td></tr>
          <tr><td></td><td>পরিশোধিত</td><td className="r">{taka(i.paid)}</td></tr>
          <tr><td></td><td><b>{due >= 0 ? "বকেয়া" : "অগ্রিম"}</b></td><td className="r"><b>{taka(Math.abs(due))}</b></td></tr>
        </tbody>
      </table>
      {metered && (
        <div className="elec">
          <div className="elec-t">বিদ্যুৎ বিলের হিসাব</div>
          <div className="elec-g">
            <div><span>আগের রিডিং</span><b>{bnNum(i.meter_prev)}</b></div>
            <div><span>বর্তমান রিডিং</span><b>{bnNum(i.meter_curr)}</b></div>
            <div><span>ব্যবহৃত ইউনিট</span><b>{bnNum(units)}</b></div>
            {i.unit_rate > 0 && <div><span>প্রতি ইউনিট</span><b>৳ {bnNum(i.unit_rate)}</b></div>}
            <div className="sum"><span>বিদ্যুৎ বিল</span><b>{taka(i.electricity)}</b></div>
          </div>
          {i.unit_rate > 0 && <div className="elec-f">({bnNum(i.meter_curr)} − {bnNum(i.meter_prev)}) = {bnNum(units)} ইউনিট × ৳{bnNum(i.unit_rate)} = {taka(i.electricity)}</div>}
        </div>
      )}
      <p className="words"><b>কথায়:</b> {inWords(total)} টাকা মাত্র</p>
      {i.note && <p className="words"><b>মন্তব্য:</b> {i.note}</p>}
      <div className="sign"><div>ভাড়াটিয়ার স্বাক্ষর</div><div>বাড়িওয়ালার স্বাক্ষর</div></div>
    </div>
  );
}
