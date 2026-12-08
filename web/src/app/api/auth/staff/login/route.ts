import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { postAnonymous } from "@/lib/api";
import { readBody, readTokens, relayError } from "@/lib/auth-route";
import { crossSiteRefusal } from "@/lib/same-origin";
import { setSessionCookies } from "@/lib/session-cookies";

export async function POST(request: Request) {
  const refused = crossSiteRefusal(request);
  if (refused) return refused;

  const body = await readBody<{ userName: string; password: string }>(request);
  const userName = typeof body?.userName === "string" ? body.userName.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!userName || !password) return NextResponse.json({ message: "Enter your username and password." }, { status: 400 });

  try {
    const res = await postAnonymous("/api/Auth/login", { userName, password });
    if (!res.ok) return relayError(res, "Sign-in failed.");
    const tokens = await readTokens(res);
    if (!tokens) return NextResponse.json({ message: "Sign-in failed." }, { status: 502 });
    setSessionCookies(await cookies(), tokens);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ message: "The service is unreachable. Try again in a moment." }, { status: 503 });
  }
}
