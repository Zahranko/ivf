import type { Metadata } from "next";
import { UsersManager } from "@/components/staff/UsersManager";
import { apiFetch } from "@/lib/api";
import { getSession } from "@/lib/session";
import type { StaffUser } from "@/lib/types";

export const metadata: Metadata = { title: "Staff users" };
export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const [users, session] = await Promise.all([apiFetch<StaffUser[]>("/api/users"), getSession()]);
  return <UsersManager initial={users} me={session!.userId} />;
}
