using System.ComponentModel.DataAnnotations;
using IVF.Domain.Constants;

namespace IVF.Application.DTOs;

// Staff fill in the patient's details when they create the account; the
// patient's journey starts at the video.
public record CreatePatientDto(
    [Required, MaxLength(30)] string Phone,
    [Required, MaxLength(60)] string FirstName,
    [Required, MaxLength(60)] string LastName,
    [Required, MaxLength(120)] string PartnerName,
    [Required] DateOnly BirthDate,
    [Required] int ProcedureId,
    [Required] int RequestTypeId,
    [MaxLength(2000)] string? StaffNote);

public record PatientProfileDto(
    [Required, MaxLength(60)] string FirstName,
    [Required, MaxLength(60)] string LastName,
    [Required, MaxLength(120)] string PartnerName,
    [Required] DateOnly BirthDate,
    [Required] int ProcedureId,
    [Required] int RequestTypeId);

public record PatientListItemDto(
    int Id, string Phone, string? FirstName, string? LastName, string? PartnerName, DateOnly? BirthDate,
    string? Procedure, string? RequestType, RequestStatus Status, JourneyStep Step,
    DateTime CreatedAt, DateTime? SubmittedAt, bool IsActive, bool DeviceBound);

public record PagedDto<T>(List<T> Items, int Total, int Page, int PageSize);

public record StatusCountDto(RequestStatus Status, int Count);

public record PatientStatsDto(int Total, List<StatusCountDto> ByStatus, int AwaitingReview, int CreatedThisWeek, int SubmittedThisWeek, int InProgress);

public record PatientFileDto(int Id, PatientFileKind Kind, string OriginalName, string ContentType, long SizeBytes, DateTime UploadedAt);

public record PatientHistoryDto(string Action, string? Note, string? ByName, DateTime At);

public record PatientDetailDto(
    int Id, string Phone, string? FirstName, string? LastName, string? PartnerName, DateOnly? BirthDate, int? Age,
    int? ProcedureId, string? Procedure, int? RequestTypeId, string? RequestType,
    RequestStatus Status, JourneyStep Step, DateTime CreatedAt, DateTime? SubmittedAt, DateTime? ReviewedAt,
    string? StaffNote, string? MessageToPatient, bool IsActive,
    bool DeviceBound, DateTime? DeviceBoundAt, string? DeviceLabel,
    List<PatientFileDto> Files, List<PatientHistoryDto> History);

public record SetStatusDto(
    [Required] RequestStatus Status,
    [MaxLength(2000)] string? Note,
    // Shown to the patient; required when sending a request back.
    [MaxLength(1000)] string? MessageToPatient);

public record StaffNoteDto([MaxLength(2000)] string? StaffNote);

public record SetActiveDto(bool IsActive);

public record FileStreamResult(Stream Content, string ContentType, string FileName);
