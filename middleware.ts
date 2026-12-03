import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, appPassword, authToken, safeEqual } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  const pw = await appPassword();
  const cookie = req.cookies.get(COOKIE)?.value;
  if (pw && cookie && safeEqual(cookie, await authToken(pw))) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!login|_next/static|_next/image|favicon.ico|favicon.png|manifest.webmanifest|apple-touch-icon.png|icon-192.png|icon-512.png).*)"],
};
