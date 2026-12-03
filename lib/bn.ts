const digits = "০১২৩৪৫৬৭৮৯";
export const bnNum = (v: number | string) =>
  String(v).replace(/\d/g, (d) => digits[Number(d)]);

export const taka = (n: number) => "৳ " + bnNum(n.toLocaleString("en-IN"));

const months = ["জানুয়ারি","ফেব্রুয়ারি","মার্চ","এপ্রিল","মে","জুন","জুলাই","আগস্ট","সেপ্টেম্বর","অক্টোবর","নভেম্বর","ডিসেম্বর"];
export const bnMonth = (ym: string) => {
  const [y, m] = ym.split("-");
  return `${months[Number(m) - 1]} ${bnNum(y)}`;
};

const ones = ["","এক","দুই","তিন","চার","পাঁচ","ছয়","সাত","আট","নয়","দশ","এগারো","বারো","তেরো","চৌদ্দ","পনেরো","ষোলো","সতেরো","আঠারো","উনিশ","বিশ","একুশ","বাইশ","তেইশ","চব্বিশ","পঁচিশ","ছাব্বিশ","সাতাশ","আটাশ","ঊনত্রিশ","ত্রিশ","একত্রিশ","বত্রিশ","তেত্রিশ","চৌত্রিশ","পঁয়ত্রিশ","ছত্রিশ","সাঁইত্রিশ","আটত্রিশ","ঊনচল্লিশ","চল্লিশ","একচল্লিশ","বিয়াল্লিশ","তেতাল্লিশ","চুয়াল্লিশ","পঁয়তাল্লিশ","ছেচল্লিশ","সাতচল্লিশ","আটচল্লিশ","ঊনপঞ্চাশ","পঞ্চাশ","একান্ন","বায়ান্ন","তিপ্পান্ন","চুয়ান্ন","পঞ্চান্ন","ছাপ্পান্ন","সাতান্ন","আটান্ন","ঊনষাট","ষাট","একষট্টি","বাষট্টি","তেষট্টি","চৌষট্টি","পঁয়ষট্টি","ছেষট্টি","সাতষট্টি","আটষট্টি","ঊনসত্তর","সত্তর","একাত্তর","বাহাত্তর","তিয়াত্তর","চুয়াত্তর","পঁচাত্তর","ছিয়াত্তর","সাতাত্তর","আটাত্তর","ঊনআশি","আশি","একাশি","বিরাশি","তিরাশি","চুরাশি","পঁচাশি","ছিয়াশি","সাতাশি","অষ্টাশি","ঊননব্বই","নব্বই","একানব্বই","বিরানব্বই","তিরানব্বই","চুরানব্বই","পঁচানব্বই","ছিয়ানব্বই","সাতানব্বই","আটানব্বই","নিরানব্বই"];

export function inWords(n: number): string {
  if (n === 0) return "শূন্য";
  if (n < 0) return "ঋণাত্মক " + inWords(-n);
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  const hundred = Math.floor(n / 100); n %= 100;
  if (crore) parts.push(inWords(crore) + " কোটি");
  if (lakh) parts.push(ones[lakh] + " লক্ষ");
  if (thousand) parts.push(ones[thousand] + " হাজার");
  if (hundred) parts.push(ones[hundred] + " শত");
  if (n) parts.push(ones[n]);
  return parts.join(" ");
}

/** Bangla digits (০-৯) → ASCII, strip commas/spaces. "১৫,০০০" → "15000" */
export const toEn = (v: unknown) =>
  String(v ?? "")
    .replace(/[০-৯]/g, (d) => String(digits.indexOf(d)))
    .replace(/[,\s]/g, "");

export const parseNum = (v: unknown) => {
  const n = Number(toEn(v));
  return Number.isFinite(n) ? n : 0;
};
