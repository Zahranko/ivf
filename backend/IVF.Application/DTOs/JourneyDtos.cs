using System.ComponentModel.DataAnnotations;
using IVF.Domain.Constants;

namespace IVF.Application.DTOs;

// Read-only for the patient: staff enter it when they create the account.
public record JourneyProfileDto(string? FirstName, string? LastName, string? PartnerName, DateOnly? BirthDate, string? Procedure, string? RequestType);

public record JourneyFileDto(int Id, PatientFileKind Kind, string OriginalName, string ContentType, long SizeBytes, DateTime UploadedAt);

public record JourneyDto(
    JourneyStep Step,
    RequestStatus Status,
    bool CanEdit,
    JourneyProfileDto Profile,
    List<JourneyFileDto> Files,
    bool ConsentFormAvailable,
    DateTime? SubmittedAt,
    int ReplyBusinessDays,
    string? MessageToPatient);
