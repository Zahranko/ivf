"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { copyText, useToast } from "@/components/staff/Toast";
import { ClientFetchError, fetchJson } from "@/lib/client-fetch";
import { FILE_LABEL, formatBytes, formatDate, formatDateTime, formatPhone, fullName, localPhone, STATUS_LABEL, STEP_INDEX } from "@/lib/format";
import { canManagePatients, type Role } from "@/lib/jwt";
import { generatePassword, loginMessage } from "@/lib/passwords";
import type { FileKind, PatientDetail, PatientFile, RequestStatus } from "@/lib/types";

const REVIEW: { status: RequestStatus; label: string; color: string }[] = [
  { status: "UnderReview", label: "Under review", color: "var(--sky-400)" },
  { status: "NeedsChanges", label: "Needs changes", color: "var(--coral-500)" },
  { status: "Approved", label: "Approve", color: "var(--ok)" },
  { status: "Rejected", label: "Reject", color: "var(--danger)" },
];

const HISTORY_LABEL: Record<string, string> = {
  Created: "Account created",
  Submitted: "Request submitted",
  Resubmitted: "Request submitted again",
  DeviceBound: "Device linked",
  DeviceReset: "Device unlinked",
  PasswordReset: "Password reset",
  Disabled: "Account disabled",
  Enabled: "Account enabled",
  NoteUpdated: "Internal note updated",
};

function historyLabel(action: string) {
  if (action.startsWith("Status:")) return `Status → ${STATUS_LABEL[action.slice(7) as RequestStatus] ?? action.slice(7)}`;
  return HISTORY_LABEL[action] ?? action;
}

