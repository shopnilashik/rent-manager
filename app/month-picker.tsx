"use client";
import { useState } from "react";
import { makeT, type Lang } from "@/lib/i18n";

const BN = ["জানুয়ারি","ফেব্রুয়ারি","মার্চ","এপ্রিল","মে","জুন","জুলাই","আগস্ট","সেপ্টেম্বর","অক্টোবর","নভেম্বর","ডিসেম্বর"];
const EN = ["January","February","March","April","May","June","July","August","September","October","November","December"];

/**
 * Month + year dropdowns (replaces <input type="month">, whose year is hard to change).
 * Submits a single hidden `month` = "YYYY-MM". `autoSubmit` submits the form on change.
 */
export default function MonthPicker({ value, lang, autoSubmit = false }: { value: string; lang: Lang; autoSubmit?: boolean }) {
  const { n, t } = makeT(lang);
  const [y0, m0] = value.split("-").map(Number);
  const [y, setY] = useState(y0);
  const [m, setM] = useState(m0);
  const now = new Date().getFullYear();
  const years: number[] = [];
  for (let i = Math.min(2020, y0); i <= Math.max(now + 2, y0); i++) years.push(i);
  const names = lang === "en" ? EN : BN;
  const ym = `${y}-${String(m).padStart(2, "0")}`;

  const change = (part: "m" | "y", v: number) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (part === "m") setM(v); else setY(v);
    if (!autoSubmit) return;
    const form = e.target.form;
    const hidden = form?.elements.namedItem("month") as HTMLInputElement | null;
    if (hidden) hidden.value = `${part === "y" ? v : y}-${String(part === "m" ? v : m).padStart(2, "0")}`;
    form?.requestSubmit();
  };

  return (
    <span className="month-picker">
      <input type="hidden" name="month" value={ym} />
      <select aria-label={t("মাস", "Month")} value={m} onChange={(e) => change("m", Number(e.target.value))(e)}>
        {names.map((name, i) => <option key={i} value={i + 1}>{name}</option>)}
      </select>
      <select aria-label={t("বছর", "Year")} value={y} onChange={(e) => change("y", Number(e.target.value))(e)}>
        {years.map((yr) => <option key={yr} value={yr}>{n(yr)}</option>)}
      </select>
    </span>
  );
}
