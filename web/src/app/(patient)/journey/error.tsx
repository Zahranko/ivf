"use client";

import { Icon } from "@/components/Icon";

export default function JourneyError({ reset }: { reset: () => void }) {
  return (
    <main className="p-shell">
      <div className="success">
        <span className="wa-dot" style={{ background: "var(--coral-100)", color: "var(--coral-600)" }}>
          <Icon name="alert" size={24} />
        </span>
        <h1 style={{ fontSize: "1.5rem" }}>تعذّر تحميل ملفكم الآن</h1>
        <p>تحققوا من اتصال الإنترنت ثم حاولوا مرة أخرى.</p>
        <button className="btn btn-primary" onClick={reset}>
          إعادة المحاولة
        </button>
      </div>
    </main>
  );
}
