using IVF.Application.Common;
using IVF.Application.DTOs;
using IVF.Domain.Constants;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;

namespace IVF.Application.Services.Interface;

public interface IUserService
{
    Task<List<StaffUserDto>> GetStaffAsync();
    Task<ServiceResult<StaffUserDto>> CreateAsync(CreateStaffUserDto dto);
    Task<ServiceResult<StaffUserDto>> UpdateAsync(string id, UpdateStaffUserDto dto, Actor actor);
    Task<ServiceResult> ResetPasswordAsync(string id, string newPassword);
}

public interface IPatientService
{
    Task<PagedDto<PatientListItemDto>> GetPagedAsync(PatientQuery query);
    Task<PatientStatsDto> GetStatsAsync();
    Task<ServiceResult<PatientDetailDto>> GetAsync(int id);
    Task<ServiceResult<PatientDetailDto>> CreateAsync(CreatePatientDto dto, Actor actor);
    Task<ServiceResult<PatientDetailDto>> SetStatusAsync(int id, SetStatusDto dto, Actor actor);
    Task<ServiceResult<PatientDetailDto>> SetStaffNoteAsync(int id, string? note, Actor actor);
    Task<ServiceResult<PatientDetailDto>> ResetDeviceAsync(int id, Actor actor);
    Task<ServiceResult<PatientDetailDto>> ResetPasswordAsync(int id, string newPassword, Actor actor);
    Task<ServiceResult<PatientDetailDto>> SetActiveAsync(int id, bool isActive, Actor actor);
    Task<ServiceResult<FileStreamResult>> OpenFileAsync(int patientId, int fileId);
}

public interface IJourneyService
{
    Task<ServiceResult<JourneyDto>> GetAsync(string userId);
    Task<ServiceResult<JourneyDto>> SaveProfileAsync(string userId, SaveProfileDto dto);
    Task<ServiceResult<JourneyDto>> UploadAsync(string userId, PatientFileKind kind, Stream content, string? fileName, long? length, CancellationToken ct);
    Task<ServiceResult<JourneyDto>> SubmitAsync(string userId);
    Task<ServiceResult<FileStreamResult>> OpenOwnFileAsync(string userId, int fileId);
}

public interface ILookupService<T> where T : LookupItem
{
    Task<List<LookupDto>> GetAllAsync(bool activeOnly);
    Task<ServiceResult<LookupDto>> CreateAsync(SaveLookupDto dto);
    Task<ServiceResult<LookupDto>> UpdateAsync(int id, SaveLookupDto dto);
    Task<ServiceResult> DeleteAsync(int id);
    Task<ServiceResult> ReorderAsync(List<int> ids);
}

public interface ISettingsService
{
    Task<GeneralSettingsDto> GetGeneralAsync();
    Task<ServiceResult<GeneralSettingsDto>> SaveGeneralAsync(SaveGeneralSettingsDto dto, Actor actor);
    Task<ServiceResult<GeneralSettingsDto>> UploadConsentFormAsync(Stream content, string? fileName, Actor actor, CancellationToken ct);
    Task<ServiceResult<FileStreamResult>> OpenConsentFormAsync();
    Task<int> GetReplyBusinessDaysAsync();
    Task<bool> HasConsentFormAsync();
}
