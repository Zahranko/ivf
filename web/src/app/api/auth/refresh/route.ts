import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { REFRESH_COOKIE } from "@/lib/constants";
import { clientIpFrom, renewSession } from "@/lib/refresh";
import { crossSiteRefusal } from "@/lib/same-origin";
import { clearSessionCookies, setSessionCookies } from "@/lib/session-cookies";

// For a client fetch whose access token aged out mid-page. Goes through
// lib/refresh.ts, the single door that keeps two callers from spending the
// same refresh token (the API reads a second spend as theft).
export async function POST(request: Request) {
  const refused = crossSiteRefusal(request);
  if (refused) return refused;

  const store = await cookies();
  const refreshToken = store.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) return NextResponse.json({ message: "Your session has expired." }, { status: 401 });

  const renewal = await renewSession(refreshToken, clientIpFrom(await headers()));
  if (renewal.status === "renewed") {
    setSessionCookies(store, renewal.tokens);
    return NextResponse.json({ ok: true });
  }
  // Only the API's 401 ends the session; a blip keeps the cookies.
  if (renewal.status === "rejected") {
    clearSessionCookies(store);
    return NextResponse.json({ message: renewal.message }, { status: 401 });
  }
  return NextResponse.json({ message: renewal.message }, { status: 503 });
}
