namespace IVF.Domain.Constants;

// Where a patient's request stands. The patient moves it from Draft to
// Submitted by finishing the journey; staff move it from there. Staff tell
// the patient the outcome on WhatsApp themselves (the platform's inbox), so
// Approved/Rejected are records of a decision, not triggers.
public enum RequestStatus
{
    Draft = 0,
    Submitted = 1,
    UnderReview = 2,
    Approved = 3,
    Rejected = 4,
    NeedsChanges = 5
}

// The patient's position in the journey; Done once submitted.
public enum JourneyStep
{
    Profile = 1,
    Video = 2,
    Documents = 3,
    Consent = 4,
    Done = 5
}

public enum PatientFileKind
{
    IdentityVideo = 1,
    IdCard = 2,
    // صورة إثبات الإقامة أو عقد الزواج / وثيقة السفر
    ResidenceOrMarriage = 3,
    SignedConsent = 4
}
