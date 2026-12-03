"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, appPassword, authToken, safeEqual } from "@/lib/auth";

export async function login(_: string | null, f: FormData): Promise<string | null> {
  const pw = await appPassword();
  if (!pw) return "unset";
  const given = String(f.get("password") ?? "");
  if (!safeEqual(given, pw)) return "wrong";
  (await cookies()).set(COOKIE, await authToken(pw), {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}
