"use client";
import { useState } from "react";
import { parseNum } from "@/lib/bn";
import { makeT, type Lang } from "@/lib/i18n";

const numIn = { type: "text", autoComplete: "off" } as const;

export default function Electricity({ prev, rate, curr = 0, amount = 0, lang }: {
  prev: number; rate: number; curr?: number; amount?: number; lang: Lang;
}) {
  const { t, n, num } = makeT(lang);
  const p = String(prev || 0);
  const [c, setC] = useState(curr ? String(curr) : "");
  const [r, setR] = useState(String(rate || ""));
  const [manual, setManual] = useState(String(amount));
  const units = parseNum(c) - parseNum(p);
  const metered = c !== "" && units >= 0 && parseNum(r) > 0;
  const bill = metered ? Math.round(units * parseNum(r)) : parseNum(manual);

  return (
    <fieldset style={{ gridColumn: "1/-1", border: "1px solid var(--line)", borderRadius: 8, padding: 12 }}>
      <legend style={{ padding: "0 6px", fontWeight: 500 }}>⚡ {t("বিদ্যুৎ বিল", "Electricity bill")}</legend>
      <div className="grid">
        <label>{t("আগের মিটার রিডিং (আগের মাস থেকে)", "Previous reading (from last month)")}<input name="meter_prev" {...numIn} value={p} readOnly className="ro" /></label>
        <label>{t("বর্তমান মিটার রিডিং", "Current reading")}<input name="meter_curr" {...numIn} value={c} onChange={(e) => setC(e.target.value)} /></label>
        <label>{t("প্রতি ইউনিট রেট (৳)", "Rate per unit (৳)")}<input name="unit_rate" type="text" autoComplete="off" value={r} onChange={(e) => setR(e.target.value)} /></label>
        {metered ? (
          <label>{t("বিদ্যুৎ বিল (স্বয়ংক্রিয়)", "Electricity bill (auto)")}
            <input value={`${n(units)} ${t("ইউনিট", "units")} × ৳${n(parseNum(r))} = ৳${num(bill)}`} readOnly />
            <input type="hidden" name="electricity" value={bill} />
          </label>
        ) : (
          <label>{t("বিদ্যুৎ বিল (সরাসরি টাকা)", "Electricity bill (amount)")}
            <input name="electricity" {...numIn} value={manual} onChange={(e) => setManual(e.target.value)} />
          </label>
        )}
      </div>
      {c !== "" && units < 0 && <p style={{ color: "var(--red)", margin: "8px 0 0" }}>{t("বর্তমান রিডিং আগের রিডিংয়ের চেয়ে কম!", "Current reading is lower than previous!")}</p>}
      <p className="mut" style={{ fontSize: 13, margin: "8px 0 0" }}>{t("মিটার রিডিং ও রেট দিলে বিল নিজে হিসাব হবে; না দিলে সরাসরি টাকা লিখুন।", "Enter readings and rate to calculate automatically, or type the amount directly.")}</p>
    </fieldset>
  );
}
