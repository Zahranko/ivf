"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";

export const MAX_SECONDS = 30;
const MIN_SECONDS = 5;

const TYPES = ["video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];

function pickType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t));
}

type Phase = "starting" | "live" | "recording" | "denied" | "unsupported";

// The front camera inside an oval guide, a shutter that becomes a 30-second
// ring, and a hard stop at 30 s. Where the browser can't record (old iOS,
// in-app browsers, a refused permission), the phone's own camera app is the
// fallback, with the length checked before upload.
export function VideoRecorder({ onRecorded, onCancel }: { onRecorded: (blob: Blob, name: string) => void; onCancel: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const frame = useRef(0);
  const [phase, setPhase] = useState<Phase>("starting");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia || !pickType()) {
        setPhase("unsupported");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 } },
          audio: true,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setPhase("live");
      } catch {
        if (!cancelled) setPhase("denied");
      }
    }
    void start();
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame.current);
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      stopStream();
    };
  }, [stopStream]);

  const stop = useCallback(() => {
    const r = recorderRef.current;
    if (r && r.state === "recording") r.stop();
    cancelAnimationFrame(frame.current);
  }, []);

  function record() {
    const stream = streamRef.current;
    const type = pickType();
    if (!stream || !type) return;
    chunksRef.current = [];
    // ~1.2 Mbit/s: a 30-second clip lands around 5 MB.
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 1_200_000, audioBitsPerSecond: 64_000 });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const seconds = (performance.now() - startedAt.current) / 1000;
      stopStream();
      if (seconds < MIN_SECONDS) {
        setError("الفيديو قصير جداً. صوّروا 5 ثوانٍ على الأقل.");
        setPhase("starting");
        setElapsed(0);
        // Start the camera again for another try.
        navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: true }).then((s) => {
          streamRef.current = s;
          if (videoRef.current) {
            videoRef.current.srcObject = s;
            void videoRef.current.play().catch(() => undefined);
          }
          setPhase("live");
        }).catch(() => setPhase("denied"));
        return;
      }
      const blob = new Blob(chunksRef.current, { type: type.split(";")[0] });
      onRecorded(blob, `identity-video.${type.includes("mp4") ? "mp4" : "webm"}`);
    };
    recorder.start(1000);
    recorderRef.current = recorder;
    startedAt.current = performance.now();
    setError(null);
    setPhase("recording");

    const tick = () => {
      const s = (performance.now() - startedAt.current) / 1000;
      setElapsed(s);
      if (s >= MAX_SECONDS) {
        stop();
        return;
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }

  async function fromCameraApp(file: File | undefined) {
    if (!file) return;
    const seconds = await durationOf(file);
    if (seconds !== null && seconds > MAX_SECONDS + 1) {
      setError(`الفيديو أطول من ${MAX_SECONDS} ثانية. صوّروا فيديو أقصر.`);
      return;
    }
    onRecorded(file, file.name || "identity-video.mp4");
  }

  const remaining = Math.max(0, Math.ceil(MAX_SECONDS - elapsed));
  const R = 34;
  const C = 2 * Math.PI * R;
  const fraction = Math.min(1, elapsed / MAX_SECONDS);

  const fallback = (
    <label className="btn btn-primary btn-block p-submit">
      <Icon name="video" />
      فتح كاميرا الهاتف
      <input type="file" accept="video/*" capture="user" hidden onChange={(e) => void fromCameraApp(e.target.files?.[0])} />
    </label>
  );

  return (
    <div className="step" style={{ gap: "var(--space-md)" }}>
      <div className="rec" data-recording={phase === "recording" ? "true" : "false"}>
        <video ref={videoRef} className="mirror" muted playsInline autoPlay />
        {(phase === "live" || phase === "recording") && <div className="rec-oval" />}

        {phase === "starting" && (
          <div className="rec-message">
            <span className="spinner" aria-hidden />
            جارٍ تشغيل الكاميرا…
          </div>
        )}
        {(phase === "denied" || phase === "unsupported") && (
          <div className="rec-message">
            <Icon name="camera" size={36} />
            <p>
              {phase === "denied"
                ? "لم نتمكن من الوصول إلى الكاميرا. اسمحوا للمتصفح باستخدام الكاميرا والميكروفون، أو صوّروا الفيديو بكاميرا الهاتف."
                : "هذا المتصفح لا يدعم التصوير المباشر. صوّروا الفيديو بكاميرا الهاتف."}
            </p>
          </div>
        )}

        {(phase === "live" || phase === "recording") && (
          <>
            <div className="rec-hud">
              <span className="rec-badge" aria-live="polite">
                {phase === "recording" ? <i /> : <Icon name="clock" size={16} />}
                {phase === "recording" ? `${remaining} ث` : `حتى ${MAX_SECONDS} ثانية`}
              </span>
              <button type="button" className="p-icon-btn" style={{ color: "white" }} onClick={onCancel} aria-label="إغلاق الكاميرا">
                <Icon name="x" />
              </button>
            </div>
            <p className="rec-prompt">
              {phase === "recording" ? "قولوا الاسم الكامل وتاريخ اليوم، وأظهروا الهوية بجانب الوجه" : "ضعوا الوجه داخل الإطار ثم اضغطوا للتصوير"}
            </p>
            <div className="rec-controls">
              <button
                type="button"
                className="shutter"
                data-recording={phase === "recording" ? "true" : "false"}
                onClick={phase === "recording" ? stop : record}
                aria-label={phase === "recording" ? "إيقاف التصوير" : "بدء التصوير"}
              >
                <svg className="ring" viewBox="0 0 76 76" width="76" height="76" aria-hidden>
                  <circle cx="38" cy="38" r={R} fill="none" stroke="oklch(1 0 0 / 0.55)" strokeWidth="4" />
                  <circle
                    cx="38"
                    cy="38"
                    r={R}
                    fill="none"
                    stroke="oklch(0.79 0.14 68)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={C}
                    strokeDashoffset={C * (1 - fraction)}
                  />
                </svg>
                <span className="core" />
              </button>
            </div>
          </>
        )}
      </div>

      {error && (
        <p className="notice notice-error" role="alert">
          <Icon name="alert" size={18} />
          {error}
        </p>
      )}
      {(phase === "denied" || phase === "unsupported") && (
        <div className="j-actions">
          {fallback}
          <button type="button" className="btn btn-ghost btn-block" onClick={onCancel}>
            رجوع
          </button>
        </div>
      )}
    </div>
  );
}

function durationOf(file: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(v.duration) ? v.duration : null);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    v.src = url;
  });
}
