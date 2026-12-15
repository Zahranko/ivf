import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { NewPatient } from "@/components/staff/NewPatient";
import { PatientRow } from "@/components/staff/PatientRow";
import { SearchBox } from "@/components/staff/SearchBox";
import { apiFetch } from "@/lib/api";
import { STATUS_LABEL } from "@/lib/format";
import { canManagePatients } from "@/lib/jwt";
import { getSession } from "@/lib/session";
import type { Lookup, Paged, PatientListItem, PatientStats, RequestStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Patients" };
export const dynamic = "force-dynamic";

// The order a request moves through, and the colour each stage wears.
const STAGES: { status: RequestStatus; color: string; attention?: boolean }[] = [
  { status: "Draft", color: "var(--line-strong)" },
  { status: "Submitted", color: "var(--sun-500)", attention: true },
  { status: "UnderReview", color: "var(--sky-400)" },
  { status: "NeedsChanges", color: "var(--coral-500)" },
  { status: "Approved", color: "var(--ok)" },
  { status: "Rejected", color: "var(--danger)" },
];
const PAGE_SIZE = 20;

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const session = (await getSession())!;
  const status = STAGES.some((s) => s.status === sp.status) ? (sp.status as RequestStatus) : undefined;
  const q = sp.q?.trim() || undefined;
  const page = Math.max(1, Number(sp.page) || 1);

  const qs = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (status) qs.set("status", status);
  if (q) qs.set("search", q);

  const manage = canManagePatients(session.role);
  const [stats, list, procedures, requestTypes] = await Promise.all([
    apiFetch<PatientStats>("/api/patients/stats"),
    apiFetch<Paged<PatientListItem>>(`/api/patients?${qs}`),
    manage ? apiFetch<Lookup[]>("/api/lookups/procedures?activeOnly=true") : Promise.resolve([]),
    manage ? apiFetch<Lookup[]>("/api/lookups/request-types?activeOnly=true") : Promise.resolve([]),
  ]);

  const count = (s: RequestStatus) => stats.byStatus.find((b) => b.status === s)?.count ?? 0;
  const href = (next: { status?: string; q?: string; page?: number }) => {
    const p = new URLSearchParams();
    if (next.status) p.set("status", next.status);
    if (next.q) p.set("q", next.q);
    if (next.page && next.page > 1) p.set("page", String(next.page));
    const s = p.toString();
    return s ? `/dashboard?${s}` : "/dashboard";
  };
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));
  const firstName = session.fullName.split(" ")[0];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Patients</h1>
          <p>
            {stats.awaitingReview > 0
              ? `Good to see you, ${firstName}. ${stats.awaitingReview} ${stats.awaitingReview === 1 ? "request is" : "requests are"} waiting for review.`
              : `Good to see you, ${firstName}. Nothing is waiting for review.`}
          </p>
        </div>
      </div>

      {manage && <NewPatient procedures={procedures} requestTypes={requestTypes} />}

      <section className="pipeline" aria-label="Requests by stage">
        <div className="pipeline-tabs">
          <Link className="ptab" href={href({ q })} aria-current={!status ? "true" : undefined}>
            All <b>{stats.total}</b>
          </Link>
          {STAGES.map((s) => (
            <Link
              key={s.status}
              className="ptab"
              href={href({ status: s.status, q })}
              aria-current={status === s.status ? "true" : undefined}
              data-attention={s.attention && count(s.status) > 0 ? "true" : undefined}
            >
              {STATUS_LABEL[s.status]} <b>{count(s.status)}</b>
            </Link>
          ))}
        </div>
        {stats.total > 0 && (
          <div className="strip" aria-hidden>
            {STAGES.filter((s) => count(s.status) > 0).map((s, i) => (
              <i key={s.status} data-s={s.status} style={{ flex: count(s.status), animationDelay: `${i * 60}ms` }} />
            ))}
          </div>
        )}
        <div className="strip-legend">
          <span style={{ ["--c" as string]: "var(--blue-500)" }}>{stats.createdThisWeek} created this week</span>
          <span style={{ ["--c" as string]: "var(--sun-500)" }}>{stats.submittedThisWeek} submitted this week</span>
          <span style={{ ["--c" as string]: "var(--line-strong)" }}>{stats.inProgress} still filling in</span>
        </div>
      </section>

      <section className="card">
        <div className="toolbar">
          <SearchBox initial={q ?? ""} status={status} />
          <span className="muted" style={{ fontSize: "0.875rem", marginLeft: "auto" }}>
            {list.total} {list.total === 1 ? "patient" : "patients"}
          </span>
        </div>

        {list.items.length === 0 ? (
          <div className="empty">
            <Icon name={q ? "search" : "users"} size={30} />
            <h3>{q ? "No one matches that search" : status ? `No ${STATUS_LABEL[status].toLowerCase()} requests` : "No patients yet"}</h3>
            <p>
              {q
                ? "Search by first name, family name, partner name or at least 3 digits of the phone number."
                : manage
                  ? "Create a patient with their phone number and details. They sign in with a WhatsApp code and finish their request from their phone."
                  : "Patients appear here once a manager creates their account."}
            </p>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th className="hide-sm">Partner</th>
                  <th className="hide-sm">Procedure · Request</th>
                  <th className="hide-xs">Progress</th>
                  <th>Status</th>
                  <th className="hide-sm">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((p) => (
                  <PatientRow key={p.id} p={p} />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 && (
          <div className="pager">
            <span>
              Page {page} of {pages}
            </span>
            <div>
              {page > 1 ? (
                <Link className="btn btn-sm" href={href({ status, q, page: page - 1 })}>
                  <Icon name="arrowStart" size={16} /> Previous
                </Link>
              ) : null}
              {page < pages ? (
                <Link className="btn btn-sm" href={href({ status, q, page: page + 1 })}>
                  Next <Icon name="arrowEnd" size={16} />
                </Link>
              ) : null}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
