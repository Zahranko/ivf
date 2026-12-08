import { NextResponse } from "next/server";

// Cross-site write protection for /api/*. It lives in the route handlers, not
// proxy.ts, because Next 16's proxy buffers request bodies and cuts them at
// 10 MB, which would truncate every identity video. Browsers say where a
// request came from in Sec-Fetch-Site and no page script can forge it; a
// request without it (not a browser) still faces the SameSite cookie rules.
const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function crossSiteRefusal(request: Request): NextResponse | null {
  if (!UNSAFE.has(request.method)) return null;
  const site = request.headers.get("sec-fetch-site");
  return site === "cross-site" || site === "same-site"
    ? NextResponse.json({ message: "This request didn't come from this site." }, { status: 403 })
    : null;
}
