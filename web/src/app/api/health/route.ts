import { NextResponse } from "next/server";

// Is this Next server up? The deploy's readiness check (nginny HEALTH). It
// deliberately doesn't ask the API: a web release must not wait on, or be
// rolled back over, the API having a bad minute. Anonymous; touches nothing.
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
}
