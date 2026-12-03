import { bnMonth, bnNum } from "./bn";

export type Lang = "bn" | "en";
export const LANG_COOKIE = "lang";

const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** UI text + number formatting for the chosen language. Printed invoices never use this — they're always Bangla. */
export function makeT(lang: Lang) {
  const en = lang === "en";
  const n = (v: number | string) => (en ? String(v) : bnNum(v));
  return {
    lang, en,
    /** pick Bangla or English text */
    t: (bn: string, eng: string) => (en ? eng : bn),
    n,
    num: (v: number) => n(v.toLocaleString("en-IN")),
    money: (v: number) => "৳ " + n(v.toLocaleString("en-IN")),
    month: (ym: string) => {
      if (!en) return bnMonth(ym);
      const [y, m] = ym.split("-");
      return `${EN_MONTHS[Number(m) - 1]} ${y}`;
    },
  };
}
export type T = ReturnType<typeof makeT>;
