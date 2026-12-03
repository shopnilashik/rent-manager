"use client";
import { useActionState, useEffect, useState } from "react";
import { login } from "./actions";
import { makeT, type Lang } from "@/lib/i18n";

export default function Login() {
  const [err, action, pending] = useActionState(login, null);
  const [lang, setLang] = useState<Lang>("bn");
  useEffect(() => { if (/(^|; )lang=en/.test(document.cookie)) setLang("en"); }, []);
  const { t } = makeT(lang);
  const msg = err === "wrong" ? t("ভুল পাসওয়ার্ড", "Wrong password")
    : err === "unset" ? t("পাসওয়ার্ড এখনো সেট করা হয়নি (APP_PASSWORD)।", "Password not set yet (APP_PASSWORD).") : null;
  return (
    <div className="card" style={{ maxWidth: 360, margin: "40px auto" }}>
      <h1>🔒 {t("লগইন", "Login")}</h1>
      <form action={action} style={{ display: "grid", gap: 12 }}>
        <label>{t("পাসওয়ার্ড", "Password")}<input name="password" type="password" required autoFocus /></label>
        {msg && <p style={{ color: "var(--red)", margin: 0 }}>{msg}</p>}
        <button disabled={pending}>{pending ? t("অপেক্ষা করুন...", "Please wait...") : t("প্রবেশ করুন", "Sign in")}</button>
      </form>
    </div>
  );
}
