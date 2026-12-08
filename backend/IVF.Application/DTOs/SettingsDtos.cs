using System.ComponentModel.DataAnnotations;

namespace IVF.Application.DTOs;

public record ConsentFormInfoDto(string OriginalName, long SizeBytes, DateTime UploadedAt);

public record GeneralSettingsDto(string? ClinicName, string? ClinicPhone, int ReplyBusinessDays, ConsentFormInfoDto? ConsentForm);

public record SaveGeneralSettingsDto(
    [MaxLength(120)] string? ClinicName,
    [MaxLength(30)] string? ClinicPhone,
    [Range(1, 30)] int ReplyBusinessDays);
