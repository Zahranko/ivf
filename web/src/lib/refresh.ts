import { forwardedHeaders } from "@/lib/forwarded-headers";

// The one place that spends a refresh token.
//
// The API rotates on every POST /api/Auth/refresh: the token presented is
// revoked and replaced. Presenting a revoked one doesn't merely fail —
// AuthService reads it as a leaked credential and revokes the user's whole
// chain (RevokeAllForUserAsync), signing them out of every device. So a
// *second, simultaneous* call with the same token is far more damaging than a
// slow one, and there are several ways to make one by accident: the document
// and RSC requests of a single page load both passing through proxy.ts, two
// open tabs, or a client-side fetch calling /api/auth/refresh while a
// navigation renews in the proxy.
//
// Hence one door, which every caller goes through:
//   - one in-flight exchange per refresh token, shared by all its holders;
//   - the answer is remembered for a grace window, so a request that was
//     already in the air carrying the old cookie is handed the same new pair
//     instead of replaying a spent token.
//
// The state lives on globalThis because proxy.ts and the route handlers are
// bundled separately, though they share one Node process (proxy runs on the
// Node.js runtime as of Next 16). If a deployment ever did split them, this
// degrades to de-duping within each bundle rather than breaking.

const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:5205";

// Long enough to cover a page load's parallel requests and a browser that has
// not stored the new cookie yet; short enough that a genuinely leaked token
// can't be replayed at leisure. (60s until 2026-11-15: a spent refresh token
// replayed inside the window is handed the new pair instead of tripping the
// API's theft check, so the window is kept to what a page load needs.)
const GRACE_MS = 15_000;

// The API sits on a shared host whose app pool can be slow to answer, and a
// rotation lost to an abandoned request costs the session — so wait, but not
// forever: a wedged upstream must not hold a page navigation open.
const TIMEOUT_MS = 20_000;

const UNAVAILABLE = "The service is busy right now. Please try again in a moment.";
const OVER = "Your session has expired. Please log in again.";

// What /api/Auth/login and /api/Auth/refresh both return.
export type TokenPair = {
  token: string;
  refreshToken: string;
  expiresInSeconds: number;
  refreshExpiresInSeconds: number;
};

export function isTokenPair(value: unknown): value is TokenPair {
  const v = value as Partial<TokenPair> | null;
  return !!v && typeof v.token === "string" && typeof v.refreshToken === "string";
}

// "rejected" is the only outcome that means the session is over. "unavailable"
// says nothing about it — the caller must keep the cookies and try again.
export type Renewal =
  | { status: "renewed"; tokens: TokenPair }
  | { status: "rejected"; message: string }
  | { status: "unavailable"; message: string };

type State = {
  inFlight: Map<string, Promise<Renewal>>;
  recent: Map<string, { at: number; renewal: Renewal }>;
};

const globalRef = globalThis as typeof globalThis & { __ivfRenewals?: State };
const state: State = (globalRef.__ivfRenewals ??= { inFlight: new Map(), recent: new Map() });

function messageOf(parsed: unknown): string | null {
  const message = (parsed as { message?: unknown } | null)?.message;
  return typeof message === "string" && message.trim() ? message : null;
}

async function exchange(refreshToken: string, clientIp?: string): Promise<Renewal> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/api/Auth/refresh`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // /api/Auth/refresh is [AllowAnonymous], so the API's rate limiter
        // buckets it by IP (Program.cs's `guest_ip_` partition, 60/min).
        // Without the real client's address every employee's renewals — and
        // every login attempt — share one window under this server's own IP,
        // and a busy morning starts coming back 429.
        ...forwardedHeaders(clientIp),
      },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { status: "unavailable", message: UNAVAILABLE };
  }

  const text = await res.text().catch(() => "");
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Not JSON — the messages below stand in.
  }

  if (res.ok) {
    // A 200 that isn't a token pair means something in front of the API
    // answered for it; that's a fault, not a verdict on the session.
    return isTokenPair(parsed)
      ? { status: "renewed", tokens: parsed }
      : { status: "unavailable", message: UNAVAILABLE };
  }

  // AuthController answers a spent, revoked or aged-out token with 401 — that
  // one is final. A 429, a 5xx or an unreachable host is not: treating those
  // as "expired" is what signed people out for good over a passing blip.
  if (res.status === 401) return { status: "rejected", message: messageOf(parsed) ?? OVER };
  return { status: "unavailable", message: messageOf(parsed) ?? UNAVAILABLE };
}

export function renewSession(refreshToken: string, clientIp?: string): Promise<Renewal> {
  const now = Date.now();
  for (const [token, cached] of state.recent) {
    if (now - cached.at >= GRACE_MS) state.recent.delete(token);
  }

  const pending = state.inFlight.get(refreshToken);
  if (pending) return pending;

  const cached = state.recent.get(refreshToken);
  if (cached) return Promise.resolve(cached.renewal);

  const call = exchange(refreshToken, clientIp)
    .then((renewal) => {
      // Only a definite answer is worth remembering. "Couldn't ask" has to be
      // retried on the next request, not cached as a verdict.
      if (renewal.status !== "unavailable") {
        state.recent.set(refreshToken, { at: Date.now(), renewal });
      }
      return renewal;
    })
    .finally(() => {
      state.inFlight.delete(refreshToken);
    });

  state.inFlight.set(refreshToken, call);
  return call;
}

// The visitor's address, as the edge in front of this app saw it.
//
// X-Forwarded-For is a list every proxy APPENDS to, so only its right end is
// written by infrastructure we trust; the left end is whatever the browser
// sent. This used to take the leftmost entry and forward it to the API signed
// with API_PROXY_SECRET, which the API trusts — so any visitor could send
// "X-Forwarded-For: <office IP>" and walk past every rate limit (security
// review, 2026-11-15). Now it counts from the right: TRUSTED_PROXY_HOPS is how
// many proxies in front of this app append to the header (default 1, the
// edge). If the visitor's own address turns out to be one further left (e.g.
// a CDN and then a load balancer both append), raise it to 2 — the one-time
// log line below says how many entries a normal request arrives with.
//
// Used by every call that forwards an address to the API: lib/api.ts and the
// renewals here. Anything that doesn't look like an IP is dropped, and the API
// then buckets the request under this server's own address.
const IP_LIKE = /^[0-9A-Fa-f:.]{2,45}$/;
let loggedShape = false;

export function clientIpFrom(headers: Headers): string | undefined {
  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const hops = forwardedFor.split(",").map((h) => h.trim()).filter(Boolean);
    const trusted = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS) || 1);
    if (!loggedShape) {
      loggedShape = true;
      console.info(`[client-ip] X-Forwarded-For arrived with ${hops.length} entr${hops.length === 1 ? "y" : "ies"}; using entry ${trusted} from the right (TRUSTED_PROXY_HOPS=${trusted}).`);
    }
    const pick = hops[hops.length - trusted];
    return pick && IP_LIKE.test(pick) ? pick : undefined;
  }
  const real = headers.get("x-real-ip")?.trim();
  return real && IP_LIKE.test(real) ? real : undefined;
}
