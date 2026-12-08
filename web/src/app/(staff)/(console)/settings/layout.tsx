import { redirect } from "next/navigation";
import { SettingsTabs } from "@/components/staff/SettingsTabs";
import { getSession } from "@/lib/session";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (session?.role !== "Admin") redirect("/dashboard");
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Who can sign in, what patients choose from, and how the patient site behaves.</p>
        </div>
      </div>
      <SettingsTabs />
      {children}
    </div>
  );
}
