using IVF.Application.Common;
using IVF.Application.DTOs;

namespace IVF.Application.Services.Interface;

public interface ITokenService
{
    string GenerateToken(string userId, string userName, string fullName, string role, int? patientId);
}

public interface IAuthService
{
    Task<ServiceResult<TokenPairDto>> StaffLoginAsync(StaffLoginDto dto);
    Task<ServiceResult<TokenPairDto>> RefreshAsync(string? refreshToken);
    Task LogoutAsync(string? refreshToken);
    Task<ServiceResult<MeDto>> MeAsync(string userId);
    Task<ServiceResult> ChangePasswordAsync(string userId, ChangePasswordDto dto);
}

public interface IPatientAuthService
{
    Task<ServiceResult<OtpChallengeDto>> StartAsync(PatientLoginDto dto);
    Task<ServiceResult<TokenPairDto>> VerifyAsync(VerifyOtpDto dto);
    Task<ServiceResult<OtpChallengeDto>> ResendAsync(ResendOtpDto dto);
}

// Sends the sign-in code on WhatsApp (implemented in Api over the hospital's
// WhatsApp platform, like AlAmalBusiness's IWhatsAppSender).
public interface IOtpSender
{
    bool IsEnabled { get; }
    Task<(bool Sent, string? Error)> SendCodeAsync(string phone, string code, CancellationToken ct = default);
}
