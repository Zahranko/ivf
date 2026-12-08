"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/Icon";
import { signOut } from "@/lib/client-fetch";

type Item = { href: string; label: string; icon: IconName; match: (p: string) => boolean; count?: number };

export function Rail({ name, role, awaiting }: { name: string; role: string; awaiting: number }) {
  const path = usePathname();
  const work: Item[] = [
    { href: "/dashboard", label: "Patients", icon: "users", match: (p) => p === "/dashboard" || p.startsWith("/patients"), count: awaiting },
  ];
  const admin: Item[] = [
    { href: "/settings/users", label: "Staff users", icon: "key", match: (p) => p.startsWith("/settings/users") },
    { href: "/settings/lists", label: "Managed lists", icon: "list", match: (p) => p.startsWith("/settings/lists") },
    { href: "/settings/general", label: "General", icon: "sliders", match: (p) => p.startsWith("/settings/general") },
  ];
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");

  const link = (i: Item) => (
    <Link key={i.href} href={i.href} className="nav" aria-current={i.match(path) ? "page" : undefined}>
      <Icon name={i.icon} size={19} />
      {i.label}
      {i.count ? <span className="count" title={`${i.count} awaiting review`}>{i.count}</span> : null}
    </Link>
  );

  return (
    <aside className="rail">
      <Link href="/dashboard" className="rail-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" width={38} height={38} />
        <div>
          <b>IVF</b>
          <span>Al Amal Hospital</span>
        </div>
      </Link>
      <nav aria-label="Main">
        <span className="rail-label">Work</span>
        {work.map(link)}
        {role === "Admin" && (
          <>
            <span className="rail-label">Settings</span>
            {admin.map(link)}
          </>
        )}
      </nav>
      <div className="rail-foot">
        <Link href="/account" className="rail-user" style={{ textDecoration: "none" }} title="My account">
          <span className="avatar">{initials || "?"}</span>
          <div>
            <b>{name}</b>
            <span>{role}</span>
          </div>
        </Link>
        <button className="btn btn-sm" onClick={() => void signOut("/staff/login")}>
          <Icon name="logout" size={17} /> Sign out
        </button>
      </div>
    </aside>
  );
}
