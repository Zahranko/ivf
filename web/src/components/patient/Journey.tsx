"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Cells } from "@/components/Cells";
import { Icon, type IconName } from "@/components/Icon";
import { Brand } from "@/components/patient/PatientLogin";
import { MAX_SECONDS, VideoRecorder } from "@/components/patient/VideoRecorder";
import { ClientFetchError, fetchJson, signOut, uploadFile } from "@/lib/client-fetch";
import { prepareImage, toJpeg, type Jpeg } from "@/lib/images";
import { imagesToPdf } from "@/lib/pdf";
import type { FileKind, Journey as JourneyData, JourneyFile, JourneyStep } from "@/lib/types";

const STEP_NO: Record<JourneyStep, number> = { Profile: 1, Video: 2, Documents: 3, Consent: 4, Done: 5 };
const STATIONS = ["بياناتكم", "الفيديو", "المستندات", "الموافقة"];
const DOWN = "تعذّر الاتصال. تحققوا من الإنترنت وحاولوا مرة أخرى.";

type View = 1 | 2 | 3 | 4 | "done";

export function Journey({ initial }: { initial: JourneyData }) {
  const [journey, setJourney] = useState(initial);
  const reached = STEP_NO[journey.step];
  const [view, setView] = useState<View>(initial.canEdit ? (Math.min(STEP_NO[initial.step], 4) as View) : "done");
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const top = useRef<HTMLDivElement>(null);

  function go(next: View) {
    const n = next === "done" ? 5 : next;
    const c = view === "done" ? 5 : view;
    setDir(n >= c ? "fwd" : "back");
    setView(next);
  }

  // Each step starts at the top of the screen.
  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
    window.scrollTo({ top: 0 });
  }, [view]);

  const files = useMemo(() => {
    const map = new Map<FileKind, JourneyFile>();
    journey.files.forEach((f) => map.set(f.kind, f));
    return map;
  }, [journey.files]);

  const updated = (j: JourneyData) => setJourney(j);

  return (
    <main className="p-shell" ref={top}>
      <header className="p-top">
        <Brand />
        <button className="p-icon-btn" onClick={() => void signOut("/login")} aria-label="تسجيل الخروج" title="تسجيل الخروج">
          <Icon name="logout" />
        </button>
      </header>

      {view === "done" ? (
        <Done journey={journey} />
      ) : (
        <div className="j-main">
          <Path current={view} reached={reached} onGo={(n) => go(n)} />

          {journey.messageToPatient && (
            <p className="notice notice-warm" role="status" style={{ marginBottom: "var(--space-lg)" }}>
              <Icon name="info" size={18} />
              <span>
                <b>طلب فريق أطفال الأنابيب تعديلاً: </b>
                {journey.messageToPatient}
              </span>
            </p>
          )}

          {view === 1 && <ProfileStep key="1" dir={dir} journey={journey} onSaved={(j) => (updated(j), go(2))} />}
          {view === 2 && <VideoStep key="2" dir={dir} file={files.get("IdentityVideo")} onUploaded={updated} onNext={() => go(3)} onBack={() => go(1)} />}
          {view === 3 && <DocumentsStep key="3" dir={dir} files={files} onUploaded={updated} onNext={() => go(4)} onBack={() => go(2)} />}
          {view === 4 && (
            <ConsentStep
              key="4"
              dir={dir}
              journey={journey}
              file={files.get("SignedConsent")}
              onUploaded={updated}
              onSubmitted={(j) => (updated(j), go("done"))}
              onBack={() => go(3)}
            />
          )}
        </div>
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ */

function Path({ current, reached, onGo }: { current: number; reached: number; onGo: (n: View) => void }) {
  return (
    <nav className="path" aria-label="خطوات الطلب">
      <div className="path-line" aria-hidden>
        <i style={{ ["--progress" as string]: (Math.min(reached, 4) - 1) / 3 }} />
      </div>
      <ol>
        {STATIONS.map((label, i) => {
          const n = i + 1;
          // Done = finished; a step reached but not finished stays a number
          // (still tappable, to go back to it).
          const state = n === current ? "current" : n < reached ? "done" : "todo";
          const canGo = n <= reached && n !== current;
          return (
            <li key={label} data-state={state}>
              {canGo ? (
                <button className="station" data-state={state} onClick={() => onGo(n as View)} aria-label={`الخطوة ${n}: ${label}`}>
                  {state === "done" ? <Icon name="check" size={20} /> : n}
                </button>
              ) : (
                <span className="station" data-state={state} aria-current={state === "current" ? "step" : undefined}>
                  {state === "done" ? <Icon name="check" size={20} /> : n}
                </span>
              )}
              <span>{label}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function StepHead({ n, title, children }: { n: number; title: string; children?: React.ReactNode }) {
  return (
    <div className="step-head">
      <span className="step-kicker">الخطوة {n} من 4</span>
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </div>
  );
}

function Tips({ items }: { items: { icon?: IconName; n?: number; title: string; text?: string }[] }) {
  return (
    <ul className="tips">
      {items.map((t) => (
        <li key={t.title}>
          <span className="tip-ico">{t.icon ? <Icon name={t.icon} /> : <span className="tip-n">{t.n}</span>}</span>
          <span>
            <b>{t.title}</b>
            {t.text && <small>{t.text}</small>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="notice notice-error" role="alert">
      <Icon name="alert" size={18} />
      {message}
    </p>
  );
}

/* ------------------------------ Step 1 ------------------------------ */

function ProfileStep({ dir, journey, onSaved }: { dir: string; journey: JourneyData; onSaved: (j: JourneyData) => void }) {
  const p = journey.profile;
  const [form, setForm] = useState({
    firstName: p.firstName ?? "",
    lastName: p.lastName ?? "",
    partnerName: p.partnerName ?? "",
    birthDate: p.birthDate ?? "",
    procedureId: p.procedureId ?? 0,
    requestTypeId: p.requestTypeId ?? 0,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const today = new Date();
  const maxBirth = new Date(today.getFullYear() - 16, today.getMonth(), today.getDate()).toISOString().slice(0, 10);
  const minBirth = new Date(today.getFullYear() - 70, today.getMonth(), today.getDate()).toISOString().slice(0, 10);

  const complete =
    form.firstName.trim().length >= 2 &&
    form.lastName.trim().length >= 2 &&
    form.partnerName.trim().length >= 3 &&
    !!form.birthDate &&
    form.procedureId > 0 &&
    form.requestTypeId > 0;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!complete || busy) return;
    setBusy(true);
    setError(null);
    try {
      onSaved(await fetchJson<JourneyData>("/api/x/journey/profile", { method: "PUT", json: form }, DOWN));
    } catch (err) {
      setError((err as ClientFetchError).message || DOWN);
      setBusy(false);
    }
  }

  return (
    <form className="step" data-dir={dir} onSubmit={save} noValidate>
      <StepHead n={1} title="عرّفونا بكم">
        اكتبوا الأسماء كما تظهر في الهوية، ثم اختاروا الإجراء ونوع الطلب.
      </StepHead>

      <div className="p-card p-form">
        <div className="grid-2">
          <label className="field">
            <span className="field-label">الاسم الأول</span>
            <input className="input" autoComplete="given-name" value={form.firstName} onChange={(e) => set("firstName", e.target.value)} maxLength={60} />
          </label>
          <label className="field">
            <span className="field-label">اسم العائلة</span>
            <input className="input" autoComplete="family-name" value={form.lastName} onChange={(e) => set("lastName", e.target.value)} maxLength={60} />
          </label>
        </div>
        <label className="field">
          <span className="field-label">اسم الزوج / الزوجة الكامل</span>
          <input className="input" value={form.partnerName} onChange={(e) => set("partnerName", e.target.value)} maxLength={120} />
        </label>
        <label className="field">
          <span className="field-label">تاريخ الميلاد</span>
          <input
            className="input"
            type="date"
            value={form.birthDate}
            min={minBirth}
            max={maxBirth}
            onChange={(e) => set("birthDate", e.target.value)}
            autoComplete="bday"
          />
        </label>
      </div>

      <fieldset className="fieldset">
        <legend>الإجراء المطلوب</legend>
        <div className="choices">
          {journey.procedures.map((o) => (
            <div className="choice" key={o.id}>
              <input type="radio" name="procedure" id={`proc-${o.id}`} checked={form.procedureId === o.id} onChange={() => set("procedureId", o.id)} />
              <label htmlFor={`proc-${o.id}`}>{o.name}</label>
            </div>
          ))}
        </div>
      </fieldset>

      <fieldset className="fieldset">
        <legend>نوع الطلب</legend>
        <div className="choices">
          {journey.requestTypes.map((o) => (
            <div className="choice" key={o.id}>
              <input type="radio" name="request" id={`req-${o.id}`} checked={form.requestTypeId === o.id} onChange={() => set("requestTypeId", o.id)} />
              <label htmlFor={`req-${o.id}`}>{o.name}</label>
            </div>
          ))}
        </div>
      </fieldset>

      <div className="j-actions">
        <ErrorNote message={error} />
        <button className="btn btn-primary btn-block p-submit" disabled={!complete || busy}>
          {busy && <span className="spinner" aria-hidden />}
          حفظ ومتابعة
          {!busy && <Icon name="arrowEnd" size={18} />}
        </button>
      </div>
    </form>
  );
}

/* ------------------------------ Step 2 ------------------------------ */

function VideoStep({
  dir, file, onUploaded, onNext, onBack,
}: { dir: string; file?: JourneyFile; onUploaded: (j: JourneyData) => void; onNext: () => void; onBack: () => void }) {
  const [mode, setMode] = useState<"intro" | "camera" | "review">("intro");
  const [clip, setClip] = useState<{ blob: Blob; name: string; url: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (clip) URL.revokeObjectURL(clip.url);
  }, [clip]);

  async function upload() {
    if (!clip) return;
    setError(null);
    setProgress(0);
    try {
      const j = await uploadFile<JourneyData>("/api/x/journey/files/IdentityVideo", clip.blob, clip.name, setProgress, DOWN);
      onUploaded(j);
      onNext();
    } catch (err) {
      setError((err as ClientFetchError).message || DOWN);
      setProgress(null);
    }
  }

  if (mode === "camera") {
    return (
      <VideoRecorder
        onCancel={() => setMode("intro")}
        onRecorded={(blob, name) => {
          setClip({ blob, name, url: URL.createObjectURL(blob) });
          setMode("review");
        }}
      />
    );
  }

  if (mode === "review" && clip) {
    return (
      <div className="step" data-dir={dir}>
        <StepHead n={2} title="شاهدوا الفيديو قبل إرساله">
          تأكدوا أن الوجه واضح، والصوت مسموع، والهوية ظاهرة.
        </StepHead>
        <div className="rec" style={{ aspectRatio: "auto" }}>
          <video src={clip.url} controls playsInline style={{ width: "100%", maxHeight: "60vh", background: "black" }} />
        </div>
        <div className="j-actions">
          <ErrorNote message={error} />
          {progress !== null && (
            <div className="progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="جارٍ رفع الفيديو">
              <i style={{ ["--p" as string]: progress }} />
            </div>
          )}
          <button className="btn btn-primary btn-block p-submit" onClick={upload} disabled={progress !== null}>
            {progress !== null ? (
              <>
                <span className="spinner" aria-hidden /> جارٍ الرفع {Math.round(progress * 100)}٪
              </>
            ) : (
              <>
                <Icon name="upload" size={18} /> استخدام هذا الفيديو
              </>
            )}
          </button>
          <button className="btn btn-ghost btn-block" onClick={() => setMode("camera")} disabled={progress !== null}>
            <Icon name="rotate" size={18} /> إعادة التصوير
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="step" data-dir={dir}>
      <StepHead n={2} title="فيديو قصير لإثبات الهوية">
        فيديو واحد مدته {MAX_SECONDS} ثانية كحدّ أقصى، بالكاميرا الأمامية.
      </StepHead>

      {file ? (
        <div className="tile">
          <div className="tile-done">
            <span className="tile-thumb">
              <Icon name="video" size={26} />
            </span>
            <span className="tile-meta">
              <b>
                <span className="done-mark">
                  <Icon name="check" size={14} />
                </span>
                تم رفع الفيديو
              </b>
              <small>يمكنكم إعادة التصوير إن أردتم.</small>
            </span>
          </div>
        </div>
      ) : (
        <Tips
          items={[
            { icon: "sun", title: "مكان جيد الإضاءة", text: "قفوا مقابل النافذة أو الضوء، وليس خلفكم." },
            { icon: "face", title: "الوجه كاملاً داخل الإطار", text: "بدون نظارات شمسية أو غطاء للوجه." },
            { icon: "mic", title: "قولوا الاسم الكامل وتاريخ اليوم", text: "بصوت واضح." },
            { icon: "idCard", title: "أظهروا الهوية بجانب الوجه", text: "لبضع ثوانٍ حتى تظهر الصورة بوضوح." },
          ]}
        />
      )}

      <div className="j-actions">
        {file ? (
          <>
            <button className="btn btn-primary btn-block p-submit" onClick={onNext}>
              متابعة <Icon name="arrowEnd" size={18} />
            </button>
            <button className="btn btn-ghost btn-block" onClick={() => setMode("camera")}>
              <Icon name="rotate" size={18} /> إعادة التصوير
            </button>
          </>
        ) : (
          <>
            <button className="btn btn-primary btn-block p-submit" onClick={() => setMode("camera")}>
              <Icon name="video" size={18} /> ابدأ التصوير
            </button>
            <button className="btn btn-ghost btn-block" onClick={onBack}>
              <Icon name="arrowStart" size={18} /> رجوع
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------ Step 3 ------------------------------ */

function DocumentsStep({
  dir, files, onUploaded, onNext, onBack,
}: { dir: string; files: Map<FileKind, JourneyFile>; onUploaded: (j: JourneyData) => void; onNext: () => void; onBack: () => void }) {
  const ready = files.has("IdCard") && files.has("ResidenceOrMarriage");
  return (
    <div className="step" data-dir={dir}>
      <StepHead n={3} title="صور المستندات">
        صوّروا كل مستند على سطح داكن، بحيث تظهر الزوايا الأربع والكتابة واضحة بدون انعكاس.
      </StepHead>

      <DocTile kind="IdCard" title="صورة الهوية" hint="الوجه الذي يحمل الصورة الشخصية" icon="idCard" file={files.get("IdCard")} onUploaded={onUploaded} />
      <DocTile
        kind="ResidenceOrMarriage"
        title="إثبات الإقامة أو عقد الزواج"
        hint="صورة إثبات الإقامة، أو صورة عقد الزواج / وثيقة السفر"
        icon="file"
        file={files.get("ResidenceOrMarriage")}
        onUploaded={onUploaded}
      />

      <div className="j-actions">
        <button className="btn btn-primary btn-block p-submit" onClick={onNext} disabled={!ready}>
          متابعة <Icon name="arrowEnd" size={18} />
        </button>
        <button className="btn btn-ghost btn-block" onClick={onBack}>
          <Icon name="arrowStart" size={18} /> رجوع
        </button>
      </div>
    </div>
  );
}

function DocTile({
  kind, title, hint, icon, file, onUploaded,
}: { kind: FileKind; title: string; hint: string; icon: IconName; file?: JourneyFile; onUploaded: (j: JourneyData) => void }) {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  async function pick(f: File | undefined) {
    if (!f) return;
    setError(null);
    setProgress(0);
    try {
      const { blob, name } = await prepareImage(f);
      const j = await uploadFile<JourneyData>(`/api/x/journey/files/${kind}`, blob, name, setProgress, DOWN);
      if (f.type.startsWith("image/")) setPreview(URL.createObjectURL(blob));
      onUploaded(j);
    } catch (err) {
      setError((err as ClientFetchError).message || DOWN);
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }

  const thumb = preview ?? (file && file.contentType.startsWith("image/") && file.contentType !== "image/heic" ? `/api/x/journey/files/${file.id}` : null);

  return (
    <section className="tile" aria-label={title}>
      <input ref={input} type="file" accept="image/*,application/pdf" hidden onChange={(e) => void pick(e.target.files?.[0])} />
      <div className="tile-title">
        <h3>{title}</h3>
        {file && progress === null && (
          <button className="btn btn-ghost btn-sm" onClick={() => input.current?.click()}>
            <Icon name="rotate" size={16} /> استبدال
          </button>
        )}
      </div>

      {progress !== null ? (
        <div style={{ display: "grid", gap: 8 }}>
          <small style={{ color: "var(--ink-3)" }}>جارٍ الرفع {Math.round(progress * 100)}٪</small>
          <div className="progress">
            <i style={{ ["--p" as string]: progress }} />
          </div>
        </div>
      ) : file ? (
        <div className="tile-done">
          <span className="tile-thumb">
            {thumb ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={thumb} alt="" />
            ) : (
              <Icon name="file" size={26} />
            )}
          </span>
          <span className="tile-meta">
            <b>
              <span className="done-mark">
                <Icon name="check" size={14} />
              </span>
              تم الرفع
            </b>
            <small dir="auto">{file.originalName}</small>
          </span>
        </div>
      ) : (
        <button type="button" className="tile-empty" onClick={() => input.current?.click()}>
          <span className="ico">
            <Icon name={icon} size={26} />
          </span>
          <b>التقطوا صورة أو اختاروا ملفاً</b>
          <small>{hint}</small>
        </button>
      )}
      <ErrorNote message={error} />
    </section>
  );
}

/* ------------------------------ Step 4 ------------------------------ */

type Page = Jpeg & { url: string };

function ConsentStep({
  dir, journey, file, onUploaded, onSubmitted, onBack,
}: {
  dir: string;
  journey: JourneyData;
  file?: JourneyFile;
  onUploaded: (j: JourneyData) => void;
  onSubmitted: (j: JourneyData) => void;
  onBack: () => void;
}) {
  const [pages, setPages] = useState<Page[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [replace, setReplace] = useState(!file);
  const camera = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);

  useEffect(() => () => pages.forEach((p) => URL.revokeObjectURL(p.url)), [pages]);

  async function addPages(list: FileList | null) {
    if (!list) return;
    setError(null);
    const added: Page[] = [];
    for (const f of Array.from(list)) {
      const jpeg = await toJpeg(f, 2000, 0.82);
      if (jpeg) added.push({ ...jpeg, url: URL.createObjectURL(jpeg.blob) });
      else setError("تعذّرت قراءة إحدى الصور. جرّبوا صورة أخرى أو ملف PDF.");
    }
    setPages((p) => [...p, ...added]);
    if (camera.current) camera.current.value = "";
  }

  async function send(blob: Blob, name: string) {
    setError(null);
    setProgress(0);
    try {
      const j = await uploadFile<JourneyData>("/api/x/journey/files/SignedConsent", blob, name, setProgress, DOWN);
      onUploaded(j);
      setPages([]);
      setReplace(false);
    } catch (err) {
      setError((err as ClientFetchError).message || DOWN);
    } finally {
      setProgress(null);
      if (pdfInput.current) pdfInput.current.value = "";
    }
  }

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      onSubmitted(await fetchJson<JourneyData>("/api/x/journey/submit", { method: "POST" }, DOWN));
    } catch (err) {
      setError((err as ClientFetchError).message || DOWN);
      setSubmitting(false);
    }
  }

  const uploading = progress !== null;

  return (
    <div className="step" data-dir={dir}>
      <StepHead n={4} title="نموذج الموافقة">
        الخطوة الأخيرة: نموذج ورقي يُطبع ويوقَّع ثم يُرفع هنا.
      </StepHead>

      <Tips
        items={[
          { n: 1, title: "حمّلوا النموذج واطبعوه", text: "يمكن طباعته في أي مكتبة أو مركز طباعة." },
          { n: 2, title: "املؤوا البيانات ووقّعوا", text: "بخط واضح، مع توقيع الزوجين حيث يُطلب." },
          { n: 3, title: "صوّروا كل صفحة أو امسحوها ضوئياً", text: "صفحة كاملة لكل صورة، بإضاءة جيدة." },
          { n: 4, title: "ارفعوا النموذج ثم أرسلوا الطلب" },
        ]}
      />

      {journey.consentFormAvailable ? (
        <a className="btn btn-block p-submit" href="/api/x/journey/consent-form" target="_blank" rel="noopener" download>
          <Icon name="download" size={18} /> تحميل نموذج الموافقة (PDF)
        </a>
      ) : (
        <p className="notice notice-warm">
          <Icon name="info" size={18} />
          النموذج غير متاح بعد. سيتواصل معكم الفريق، أو حاولوا لاحقاً.
        </p>
      )}

      <section className="tile" aria-label="النموذج الموقّع">
        <input ref={camera} type="file" accept="image/*" multiple hidden onChange={(e) => void addPages(e.target.files)} />
        <input ref={pdfInput} type="file" accept="application/pdf" hidden onChange={(e) => e.target.files?.[0] && void send(e.target.files[0], e.target.files[0].name)} />
        <div className="tile-title">
          <h3>النموذج بعد التوقيع</h3>
          {file && !replace && !uploading && (
            <button className="btn btn-ghost btn-sm" onClick={() => setReplace(true)}>
              <Icon name="rotate" size={16} /> استبدال
            </button>
          )}
        </div>

        {uploading ? (
          <div style={{ display: "grid", gap: 8 }}>
            <small style={{ color: "var(--ink-3)" }}>جارٍ الرفع {Math.round((progress ?? 0) * 100)}٪</small>
            <div className="progress">
              <i style={{ ["--p" as string]: progress ?? 0 }} />
            </div>
          </div>
        ) : file && !replace ? (
          <div className="tile-done">
            <span className="tile-thumb">
              <Icon name="pen" size={26} />
            </span>
            <span className="tile-meta">
              <b>
                <span className="done-mark">
                  <Icon name="check" size={14} />
                </span>
                تم رفع النموذج
              </b>
              <small dir="auto">{file.originalName}</small>
            </span>
          </div>
        ) : (
          <>
            <div className="pages">
              {pages.map((p, i) => (
                <div className="page-thumb" key={p.url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={`الصفحة ${i + 1}`} />
                  <span>{i + 1}</span>
                  <button onClick={() => setPages((list) => list.filter((x) => x !== p))} aria-label={`حذف الصفحة ${i + 1}`}>
                    <Icon name="x" size={14} />
                  </button>
                </div>
              ))}
              <button type="button" className="page-add" onClick={() => camera.current?.click()}>
                <Icon name="camera" size={24} />
                {pages.length ? "صفحة أخرى" : "صوّروا الصفحة 1"}
              </button>
            </div>
            {pages.length > 0 ? (
              <button className="btn btn-primary btn-block" onClick={async () => send(await imagesToPdf(pages), "signed-consent.pdf")}>
                <Icon name="upload" size={18} /> رفع {pages.length === 1 ? "الصفحة" : `${pages.length} صفحات`}
              </button>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => pdfInput.current?.click()} style={{ justifySelf: "start" }}>
                <Icon name="file" size={16} /> لديّ ملف PDF ممسوح ضوئياً
              </button>
            )}
          </>
        )}
        <ErrorNote message={error} />
      </section>

      <div className="j-actions">
        {file && !replace && (
          <label className="p-fineprint" style={{ cursor: "pointer", color: "var(--ink-2)" }}>
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} style={{ width: 20, height: 20, flex: "none", accentColor: "var(--blue-600)" }} />
            أؤكد أن البيانات والمستندات صحيحة وتعود لي.
          </label>
        )}
        <button className="btn btn-warm btn-block p-submit" onClick={submit} disabled={!file || replace || !confirmed || submitting || uploading}>
          {submitting && <span className="spinner" aria-hidden />}
          إرسال الطلب
        </button>
        <button className="btn btn-ghost btn-block" onClick={onBack} disabled={submitting}>
          <Icon name="arrowStart" size={18} /> رجوع
        </button>
      </div>
    </div>
  );
}

/* ------------------------------ Done ------------------------------ */

function Done({ journey }: { journey: JourneyData }) {
  const decided = journey.status === "Approved" || journey.status === "Rejected";
  const reviewing = journey.status === "UnderReview" || decided;
  const days = journey.replyBusinessDays;
  return (
    <div className="success">
      <div className="bloom" aria-hidden>
        <i />
        <i />
        <i />
        <Cells size={150} />
      </div>
      <h1>{decided ? "تمت مراجعة طلبكم" : "تم استلام طلبكم بنجاح"}</h1>
      <p>
        {decided
          ? "أرسل فريق أطفال الأنابيب القرار إليكم عبر واتساب. تفقدوا الرسائل على الرقم المسجّل."
          : `سيرسل لكم فريق أطفال الأنابيب الموافقة أو عدمها عبر واتساب خلال ${days} ${days === 1 ? "يوم عمل" : days === 2 ? "يومَي عمل" : days <= 10 ? "أيام عمل" : "يوم عمل"}.`}
      </p>
      <ol className="status-track" aria-label="حالة الطلب">
        <li data-on="true" data-now={!reviewing ? "true" : undefined}>
          <span>استلام الطلب</span>
        </li>
        <li data-on={reviewing ? "true" : "false"} data-now={journey.status === "UnderReview" ? "true" : undefined}>
          <span>مراجعة الفريق</span>
        </li>
        <li data-on={decided ? "true" : "false"} data-now={decided ? "true" : undefined}>
          <span>القرار عبر واتساب</span>
        </li>
      </ol>
      <p className="notice">
        <Icon name="chat" size={18} />
        لا حاجة لفعل أي شيء آخر الآن. احرصوا أن يبقى واتساب مفعّلاً على هذا الرقم.
      </p>
    </div>
  );
}
