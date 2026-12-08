using System.ComponentModel.DataAnnotations;
using IVF.Domain.Constants;

namespace IVF.Application.DTOs;

public record JourneyOptionDto(int Id, string Name);

public record JourneyProfileDto(string? FirstName, string? LastName, string? PartnerName, DateOnly? BirthDate, int? ProcedureId, int? RequestTypeId);

public record JourneyFileDto(int Id, PatientFileKind Kind, string OriginalName, string ContentType, long SizeBytes, DateTime UploadedAt);

public record JourneyDto(
    JourneyStep Step,
    RequestStatus Status,
    bool CanEdit,
    JourneyProfileDto Profile,
    List<JourneyFileDto> Files,
    bool ConsentFormAvailable,
    List<JourneyOptionDto> Procedures,
    List<JourneyOptionDto> RequestTypes,
    DateTime? SubmittedAt,
    int ReplyBusinessDays,
    string? MessageToPatient);

public record SaveProfileDto(
    [Required, MaxLength(60)] string FirstName,
    [Required, MaxLength(60)] string LastName,
    [Required, MaxLength(120)] string PartnerName,
    [Required] DateOnly BirthDate,
    [Required] int ProcedureId,
    [Required] int RequestTypeId);
