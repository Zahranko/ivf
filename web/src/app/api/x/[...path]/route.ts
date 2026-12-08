import { cookies, headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { API_BASE_URL } from "@/lib/api";
import { REFRESH_COOKIE, SESSION_COOKIE } from "@/lib/constants";
import { forwardedHeaders } from "@/lib/forwarded-headers";
import { clientIpFrom, renewSession } from "@/lib/refresh";
import { crossSiteRefusal } from "@/lib/same-origin";
import { sessionCookieOptions } from "@/lib/session-cookies";

// The browser's one door to the API: /api/x/<path> -> <API>/api/<path>, with
// the session cookie turned into a bearer token. Request and response bodies
// stream through untouched, so a 60 MB video upload or a seekable video
// download never sits in this server's memory.
//
// Only these API areas are reachable; the sign-in endpoints have their own
// handlers (they set cookies).
const ALLOWED = [/^journey(\/|$)/, /^patients(\/|$)/, /^users(\/|$)/, /^lookups\//, /^settings\//, /^Auth\/(me|change-password)$/];

const REQUEST_HEADERS = ["content-type", "x-file-name", "range", "if-range", "accept"];
const RESPONSE_HEADERS = [
  "content-type", "content-length", "content-disposition", "content-range", "accept-ranges",
  "retry-after", "cache-control", "etag", "last-modified",
];

export const dynamic = "force-dynamic";

async function forward(request: NextRequest, path: string, token: string | undefined, ip: string | undefined, body?: BodyInit | null) {
  const out = new Headers(forwardedHeaders(ip));
  for (const name of REQUEST_HEADERS) {
    const v = request.headers.get(name);
    if (v) out.set(name, v);
  }
  const length = request.headers.get("content-length");
  if (length) out.set("content-length", length);
  if (token) out.set("authorization", `Bearer ${token}`);

  return fetch(`${API_BASE_URL}/api/${path}${request.nextUrl.search}`, {
    method: request.method,
    headers: out,
    body,
    cache: "no-store",
    redirect: "manual",
    // Required by Node's fetch to stream a request body.
    ...(body ? { duplex: "half" } : {}),
  } as RequestInit);
}

async function handle(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const refused = crossSiteRefusal(request);
  if (refused) return refused;

  const path = (await ctx.params).path.map(encodeURIComponent).join("/");
  if (!ALLOWED.some((re) => re.test(path))) return NextResponse.json({ message: "Not found." }, { status: 404 });

  const store = await cookies();
  const ip = clientIpFrom(await headers());
  const hasBody = request.method !== "GET" && request.method !== "HEAD";

  let res: Response;
  try {
    res = await forward(request, path, store.get(SESSION_COOKIE)?.value, ip, hasBody ? request.body : null);
  } catch {
    return NextResponse.json({ message: "The service is unreachable. Try again in a moment." }, { status: 503 });
  }

  // A <video> or download link can't renew a session itself, so a GET that
  // meets an expired token renews here and repeats once. (A POST's body is
  // already spent; client code renews and resends those.)
  let renewed: { token: string; refreshToken: string; refreshExpiresInSeconds: number } | null = null;
  const refreshToken = store.get(REFRESH_COOKIE)?.value;
  if (res.status === 401 && !hasBody && refreshToken) {
    const renewal = await renewSession(refreshToken, ip);
    if (renewal.status === "renewed") {
      renewed = renewal.tokens;
      res = await forward(request, path, renewed.token, ip);
    }
  }

  const responseHeaders = new Headers();
  for (const name of RESPONSE_HEADERS) {
    const v = res.headers.get(name);
    if (v) responseHeaders.set(name, v);
  }
  if (!responseHeaders.has("cache-control")) responseHeaders.set("cache-control", "private, no-store");

  const response = new NextResponse(res.body, { status: res.status, headers: responseHeaders });
  if (renewed) {
    const options = sessionCookieOptions(renewed.refreshExpiresInSeconds);
    response.cookies.set(SESSION_COOKIE, renewed.token, options);
    response.cookies.set(REFRESH_COOKIE, renewed.refreshToken, options);
  }
  return response;
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE, handle as PATCH };
