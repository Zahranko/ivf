import type { Metadata } from "next";
import { Cells } from "@/components/Cells";
import { StaffLoginForm } from "@/components/staff/StaffLoginForm";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function StaffLogin({ searchParams }: { searchParams: Promise<{ next?: string; reason?: string }> }) {
  const { next, reason } = await searchParams;
  return (
    <main className="split">
      <section className="split-art">
        <div className="rail-brand" style={{ padding: 0 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={38} height={38} />
          <div>
            <b>IVF Console</b>
            <span>Al Amal Hospital</span>
          </div>
        </div>
        <div>
          <Cells size={150} className="hide-sm" />
          <h2>Every request, one calm place.</h2>
          <p>Review patient files, watch identity videos and keep each couple&apos;s journey moving.</p>
        </div>
        <small style={{ color: "oklch(0.62 0.03 235)" }}>For IVF unit staff only.</small>
      </section>
      <section className="split-form">
        <StaffLoginForm next={next ?? null} reason={reason ?? null} />
      </section>
    </main>
  );
}
