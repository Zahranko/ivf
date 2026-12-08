import { redirect } from "next/navigation";
import { Rail } from "@/components/staff/Rail";
import { apiFetch } from "@/lib/api";
import { getSession } from "@/lib/session";
import type { PatientStats } from "@/lib/types";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session || session.role === "Patient") redirect("/staff/login");

  // The rail's "waiting" badge. A failure here must not take the page down.
  const awaiting = await apiFetch<PatientStats>("/api/patients/stats").then((s) => s.awaitingReview).catch(() => 0);

  return (
    <div className="shell">
      <Rail name={session.fullName} role={session.role} awaiting={awaiting} />
      <main className="main">{children}</main>
    </div>
  );
}