export function PatientFileView({ initial, role, inboxUrl }: { initial: PatientDetail; role: Role; inboxUrl: string }) {
  const router = useRouter();
  const toast = useToast();
  const [p, setP] = useState(initial);
  const manage = canManagePatients(role);
  const name = fullName(p);
  const files = new Map<FileKind, PatientFile>(p.files.map((f) => [f.kind, f]));
  const fileUrl = (f: PatientFile) => `/api/x/patients/${p.id}/files/${f.id}`;

  function applied(next: PatientDetail, message: string) {
    setP(next);
    toast.show(message);
    router.refresh();
  }

  const chat = new URL(inboxUrl);
  chat.searchParams.set("phone", p.phone);
  if (name) chat.searchParams.set("name", name);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <Link href="/dashboard" className="back">
            <Icon name="arrowStart" size={16} /> Patients
          </Link>
          <div className="title-row">
            <h1 dir="auto">{name ?? formatPhone(p.phone)}</h1>
            <span className="pill" data-status={p.status}>
              {STATUS_LABEL[p.status]}
            </span>
            {!p.isActive && <span className="pill">Disabled</span>}
          </div>
          <p>
            {formatPhone(p.phone)}
            {p.submittedAt ? ` · submitted ${formatDateTime(p.submittedAt)}` : ` · created ${formatDate(p.createdAt)}, step ${Math.min(STEP_INDEX[p.step], 4)} of 4`}
          </p>
        </div>
        <div className="actions">
          <button className="btn" onClick={async () => toast.show((await copyText(localPhone(p.phone))) ? "Phone copied" : "Couldn't copy")}>
            <Icon name="copy" size={18} /> Copy phone
          </button>
          <a className="btn btn-primary" href={chat.toString()} target="_blank" rel="noopener noreferrer">
            <Icon name="chat" size={18} /> Open WhatsApp chat
          </a>
        </div>
      </div>

      <div className="file-grid">
        <div className="media">
          <section className="card">
            <div className="card-head">
              <h2>Identity video</h2>
              {files.get("IdentityVideo") && <span className="muted" style={{ fontSize: "0.875rem" }}>{formatDateTime(files.get("IdentityVideo")!.uploadedAt)}</span>}
            </div>
            <div className="card-body">
              {files.get("IdentityVideo") ? (
                <div className="player">
                  <video src={fileUrl(files.get("IdentityVideo")!)} controls playsInline preload="metadata" />
                </div>
              ) : (
                <div className="missing" style={{ aspectRatio: "16 / 7" }}>
                  <Icon name="video" size={26} />
                  Not recorded yet
                </div>
              )}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Documents</h2>
            </div>
            <div className="card-body">
              <div className="docs">
                {(["IdCard", "ResidenceOrMarriage", "SignedConsent"] as FileKind[]).map((kind) => {
                  const f = files.get(kind);
                  if (!f)
                    return (
                      <div key={kind} className="doc">
                        <div className="missing">
                          <Icon name="file" size={22} />
                          Not uploaded
                        </div>
                        <b>{FILE_LABEL[kind]}</b>
                      </div>
                    );
                  const isImage = f.contentType.startsWith("image/") && f.contentType !== "image/heic";
                  return (
                    <a key={kind} className="doc" href={fileUrl(f)} target="_blank" rel="noopener">
                      <div className="doc-img">
                        {isImage ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={fileUrl(f)} alt={FILE_LABEL[kind]} loading="lazy" />
                        ) : (
                          <span style={{ display: "grid", justifyItems: "center", gap: 6 }}>
                            <Icon name="file" size={30} />
                            <small>{f.contentType === "application/pdf" ? "PDF" : f.contentType.split("/")[1]?.toUpperCase()}</small>
                          </span>
                        )}
                      </div>
                      <b>{FILE_LABEL[kind]}</b>
                      <small>
                        {formatBytes(f.sizeBytes)} · {formatDate(f.uploadedAt)} · opens in a new tab
                      </small>
                    </a>
                  );
                })}
              </div>
            </div>
          </section>

          <History items={p.history} />
        </div>

        <aside className="side">
          <ReviewCard p={p} onDone={applied} />

          <section className="card">
            <div className="card-head">
              <h2>Details</h2>
            </div>
            <div className="card-body">
              <dl className="facts">
                <dt>Name</dt>
                <dd dir="auto">{name ?? "—"}</dd>
                <dt>Partner</dt>
                <dd dir="auto">{p.partnerName ?? "—"}</dd>
                <dt>Birth date</dt>
                <dd>{p.birthDate ? `${formatDate(p.birthDate)} (${p.age})` : "—"}</dd>
                <dt>Procedure</dt>
                <dd dir="auto">{p.procedure ?? "—"}</dd>
                <dt>Request</dt>
                <dd dir="auto">{p.requestType ?? "—"}</dd>
                <dt>Phone</dt>
                <dd>{formatPhone(p.phone)}</dd>
                <dt>Created</dt>
                <dd>{formatDateTime(p.createdAt)}</dd>
                {p.reviewedAt && (
                  <>
                    <dt>Last reviewed</dt>
                    <dd>{formatDateTime(p.reviewedAt)}</dd>
                  </>
                )}
              </dl>
            </div>
          </section>

          <NoteCard p={p} onDone={applied} />
          {manage && <AccountCard p={p} onDone={applied} onCopied={toast.show} />}
        </aside>
      </div>
      {toast.node}
    </div>
  );
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p className="notice notice-error" role="alert">
      <Icon name="alert" size={18} />
      {error}
    </p>
  ) : null;
}

