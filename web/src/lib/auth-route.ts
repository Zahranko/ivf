import { NextResponse } from "next/server";
import { readError } from "@/lib/api";
import { isTokenPair, type TokenPair } from "@/lib/refresh";

// Turns an API answer into the JSON the sign-in forms read: the API's own
// { message, code, retryAfterSeconds } on failure.
export async function relayError(res: Response, fallback: string) {
  const err = await readError(res, fallback);
  return NextResponse.json(
    { message: err.message, code: err.code, retryAfterSeconds: err.retryAfterSeconds },
    { status: err.status },
  );
}

export async function readTokens(res: Response): Promise<TokenPair | null> {
  const parsed = await res.json().catch(() => null);
  return isTokenPair(parsed) ? parsed : null;
}

export async function readBody<T>(request: Request): Promise<Partial<T> | null> {
  const body = await request.json().catch(() => null);
  return body && typeof body === "object" ? (body as Partial<T>) : null;
}
