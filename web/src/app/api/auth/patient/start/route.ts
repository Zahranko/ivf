import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { postAnonymous } from "@/lib/api";
import { readBody, relayError } from "@/lib/auth-route";
import { DEVICE_COOKIE, DEVICE_MAX_AGE } from "@/lib/constants";
import { crossSiteRefusal } from "@/lib/same-origin";

const DOWN = "ØªØ¹Ø°ÙØ± Ø§ÙØ§ØªØµØ§Ù Ø¨Ø§ÙØ®Ø¯ÙØ©. Ø­Ø§ÙÙ ÙØ±Ø© Ø£Ø®Ø±Ù Ø¨Ø¹Ø¯ ÙÙÙÙ.";

// Step 1 of patient sign-in (passwordless: the phone number only). Mints this browser's device id if it has none:
// the API ties the account to the first device that completes the code step.
export async function POST(request: Request) {
  const refused = crossSiteRefusal(request);
  if (refused) return refused;

  const body = await readBody<{ phone: string }>(request);
  const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
  if (!phone) return NextResponse.json({ message: "أدخل رقم الهاتف." }, { status: 400 });

  const store = await cookies();
  let deviceId = store.get(DEVICE_COOKIE)?.value;
  if (!deviceId || deviceId.length < 32) {
    deviceId = randomBytes(32).toString("base64url");
  }
  // Re-set every time so the long expiry keeps sliding forward.
  store.set(DEVICE_COOKIE, deviceId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DEVICE_MAX_AGE,
  });

  try {
    const res = await postAnonymous("/api/patient-auth/start", {
      phone,
      deviceId,
      userAgent: request.headers.get("user-agent")?.slice(0, 400),
    });
    if (!res.ok) return relayError(res, DOWN);
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json({ message: DOWN }, { status: 503 });
  }
}