function ReviewCard({ p, onDone }: { p: PatientDetail; onDone: (p: PatientDetail, m: string) => void }) {
  const [choice, setChoice] = useState<RequestStatus | null>(null);
  const [note, setNote] = useState("");
  const [toPatient, setToPatient] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draft = p.status === "Draft";

  async function save() {
    if (!choice) return;
    setBusy(true);
    setError(null);
    try {
      const next = await fetchJson<PatientDetail>(`/api/x/patients/${p.id}/status`, {
        method: "PUT",
        json: { status: choice, note: note || null, messageToPatient: choice === "NeedsChanges" ? toPatient : null },
      });
      onDone(next, `Marked ${STATUS_LABEL[choice].toLowerCase()}`);
      setChoice(null);
      setNote("");
      setToPatient("");
    } catch (err) {
      setError((err as ClientFetchError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Review</h2>
      </div>
      <div className="card-body">
        {draft ? (
          <p className="notice">
            <Icon name="clock" size={18} />
            The patient is still filling in their request (step {Math.min(STEP_INDEX[p.step], 4)} of 4). You can review it once they submit.
          </p>
        ) : (
          <>
            <div className="status-actions" role="group" aria-label="Set status">
              {REVIEW.map((r) => (
                <button
                  key={r.status}
                  className="sbtn"
                  style={{ ["--c" as string]: r.color }}
                  aria-pressed={choice === r.status}
                  disabled={p.status === r.status && r.status !== "NeedsChanges"}
                  onClick={() => setChoice((c) => (c === r.status ? null : r.status))}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <div className="reveal" data-open={choice ? "true" : "false"}>
              <div style={{ display: "grid", gap: "var(--space-md)" }}>
                {choice === "NeedsChanges" && (
                  <label className="field">
                    <span className="field-label">Message to the patient (Arabic)</span>
                    <textarea className="input" dir="rtl" lang="ar" value={toPatient} onChange={(e) => setToPatient(e.target.value)} maxLength={1000} placeholder="مثال: صورة الهوية غير واضحة، يرجى إعادة تصويرها." />
                    <span className="field-hint">Shown on their journey. They can fix it and submit again.</span>
                  </label>
                )}
                <label className="field">
                  <span className="field-label">
                    Internal note <span className="muted">(optional)</span>
                  </span>
                  <textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} style={{ minHeight: 72 }} />
                </label>
                {(choice === "Approved" || choice === "Rejected") && (
                  <p className="notice">
                    <Icon name="chat" size={18} />
                    Tell the patient on WhatsApp. This only records the decision.
                  </p>
                )}
                <ErrorLine error={error} />
                <button className="btn btn-primary" onClick={save} disabled={busy || (choice === "NeedsChanges" && !toPatient.trim())}>
                  {busy && <span className="spinner" aria-hidden />}
                  Save {choice ? `as ${STATUS_LABEL[choice].toLowerCase()}` : ""}
                </button>
              </div>
            </div>
            {p.messageToPatient && (
              <p className="notice notice-warm" dir="rtl" lang="ar">
                <Icon name="info" size={18} />
                {p.messageToPatient}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function NoteCard({ p, onDone }: { p: PatientDetail; onDone: (p: PatientDetail, m: string) => void }) {
  const [value, setValue] = useState(p.staffNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = value.trim() !== (p.staffNote ?? "");

  async function save() {
    setBusy(true);
    setError(null);
    try {
      onDone(await fetchJson<PatientDetail>(`/api/x/patients/${p.id}/note`, { method: "PUT", json: { staffNote: value } }), "Note saved");
    } catch (err) {
      setError((err as ClientFetchError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Internal note</h2>
        <span className="muted" style={{ fontSize: "0.8125rem" }}>Staff only</span>
      </div>
      <div className="card-body">
        <textarea className="input" dir="auto" value={value} onChange={(e) => setValue(e.target.value)} maxLength={2000} placeholder="Anything the team should know" />
        <ErrorLine error={error} />
        {dirty && (
          <button className="btn btn-sm" onClick={save} disabled={busy} style={{ justifySelf: "start" }}>
            {busy && <span className="spinner" aria-hidden />}
            Save note
          </button>
        )}
      </div>
    </section>
  );
}

function AccountCard({ p, onDone, onCopied }: { p: PatientDetail; onDone: (p: PatientDetail, m: string) => void; onCopied: (m: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  async function act(key: string, path: string, method: string, json: unknown, message: string) {
    setBusy(key);
    setError(null);
    try {
      onDone(await fetchJson<PatientDetail>(`/api/x/patients/${p.id}/${path}`, { method, json }), message);
      setConfirm(null);
      return true;
    } catch (err) {
      setError((err as ClientFetchError).message);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function resetPassword() {
    const pw = generatePassword();
    if (await act("password", "reset-password", "POST", { newPassword: pw }, "Password reset")) setNewPassword(pw);
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Account</h2>
      </div>
      <div className="card-body">
        <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "var(--space-sm)", alignItems: "start" }}>
          <span className="avatar" style={{ background: p.deviceBound ? "var(--sky-100)" : "var(--surface-2)", color: "var(--blue-600)" }}>
            <Icon name="phone" size={18} />
          </span>
          <div>
            <b style={{ fontWeight: 500 }}>{p.deviceBound ? p.deviceLabel ?? "Linked device" : "No device linked yet"}</b>
            <p className="muted" style={{ fontSize: "0.875rem" }}>
              {p.deviceBound ? `Since ${formatDateTime(p.deviceBoundAt)}. Sign-ins from any other device are refused.` : "Their first successful sign-in links that phone."}
            </p>
          </div>
        </div>
        {p.deviceBound &&
          (confirm === "device" ? (
            <div className="notice notice-warm" style={{ display: "grid", gap: 8 }}>
              <span>Unlink this device? The patient is signed out and their next sign-in links whichever phone they use.</span>
              <span style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-sm btn-warm" disabled={busy === "device"} onClick={() => act("device", "reset-device", "POST", undefined, "Device unlinked")}>
                  {busy === "device" && <span className="spinner" aria-hidden />} Unlink device
                </button>
                <button className="btn btn-sm btn-ghost" onClick={() => setConfirm(null)}>
                  Cancel
                </button>
              </span>
            </div>
          ) : (
            <button className="btn btn-sm" style={{ justifySelf: "start" }} onClick={() => setConfirm("device")}>
              <Icon name="rotate" size={16} /> Move to a new device
            </button>
          ))}

        <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: 0 }} />

        {newPassword ? (
          <div className="creds" style={{ padding: "var(--space-md)" }}>
            <span>
              New password: <b style={{ fontVariantNumeric: "tabular-nums" }}>{newPassword}</b>
            </span>
            <button
              className="btn btn-sm btn-primary"
              style={{ justifySelf: "start" }}
              onClick={async () => onCopied((await copyText(loginMessage(window.location.origin, localPhone(p.phone), newPassword))) ? "Message copied" : "Couldn't copy")}
            >
              <Icon name="copy" size={16} /> Copy WhatsApp message
            </button>
          </div>
        ) : confirm === "password" ? (
          <div className="notice notice-warm" style={{ display: "grid", gap: 8 }}>
            <span>Give the patient a new password? Their current one stops working.</span>
            <span style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-sm btn-warm" disabled={busy === "password"} onClick={resetPassword}>
                {busy === "password" && <span className="spinner" aria-hidden />} Reset password
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => setConfirm(null)}>
                Cancel
              </button>
            </span>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn btn-sm" onClick={() => setConfirm("password")}>
              <Icon name="key" size={16} /> Reset password
            </button>
            <button
              className={p.isActive ? "btn btn-sm btn-danger" : "btn btn-sm"}
              disabled={busy === "active"}
              onClick={() => act("active", "active", "PUT", { isActive: !p.isActive }, p.isActive ? "Account disabled" : "Account enabled")}
            >
              {busy === "active" && <span className="spinner" aria-hidden />}
              {p.isActive ? "Disable account" : "Enable account"}
            </button>
          </div>
        )}
        {p.isLockedOut && <p className="field-hint">Locked for 15 minutes after wrong passwords. A password reset unlocks it.</p>}
        <ErrorLine error={error} />
      </div>
    </section>
  );
}

function History({ items }: { items: PatientDetail["history"] }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>History</h2>
      </div>
      <div className="card-body">
        {items.length === 0 ? (
          <p className="muted">Nothing yet.</p>
        ) : (
          <ol className="timeline">
            {items.map((h, i) => (
              <li key={i}>
                <span>
                  <b>{historyLabel(h.action)}</b>
                  <small>
                    {formatDateTime(h.at)}
                    {h.byName ? ` · ${h.byName}` : ""}
                  </small>
                  {h.note && <p dir="auto">{h.note}</p>}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
