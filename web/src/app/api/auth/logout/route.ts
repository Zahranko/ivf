import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { postAnonymous } from "@/lib/api";
import { REFRESH_COOKIE } from "@/lib/constants";
import { crossSiteRefusal } from "@/lib/same-origin";
import { clearSessionCookies } from "@/lib/session-cookies";

// Revokes the session server-side (best effort), then clears the cookies.
// The device cookie stays: it is what lets this phone sign in again.
export async function POST(request: Request) {
  const refused = crossSiteRefusal(request);
  if (refused) return refused;

  const store = await cookies();
  const refreshToken = store.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    try {
      await postAnonymous("/api/Auth/logout", { refreshToken });
    } catch {
      // Cookies are cleared either way.
    }
  }
  clearSessionCookies(store);
  return NextResponse.json({ ok: true });
}
