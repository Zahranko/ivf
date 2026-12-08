import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { postAnonymous } from "@/lib/api";
import { readBody, relayError } from "@/lib/auth-route";
import { DEVICE_COOKIE } from "@/lib/constants";
import { crossSiteRefusal } from "@/lib/same-origin";

const DOWN = "تعذّر الاتصال بالخدمة. حاول مرة أخرى بعد قليل.";

export async function POST(request: Request) {
  const refused = crossSiteRefusal(request);
  if (refused) return refused;

  const body = await readBody<{ challengeId: string }>(request);
  const deviceId = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!deviceId) return NextResponse.json({ message: "سجّل الدخول من جديد.", code: "otp_expired" }, { status: 400 });

  try {
    const res = await postAnonymous("/api/patient-auth/resend", { challengeId: body?.challengeId, deviceId });
    if (!res.ok) return relayError(res, DOWN);
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json({ message: DOWN }, { status: 503 });
  }
}
