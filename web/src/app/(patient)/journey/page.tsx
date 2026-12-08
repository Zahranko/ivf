import { redirect } from "next/navigation";
import { Journey } from "@/components/patient/Journey";
import { ApiError, apiFetch } from "@/lib/api";
import type { Journey as JourneyData } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function JourneyPage() {
  let journey: JourneyData;
  try {
    journey = await apiFetch<JourneyData>("/api/journey");
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) redirect("/login?reason=expired");
    throw err;
  }
  return <Journey initial={journey} />;
}
