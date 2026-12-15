using IVF.Domain.Constants;

namespace IVF.Domain.Models;

// The patient's request file. One per patient account (1:1 with User), so the
// account id is also how the patient's own token finds it.
public class Patient
{
    public int Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public User User { get; set; } = null!;

    // International digits only, e.g. 962791234567. Also the login name.
    public string Phone { get; set; } = string.Empty;

    // The patient's details, entered by staff when they create the account.
    public string? FirstName { get; set; }
    public string? LastName { get; set; }
    public string? PartnerName { get; set; }
    public DateOnly? BirthDate { get; set; }
    public int? ProcedureId { get; set; }
    public Procedure? Procedure { get; set; }
    public int? RequestTypeId { get; set; }
    public RequestType? RequestType { get; set; }

    public JourneyStep Step { get; set; } = JourneyStep.Profile;
    public RequestStatus Status { get; set; } = RequestStatus.Draft;
    public DateTime? SubmittedAt { get; set; }

    // Staff side.
    // StaffNote is internal; MessageToPatient is shown to the patient when
    // the request is sent back as NeedsChanges.
    public string? StaffNote { get; set; }
    public string? MessageToPatient { get; set; }
    public string CreatedById { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public string? ReviewedById { get; set; }
    public DateTime? ReviewedAt { get; set; }

    // The one device this account may sign in from: SHA-256 of the random id
    // the web app keeps in an HttpOnly cookie. Null until the first sign-in;
    // staff clear it to let the patient move to a new phone.
    public string? DeviceHash { get; set; }
    public DateTime? DeviceBoundAt { get; set; }
    public string? DeviceLabel { get; set; }

    public List<PatientFile> Files { get; set; } = [];
    public List<PatientHistory> History { get; set; } = [];

    public string? DisplayName =>
        string.IsNullOrWhiteSpace(FirstName) && string.IsNullOrWhiteSpace(LastName)
            ? null
            : $"{FirstName} {LastName}".Trim();
}
