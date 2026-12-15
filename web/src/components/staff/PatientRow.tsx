"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDate, formatPhone, fullName, PATIENT_STEPS, STATUS_LABEL, STEP_INDEX, STEP_LABEL } from "@/lib/format";
import type { PatientListItem } from "@/lib/types";

// The whole row opens the file; the name stays a real link for keyboards,
// middle-click and screen readers.
export function PatientRow({ p }: { p: PatientListItem }) {
  const router = useRouter();
  const href = `/patients/${p.id}`;
  const name = fullName(p);
  const reached = Math.min(STEP_INDEX[p.step] - 1, PATIENT_STEPS);
  return (
    <tr className="link" onClick={(e) => !(e.target as HTMLElement).closest("a") && router.push(href)}>
      <td>
        <span className="who">
          <Link href={href} dir="auto">
            {name ?? <span className="muted">Details missing</span>}
          </Link>
          <small>{formatPhone(p.phone)}</small>
        </span>
      </td>
      <td className="hide-sm" dir="auto">
        {p.partnerName ?? <span className="muted">—</span>}
      </td>
      <td className="hide-sm">
        <span className="who">
          <span dir="auto">{p.procedure ?? <span className="muted">—</span>}</span>
          {p.requestType && <small dir="auto">{p.requestType}</small>}
        </span>
      </td>
      <td className="hide-xs">
        <span className="steps" title={p.step === "Done" ? "All steps done" : `At: ${STEP_LABEL[p.step]}`}>
          {Array.from({ length: PATIENT_STEPS }, (_, i) => (
            <i key={i} data-on={i < reached ? "true" : "false"} />
          ))}
          <small className="hide-sm">{p.step === "Done" ? "Done" : STEP_LABEL[p.step]}</small>
        </span>
      </td>
      <td>
        <span className="pill" data-status={p.status}>
          {STATUS_LABEL[p.status]}
        </span>
      </td>
      <td className="hide-sm muted">{formatDate(p.submittedAt)}</td>
    </tr>
  );
}
