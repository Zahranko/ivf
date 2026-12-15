import type { Metadata } from "next";
import { LookupManager } from "@/components/staff/LookupManager";
import { apiFetch } from "@/lib/api";
import type { Lookup } from "@/lib/types";

export const metadata: Metadata = { title: "Managed lists" };
export const dynamic = "force-dynamic";

export default async function ListsPage() {
  const [procedures, requestTypes] = await Promise.all([
    apiFetch<Lookup[]>("/api/lookups/procedures"),
    apiFetch<Lookup[]>("/api/lookups/request-types"),
  ]);
  return (
    <div className="lists">
      <LookupManager title="Procedures" hint="What the patient is asking for. Chosen by staff when they create the patient." path="lookups/procedures" initial={procedures} />
      <LookupManager title="Request types" hint="The kind of request. Chosen by staff when they create the patient." path="lookups/request-types" initial={requestTypes} />
    </div>
  );
}
