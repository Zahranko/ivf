"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/staff/Toast";
import { ClientFetchError, fetchJson, uploadFile } from "@/lib/client-fetch";
import { formatBytes, formatDateTime } from "@/lib/format";
import type { GeneralSettings } from "@/lib/types";

export function GeneralSettingsForm({ initial }: { initial: GeneralSettings }) {
  const toast = useToast();
  const [s, setS] = useState(initial);
  const [form, setForm] = useState({ clinicName: initial.clinicName ?? "", clinicPhone: initial.clinicPhone ?? "", replyBusinessDays: initial.replyBusinessDays });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setS(await fetchJson<GeneralSettings>("/api/x/settings/general", { method: "PUT", json: { ...form, clinicName: form.clinicName || null, clinicPhone: form.clinicPhone || null } }));
      toast.show("Settings saved");
    } catch (err) {
      setError((err as ClientFetchError).message);
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    setProgress(0);
    try {
      setS(await uploadFile<GeneralSettings>("/api/x/settings/consent-form", file, file.name, setProgress));
      toast.show("Consent form uploaded");
    } catch (err) {
      setError((err as ClientFetchError).message);
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="lists">
      <section className="card">
        <div className="card-head">
          <div>
            <h2>Consent form</h2>
            <p className="muted" style={{ fontSize: "0.875rem" }}>The blank PDF patients download, print and sign in step 4.</p>
          </div>
        </div>
        <div className="card-body">
          <input ref={input} type="file" accept="application/pdf" hidden onChange={(e) => void upload(e.target.files?.[0])} />
          {s.consentForm ? (
            <div style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: "var(--space-sm)", alignItems: "center" }}>
              <span className="avatar" style={{ background: "var(--sky-100)", color: "var(--blue-600)", borderRadius: 12 }}>
                <Icon name="file" size={18} />
              </span>
              <span className="who">
                <b>{s.consentForm.originalName}</b>
                <small>
                  {formatBytes(s.consentForm.sizeBytes)} · uploaded {formatDateTime(s.consentForm.uploadedAt)}
                </small>
              </span>
              <a className="btn btn-sm" href="/api/x/settings/consent-form" target="_blank" rel="noopener">
                Preview
              </a>
            </div>
          ) : (
            <p className="notice notice-warm">
              <Icon name="alert" size={18} />
              No form yet. Patients reaching step 4 are told it isn&apos;t available, and can&apos;t submit.
            </p>
          )}
          {progress !== null ? (
            <div className="progress">
              <i style={{ ["--p" as string]: progress, transformOrigin: "left" }} />
            </div>
          ) : (
            <button className="btn" style={{ justifySelf: "start" }} onClick={() => input.current?.click()}>
              <Icon name="upload" size={18} /> {s.consentForm ? "Replace PDF" : "Upload PDF"}
            </button>
          )}
        </div>
      </section>

      <form className="card" onSubmit={save}>
        <div className="card-head">
          <div>
            <h2>Patient site</h2>
            <p className="muted" style={{ fontSize: "0.875rem" }}>What patients are promised and told.</p>
          </div>
        </div>
        <div className="card-body">
          <label className="field">
            <span className="field-label">Reply time (business days)</span>
            <input className="input" type="number" min={1} max={30} value={form.replyBusinessDays} onChange={(e) => setForm({ ...form, replyBusinessDays: Number(e.target.value) })} style={{ maxWidth: 140 }} />
            <span className="field-hint">Shown after submitting: &quot;the team will reply on WhatsApp within {form.replyBusinessDays} business days.&quot;</span>
          </label>
          <label className="field">
            <span className="field-label">Clinic name</span>
            <input className="input" value={form.clinicName} onChange={(e) => setForm({ ...form, clinicName: e.target.value })} placeholder="IVF unit, Al Amal Hospital" />
          </label>
          <label className="field">
            <span className="field-label">Clinic phone</span>
            <input className="input" type="tel" value={form.clinicPhone} onChange={(e) => setForm({ ...form, clinicPhone: e.target.value })} placeholder="07X XXX XXXX" />
          </label>
          {error && (
            <p className="notice notice-error" role="alert">
              <Icon name="alert" size={18} />
              {error}
            </p>
          )}
          <div>
            <button className="btn btn-primary" disabled={busy}>
              {busy && <span className="spinner" aria-hidden />} Save settings
            </button>
          </div>
        </div>
      </form>
      {toast.node}
    </div>
  );
}
