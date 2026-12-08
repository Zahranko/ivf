import type { Metadata } from "next";
import { GeneralSettingsForm } from "@/components/staff/GeneralSettingsForm";
import { apiFetch } from "@/lib/api";
import type { GeneralSettings } from "@/lib/types";

export const metadata: Metadata = { title: "General settings" };
export const dynamic = "force-dynamic";

export default async function GeneralPage() {
  return <GeneralSettingsForm initial={await apiFetch<GeneralSettings>("/api/settings/general")} />;
}
