import { NextResponse, type NextRequest } from "next/server";
import { PATIENT_HOME, PATIENT_LOGIN, REFRESH_COOKIE, SESSION_COOKIE, STAFF_HOME, STAFF_LOGIN } from "@/lib/constants";
import { decodeSessionToken, isExpired, type SessionClaims } from "@/lib/jwt";
import { clientIpFrom, renewSession } from "@/lib/refresh";
import { safeNextPath } from "@/lib/safe-next";

// Page routing and session renewal (Next 16's renamed middleware).
//
// Two kinds of people use this site: staff (English console) and patients
// (Arabic journey). Each is kept on their own side: a patient who opens a
// console link lands on their journey, and the other way round. Expired access
// tokens are renewed here, before the page renders, through lib/refresh.ts.
//
// /api/* is NOT matched: Next buffers request bodies through the proxy and
// cuts them at 10 MB, which would truncate identity videos. Route handlers
// check their own sessions and cross-site writes.

type Area = "patient" | "staff" | "admin" | "patient-login" | "staff-login" | "root" | "public";

function areaOf(path: string): Area {
  if (path === "/") return "root";
  if (path === PATIENT_LOGIN) return "patient-login";
  if (path === STAFF_LOGIN) return "staff-login";
  if (path.startsWith(PATIENT_HOME)) return "patient";
  if (path.startsWith("/settings")) return "admin";
  if (path.startsWith(STAFF_HOME) || path.startsWith("/patients") || path.startsWith("/account")) return "staff";
  return "public";
}

const homeOf = (c: SessionClaims) => (c.role === "Patient" ? PATIENT_HOME : STAFF_HOME);

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAge > 0 ? maxAge : 7 * 24 * 60 * 60,
  };
}

// Where a request goes once we know who (if anyone) is asking.
function decide(request: NextRequest, area: Area, claims: SessionClaims | null): URL | null {
  const at = (p: string) => new URL(p, request.url);
  if (!claims) {
    if (area === "patient" || area === "root") return at(PATIENT_LOGIN);
    if (area === "staff" || area === "admin") {
      const url = at(STAFF_LOGIN);
      url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
      return url;
    }
    return null;
  }
  if (area === "root" || area === "patient-login" || area === "staff-login") {
    const next = area === "staff-login" ? safeNextPath(request.nextUrl.searchParams.get("next")) : "/";
    return at(next !== "/" && claims.role !== "Patient" ? next : homeOf(claims));
  }
  if (claims.role === "Patient" && (area === "staff" || area === "admin")) return at(PATIENT_HOME);
  if (claims.role !== "Patient" && area === "patient") return at(STAFF_HOME);
  if (area === "admin" && claims.role !== "Admin") return at(STAFF_HOME);
  return null;
}

function withReason(url: URL, reason: string | null) {
  if (reason && url.pathname.endsWith("/login")) url.searchParams.set("reason", reason);
  return url;
}

export async function proxy(request: NextRequest) {
  const area = areaOf(request.nextUrl.pathname);
  if (area === "public") return NextResponse.next();

  const access = request.cookies.get(SESSION_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  const claims = decodeSessionToken(access);

  if (claims && !isExpired(claims)) {
    const target = decide(request, area, claims);
    return target ? NextResponse.redirect(target) : NextResponse.next();
  }

  if (!refresh) {
    const target = decide(request, area, null);
    return target ? NextResponse.redirect(withReason(target, access ? "expired" : null)) : NextResponse.next();
  }

  const renewal = await renewSession(refresh, clientIpFrom(request.headers));

  if (renewal.status !== "renewed") {
    // A 401 means the session is over; anything else is a blip and the
    // cookies are kept so the next request can renew.
    const target = decide(request, area, null);
    const reason = renewal.status === "rejected" ? "expired" : "unavailable";
    const response = target ? NextResponse.redirect(withReason(target, reason)) : NextResponse.next();
    if (renewal.status === "rejected") {
      response.cookies.delete(SESSION_COOKIE);
      response.cookies.delete(REFRESH_COOKIE);
    }
    return response;
  }

  const { tokens } = renewal;
  const fresh = decodeSessionToken(tokens.token);
  const options = cookieOptions(tokens.refreshExpiresInSeconds);
  const target = decide(request, area, fresh);

  let response: NextResponse;
  if (target) {
    response = NextResponse.redirect(target);
  } else {
    // The page rendering next reads the renewed token, not the stale one.
    request.cookies.set(SESSION_COOKIE, tokens.token);
    request.cookies.set(REFRESH_COOKIE, tokens.refreshToken);
    response = NextResponse.next({ request });
  }
  response.cookies.set(SESSION_COOKIE, tokens.token, options);
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, options);
  return response;
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|icon.png|logo.png|.*\\.(?:png|jpg|svg|webp|ico|txt)$).*)"],
};
