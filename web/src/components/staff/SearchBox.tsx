"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";

// Search lives in the URL (?q=), so a filtered list can be shared or
// reloaded. Typing settles for 300 ms before the list follows.
export function SearchBox({ initial, status }: { initial: string; status?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (status) p.set("status", status);
      if (value.trim()) p.set("q", value.trim());
      router.replace(p.toString() ? `/dashboard?${p}` : "/dashboard", { scroll: false });
    }, 300);
    return () => clearTimeout(t);
  }, [value, status, router]);

  return (
    <label className="search">
      <Icon name="search" size={18} />
      <span className="visually-hidden">Search patients</span>
      <input className="input" type="search" placeholder="Name, partner or phone" value={value} onChange={(e) => setValue(e.target.value)} />
    </label>
  );
}
