using IVF.Application.Common;
using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;

namespace IVF.Application.Services.Imp;

// The patient's own request, always found from their token (no id travels in
// a route). Arabic messages: the patient reads them.
public class JourneyService(
    IPatientRepo patients, IFileStore files, ISettingsService settings) : IJourneyService
{
    private static readonly PatientFileKind[] Required =
        [PatientFileKind.IdentityVideo, PatientFileKind.IdCard, PatientFileKind.ResidenceOrMarriage, PatientFileKind.SignedConsent];

    public async Task<ServiceResult<JourneyDto>> GetAsync(string userId)
    {
        var p = await patients.GetByUserIdAsync(userId, withFiles: true);
        return p == null ? Missing() : ServiceResult<JourneyDto>.Ok(await ToDto(p));
    }

    public async Task<ServiceResult<JourneyDto>> UploadAsync(string userId, PatientFileKind kind, Stream content, string? fileName, long? length, CancellationToken ct)
    {
        var p = await patients.GetByUserIdAsync(userId, withFiles: true);
        if (p == null) return Missing();
        if (!CanEdit(p)) return Locked();
        if (!Enum.IsDefined(kind)) return Invalid("نوع الملف غير معروف.");
        if (p.Step < StepFor(kind)) return Invalid("أكمل الخطوات السابقة أولاً.");

        var max = FileRules.MaxBytes(kind);
        if (length is > 0 && length > max) return TooLarge(max);

        var (head, headLength) = await UploadStream.ReadHeadAsync(content, 16, ct);
        if (headLength == 0) return Invalid("الملف فارغ.");
        var sniffed = FileRules.Sniff(head.AsSpan(0, headLength));
        if (sniffed == null || !FileRules.Allowed(kind, sniffed))
            return Invalid(kind == PatientFileKind.IdentityVideo ? "الملف ليس فيديو. صوّر الفيديو مرة أخرى." : "صيغة الملف غير مدعومة. أرسل صورة أو ملف PDF.");

        var upload = new UploadStream(head, headLength, content, max);
        string stored;
        try
        {
            stored = await files.SaveAsync(upload, ct);
        }
        catch (FileTooLargeException)
        {
            return TooLarge(max);
        }

        // The previous file of this kind is replaced: its row stays for the
        // record, its bytes go (nothing was submitted with them yet).
        var now = AppClock.Now;
        foreach (var old in p.Files.Where(f => f.Kind == kind && f.ReplacedAt == null).ToList())
        {
            old.ReplacedAt = now;
            files.Delete(old.StoredName);
        }

        var file = new PatientFile
        {
            PatientId = p.Id, Kind = kind, StoredName = stored, ContentType = sniffed.ContentType,
            OriginalName = SafeName(fileName, kind, sniffed.Extension), SizeBytes = upload.BytesRead, UploadedAt = now
        };
        await patients.AddFileAsync(file);
        p.Files.Add(file);

        var has = p.Files.Where(f => f.ReplacedAt == null).Select(f => f.Kind).ToHashSet();
        if (p.Step == JourneyStep.Video && has.Contains(PatientFileKind.IdentityVideo)) p.Step = JourneyStep.Documents;
        if (p.Step == JourneyStep.Documents && has.Contains(PatientFileKind.IdCard) && has.Contains(PatientFileKind.ResidenceOrMarriage))
            p.Step = JourneyStep.Consent;

        try
        {
            await patients.SaveChangesAsync();
        }
        catch
        {
            files.Delete(stored);
            throw;
        }
        return ServiceResult<JourneyDto>.Ok(await ToDto(p));
    }

    public async Task<ServiceResult<JourneyDto>> SubmitAsync(string userId)
    {
        var p = await patients.GetByUserIdAsync(userId, withFiles: true);
        if (p == null) return Missing();
        if (!CanEdit(p)) return Locked();
        if (p.FirstName == null || p.BirthDate == null || p.ProcedureId == null || p.RequestTypeId == null)
            return Invalid("بياناتكم غير مكتملة بعد. تواصلوا مع فريق أطفال الأنابيب.");
        var has = p.Files.Where(f => f.ReplacedAt == null).Select(f => f.Kind).ToHashSet();
        var missing = Required.FirstOrDefault(k => !has.Contains(k));
        if (missing != 0) return Invalid(missing switch
        {
            PatientFileKind.IdentityVideo => "صوّر فيديو إثبات الهوية أولاً.",
            PatientFileKind.IdCard => "أرفق صورة الهوية.",
            PatientFileKind.ResidenceOrMarriage => "أرفق صورة إثبات الإقامة أو عقد الزواج.",
            _ => "أرفق نموذج الموافقة بعد التوقيع."
        });

        var resubmitted = p.Status == RequestStatus.NeedsChanges;
        p.Status = RequestStatus.Submitted;
        p.Step = JourneyStep.Done;
        p.SubmittedAt = AppClock.Now;
        p.MessageToPatient = null;
        await patients.AddHistoryAsync(new PatientHistory
        {
            PatientId = p.Id, Action = resubmitted ? "Resubmitted" : "Submitted", ByName = p.DisplayName ?? "Patient", ById = userId, At = AppClock.Now
        });
        await patients.SaveChangesAsync();
        return ServiceResult<JourneyDto>.Ok(await ToDto(p));
    }

    public async Task<ServiceResult<FileStreamResult>> OpenOwnFileAsync(string userId, int fileId)
    {
        var p = await patients.GetByUserIdAsync(userId);
        var f = p == null ? null : await patients.GetFileAsync(p.Id, fileId);
        var stream = f == null || f.ReplacedAt != null ? null : files.OpenRead(f.StoredName);
        return f == null || stream == null
            ? ServiceResult<FileStreamResult>.Fail(ResultKind.NotFound, "الملف غير موجود.")
            : ServiceResult<FileStreamResult>.Ok(new FileStreamResult(stream, f.ContentType, f.OriginalName));
    }

    private async Task<JourneyDto> ToDto(Patient p)
    {
        return new JourneyDto(
            p.Step, p.Status, CanEdit(p),
            new JourneyProfileDto(p.FirstName, p.LastName, p.PartnerName, p.BirthDate, p.Procedure?.NameAr, p.RequestType?.NameAr),
            p.Files.Where(f => f.ReplacedAt == null).OrderBy(f => f.Kind)
                .Select(f => new JourneyFileDto(f.Id, f.Kind, f.OriginalName, f.ContentType, f.SizeBytes, f.UploadedAt)).ToList(),
            await settings.HasConsentFormAsync(),
            p.SubmittedAt,
            await settings.GetReplyBusinessDaysAsync(),
            p.Status == RequestStatus.NeedsChanges ? p.MessageToPatient : null);
    }

    private static bool CanEdit(Patient p) => p.Status is RequestStatus.Draft or RequestStatus.NeedsChanges;

    private static JourneyStep StepFor(PatientFileKind kind) => kind switch
    {
        PatientFileKind.IdentityVideo => JourneyStep.Video,
        PatientFileKind.SignedConsent => JourneyStep.Consent,
        _ => JourneyStep.Documents
    };

    private static string SafeName(string? name, PatientFileKind kind, string ext)
    {
        var baseName = Path.GetFileNameWithoutExtension(name ?? "");
        baseName = new string(baseName.Where(c => !Path.GetInvalidFileNameChars().Contains(c) && !char.IsControl(c)).Take(80).ToArray()).Trim();
        if (baseName.Length == 0) baseName = kind.ToString();
        return baseName + ext;
    }


    private static ServiceResult<JourneyDto> Invalid(string m) => ServiceResult<JourneyDto>.Fail(ResultKind.Invalid, m);
    private static ServiceResult<JourneyDto> Missing() => ServiceResult<JourneyDto>.Fail(ResultKind.NotFound, "لم يتم العثور على ملفك.");
    private static ServiceResult<JourneyDto> Locked() => ServiceResult<JourneyDto>.Fail(ResultKind.Conflict, "تم إرسال طلبك ولا يمكن تعديله الآن.", "locked");
    private static ServiceResult<JourneyDto> TooLarge(long max) =>
        ServiceResult<JourneyDto>.Fail(ResultKind.Invalid, $"حجم الملف أكبر من المسموح ({max / (1024 * 1024)} ميغابايت).", "too_large");
}
