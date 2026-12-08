import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { postAnonymous } from "@/lib/api";
import { readBody, readTokens, relayError } from "@/lib/auth-route";
import { DEVICE_COOKIE } from "@/lib/constants";
import { crossSiteRefusal } from "@/lib/same-origin";
import { setSessionCookies } from "@/lib/session-cookies";

const DOWN = "تعذّر الاتصال بالخدمة. حاول مرة أخرى بعد قليل.";

export async function POST(request: Request) {
  const refused = crossSiteRefusal(request);
  if (refused) return refused;

  const body = await readBody<{ challengeId: string; code: string }>(request);
  const store = await cookies();
  const deviceId = store.get(DEVICE_COOKIE)?.value;
  if (!deviceId) return NextResponse.json({ message: "سجّل الدخول من جديد.", code: "otp_expired" }, { status: 400 });

  try {
    const res = await postAnonymous("/api/patient-auth/verify", {
      challengeId: body?.challengeId,
      code: typeof body?.code === "string" ? body.code.trim() : "",
      deviceId,
      userAgent: request.headers.get("user-agent")?.slice(0, 400),
    });
    if (!res.ok) return relayError(res, DOWN);
    const tokens = await readTokens(res);
    if (!tokens) return NextResponse.json({ message: DOWN }, { status: 502 });
    setSessionCookies(store, tokens);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ message: DOWN }, { status: 503 });
  }
}
