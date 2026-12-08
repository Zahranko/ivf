// Where to go after signing in, from ?next=. It comes from the address bar,
// so anything that isn't a plain in-app path falls back to "/".
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (/[\u0000-\u001f\u007f]/.test(next)) return "/";
  try {
    const url = new URL(next, "http://app.invalid");
    if (url.origin !== "http://app.invalid" || url.pathname.endsWith("/login")) return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}
