using System.ComponentModel.DataAnnotations;

namespace IVF.Application.DTOs;

public record StaffLoginDto([Required, MaxLength(100)] string UserName, [Required, MaxLength(128)] string Password);

public record RefreshDto(string? RefreshToken);

public record TokenPairDto(string Token, string RefreshToken, int ExpiresInSeconds, int RefreshExpiresInSeconds);

// The device id is minted by the web app (32 random bytes in an HttpOnly
// cookie) and passed through; the API only ever stores its hash.
public record PatientLoginDto(
    [Required, MaxLength(30)] string Phone,
    [Required, MaxLength(128)] string Password,
    [Required, MinLength(32), MaxLength(128)] string DeviceId,
    [MaxLength(400)] string? UserAgent);

public record OtpChallengeDto(Guid ChallengeId, string MaskedPhone, int ExpiresInSeconds, int ResendInSeconds, string? DevCode);

public record VerifyOtpDto(
    [MaxLength(400)] string? UserAgent,
    [Required] Guid ChallengeId,
    [Required, StringLength(6, MinimumLength = 6)] string Code,
    [Required, MinLength(32), MaxLength(128)] string DeviceId);

public record ResendOtpDto([Required] Guid ChallengeId, [Required, MinLength(32), MaxLength(128)] string DeviceId);

public record ChangePasswordDto([Required] string CurrentPassword, [Required, MinLength(8), MaxLength(128)] string NewPassword);

public record MeDto(string Id, string UserName, string FullName, string Role);
