"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { ClientFetchError, fetchJson } from "@/lib/client-fetch";
import { safeNextPath } from "@/lib/safe-next";

export function StaffLoginForm({ next, reason }: { next: string | null; reason: string | null }) {
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    reason === "expired" ? "Your session ended. Sign in again." : reason === "unavailable" ? "The service is busy. Try again in a moment." : null,
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await fetchJson("/api/auth/staff/login", { method: "POST", json: { userName, password } }, "Sign-in failed.");
      const target = safeNextPath(next);
      window.location.assign(target === "/" ? "/dashboard" : target);
    } catch (err) {
      setError((err as ClientFetchError).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rise">
      <div>
        <h1>Sign in</h1>
        <p className="muted" style={{ marginTop: 4 }}>Use the account your administrator created for you.</p>
      </div>
      <label className="field">
        <span className="field-label">Username</span>
        <input className="input" autoComplete="username" value={userName} onChange={(e) => setUserName(e.target.value)} autoFocus />
      </label>
      <label className="field">
        <span className="field-label">Password</span>
        <span style={{ position: "relative" }}>
          <input
            className="input"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ paddingRight: 48 }}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            style={{ position: "absolute", right: 6, top: 7 }}
          >
            <Icon name={show ? "eyeOff" : "eye"} size={18} />
          </button>
        </span>
      </label>
      {error && (
        <p className="notice notice-error" role="alert">
          <Icon name="alert" size={18} />
          {error}
        </p>
      )}
      <button className="btn btn-primary btn-block" style={{ minHeight: 48 }} disabled={busy || !userName || !password}>
        {busy && <span className="spinner" aria-hidden />}
        Sign in
      </button>
      <p className="muted" style={{ fontSize: "0.875rem" }} dir="rtl" lang="ar">
        مريض؟ <a href="/login">سجّل الدخول من صفحة المرضى</a>
      </p>
    </form>
  );
}
