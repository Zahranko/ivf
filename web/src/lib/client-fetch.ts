"use client";

// Client Components call our own /api/* handlers, never the API directly.
// Every error comes back as { message, code?, retryAfterSeconds? }.
export class ClientFetchError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

// One renewal at a time, shared by everything that met a 401 together.
let renewal: Promise<boolean> | null = null;
export function renewSession(): Promise<boolean> {
  renewal ??= fetch("/api/auth/refresh", { method: "POST" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      renewal = null;
    });
  return renewal;
}

function toError(status: number, body: unknown, fallback: string): ClientFetchError {
  const r = (body ?? {}) as { message?: unknown; code?: unknown; retryAfterSeconds?: unknown };
  return new ClientFetchError(
    status,
    typeof r.message === "string" ? r.message : fallback,
    typeof r.code === "string" ? r.code : undefined,
    typeof r.retryAfterSeconds === "number" ? r.retryAfterSeconds : undefined,
  );
}

export async function fetchJson<T>(input: string, init?: RequestInit & { json?: unknown }, fallback = "Something went wrong."): Promise<T> {
  const { json, ...rest } = init ?? {};
  const request = (): Promise<Response> =>
    fetch(input, {
      ...rest,
      headers: { ...(rest.headers ?? {}), ...(json !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });

  let res: Response;
  try {
    res = await request();
    // The access token lasts 15 minutes; renew once and repeat.
    if (res.status === 401 && !input.startsWith("/api/auth/") && (await renewSession())) res = await request();
  } catch {
    throw new ClientFetchError(0, fallback);
  }

  const body = await res.json().catch(() => undefined);
  if (!res.ok || body === undefined) throw toError(res.ok ? 502 : res.status, body, fallback);
  return body as T;
}

// Uploads a file as the raw request body, reporting progress (fetch can't),
// renewing the session once if it had aged out.
export function uploadFile<T>(url: string, file: Blob, fileName: string, onProgress?: (fraction: number) => void, fallback = "Upload failed."): Promise<T> {
  const attempt = () =>
    new Promise<{ status: number; body: unknown }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.setRequestHeader("Content-Type", "application/octet-stream");
      xhr.setRequestHeader("X-File-Name", encodeURIComponent(fileName));
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
      };
      xhr.onload = () => {
        let body: unknown;
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          body = undefined;
        }
        resolve({ status: xhr.status, body });
      };
      xhr.onerror = () => reject(new ClientFetchError(0, fallback));
      xhr.send(file);
    });

  return (async () => {
    let r = await attempt();
    if (r.status === 401 && (await renewSession())) {
      onProgress?.(0);
      r = await attempt();
    }
    if (r.status < 200 || r.status >= 300 || r.body === undefined) throw toError(r.status, r.body, fallback);
    return r.body as T;
  })();
}

export async function signOut(to: string) {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  window.location.assign(to);
}
