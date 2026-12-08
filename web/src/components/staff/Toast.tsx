"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/Icon";

export function useToast() {
  // The id restarts the entrance animation when the same message repeats.
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  const show = useCallback((message: string) => setToast((t) => ({ id: (t?.id ?? 0) + 1, message })), []);
  const node = toast ? (
    <div className="toast" role="status" key={toast.id}>
      <Icon name="check" size={18} />
      {toast.message}
    </div>
  ) : null;
  return { show, node };
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
