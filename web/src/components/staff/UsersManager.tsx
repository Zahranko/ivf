"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { copyText, useToast } from "@/components/staff/Toast";
import { ClientFetchError, fetchJson } from "@/lib/client-fetch";
import { formatDate } from "@/lib/format";
import { generatePassword } from "@/lib/passwords";
import type { StaffRole, StaffUser } from "@/lib/types";

const ROLES: { value: StaffRole; label: string; hint: string }[] = [
  { value: "Admin", label: "Admin", hint: "Everything, including users and settings" },
  { value: "Manager", label: "Manager", hint: "Creates patients, reviews, manages patient accounts" },
  { value: "Employee", label: "Employee", hint: "Views patients and reviews requests" },
];

type Draft = { fullName: string; role: StaffRole; isActive: boolean };

export function UsersManager({ initial, me }: { initial: StaffUser[]; me: string }) {
  const toast = useToast();
  const [users, setUsers] = useState(initial);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ userName: "", fullName: "", role: "Employee" as StaffRole, password: "" });
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ userName: string; password: string } | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = await fetchJson<StaffUser>("/api/x/users", { method: "POST", json: form });
      setUsers((u) => [...u, user].sort((a, b) => a.fullName.localeCompare(b.fullName)));
      setIssued({ userName: user.userName, password: form.password });
      setAdding(false);
    } catch (err) {
      setError((err as ClientFetchError).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(id: string) {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const user = await fetchJson<StaffUser>(`/api/x/users/${id}`, { method: "PUT", json: draft });
      setUsers((u) => u.map((x) => (x.id === id ? user : x)));
      setEditing(null);
      toast.show("Saved");
    } catch (err) {
      setError((err as ClientFetchError).message);
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(u: StaffUser) {
    const password = generatePassword();
    setBusy(true);
    setError(null);
    try {
      await fetchJson(`/api/x/users/${u.id}/reset-password`, { method: "POST", json: { newPassword: password } });
      setIssued({ userName: u.userName, password });
    } catch (err) {
      setError((err as ClientFetchError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Staff users</h2>
          <p className="muted" style={{ fontSize: "0.875rem" }}>People who sign in to this console. Patients are created from the Patients page.</p>
        </div>
        <button
          className={adding ? "btn btn-ghost btn-sm" : "btn btn-primary"}
          onClick={() => {
            setForm({ userName: "", fullName: "", role: "Employee", password: generatePassword() });
            setAdding((a) => !a);
            setError(null);
          }}
        >
          <Icon name={adding ? "x" : "plus"} size={18} /> {adding ? "Close" : "Add user"}
        </button>
      </div>

      <div className="reveal" data-open={adding ? "true" : "false"}>
        <div>
          <form className="card-body" onSubmit={create} style={{ borderBottom: "1px solid var(--line)" }}>
            <div className="form-row">
              <label className="field">
                <span className="field-label">Full name</span>
                <input className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
              </label>
              <label className="field">
                <span className="field-label">Username</span>
                <input className="input" value={form.userName} onChange={(e) => setForm({ ...form, userName: e.target.value })} required autoCapitalize="none" spellCheck={false} />
              </label>
              <label className="field">
                <span className="field-label">Role</span>
                <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as StaffRole })}>
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Password</span>
                <span className="input-group">
                  <input className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} spellCheck={false} />
                  <button type="button" className="btn" onClick={() => setForm({ ...form, password: generatePassword() })} title="Generate">
                    <Icon name="rotate" size={18} />
                  </button>
                </span>
              </label>
            </div>
            <p className="field-hint">{ROLES.find((r) => r.value === form.role)?.hint}</p>
            <div>
              <button className="btn btn-primary" disabled={busy}>
                {busy && <span className="spinner" aria-hidden />} Create user
              </button>
            </div>
          </form>
        </div>
      </div>

      {issued && (
        <div className="card-body" style={{ borderBottom: "1px solid var(--line)" }}>
          <div className="creds rise" style={{ padding: "var(--space-md)" }}>
            <span>
              <b>{issued.userName}</b> can sign in with <b style={{ fontVariantNumeric: "tabular-nums" }}>{issued.password}</b>
            </span>
            <span style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-sm btn-primary" onClick={async () => toast.show((await copyText(issued.password)) ? "Password copied" : "Couldn't copy")}>
                <Icon name="copy" size={16} /> Copy password
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => setIssued(null)}>
                Done
              </button>
            </span>
          </div>
        </div>
      )}

      {error && (
        <div className="card-body" style={{ paddingBottom: 0 }}>
          <p className="notice notice-error" role="alert">
            <Icon name="alert" size={18} />
            {error}
          </p>
        </div>
      )}

      <div style={{ overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Status</th>
              <th className="hide-sm">Added</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) =>
              editing === u.id && draft ? (
                <tr key={u.id}>
                  <td>
                    <input className="input" value={draft.fullName} onChange={(e) => setDraft({ ...draft, fullName: e.target.value })} style={{ minHeight: 38 }} />
                  </td>
                  <td>
                    <select className="input" value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as StaffRole })} style={{ minHeight: 38 }} disabled={u.id === me}>
                      {ROLES.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <label style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                      <span className="switch">
                        <input type="checkbox" checked={draft.isActive} disabled={u.id === me} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} />
                        <span />
                      </span>
                      {draft.isActive ? "Active" : "Disabled"}
                    </label>
                  </td>
                  <td className="hide-sm muted">{formatDate(u.createdAt)}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    <button className="btn btn-sm btn-primary" onClick={() => save(u.id)} disabled={busy}>
                      Save
                    </button>{" "}
                    <button className="btn btn-sm btn-ghost" onClick={() => setEditing(null)}>
                      Cancel
                    </button>
                  </td>
                </tr>
              ) : (
                <tr key={u.id}>
                  <td>
                    <span className="who">
                      <b>
                        {u.fullName} {u.id === me && <span className="muted">(you)</span>}
                      </b>
                      <small>{u.userName}</small>
                    </span>
                  </td>
                  <td>{u.role}</td>
                  <td>
                    {u.isActive ? (u.isLockedOut ? <span className="pill" data-status="NeedsChanges">Locked</span> : <span className="pill" data-status="Approved">Active</span>) : <span className="pill">Disabled</span>}
                  </td>
                  <td className="hide-sm muted">{formatDate(u.createdAt)}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => {
                        setEditing(u.id);
                        setDraft({ fullName: u.fullName, role: u.role, isActive: u.isActive });
                        setError(null);
                      }}
                    >
                      Edit
                    </button>
                    <button className="btn btn-sm btn-ghost" onClick={() => resetPassword(u)} disabled={busy}>
                      Reset password
                    </button>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
      {toast.node}
    </section>
  );
}
