"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { LANG_COOKIE } from "@/lib/i18n";

export async function toggleLang() {
  const c = await cookies();
  const next = c.get(LANG_COOKIE)?.value === "en" ? "bn" : "en";
  c.set(LANG_COOKIE, next, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}
