"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { ClientFetchError, fetchJson, signOut } from "@/lib/client-fetch";

export function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await fetchJson("/api/x/Auth/change-password", { method: "POST", json: { currentPassword: current, newPassword: next } });
      // Changing the password ends every session, this one included.
      await signOut("/staff/login");
    } catch (err) {
      setError((err as ClientFetchError).message);
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="card-head">
        <h2>Change password</h2>
      </div>
      <div className="card-body">
        <label className="field">
          <span className="field-label">Current password</span>
          <input className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </label>
        <label className="field">
          <span className="field-label">New password</span>
          <input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} />
          <span className="field-hint">At least 8 characters, with letters and numbers. You&apos;ll sign in again afterwards.</span>
        </label>
        {error && (
          <p className="notice notice-error" role="alert">
            <Icon name="alert" size={18} />
            {error}
          </p>
        )}
        <div>
          <button className="btn btn-primary" disabled={busy || !current || next.length < 8}>
            {busy && <span className="spinner" aria-hidden />} Change password
          </button>
        </div>
      </div>
    </form>
  );
}
