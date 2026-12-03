export const COOKIE = "ri_auth";

export async function authToken(password: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode("rent-invoice-session-v1"));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function appPassword(): Promise<string | undefined> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  try {
    const { env } = await getCloudflareContext({ async: true });
    const v = (env as unknown as { APP_PASSWORD?: string }).APP_PASSWORD;
    if (v) return v;
  } catch {}
  return process.env.APP_PASSWORD || undefined;
}
