import { cookies, headers } from "next/headers";
import { SESSION_COOKIE } from "@/lib/constants";
import { forwardedHeaders } from "@/lib/forwarded-headers";
import { clientIpFrom } from "@/lib/refresh";

// Server-only (next/headers can't run in a Client Component). Client
// Components call our own /api/* route handlers instead.
export const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:5205";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

export async function readError(res: Response, fallback = "Something went wrong."): Promise<ApiError> {
  const text = await res.text().catch(() => "");
  try {
    const p = JSON.parse(text) as { message?: unknown; code?: unknown; retryAfterSeconds?: unknown };
    return new ApiError(
      res.status,
      typeof p.message === "string" ? p.message : fallback,
      typeof p.code === "string" ? p.code : undefined,
      typeof p.retryAfterSeconds === "number" ? p.retryAfterSeconds : undefined,
    );
  } catch {
    return new ApiError(res.status, fallback);
  }
}

export async function clientIp(): Promise<string | undefined> {
  return clientIpFrom(await headers());
}

// For Server Components: the caller's session as a bearer token.
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...forwardedHeaders(await clientIp()),
    },
    cache: "no-store",
  });
  if (!res.ok) throw await readError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// Sign-in steps need no session.
export async function postAnonymous(path: string, body: unknown): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...forwardedHeaders(await clientIp()) },
    body: JSON.stringify(body),
    cache: "no-store",
  });
}
