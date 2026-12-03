"use client";
import { useState } from "react";
import { parseNum } from "@/lib/bn";
import { makeT, type Lang } from "@/lib/i18n";

/** Current-reading input with live "units × rate = bill" preview. */
export default function MeterInput({
  action, hidden, prev, rate, current, lang,
}: {
  action: (f: FormData) => Promise<void>;
  hidden: Record<string, string | number>;
  prev: number; rate: number; current: number; lang: Lang;
}) {
  const { t, n, num } = makeT(lang);
  const [v, setV] = useState(current ? String(current) : "");
  const units = parseNum(v) - prev;
  const ok = v !== "" && units >= 0;
  const red = { color: "var(--red)" };
  return (
    <form action={action} className="meter">
      {Object.entries(hidden).map(([k, val]) => <input key={k} type="hidden" name={k} value={val} />)}
      <span className="mut sm">⚡ {t("আগের", "Prev")} <b>{n(prev)}</b> →</span>
      <input name="reading" value={v} onChange={(e) => setV(e.target.value)} autoComplete="off"
        placeholder={t("বর্তমান রিডিং", "Current reading")} aria-label={t("বর্তমান মিটার রিডিং", "Current meter reading")} required />
      <button className="act-btn pri" disabled={!ok || !rate}>{current ? t("আপডেট", "Update") : t("সেভ", "Save")}</button>
      <span className="sm meter-calc">
        {!rate ? <span style={red}>{t("ইউনিট রেট সেট নেই — ভাড়াটিয়া এডিট করুন", "No unit rate set — edit tenant")}</span>
          : v === "" ? <span className="mut">{t("রেট", "Rate")} ৳{n(rate)}/{t("ইউনিট", "unit")}</span>
          : units < 0 ? <span style={red}>{t("আগের রিডিংয়ের চেয়ে কম!", "Lower than previous reading!")}</span>
          : <>{n(units)} {t("ইউনিট", "units")} × ৳{n(rate)} = <b>৳{num(Math.round(units * rate))}</b></>}
      </span>
    </form>
  );
}
