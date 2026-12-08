using IVF.Application.Common;
using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;

namespace IVF.Application.Services.Imp;

// The staff side of patient requests. Who may do what is decided here, not
// only on the controller: Admin/Manager create and manage accounts; every
// staff role reads and reviews.
public class PatientService(IPatientRepo patients, IUserRepo users, IRefreshTokenRepo refreshTokens, IFileStore files) : IPatientService
{
    private static readonly RequestStatus[] StaffStatuses =
        [RequestStatus.UnderReview, RequestStatus.Approved, RequestStatus.Rejected, RequestStatus.NeedsChanges];

    public async Task<PagedDto<PatientListItemDto>> GetPagedAsync(PatientQuery query)
    {
        var q = query with { Page = Math.Max(1, query.Page), PageSize = Math.Clamp(query.PageSize, 5, 100) };
        var (items, total) = await patients.GetPagedAsync(q);
        return new PagedDto<PatientListItemDto>(items.Select(p => new PatientListItemDto(
            p.Id, p.Phone, p.FirstName, p.LastName, p.PartnerName, p.BirthDate,
            p.Procedure?.NameAr, p.RequestType?.NameAr, p.Status, p.Step,
            p.CreatedAt, p.SubmittedAt, p.User.IsActive, p.DeviceHash != null)).ToList(), total, q.Page, q.PageSize);
    }

    public async Task<PatientStatsDto> GetStatsAsync()
    {
        var counts = await patients.CountByStatusAsync();
        int Count(RequestStatus s) => counts.FirstOrDefault(c => c.Status == s)?.Count ?? 0;
        // The week starts on Saturday in Jordan's working calendar.
        var today = AppClock.Today;
        var weekStart = today.AddDays(-(((int)today.DayOfWeek + 1) % 7));
        var byStatus = Enum.GetValues<RequestStatus>().Select(s => new StatusCountDto(s, Count(s))).ToList();
        return new PatientStatsDto(
            counts.Sum(c => c.Count), byStatus,
            Count(RequestStatus.Submitted) + Count(RequestStatus.UnderReview),
            await patients.CountCreatedSinceAsync(weekStart),
            await patients.CountSubmittedSinceAsync(weekStart),
            Count(RequestStatus.Draft) + Count(RequestStatus.NeedsChanges));
    }

    public async Task<ServiceResult<PatientDetailDto>> GetAsync(int id)
    {
        var p = await patients.GetDetailAsync(id);
        return p == null ? NotFound() : ServiceResult<PatientDetailDto>.Ok(ToDetail(p));
    }

    public async Task<ServiceResult<PatientDetailDto>> CreateAsync(CreatePatientDto dto, Actor actor)
    {
        if (!actor.CanManagePatients) return Forbidden();
        var phone = PhoneNumbers.Normalize(dto.Phone);
        if (phone == null) return ServiceResult<PatientDetailDto>.Fail(ResultKind.Invalid, "Enter a valid mobile number (07XXXXXXXX or with the country code).");
        if (!PasswordRules.IsAcceptable(dto.Password)) return ServiceResult<PatientDetailDto>.Fail(ResultKind.Invalid, "Use at least 8 characters with letters and numbers.");
        if (await patients.PhoneExistsAsync(phone) || await users.UserNameExistsAsync(phone))
            return ServiceResult<PatientDetailDto>.Fail(ResultKind.Conflict, "A patient with this number already exists.");

        var now = AppClock.Now;
        var user = new User { UserName = phone, PhoneNumber = phone, FullName = phone, IsActive = true, CreatedAt = now, LockoutEnabled = true };
        var error = await users.CreateAsync(user, dto.Password, AppRoles.Patient);
        if (error != null) return ServiceResult<PatientDetailDto>.Fail(ResultKind.Invalid, error);

        var patient = new Patient
        {
            UserId = user.Id, Phone = phone, CreatedAt = now, CreatedById = actor.UserId,
            StaffNote = string.IsNullOrWhiteSpace(dto.StaffNote) ? null : dto.StaffNote.Trim()
        };
        await patients.AddAsync(patient);
        await patients.AddHistoryAsync(History(patient, "Created", null, actor));
        await patients.SaveChangesAsync();
        return await Reload(patient.Id, "Patient created. Share the number and password with them.");
    }

