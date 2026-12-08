import type { Metadata } from "next";
import { ChangePassword } from "@/components/staff/ChangePassword";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const s = (await getSession())!;
  return (
    <div className="page" style={{ maxWidth: 640 }}>
      <div className="page-head">
        <div>
          <h1>My account</h1>
          <p>
            {s.fullName} · {s.userName} · {s.role}
          </p>
        </div>
      </div>
      <ChangePassword />
    </div>
  );
}
