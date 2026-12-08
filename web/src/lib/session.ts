import { cache } from "react";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/constants";
import { decodeSessionToken, isExpired, type SessionClaims } from "@/lib/jwt";

// The current user from the session cookie's claims (no /me round trip).
// proxy.ts has already renewed an expired token before any page renders.
export const getSession = cache(async (): Promise<SessionClaims | null> => {
  const claims = decodeSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  return claims && !isExpired(claims) ? claims : null;
});