    public async Task<ServiceResult<PatientDetailDto>> SetStatusAsync(int id, SetStatusDto dto, Actor actor)
    {
        if (!StaffStatuses.Contains(dto.Status)) return ServiceResult<PatientDetailDto>.Fail(ResultKind.Invalid, "That status can't be set by staff.");
        var p = await patients.GetByIdAsync(id);
        if (p == null) return NotFound();
        if (p.Status == RequestStatus.Draft)
            return ServiceResult<PatientDetailDto>.Fail(ResultKind.Invalid, "The patient hasn't submitted their request yet.");
        var message = dto.MessageToPatient?.Trim();
        if (dto.Status == RequestStatus.NeedsChanges && string.IsNullOrEmpty(message))
            return ServiceResult<PatientDetailDto>.Fail(ResultKind.Invalid, "Tell the patient what to change. They will see this message.");
        if (p.Status == dto.Status && dto.Status != RequestStatus.NeedsChanges)
            return ServiceResult<PatientDetailDto>.Fail(ResultKind.Invalid, "The request already has that status.");

        p.Status = dto.Status;
        p.ReviewedAt = AppClock.Now;
        p.ReviewedById = actor.UserId;
        if (dto.Status == RequestStatus.NeedsChanges)
        {
            // Reopens the journey at its last step; the patient can go back.
            p.MessageToPatient = message;
            p.Step = JourneyStep.Consent;
        }
        else
        {
            p.MessageToPatient = null;
            p.Step = JourneyStep.Done;
        }

        var note = string.Join(" — ", new[] { dto.Note?.Trim(), dto.Status == RequestStatus.NeedsChanges ? $"To patient: {message}" : null }
            .Where(s => !string.IsNullOrEmpty(s)));
        await patients.AddHistoryAsync(History(p, $"Status:{dto.Status}", note.Length == 0 ? null : note, actor));
        await patients.SaveChangesAsync();
        return await Reload(id, "Status updated.");
    }

    public async Task<ServiceResult<PatientDetailDto>> SetStaffNoteAsync(int id, string? note, Actor actor)
    {
        var p = await patients.GetByIdAsync(id);
        if (p == null) return NotFound();
        p.StaffNote = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        await patients.AddHistoryAsync(History(p, "NoteUpdated", null, actor));
        await patients.SaveChangesAsync();
        return await Reload(id, "Note saved.");
    }

    public async Task<ServiceResult<PatientDetailDto>> ResetDeviceAsync(int id, Actor actor)
    {
        if (!actor.CanManagePatients) return Forbidden();
        var p = await patients.GetByIdAsync(id);
        if (p == null) return NotFound();
        if (p.DeviceHash == null) return ServiceResult<PatientDetailDto>.Fail(ResultKind.Invalid, "No device is linked yet.");
        var old = p.DeviceLabel;
        p.DeviceHash = null;
        p.DeviceBoundAt = null;
        p.DeviceLabel = null;
        await patients.AddHistoryAsync(History(p, "DeviceReset", old, actor));
        await patients.SaveChangesAsync();
        // The old phone's session ends too.
        await refreshTokens.RevokeAllForUserAsync(p.UserId);
        return await Reload(id, "Device unlinked. The patient's next sign-in links their new device.");
    }

    public async Task<ServiceResult<PatientDetailDto>> ResetPasswordAsync(int id, string newPassword, Actor actor)
    {
        if (!actor.CanManagePatients) return Forbidden();
        if (!PasswordRules.IsAcceptable(newPassword)) return ServiceResult<PatientDetailDto>.Fail(ResultKind.Invalid, "Use at least 8 characters with letters and numbers.");
        var p = await patients.GetByIdAsync(id);
        if (p == null) return NotFound();
        var error = await users.ResetPasswordAsync(p.User, newPassword);
        if (error != null) return ServiceResult<PatientDetailDto>.Fail(ResultKind.Invalid, error);
        await patients.AddHistoryAsync(History(p, "PasswordReset", null, actor));
        await patients.SaveChangesAsync();
        await refreshTokens.RevokeAllForUserAsync(p.UserId);
        return await Reload(id, "Password reset.");
    }

