import type { cookies } from "next/headers";
import { REFRESH_COOKIE, SESSION_COOKIE } from "@/lib/constants";
import type { TokenPair } from "@/lib/refresh";

type CookieStore = Awaited<ReturnType<typeof cookies>>;

export { isTokenPair, type TokenPair } from "@/lib/refresh";

// Both HttpOnly. The access cookie outlives the token inside it on purpose:
// the JWT's own exp decides whether it is usable, and keeping the cookie lets
// the proxy tell "expired, renew it" from "never signed in".
export function sessionCookieOptions(refreshExpiresInSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: refreshExpiresInSeconds > 0 ? refreshExpiresInSeconds : 7 * 24 * 60 * 60,
  };
}

export function setSessionCookies(store: CookieStore, tokens: TokenPair) {
  const options = sessionCookieOptions(tokens.refreshExpiresInSeconds);
  store.set(SESSION_COOKIE, tokens.token, options);
  store.set(REFRESH_COOKIE, tokens.refreshToken, options);
}

export function clearSessionCookies(store: CookieStore) {
  store.delete(SESSION_COOKIE);
  store.delete(REFRESH_COOKIE);
}
