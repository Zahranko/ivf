using System.Security.Cryptography;
using IVF.Application.Common;
using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace IVF.Application.Services.Imp;

// Patient sign-in, passwordless: the phone number, then a 6-digit code on
// WhatsApp, from one device only. Messages are Arabic: patients read them.
//
// Privacy: whether a number belongs to an IVF patient is itself sensitive, so
// the start step answers every valid number the same way. A number that isn't
// a patient gets a decoy challenge (kept in memory, nothing sent) that behaves
// like a real one: same response, limits, errors and roughly the same timing,
// and it never verifies. Whatever tells accounts apart (disabled, tied to
// another device) is said only after the right code, so only to whoever holds
// that phone.
//
// The device rule: the first successful sign-in ties the account to the
// device id the web app keeps in an HttpOnly cookie on that phone. Any other
// device is refused after the code, until staff unlink the device.
public class PatientAuthService(
    IAuthRepo auth, IPatientRepo patients, IOtpRepo otps, IOtpSender sender, SessionIssuer issuer,
    IMemoryCache cache, IConfiguration config, IHostEnvironment env, ILogger<PatientAuthService> logger) : IPatientAuthService
{
    private int CodeMinutes => config.GetValue<int?>("Otp:CodeMinutes") ?? 5;
    private int ResendSeconds => config.GetValue<int?>("Otp:ResendSeconds") ?? 60;
    private int MaxAttempts => config.GetValue<int?>("Otp:MaxAttempts") ?? 5;
    private int MaxSendsPerChallenge => config.GetValue<int?>("Otp:MaxSendsPerChallenge") ?? 3;
    private int MaxSendsPerHour => config.GetValue<int?>("Otp:MaxSendsPerHour") ?? 6;

    private const string DeviceMismatch =
        "هذا الحساب مرتبط بجهاز آخر. يمكنك الدخول فقط من الجهاز الذي سجّلت الدخول منه أول مرة. للانتقال إلى جهاز جديد، تواصل مع فريق أطفال الأنابيب.";
    private const string CodeExpired = "انتهت صلاحية الرمز. اطلب رمزاً جديداً.";
    private const string WhatsAppDown = "تعذّر إرسال الرمز عبر واتساب الآن. حاول مرة أخرى بعد قليل.";
    private const string TooManyPerHour = "طلبت رموزاً كثيرة. حاول مرة أخرى بعد ساعة.";
    private const string TooManyResends = "طلبت رموزاً كثيرة. سجّل الدخول من جديد.";
    private const string Locked = "أدخلت رمزاً خاطئاً عدة مرات. سجّل الدخول من جديد للحصول على رمز جديد.";
    private const string StartAgain = "سجّل الدخول من جديد للحصول على رمز.";

    public async Task<ServiceResult<OtpChallengeDto>> StartAsync(PatientLoginDto dto)
    {
        var phone = PhoneNumbers.Normalize(dto.Phone);
        if (phone == null) return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Invalid, "رقم الهاتف غير صحيح.");
        var deviceHash = Hashing.Sha256Hex(dto.DeviceId);

        var patient = await patients.GetByPhoneAsync(phone);
        if (patient == null) return await DecoyStartAsync(phone, deviceHash);

        var now = DateTime.UtcNow;
        if (await otps.CountSentSinceAsync(patient.UserId, now.AddHours(-1)) >= MaxSendsPerHour)
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.TooMany, TooManyPerHour, retryAfter: 3600);

        var code = NewCode();
        var challenge = new OtpChallenge
        {
            Id = Guid.NewGuid(),
            UserId = patient.UserId,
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
        await otps.ExpireOpenAsync(patient.UserId, now);
        await otps.AddAsync(challenge);
        await otps.SaveChangesAsync();

        return ServiceResult<OtpChallengeDto>.Ok(new OtpChallengeDto(
            challenge.Id, PhoneNumbers.Mask(patient.Phone), CodeMinutes * 60, ResendSeconds, devCode));
    }

    public async Task<ServiceResult<TokenPairDto>> VerifyAsync(VerifyOtpDto dto)
    {
        var now = DateTime.UtcNow;
        var challenge = await otps.GetAsync(dto.ChallengeId);
        if (challenge == null) return VerifyDecoy(dto, now);
        if (challenge.ConsumedAt != null || challenge.ExpiresAt <= now)
            return ServiceResult<TokenPairDto>.Fail(ResultKind.Invalid, CodeExpired, "otp_expired");

        var deviceHash = Hashing.Sha256Hex(dto.DeviceId);
        if (!Hashing.FixedEquals(challenge.DeviceHash, deviceHash))
            return ServiceResult<TokenPairDto>.Fail(ResultKind.Forbidden, DeviceMismatch, "device_mismatch");

        if (challenge.FailedAttempts >= MaxAttempts)
            return ServiceResult<TokenPairDto>.Fail(ResultKind.TooMany, Locked, "otp_locked");

        if (!Hashing.FixedEquals(challenge.CodeHash, CodeHash(challenge.Id, Digits(dto.Code))))
        {
            challenge.FailedAttempts++;
            await otps.SaveChangesAsync();
            return WrongCode(challenge.FailedAttempts);
        }

        challenge.ConsumedAt = now;

        var user = await auth.FindActiveByIdAsync(challenge.UserId);
        var patient = user == null ? null : await patients.GetByUserIdAsync(user.Id);
        if (user == null || patient == null)
        {
            await otps.SaveChangesAsync();
            return ServiceResult<TokenPairDto>.Fail(ResultKind.Forbidden, "تم إيقاف هذا الحساب. تواصل مع فريق أطفال الأنابيب.", "disabled");
        }

        // Only now, with the code proven, may the answer reveal the device rule.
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
        if (challenge == null) return await ResendDecoyAsync(dto, now);
        if (challenge.ConsumedAt != null || challenge.ExpiresAt <= now.AddMinutes(-30))
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Invalid, StartAgain, "otp_expired");
        if (!Hashing.FixedEquals(challenge.DeviceHash, Hashing.Sha256Hex(dto.DeviceId)))
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Forbidden, DeviceMismatch, "device_mismatch");

        var refused = ResendRefusal(challenge.LastSentAt, challenge.SendCount, now)
            ?? (await otps.CountSentSinceAsync(challenge.UserId, now.AddHours(-1)) >= MaxSendsPerHour
                ? ServiceResult<OtpChallengeDto>.Fail(ResultKind.TooMany, TooManyPerHour, retryAfter: 3600)
                : null);
        if (refused != null) return refused;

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

    // ----- shared answers, so real and decoy challenges say the same things -----

    private ServiceResult<TokenPairDto> WrongCode(int failedAttempts)
    {
        var left = MaxAttempts - failedAttempts;
        return left > 0
            ? ServiceResult<TokenPairDto>.Fail(ResultKind.Invalid, $"الرمز غير صحيح. تبقّى لك {left} {(left == 1 ? "محاولة" : "محاولات")}.", "otp_wrong")
            : ServiceResult<TokenPairDto>.Fail(ResultKind.TooMany, Locked, "otp_locked");
    }

    private ServiceResult<OtpChallengeDto>? ResendRefusal(DateTime lastSentAt, int sendCount, DateTime now)
    {
        var wait = (int)Math.Ceiling((lastSentAt.AddSeconds(ResendSeconds) - now).TotalSeconds);
        if (wait > 0)
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.TooMany, $"يمكنك طلب رمز جديد بعد {wait} ثانية.", retryAfter: wait);
        if (sendCount >= MaxSendsPerChallenge)
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.TooMany, TooManyResends, "otp_expired");
        return null;
    }

    // ----- decoys: numbers that aren't patients -----

    private sealed class Decoy
    {
        public required string Phone { get; init; }
        public required string DeviceHash { get; init; }
        public DateTime ExpiresAt { get; set; }
        public DateTime LastSentAt { get; set; }
        public int SendCount { get; set; } = 1;
        public int FailedAttempts { get; set; }
    }

    private static string DecoyKey(Guid id) => $"otp-decoy:{id:N}";
    private static string DecoySendsKey(string phone) => $"otp-decoy-sends:{phone}";

    private async Task<ServiceResult<OtpChallengeDto>> DecoyStartAsync(string phone, string deviceHash)
    {
        var now = DateTime.UtcNow;
        if (!TryCountDecoySend(phone, now))
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.TooMany, TooManyPerHour, retryAfter: 3600);

        var id = Guid.NewGuid();
        var decoy = new Decoy { Phone = phone, DeviceHash = deviceHash, ExpiresAt = now.AddMinutes(CodeMinutes), LastSentAt = now };
        cache.Set(DecoyKey(id), decoy, TimeSpan.FromMinutes(CodeMinutes + 30));
        await SendDelayAsync();
        return ServiceResult<OtpChallengeDto>.Ok(new OtpChallengeDto(id, PhoneNumbers.Mask(phone), CodeMinutes * 60, ResendSeconds, null));
    }

    private ServiceResult<TokenPairDto> VerifyDecoy(VerifyOtpDto dto, DateTime now)
    {
        if (!cache.TryGetValue(DecoyKey(dto.ChallengeId), out Decoy? decoy) || decoy == null || decoy.ExpiresAt <= now)
            return ServiceResult<TokenPairDto>.Fail(ResultKind.Invalid, CodeExpired, "otp_expired");
        if (!Hashing.FixedEquals(decoy.DeviceHash, Hashing.Sha256Hex(dto.DeviceId)))
            return ServiceResult<TokenPairDto>.Fail(ResultKind.Forbidden, DeviceMismatch, "device_mismatch");
        if (decoy.FailedAttempts >= MaxAttempts)
            return ServiceResult<TokenPairDto>.Fail(ResultKind.TooMany, Locked, "otp_locked");
        decoy.FailedAttempts++;
        return WrongCode(decoy.FailedAttempts);
    }

    private async Task<ServiceResult<OtpChallengeDto>> ResendDecoyAsync(ResendOtpDto dto, DateTime now)
    {
        if (!cache.TryGetValue(DecoyKey(dto.ChallengeId), out Decoy? decoy) || decoy == null || decoy.ExpiresAt <= now.AddMinutes(-30))
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Invalid, StartAgain, "otp_expired");
        if (!Hashing.FixedEquals(decoy.DeviceHash, Hashing.Sha256Hex(dto.DeviceId)))
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.Forbidden, DeviceMismatch, "device_mismatch");
        var refused = ResendRefusal(decoy.LastSentAt, decoy.SendCount, now);
        if (refused != null) return refused;
        if (!TryCountDecoySend(decoy.Phone, now))
            return ServiceResult<OtpChallengeDto>.Fail(ResultKind.TooMany, TooManyPerHour, retryAfter: 3600);

        decoy.ExpiresAt = now.AddMinutes(CodeMinutes);
        decoy.LastSentAt = now;
        decoy.SendCount++;
        decoy.FailedAttempts = 0;
        await SendDelayAsync();
        return ServiceResult<OtpChallengeDto>.Ok(new OtpChallengeDto(
            dto.ChallengeId, PhoneNumbers.Mask(decoy.Phone), CodeMinutes * 60, ResendSeconds, null));
    }

    // The same hourly cap a real number has, counted per number.
    private bool TryCountDecoySend(string phone, DateTime now)
    {
        var sends = cache.GetOrCreate(DecoySendsKey(phone), e =>
        {
            e.SlidingExpiration = TimeSpan.FromHours(1);
            return new List<DateTime>();
        })!;
        lock (sends)
        {
            sends.RemoveAll(t => t <= now.AddHours(-1));
            if (sends.Count >= MaxSendsPerHour) return false;
            sends.Add(now);
            return true;
        }
    }

    // About as long as a real send to the WhatsApp platform takes.
    private static Task SendDelayAsync() => Task.Delay(RandomNumberGenerator.GetInt32(250, 900));

    // ----- sending -----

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

    private static string Digits(string code) =>
        new(code.Select(c => c is >= '٠' and <= '٩' ? (char)('0' + (c - '٠')) : c).ToArray());

    private static string NewCode() => RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");

    private static string CodeHash(Guid challengeId, string code) => Hashing.Sha256Hex($"{challengeId:N}:{code}");
}
