import type { FileKind, JourneyStep, RequestStatus } from "@/lib/types";

// Staff-side labels and formatting. Stored times are Jordan time already
// (the API's AppClock), so they are shown as-is, never converted.

export const STATUS_LABEL: Record<RequestStatus, string> = {
  Draft: "In progress",
  Submitted: "Submitted",
  UnderReview: "Under review",
  Approved: "Approved",
  Rejected: "Rejected",
  NeedsChanges: "Needs changes",
};

export const STEP_LABEL: Record<JourneyStep, string> = {
  Profile: "Details missing",
  Video: "Video",
  Documents: "Documents",
  Consent: "Consent",
  Done: "Done",
};

// The patient's own steps (staff enter the details, so "Profile" is step 0:
// an account still waiting for them).
export const STEP_INDEX: Record<JourneyStep, number> = { Profile: 0, Video: 1, Documents: 2, Consent: 3, Done: 4 };
export const PATIENT_STEPS = 3;

export function stepText(step: JourneyStep): string {
  return step === "Profile" ? "details missing" : `step ${Math.min(STEP_INDEX[step], PATIENT_STEPS)} of ${PATIENT_STEPS}`;
}

export const FILE_LABEL: Record<FileKind, string> = {
  IdentityVideo: "Identity video",
  IdCard: "ID card",
  ResidenceOrMarriage: "Residence / marriage proof",
  SignedConsent: "Signed consent",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parts(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso);
  if (!m) return null;
  return { y: +m[1], mo: +m[2], d: +m[3], h: m[4] ? +m[4] : null, mi: m[5] ? +m[5] : null };
}

export function formatDate(iso: string | null | undefined): string {
  const p = iso ? parts(iso) : null;
  return p ? `${p.d} ${MONTHS[p.mo - 1]} ${p.y}` : "—";
}

export function formatDateTime(iso: string | null | undefined): string {
  const p = iso ? parts(iso) : null;
  if (!p) return "—";
  if (p.h === null) return formatDate(iso);
  return `${p.d} ${MONTHS[p.mo - 1]} ${p.y}, ${String(p.h).padStart(2, "0")}:${String(p.mi).padStart(2, "0")}`;
}

export function formatPhone(phone: string): string {
  if (phone.startsWith("962") && phone.length === 12) return `+962 ${phone.slice(3, 5)} ${phone.slice(5, 8)} ${phone.slice(8)}`;
  return `+${phone}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function fullName(p: { firstName: string | null; lastName: string | null }): string | null {
  const s = `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim();
  return s || null;
}

// 962791234567 -> 0791234567 (how Jordanians type their own number).
export function localPhone(phone: string): string {
  return phone.startsWith("962") && phone.length === 12 ? `0${phone.slice(3)}` : `+${phone}`;
}
