import Electricity from "./new/electricity";
import type { T } from "@/lib/i18n";
import type { Fields } from "@/lib/db";

export type InvoiceDefaults = {
  rent: number; electricity: number; water: number; gas: number; service_charge: number;
  other: number; other_note: string; previous_due: number; paid: number; note: string;
  meter_prev: number; meter_curr: number; unit_rate: number;
};

const n = { type: "text", autoComplete: "off" } as const;

/**
 * All invoice inputs; shared by create and edit forms.
 * `fields` hides charges the building doesn't use (they submit 0).
 * `dueLocked`: previous due is carried from last month automatically, so it's read-only except on a tenant's first bill.
 */
export default function InvoiceFields({ d, fields, dueLocked, T }: { d: InvoiceDefaults; fields: Fields; dueLocked: boolean; T: T }) {
  const { t } = T;
  const zero = (name: string) => <input type="hidden" name={name} value={0} />;
  return (
    <>
      <label>{t("বাড়ি ভাড়া", "Rent")}<input name="rent" {...n} defaultValue={d.rent} /></label>
      {fields.electricity
        ? <Electricity prev={d.meter_prev} rate={d.unit_rate} curr={d.meter_curr} amount={d.electricity} lang={T.lang} />
        : zero("electricity")}
      {fields.water ? <label>{t("পানি বিল", "Water")}<input name="water" {...n} defaultValue={d.water} /></label> : zero("water")}
      {fields.gas ? <label>{t("গ্যাস বিল", "Gas")}<input name="gas" {...n} defaultValue={d.gas} /></label> : zero("gas")}
      {fields.service_charge
        ? <label>{t("সার্ভিস চার্জ", "Service charge")}<input name="service_charge" {...n} defaultValue={d.service_charge} /></label>
        : zero("service_charge")}
      {fields.other ? (
        <>
          <label>{t("অন্যান্য", "Other")}<input name="other" {...n} defaultValue={d.other} /></label>
          <label>{t("অন্যান্য (বিবরণ — বিলে বাংলায় দেখাবে)", "Other (description — shown on bill)")}<input name="other_note" placeholder={t("যেমন: ময়লা বিল", "e.g. ময়লা বিল")} defaultValue={d.other_note} /></label>
        </>
      ) : <>{zero("other")}<input type="hidden" name="other_note" value="" /></>}
      <label>
        {dueLocked ? t("পূর্বের বকেয়া (আগের মাস থেকে)", "Previous due (from last month)") : t("পূর্বের বকেয়া (শুরুর বকেয়া)", "Previous due (opening balance)")}
        <input name="previous_due" {...n} defaultValue={d.previous_due} readOnly={dueLocked} className={dueLocked ? "ro" : undefined} />
      </label>
      <label>{t("পরিশোধিত", "Paid")}<input name="paid" {...n} defaultValue={d.paid} /></label>
      <label style={{ gridColumn: "1/-1" }}>{t("মন্তব্য (বিলে দেখাবে)", "Note (shown on bill)")}<input name="note" defaultValue={d.note} /></label>
    </>
  );
}
