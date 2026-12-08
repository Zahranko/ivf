// Zero-dependency JWT payload decoding, no signature check by design: the
// token only reaches us from our own HttpOnly cookie, so its claims are
// trusted for display and routing. The API enforces every permission.

export type Role = "Admin" | "Manager" | "Employee" | "Patient";

export type SessionClaims = {
  userId: string;
  userName: string;
  fullName: string;
  role: Role;
  patientId: number | null;
  exp: number;
};

function base64UrlToUtf8(input: string): string {
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

const ROLES: Role[] = ["Admin", "Manager", "Employee", "Patient"];

export function decodeSessionToken(token: string | undefined | null): SessionClaims | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const p = JSON.parse(base64UrlToUtf8(parts[1])) as Record<string, unknown>;
    const role = (Array.isArray(p.role) ? p.role[0] : p.role) as Role;
    if (typeof p.sub !== "string" || typeof p.exp !== "number" || !ROLES.includes(role)) return null;
    const userName = typeof p.unique_name === "string" ? p.unique_name : "";
    const pid = Number(p.patient_id);
    return {
      userId: p.sub,
      userName,
      fullName: typeof p.name === "string" && p.name.trim() ? p.name : userName,
      role,
      patientId: Number.isFinite(pid) && pid > 0 ? pid : null,
      exp: p.exp,
    };
  } catch {
    return null;
  }
}

export function isExpired(claims: SessionClaims, nowMs = Date.now()): boolean {
  return claims.exp * 1000 <= nowMs;
}

export const isStaff = (role: Role) => role !== "Patient";
export const canManagePatients = (role: Role) => role === "Admin" || role === "Manager";
