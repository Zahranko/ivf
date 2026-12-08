"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Cells } from "@/components/Cells";
import { Icon } from "@/components/Icon";
import { ClientFetchError, fetchJson } from "@/lib/client-fetch";
import type { OtpChallenge } from "@/lib/types";

const DOWN = "تعذّر الاتصال بالخدمة. حاول مرة أخرى بعد قليل.";

type Stage = { kind: "password" } | { kind: "code"; challenge: OtpChallenge } | { kind: "device" };

export function PatientLogin({ reason }: { reason: string | null }) {
  const [stage, setStage] = useState<Stage>({ kind: "password" });
  const [deviceMessage, setDeviceMessage] = useState("");

  return (
    <main className="p-shell">
      <header className="p-top">
        <Brand />
      </header>

      <div className="p-login">
        {stage.kind === "password" && (
          <PasswordStep
            reason={reason}
            onCode={(challenge) => setStage({ kind: "code", challenge })}
            onDevice={(m) => {
              setDeviceMessage(m);
              setStage({ kind: "device" });
            }}
          />
        )}
        {stage.kind === "code" && (
          <CodeStep
            key={stage.challenge.challengeId}
            challenge={stage.challenge}
            onBack={() => setStage({ kind: "password" })}
            onDevice={(m) => {
              setDeviceMessage(m);
              setStage({ kind: "device" });
            }}
          />
        )}
        {stage.kind === "device" && <DeviceLocked message={deviceMessage} onBack={() => setStage({ kind: "password" })} />}

        <p className="p-foot">
          <Link href="/staff/login" lang="en" dir="ltr">
            Staff sign in
          </Link>
        </p>
      </div>
    </main>
  );
}

export function Brand() {
  return (
    <span className="p-brand">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" width={40} height={40} />
      <span className="p-brand-name">
        <b>أطفال الأنابيب</b>
        <span>مستشفى الأمل</span>
      </span>
    </span>
  );
}

function PasswordStep({ reason, onCode, onDevice }: { reason: string | null; onCode: (c: OtpChallenge) => void; onDevice: (m: string) => void }) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    reason === "expired" ? "انتهت الجلسة. سجّل الدخول مرة أخرى." : reason === "unavailable" ? DOWN : null,
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const challenge = await fetchJson<OtpChallenge>("/api/auth/patient/start", { method: "POST", json: { phone, password } }, DOWN);
      onCode(challenge);
    } catch (err) {
      const e2 = err as ClientFetchError;
      if (e2.code === "device_mismatch") onDevice(e2.message);
      else setError(e2.message || DOWN);
      setBusy(false);
    }
  }

  return (
    <div className="p-swap" style={{ ["--dir" as string]: 1 }}>
      <div className="p-hero">
        <Cells size={132} />
        <h1>أهلاً بكم، رحلتكم تبدأ من هنا</h1>
        <p>سجّلوا الدخول برقم الهاتف وكلمة المرور التي أعطاكم إياها فريق أطفال الأنابيب.</p>
      </div>

      <form className="p-card p-form" onSubmit={submit} noValidate>
        <label className="field">
          <span className="field-label">رقم الهاتف</span>
          <input
            className="input p-ltr"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="07X XXX XXXX"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            dir="ltr"
          />
        </label>
        <label className="field">
          <span className="field-label">كلمة المرور</span>
          <span className="p-pass">
            <input
              className="input p-ltr"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              dir="ltr"
            />
            <button type="button" className="p-icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}>
              <Icon name={show ? "eyeOff" : "eye"} />
            </button>
          </span>
        </label>

        {error && (
          <p className="notice notice-error" role="alert">
            <Icon name="alert" size={18} />
            {error}
          </p>
        )}

        <button className="btn btn-primary btn-block p-submit" disabled={busy || !phone.trim() || !password}>
          {busy ? <span className="spinner" aria-hidden /> : null}
          {busy ? "جارٍ إرسال الرمز…" : "متابعة"}
        </button>

        <p className="p-fineprint">
          <Icon name="shield" size={18} />
          سنرسل رمز تحقق إلى واتساب. لحمايتكم، يرتبط الحساب بأول جهاز تسجّلون الدخول منه.
        </p>
      </form>
    </div>
  );
}

