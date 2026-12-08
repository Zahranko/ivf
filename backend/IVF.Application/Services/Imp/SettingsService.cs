using System.Text.Json;
using IVF.Application.Common;
using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;

namespace IVF.Application.Services.Imp;

// The website's general settings (admin). Today: clinic name and phone, the
// "we reply within N business days" promise, and the blank consent PDF.
public class SettingsService(ISettingRepo settings, IFileStore files) : ISettingsService
{
    private const int DefaultReplyDays = 3;

    public async Task<GeneralSettingsDto> GetGeneralAsync()
    {
        var all = await settings.GetAllAsync();
        var consent = ParseFile(all.GetValueOrDefault(AppSettingKeys.ConsentForm));
        return new GeneralSettingsDto(
            all.GetValueOrDefault(AppSettingKeys.ClinicName),
            all.GetValueOrDefault(AppSettingKeys.ClinicPhone),
            ReplyDays(all.GetValueOrDefault(AppSettingKeys.ReplyBusinessDays)),
            consent == null ? null : new ConsentFormInfoDto(consent.OriginalName, consent.SizeBytes, consent.UploadedAt));
    }

    public async Task<ServiceResult<GeneralSettingsDto>> SaveGeneralAsync(SaveGeneralSettingsDto dto, Actor actor)
    {
        string? phone = null;
        if (!string.IsNullOrWhiteSpace(dto.ClinicPhone))
        {
            phone = PhoneNumbers.Normalize(dto.ClinicPhone);
            if (phone == null) return ServiceResult<GeneralSettingsDto>.Fail(ResultKind.Invalid, "Enter a valid clinic phone number.");
        }
        await settings.SetAsync(AppSettingKeys.ClinicName, string.IsNullOrWhiteSpace(dto.ClinicName) ? null : dto.ClinicName.Trim(), actor.UserId);
        await settings.SetAsync(AppSettingKeys.ClinicPhone, phone, actor.UserId);
        await settings.SetAsync(AppSettingKeys.ReplyBusinessDays, dto.ReplyBusinessDays.ToString(), actor.UserId);
        await settings.SaveChangesAsync();
        return ServiceResult<GeneralSettingsDto>.Ok(await GetGeneralAsync(), "Settings saved.");
    }

    public async Task<ServiceResult<GeneralSettingsDto>> UploadConsentFormAsync(Stream content, string? fileName, Actor actor, CancellationToken ct)
    {
        var (head, n) = await UploadStream.ReadHeadAsync(content, 16, ct);
        var sniffed = FileRules.Sniff(head.AsSpan(0, n));
        if (sniffed?.ContentType != "application/pdf") return ServiceResult<GeneralSettingsDto>.Fail(ResultKind.Invalid, "The consent form must be a PDF.");

        var upload = new UploadStream(head, n, content, FileRules.MaxDocumentBytes);
        string stored;
        try { stored = await files.SaveAsync(upload, ct); }
        catch (FileTooLargeException) { return ServiceResult<GeneralSettingsDto>.Fail(ResultKind.Invalid, "The PDF is larger than 20 MB."); }

        var old = ParseFile(await settings.GetAsync(AppSettingKeys.ConsentForm));
        var name = Path.GetFileNameWithoutExtension(fileName ?? "");
        name = new string(name.Where(c => !Path.GetInvalidFileNameChars().Contains(c) && !char.IsControl(c)).Take(80).ToArray()).Trim();
        var record = new StoredFileRef(stored, (name.Length == 0 ? "consent-form" : name) + ".pdf", "application/pdf", upload.BytesRead, AppClock.Now);
        await settings.SetAsync(AppSettingKeys.ConsentForm, JsonSerializer.Serialize(record), actor.UserId);
        await settings.SaveChangesAsync();
        if (old != null) files.Delete(old.StoredName);
        return ServiceResult<GeneralSettingsDto>.Ok(await GetGeneralAsync(), "Consent form uploaded.");
    }

    public async Task<ServiceResult<FileStreamResult>> OpenConsentFormAsync()
    {
        var f = ParseFile(await settings.GetAsync(AppSettingKeys.ConsentForm));
        var stream = f == null ? null : files.OpenRead(f.StoredName);
        return f == null || stream == null
            ? ServiceResult<FileStreamResult>.Fail(ResultKind.NotFound, "لم يتم رفع نموذج الموافقة بعد.")
            : ServiceResult<FileStreamResult>.Ok(new FileStreamResult(stream, f.ContentType, f.OriginalName));
    }

    public async Task<int> GetReplyBusinessDaysAsync() => ReplyDays(await settings.GetAsync(AppSettingKeys.ReplyBusinessDays));

    public async Task<bool> HasConsentFormAsync() => ParseFile(await settings.GetAsync(AppSettingKeys.ConsentForm)) != null;

    private static int ReplyDays(string? v) => int.TryParse(v, out var d) && d is >= 1 and <= 30 ? d : DefaultReplyDays;

    private static StoredFileRef? ParseFile(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;
        try { return JsonSerializer.Deserialize<StoredFileRef>(json); } catch { return null; }
    }
}
