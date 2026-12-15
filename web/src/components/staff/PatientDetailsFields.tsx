"use client";

import type { Lookup } from "@/lib/types";

// The patient's details. Staff fill them in when they create the account
// (patients don't) and can correct them later from the patient file.
export type DetailsForm = {
  firstName: string;
  lastName: string;
  partnerName: string;
  birthDate: string;
  procedureId: number;
  requestTypeId: number;
};

export const EMPTY_DETAILS: DetailsForm = { firstName: "", lastName: "", partnerName: "", birthDate: "", procedureId: 0, requestTypeId: 0 };

export function detailsComplete(f: DetailsForm) {
  return f.firstName.trim().length >= 2 && f.lastName.trim().length >= 2 && f.partnerName.trim().length >= 3 && !!f.birthDate && f.procedureId > 0 && f.requestTypeId > 0;
}

const label = (o: Lookup) => (o.nameEn ? `${o.nameEn} · ${o.nameAr}` : o.nameAr);

export function PatientDetailsFields({
  value, onChange, procedures, requestTypes,
}: { value: DetailsForm; onChange: (next: DetailsForm) => void; procedures: Lookup[]; requestTypes: Lookup[] }) {
  const set = <K extends keyof DetailsForm>(k: K, v: DetailsForm[K]) => onChange({ ...value, [k]: v });

  const today = new Date();
  const maxBirth = new Date(today.getFullYear() - 16, today.getMonth(), today.getDate()).toISOString().slice(0, 10);
  const minBirth = new Date(today.getFullYear() - 70, today.getMonth(), today.getDate()).toISOString().slice(0, 10);

  // A choice since deactivated stays visible on an existing patient.
  const procs = procedures.filter((o) => o.isActive || o.id === value.procedureId);
  const types = requestTypes.filter((o) => o.isActive || o.id === value.requestTypeId);

  return (
    <>
      <div className="form-row">
        <label className="field">
          <span className="field-label">First name</span>
          <input className="input" dir="auto" value={value.firstName} onChange={(e) => set("firstName", e.target.value)} maxLength={60} required placeholder="As on the ID" />
        </label>
        <label className="field">
          <span className="field-label">Family name</span>
          <input className="input" dir="auto" value={value.lastName} onChange={(e) => set("lastName", e.target.value)} maxLength={60} required />
        </label>
      </div>
      <div className="form-row">
        <label className="field">
          <span className="field-label">Partner&apos;s full name</span>
          <input className="input" dir="auto" value={value.partnerName} onChange={(e) => set("partnerName", e.target.value)} maxLength={120} required />
        </label>
        <label className="field">
          <span className="field-label">Birth date</span>
          <input className="input" type="date" value={value.birthDate} min={minBirth} max={maxBirth} onChange={(e) => set("birthDate", e.target.value)} required />
        </label>
      </div>
      <div className="form-row">
        <label className="field">
          <span className="field-label">Procedure</span>
          <select className="input" value={value.procedureId || ""} onChange={(e) => set("procedureId", Number(e.target.value))} required>
            <option value="" disabled>
              Choose…
            </option>
            {procs.map((o) => (
              <option key={o.id} value={o.id}>
                {label(o)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Request type</span>
          <select className="input" value={value.requestTypeId || ""} onChange={(e) => set("requestTypeId", Number(e.target.value))} required>
            <option value="" disabled>
              Choose…
            </option>
            {types.map((o) => (
              <option key={o.id} value={o.id}>
                {label(o)}
              </option>
            ))}
          </select>
        </label>
      </div>
    </>
  );
}
