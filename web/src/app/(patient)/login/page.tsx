import { PatientLogin } from "@/components/patient/PatientLogin";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  return <PatientLogin reason={reason ?? null} />;
}
