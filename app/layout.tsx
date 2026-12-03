import "./globals.css";
import Link from "next/link";
import NavLinks from "./nav-links";
import { logout } from "./login/actions";
import { toggleLang } from "./lang-action";
import { getT } from "@/lib/lang";

export const metadata = {
  title: "বাড়ি ভাড়া · Rent Invoice",
  applicationName: "বাড়ি ভাড়া",
  icons: { icon: "/favicon.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "বাড়ি ভাড়া", statusBarStyle: "black-translucent" as const },
  formatDetection: { telephone: false },
  other: { "apple-mobile-web-app-capable": "yes" },
};
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" as const, themeColor: "#0f766e" };

const navBtn = { background: "transparent", padding: 0, fontWeight: 500 } as const;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { t, lang } = await getT();
  return (
    <html lang={lang}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <nav>
          <div className="top">
            <Link href="/" className="brand">🏠 {t("বাড়ি ভাড়া", "Rent Manager")}</Link>
            <form action={toggleLang}><button style={navBtn} className="lang-btn">{t("English", "বাংলা")}</button></form>
            <form action={logout}><button style={navBtn} className="out-btn" title={t("লগআউট", "Logout")}>⎋ <span>{t("লগআউট", "Logout")}</span></button></form>
          </div>
          <NavLinks items={[
            { href: "/", icon: "📊", label: t("ড্যাশবোর্ড", "Dashboard") },
            { href: "/invoices/new", icon: "➕", label: t("নতুন বিল", "New bill") },
            { href: "/tenants", icon: "👥", label: t("ভাড়াটিয়া", "Tenants") },
            { href: "/history", icon: "📜", label: t("হিস্ট্রি", "History") },
            { href: "/print", icon: "🖨", label: t("প্রিন্ট", "Print") },
            { href: "/settings", icon: "⚙️", label: t("সেটিংস", "Settings") },
          ]} />
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
