using System.Security.Cryptography;
using IVF.Application.Common;
using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace IVF.Application.Services.Imp;

// Patient sign-in: phone + password, then a 6-digit code on WhatsApp, from
// one device only. Messages are Arabic: patients read them.
//
// The device rule: the first successful sign-in ties the account to the
// device id the web app keeps in an HttpOnly cookie on that phone. Any other
// device is refused after the password check (so the refusal says nothing to
// someone who doesn't know the password) until staff reset the device.
public class PatientAuthService(
    IAuthRepo auth, IPatientRepo patients, IOtpRepo otps, IOtpSender sender, SessionIssuer issuer,
    IConfiguration config, IHostEnvironment env, ILogger<PatientAuthService> logger) : IPatientAuthService
{
    private int CodeMinutes => config.GetValue<int?>("Otp:CodeMinutes") ?? 5;
    private int ResendSeconds => config.GetValue<int?>("Otp:ResendSeconds") ?? 60;
    private int MaxAttempts => config.GetValue<int?>("Otp:MaxAttempts") ?? 5;
    private int MaxSendsPerChallenge => config.GetValue<int?>("Otp:MaxSendsPerChallenge") ?? 3;
    private int MaxSendsPerHour => config.GetValue<int?>("Otp:MaxSendsPerHour") ?? 6;

    private const string WrongCredentials = "رقم الهاتف أو كلمة المرور غير صحيحة.";
    private const string DeviceMismatch =
        "هذا الحساب مرتبط بجهاز آخر. يمكنك الدخول فقط من الجهاز الذي سجّلت الدخول منه أول مرة. للانتقال إلى جهاز جديد، تواصل مع فريق أطفال الأنابيب.";
    private const string CodeExpired = "انتهت صلاحية الرمز. اطلب رمزاً جديداً.";
    private const string WhatsAppDown = "تعذّر إرسال الرمز عبر واتساب الآن. حاول مرة أخرى بعد قليل.";

    public async Task<ServiceResult<OtpChallengeDto>> StartAsync(PatientLoginDto dto)
    {
        var phone = PhoneNumbers.Normalize(dto.Phone);
        if (phone == null) return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Invalid, "رقم الهاتف غير صحيح.");

        var (user, failure) = await auth.CheckPasswordAsync(phone, dto.Password);
        if (user == null)
        {
            return failure switch
            {
                LoginFailure.LockedOut => ServiceResult<OtpChallengeDto>.Fail(ResultKind.TooMany, "محاولات خاطئة كثيرة. حاول مرة أخرى بعد 15 دقيقة."),
                LoginFailure.Disabled => ServiceResult<OtpChallengeDto>.Fail(ResultKind.Forbidden, "تم إيقاف هذا الحساب. تواصل مع فريق أطفال الأنابيب.", "disabled"),
                _ => ServiceResult<OtpChallengeDto>.Fail(ResultKind.Invalid, WrongCredentials)
            };
        }

        // A staff account answers like a wrong password: this page is not a
        // way to learn which usernames exist.
        var patient = await patients.GetByUserIdAsync(user.Id);
        if (patient == null || !(await auth.GetRolesAsync(user)).Contains(AppRoles.Patient))
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Invalid, WrongCredentials);

        var deviceHash = Hashing.Sha256Hex(dto.DeviceId);
        if (patient.DeviceHash != null && !Hashing.FixedEquals(patient.DeviceHash, deviceHash))
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Forbidden, DeviceMismatch, "device_mismatch");

        var now = DateTime.UtcNow;
        if (await otps.CountSentSinceAsync(user.Id, now.AddHours(-1)) >= MaxSendsPerHour)
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.TooMany, "طلبت رموزاً كثيرة. حاول مرة أخرى بعد ساعة.", retryAfter: 3600);

        var code = NewCode();
        var challenge = new OtpChallenge
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            DeviceHash = deviceHash,
            CreatedAt = now,
            ExpiresAt = now.AddMinutes(CodeMinutes),
            LastSentAt = now,
            SendCount = 1
        };
        challenge.CodeHash = CodeHash(challenge.Id, code);

        var (sent, devCode) = await SendAsync(patient.Phone, code);
        if (!sent) return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Unavailable, WhatsAppDown);

        // A new code replaces any still open.
        await otps.ExpireOpenAsync(user.Id, now);
        await otps.AddAsync(challenge);
        await otps.SaveChangesAsync();

        return ServiceResult<OtpChallengeDto>.Ok(new OtpChallengeDto(
            challenge.Id, PhoneNumbers.Mask(patient.Phone), CodeMinutes * 60, ResendSeconds, devCode));
    }

    public async Task<ServiceResult<TokenPairDto>> VerifyAsync(VerifyOtpDto dto)
    {
        var now = DateTime.UtcNow;
        var challenge = await otps.GetAsync(dto.ChallengeId);
        if (challenge == null || challenge.ConsumedAt != null || challenge.ExpiresAt <= now)
            return ServiceResult<TokenPairDto>.Fail(ResultKind.Invalid, CodeExpired, "otp_expired");

        var deviceHash = Hashing.Sha256Hex(dto.DeviceId);
        if (!Hashing.FixedEquals(challenge.DeviceHash, deviceHash))
            return ServiceResult<TokenPairDto>.Fail(ResultKind.Forbidden, DeviceMismatch, "device_mismatch");

        if (challenge.FailedAttempts >= MaxAttempts)
            return ServiceResult<TokenPairDto>.Fail(ResultKind.TooMany, "أدخلت رمزاً خاطئاً عدة مرات. سجّل الدخول من جديد للحصول على رمز جديد.", "otp_locked");

        var digits = new string(dto.Code.Select(c => c is >= '٠' and <= '٩' ? (char)('0' + (c - '٠')) : c).ToArray());
        if (!Hashing.FixedEquals(challenge.CodeHash, CodeHash(challenge.Id, digits)))
        {
            challenge.FailedAttempts++;
            await otps.SaveChangesAsync();
            var left = MaxAttempts - challenge.FailedAttempts;
            return left > 0
                ? ServiceResult<TokenPairDto>.Fail(ResultKind.Invalid, $"الرمز غير صحيح. تبقّى لك {left} {(left == 1 ? "محاولة" : "محاولات")}.", "otp_wrong")
                : ServiceResult<TokenPairDto>.Fail(ResultKind.TooMany, "أدخلت رمزاً خاطئاً عدة مرات. سجّل الدخول من جديد للحصول على رمز جديد.", "otp_locked");
        }

        challenge.ConsumedAt = now;

        var user = await auth.FindActiveByIdAsync(challenge.UserId);
        var patient = user == null ? null : await patients.GetByUserIdAsync(user.Id);
        if (user == null || patient == null)
        {
            await otps.SaveChangesAsync();
            return ServiceResult<TokenPairDto>.Fail(ResultKind.Forbidden, "تم إيقاف هذا الحساب. تواصل مع فريق أطفال الأنابيب.", "disabled");
        }

        // Checked again here: the binding may have happened on another device
        // between this browser's password step and its code step.
        if (patient.DeviceHash == null)
        {
            patient.DeviceHash = deviceHash;
            patient.DeviceBoundAt = AppClock.Now;
            patient.DeviceLabel = UserAgents.Describe(dto.UserAgent);
            await patients.AddHistoryAsync(new PatientHistory
            {
                PatientId = patient.Id, Action = "DeviceBound", Note = patient.DeviceLabel, At = AppClock.Now, ByName = "Patient"
            });
        }
        else if (!Hashing.FixedEquals(patient.DeviceHash, deviceHash))
        {
            await otps.SaveChangesAsync();
            return ServiceResult<TokenPairDto>.Fail(ResultKind.Forbidden, DeviceMismatch, "device_mismatch");
        }

        await patients.SaveChangesAsync();
        return ServiceResult<TokenPairDto>.Ok(await issuer.IssueAsync(user, AppRoles.Patient, patient.Id));
    }

    public async Task<ServiceResult<OtpChallengeDto>> ResendAsync(ResendOtpDto dto)
    {
        var now = DateTime.UtcNow;
        var challenge = await otps.GetAsync(dto.ChallengeId);
        if (challenge == null || challenge.ConsumedAt != null || challenge.ExpiresAt <= now.AddMinutes(-30))
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Invalid, "سجّل الدخول من جديد للحصول على رمز.", "otp_expired");
        if (!Hashing.FixedEquals(challenge.DeviceHash, Hashing.Sha256Hex(dto.DeviceId)))
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Forbidden, DeviceMismatch, "device_mismatch");

        var wait = (int)Math.Ceiling((challenge.LastSentAt.AddSeconds(ResendSeconds) - now).TotalSeconds);
        if (wait > 0)
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.TooMany, $"يمكنك طلب رمز جديد بعد {wait} ثانية.", retryAfter: wait);
        if (challenge.SendCount >= MaxSendsPerChallenge)
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.TooMany, "طلبت رموزاً كثيرة. سجّل الدخول من جديد.", "otp_expired");
        if (await otps.CountSentSinceAsync(challenge.UserId, now.AddHours(-1)) >= MaxSendsPerHour)
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.TooMany, "طلبت رموزاً كثيرة. حاول مرة أخرى بعد ساعة.", retryAfter: 3600);

        var patient = await patients.GetByUserIdAsync(challenge.UserId);
        if (patient == null) return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Invalid, CodeExpired, "otp_expired");

        var code = NewCode();
        var (sent, devCode) = await SendAsync(patient.Phone, code);
        if (!sent) return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Unavailable, WhatsAppDown);

        challenge.CodeHash = CodeHash(challenge.Id, code);
        challenge.ExpiresAt = now.AddMinutes(CodeMinutes);
        challenge.LastSentAt = now;
        challenge.SendCount++;
        challenge.FailedAttempts = 0;
        await otps.SaveChangesAsync();

        return ServiceResult<OtpChallengeDto>.Ok(new OtpChallengeDto(
            challenge.Id, PhoneNumbers.Mask(patient.Phone), CodeMinutes * 60, ResendSeconds, devCode));
    }

    // Without a WhatsApp key, Development shows the code in the log and on
    // the page so the flow can be tried locally; anywhere else it's an error.
    private async Task<(bool Sent, string? DevCode)> SendAsync(string phone, string code)
    {
        if (!sender.IsEnabled)
        {
            if (!env.IsDevelopment())
            {
                logger.LogError("WhatsApp OTP sender is not configured; patients cannot sign in.");
                return (false, null);
            }
            logger.LogWarning("DEV ONLY: sign-in code for {Phone} is {Code}", phone, code);
            return (true, code);
        }

        var (sent, error) = await sender.SendCodeAsync(phone, code);
        if (!sent) logger.LogWarning("Sign-in code to {Phone} not sent: {Error}", PhoneNumbers.Mask(phone), error);
        return (sent, null);
    }

    private static string NewCode() => RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");

    private static string CodeHash(Guid challengeId, string code) => Hashing.Sha256Hex($"{challengeId:N}:{code}");
}
