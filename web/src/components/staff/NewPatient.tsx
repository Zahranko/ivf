"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { copyText, useToast } from "@/components/staff/Toast";
import { ClientFetchError, fetchJson } from "@/lib/client-fetch";
import { formatPhone, localPhone } from "@/lib/format";
import { loginMessage } from "@/lib/passwords";
import type { PatientDetail } from "@/lib/types";

// Creating a patient happens in place, above the list: two fields and a note,
// then a ready-to-paste WhatsApp message with the sign-in link. No password:
// patients sign in with their number and a WhatsApp code.
export function NewPatient() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<PatientDetail | null>(null);

  function reset() {
    setPhone("");
    setNote("");
    setError(null);
    setCreated(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const patient = await fetchJson<PatientDetail>("/api/x/patients", { method: "POST", json: { phone, staffNote: note || null } });
      setCreated(patient);
      router.refresh();
    } catch (err) {
      setError((err as ClientFetchError).message);
    } finally {
      setBusy(false);
    }
  }

  const message = created ? loginMessage(window.location.origin, localPhone(created.phone)) : "";

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>New patient</h2>
          {!open && <p className="muted" style={{ fontSize: "0.875rem" }}>Just their mobile number. They sign in with a WhatsApp code and do the rest from their phone.</p>}
        </div>
        <button
          className={open ? "btn btn-ghost btn-sm" : "btn btn-primary"}
          onClick={() => {
            if (!open) reset();
            setOpen((o) => !o);
          }}
          aria-expanded={open}
        >
          <Icon name={open ? "x" : "plus"} size={18} />
          {open ? "Close" : "New patient"}
        </button>
      </div>

      <div className="reveal" data-open={open ? "true" : "false"}>
        <div>
          {created ? (
            <div className="card-body">
              <div className="creds rise">
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="done-mark" style={{ background: "var(--ok)", color: "white", width: 24, height: 24, borderRadius: "50%", display: "grid", placeItems: "center" }}>
                    <Icon name="check" size={15} />
                  </span>
                  <b>Patient created. Send them the sign-in link on WhatsApp.</b>
                </div>
                <dl>
                  <dt>Phone</dt>
                  <dd>{formatPhone(created.phone)}</dd>
                </dl>
                <pre dir="rtl" lang="ar">{message}</pre>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button className="btn btn-primary" onClick={async () => toast.show((await copyText(message)) ? "Message copied" : "Couldn't copy, select the text instead")}>
                    <Icon name="copy" size={18} /> Copy WhatsApp message
                  </button>
                  <Link className="btn" href={`/patients/${created.id}`}>
                    Open file <Icon name="arrowEnd" size={18} />
                  </Link>
                  <button className="btn btn-ghost" onClick={reset}>
                    <Icon name="plus" size={18} /> Another patient
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form className="card-body" onSubmit={submit}>
              <div className="form-row">
                <label className="field">
                  <span className="field-label">Mobile number</span>
                  <input className="input" type="tel" inputMode="tel" placeholder="07X XXX XXXX" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                </label>
                <label className="field">
                  <span className="field-label">
                    Internal note <span className="muted">(optional)</span>
                  </span>
                  <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="Only staff see this" />
                </label>
              </div>
              {error && (
                <p className="notice notice-error" role="alert">
                  <Icon name="alert" size={18} />
                  {error}
                </p>
              )}
              <div>
                <button className="btn btn-primary" disabled={busy || !phone.trim()}>
                  {busy && <span className="spinner" aria-hidden />}
                  Create patient
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
      {toast.node}
    </section>
  );
}