function CodeStep({ challenge, onBack, onDevice }: { challenge: OtpChallenge; onBack: () => void; onDevice: (m: string) => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [current, setCurrent] = useState(challenge);
  const [wait, setWait] = useState(challenge.resendInSeconds);
  const [resent, setResent] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function verify(value: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fetchJson("/api/auth/patient/verify", { method: "POST", json: { challengeId: current.challengeId, code: value } }, DOWN);
      // A full load on purpose: the journey is a different root layout, and
      // the new session cookies must reach its server render.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/journey");
    } catch (err) {
      const e = err as ClientFetchError;
      setBusy(false);
      if (e.code === "device_mismatch") return onDevice(e.message);
      setError(e.message || DOWN);
      setShake((s) => s + 1);
      setCode("");
      inputRef.current?.focus();
    }
  }

  async function resend() {
    setError(null);
    try {
      const next = await fetchJson<OtpChallenge>("/api/auth/patient/resend", { method: "POST", json: { challengeId: current.challengeId } }, DOWN);
      setCurrent(next);
      setWait(next.resendInSeconds);
      setResent(true);
    } catch (err) {
      const e = err as ClientFetchError;
      if (e.retryAfterSeconds && e.retryAfterSeconds < 300) setWait(e.retryAfterSeconds);
      setError(e.message || DOWN);
    }
  }

  function change(value: string) {
    // Arabic-Indic digits from an Arabic keyboard count too.
    const digits = value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    if (error) setError(null);
    if (digits.length === 6) void verify(digits);
  }

  const boxes = Array.from({ length: 6 }, (_, i) => code[i] ?? "");

  return (
    <div className="p-swap" style={{ ["--dir" as string]: 1 }}>
      <div className="p-hero">
        <span className="wa-dot">
          <Icon name="chat" size={24} />
        </span>
        <div className="otp-sent">
          <b>أدخلوا رمز التحقق</b>
          <span>
            أرسلنا رمزاً من 6 أرقام إلى واتساب على الرقم <bdi dir="ltr">{current.maskedPhone}</bdi>
          </span>
        </div>
      </div>

      <div className="p-card">
        {current.devCode && (
          <p className="notice notice-warm" lang="en" dir="ltr">
            <Icon name="info" size={18} />
            <span>
              Development: WhatsApp isn&apos;t configured. Code: <b>{current.devCode}</b>
            </span>
          </p>
        )}
        {resent && !error && (
          <p className="notice notice-ok" role="status">
            <Icon name="check" size={18} />
            أرسلنا رمزاً جديداً.
          </p>
        )}

        <label className="otp" data-error={error ? "true" : "false"} key={shake}>
          <span className="visually-hidden">رمز التحقق</span>
          <input
            ref={inputRef}
            value={code}
            onChange={(e) => change(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            disabled={busy}
            dir="ltr"
          />
          <span className="otp-boxes" aria-hidden>
            {boxes.map((d, i) => (
              <span key={i} className="otp-box" data-filled={d ? "true" : "false"} data-active={!busy && i === Math.min(code.length, 5) ? "true" : "false"}>
                {d}
              </span>
            ))}
          </span>
        </label>

        {error && (
          <p className="notice notice-error" role="alert">
            <Icon name="alert" size={18} />
            {error}
          </p>
        )}

        <div className="otp-meta">
          {busy ? (
            <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
              <span className="spinner" aria-hidden /> جارٍ التحقق…
            </span>
          ) : wait > 0 ? (
            <span>
              يمكنكم طلب رمز جديد بعد <bdi>{wait}</bdi> ثانية
            </span>
          ) : (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resend}>
              <Icon name="rotate" size={16} />
              إعادة إرسال الرمز
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
            تغيير الرقم
          </button>
        </div>
      </div>
    </div>
  );
}

function DeviceLocked({ message, onBack }: { message: string; onBack: () => void }) {
  return (
    <div className="p-card device-lock p-swap" role="alert">
      <span className="ring">
        <Icon name="phone" size={36} />
      </span>
      <h2>هذا الحساب مرتبط بجهاز آخر</h2>
      <p>{message}</p>
      <button className="btn btn-block" onClick={onBack}>
        <Icon name="arrowStart" size={18} />
        رجوع
      </button>
    </div>
  );
}
