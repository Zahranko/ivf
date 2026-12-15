"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/staff/Toast";
import { ClientFetchError, fetchJson } from "@/lib/client-fetch";
import type { Lookup } from "@/lib/types";

// One managed list: add, rename, hide/show, reorder, delete (only if no
// patient chose it; otherwise hide it).
export function LookupManager({ title, hint, path, initial }: { title: string; hint: string; path: string; initial: Lookup[] }) {
  const toast = useToast();
  const [items, setItems] = useState(initial);
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [edit, setEdit] = useState({ nameAr: "", nameEn: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run<T>(fn: () => Promise<T>, done?: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (done) toast.show(done);
      return r;
    } catch (err) {
      setError((err as ClientFetchError).message);
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const item = await run(() => fetchJson<Lookup>(`/api/x/${path}`, { method: "POST", json: { nameAr, nameEn: nameEn || null, isActive: true } }), "Added");
    if (item) {
      setItems((i) => [...i, item]);
      setNameAr("");
      setNameEn("");
    }
  }

  async function update(item: Lookup, patch: Partial<Lookup>, message: string) {
    const next = { ...item, ...patch };
    const saved = await run(() => fetchJson<Lookup>(`/api/x/${path}/${item.id}`, { method: "PUT", json: { nameAr: next.nameAr, nameEn: next.nameEn, isActive: next.isActive } }), message);
    if (saved) {
      setItems((list) => list.map((x) => (x.id === item.id ? saved : x)));
      setEditing(null);
    }
  }

  async function remove(item: Lookup) {
    const ok = await run(() => fetchJson(`/api/x/${path}/${item.id}`, { method: "DELETE" }), "Deleted");
    if (ok) setItems((list) => list.filter((x) => x.id !== item.id));
  }

  async function move(index: number, by: -1 | 1) {
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(index + by, 0, moved);
    const before = items;
    setItems(next);
    const ok = await run(() => fetchJson(`/api/x/${path}/order`, { method: "PUT", json: { ids: next.map((x) => x.id) } }));
    if (!ok) setItems(before);
  }

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>{title}</h2>
          <p className="muted" style={{ fontSize: "0.875rem" }}>{hint}</p>
        </div>
        <span className="muted" style={{ fontSize: "0.875rem" }}>{items.filter((i) => i.isActive).length} shown</span>
      </div>

      {items.length === 0 && <p className="empty" style={{ padding: "var(--space-xl)" }}>Nothing yet. New patients can&apos;t be created until this list has an item.</p>}

      <div>
        {items.map((item, i) => (
          <div className="lrow" key={item.id} data-inactive={!item.isActive ? "true" : "false"}>
            <span className="order">
              <button onClick={() => move(i, -1)} disabled={i === 0 || busy} aria-label="Move up">
                <Icon name="up" size={16} />
              </button>
              <button onClick={() => move(i, 1)} disabled={i === items.length - 1 || busy} aria-label="Move down">
                <Icon name="down" size={16} />
              </button>
            </span>
            {editing === item.id ? (
              <span style={{ display: "grid", gap: 6 }}>
                <input className="input" dir="rtl" lang="ar" value={edit.nameAr} onChange={(e) => setEdit({ ...edit, nameAr: e.target.value })} style={{ minHeight: 38 }} aria-label="Arabic name" />
                <input className="input" value={edit.nameEn} onChange={(e) => setEdit({ ...edit, nameEn: e.target.value })} style={{ minHeight: 38 }} placeholder="English name (optional)" aria-label="English name" />
              </span>
            ) : (
              <span className="lname">
                <b dir="auto" lang="ar">{item.nameAr}</b>
                <small>{item.nameEn ?? " "}{!item.isActive && " · hidden from patients"}</small>
              </span>
            )}
            <span style={{ display: "flex", gap: 4, alignItems: "center" }}>
              {editing === item.id ? (
                <>
                  <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => update(item, { nameAr: edit.nameAr, nameEn: edit.nameEn || null }, "Saved")}>
                    Save
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => setEditing(null)}>
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <span className="switch" title={item.isActive ? "Shown to patients" : "Hidden from patients"}>
                    <input type="checkbox" checked={item.isActive} disabled={busy} onChange={(e) => update(item, { isActive: e.target.checked }, e.target.checked ? "Shown" : "Hidden")} aria-label={`Show ${item.nameAr} to patients`} />
                    <span />
                  </span>
                  <button className="btn btn-sm btn-ghost" onClick={() => (setEditing(item.id), setEdit({ nameAr: item.nameAr, nameEn: item.nameEn ?? "" }))} aria-label="Rename">
                    <Icon name="pen" size={16} />
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => remove(item)} disabled={busy} aria-label="Delete">
                    <Icon name="trash" size={16} />
                  </button>
                </>
              )}
            </span>
          </div>
        ))}
      </div>

      <form className="card-body" onSubmit={add} style={{ borderTop: "1px solid var(--line)" }}>
        <div className="form-row" style={{ gridTemplateColumns: "1fr 1fr auto" }}>
          <label className="field">
            <span className="field-label">Arabic name</span>
            <input className="input" dir="rtl" lang="ar" value={nameAr} onChange={(e) => setNameAr(e.target.value)} required minLength={2} />
          </label>
          <label className="field">
            <span className="field-label">English</span>
            <input className="input" value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Optional" />
          </label>
          <button className="btn btn-primary" disabled={busy || nameAr.trim().length < 2}>
            <Icon name="plus" size={18} /> Add
          </button>
        </div>
        {error && (
          <p className="notice notice-error" role="alert">
            <Icon name="alert" size={18} />
            {error}
          </p>
        )}
      </form>
      {toast.node}
    </section>
  );
}
