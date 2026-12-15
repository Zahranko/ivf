import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PatientFileView } from "@/components/staff/PatientFileView";
import { ApiError, apiFetch } from "@/lib/api";
import { formatPhone, fullName } from "@/lib/format";
import { getSession } from "@/lib/session";
import { canManagePatients } from "@/lib/jwt";
import type { Lookup, PatientDetail } from "@/lib/types";

export const dynamic = "force-dynamic";

async function load(id: string): Promise<PatientDetail> {
  if (!/^\d+$/.test(id)) notFound();
  try {
    return await apiFetch<PatientDetail>(`/api/patients/${id}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = await load((await params).id);
  return { title: fullName(p) ?? formatPhone(p.phone) };
}

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const patient = await load((await params).id);
  const session = (await getSession())!;
  // Managers can edit the details, so they get the lists (inactive included:
  // an existing patient may still hold one).
  const manage = canManagePatients(session.role);
  const [procedures, requestTypes] = manage
    ? await Promise.all([apiFetch<Lookup[]>("/api/lookups/procedures"), apiFetch<Lookup[]>("/api/lookups/request-types")])
    : ([[], []] as [Lookup[], Lookup[]]);
  return (
    <PatientFileView
      initial={patient}
      role={session.role}
      inboxUrl={process.env.WHATSAPP_INBOX_URL ?? "https://whatsapp.alamalhospitaljo.com/inbox"}
      procedures={procedures}
      requestTypes={requestTypes}
    />
  );
}