    public async Task<ServiceResult<PatientDetailDto>> SetActiveAsync(int id, bool isActive, Actor actor)
    {
        if (!actor.CanManagePatients) return Forbidden();
        var p = await patients.GetByIdAsync(id);
        if (p == null) return NotFound();
        if (p.User.IsActive == isActive) return await Reload(id, null);
        p.User.IsActive = isActive;
        var error = await users.UpdateAsync(p.User);
        if (error != null) return ServiceResult<PatientDetailDto>.Fail(ResultKind.Invalid, error);
        await patients.AddHistoryAsync(History(p, isActive ? "Enabled" : "Disabled", null, actor));
        await patients.SaveChangesAsync();
        if (!isActive) await refreshTokens.RevokeAllForUserAsync(p.UserId);
        return await Reload(id, isActive ? "Account enabled." : "Account disabled.");
    }

    public async Task<ServiceResult<FileStreamResult>> OpenFileAsync(int patientId, int fileId)
    {
        var f = await patients.GetFileAsync(patientId, fileId);
        var stream = f == null ? null : files.OpenRead(f.StoredName);
        return f == null || stream == null
            ? ServiceResult<FileStreamResult>.Fail(ResultKind.NotFound, "File not found.")
            : ServiceResult<FileStreamResult>.Ok(new FileStreamResult(stream, f.ContentType, f.OriginalName));
    }

    private async Task<ServiceResult<PatientDetailDto>> Reload(int id, string? message)
    {
        var p = await patients.GetDetailAsync(id);
        return p == null ? NotFound() : ServiceResult<PatientDetailDto>.Ok(ToDetail(p), message);
    }

    internal static PatientDetailDto ToDetail(Patient p) => new(
        p.Id, p.Phone, p.FirstName, p.LastName, p.PartnerName, p.BirthDate, Age(p.BirthDate),
        p.ProcedureId, p.Procedure?.NameAr, p.RequestTypeId, p.RequestType?.NameAr,
        p.Status, p.Step, p.CreatedAt, p.SubmittedAt, p.ReviewedAt,
        p.StaffNote, p.MessageToPatient, p.User.IsActive, p.User.LockoutEnd > DateTimeOffset.UtcNow,
        p.DeviceHash != null, p.DeviceBoundAt, p.DeviceLabel,
        p.Files.Where(f => f.ReplacedAt == null).OrderBy(f => f.Kind)
            .Select(f => new PatientFileDto(f.Id, f.Kind, f.OriginalName, f.ContentType, f.SizeBytes, f.UploadedAt)).ToList(),
        p.History.OrderByDescending(h => h.At).Select(h => new PatientHistoryDto(h.Action, h.Note, h.ByName, h.At)).ToList());

    private static int? Age(DateOnly? birth)
    {
        if (birth is not { } b) return null;
        var today = DateOnly.FromDateTime(AppClock.Today);
        var age = today.Year - b.Year;
        if (b > today.AddYears(-age)) age--;
        return age;
    }

    private static PatientHistory History(Patient p, string action, string? note, Actor actor) =>
        new() { Patient = p, Action = action, Note = note, ById = actor.UserId, ByName = actor.Name, At = AppClock.Now };

    private static ServiceResult<PatientDetailDto> NotFound() => ServiceResult<PatientDetailDto>.Fail(ResultKind.NotFound, "Patient not found.");
    private static ServiceResult<PatientDetailDto> Forbidden() => ServiceResult<PatientDetailDto>.Fail(ResultKind.Forbidden, "Only an admin or manager can do that.");
}
