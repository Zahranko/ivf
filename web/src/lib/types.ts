// Mirrors the API's DTOs (camelCase JSON, enums as names).

export type RequestStatus = "Draft" | "Submitted" | "UnderReview" | "Approved" | "Rejected" | "NeedsChanges";
export type JourneyStep = "Profile" | "Video" | "Documents" | "Consent" | "Done";
export type FileKind = "IdentityVideo" | "IdCard" | "ResidenceOrMarriage" | "SignedConsent";
export type StaffRole = "Admin" | "Manager" | "Employee";

export type Option = { id: number; name: string };

export type JourneyFile = { id: number; kind: FileKind; originalName: string; contentType: string; sizeBytes: number; uploadedAt: string };

export type Journey = {
  step: JourneyStep;
  status: RequestStatus;
  canEdit: boolean;
  profile: {
    firstName: string | null;
    lastName: string | null;
    partnerName: string | null;
    birthDate: string | null;
    procedureId: number | null;
    requestTypeId: number | null;
  };
  files: JourneyFile[];
  consentFormAvailable: boolean;
  procedures: Option[];
  requestTypes: Option[];
  submittedAt: string | null;
  replyBusinessDays: number;
  messageToPatient: string | null;
};

export type OtpChallenge = { challengeId: string; maskedPhone: string; expiresInSeconds: number; resendInSeconds: number; devCode: string | null };

export type PatientListItem = {
  id: number;
  phone: string;
  firstName: string | null;
  lastName: string | null;
  partnerName: string | null;
  birthDate: string | null;
  procedure: string | null;
  requestType: string | null;
  status: RequestStatus;
  step: JourneyStep;
  createdAt: string;
  submittedAt: string | null;
  isActive: boolean;
  deviceBound: boolean;
};

export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

export type PatientStats = {
  total: number;
  byStatus: { status: RequestStatus; count: number }[];
  awaitingReview: number;
  createdThisWeek: number;
  submittedThisWeek: number;
  inProgress: number;
};

export type PatientFile = { id: number; kind: FileKind; originalName: string; contentType: string; sizeBytes: number; uploadedAt: string };

export type PatientDetail = {
  id: number;
  phone: string;
  firstName: string | null;
  lastName: string | null;
  partnerName: string | null;
  birthDate: string | null;
  age: number | null;
  procedureId: number | null;
  procedure: string | null;
  requestTypeId: number | null;
  requestType: string | null;
  status: RequestStatus;
  step: JourneyStep;
  createdAt: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  staffNote: string | null;
  messageToPatient: string | null;
  isActive: boolean;
  isLockedOut: boolean;
  deviceBound: boolean;
  deviceBoundAt: string | null;
  deviceLabel: string | null;
  files: PatientFile[];
  history: { action: string; note: string | null; byName: string | null; at: string }[];
};

export type StaffUser = { id: string; userName: string; fullName: string; role: StaffRole; isActive: boolean; isLockedOut: boolean; createdAt: string };

export type Lookup = { id: number; nameAr: string; nameEn: string | null; isActive: boolean; sortOrder: number };

export type GeneralSettings = {
  clinicName: string | null;
  clinicPhone: string | null;
  replyBusinessDays: number;
  consentForm: { originalName: string; sizeBytes: number; uploadedAt: string } | null;
};
