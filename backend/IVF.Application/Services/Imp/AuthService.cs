using IVF.Application.Common;
using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using IVF.Domain.IRepositories;

namespace IVF.Application.Services.Imp;

public class AuthService(
    IAuthRepo auth, IUserRepo users, IPatientRepo patients, IRefreshTokenRepo refreshTokens, SessionIssuer issuer) : IAuthService
{
    private const string Over = "Your session has expired. Please sign in again.";

    public async Task<ServiceResult<TokenPairDto>> StaffLoginAsync(StaffLoginDto dto)
    {
        var (user, failure) = await auth.CheckPasswordAsync(dto.UserName, dto.Password);
        if (user == null)
        {
            return failure switch
            {
                LoginFailure.LockedOut => ServiceResult<TokenPairDto>.Fail(ResultKind.TooMany, "Too many wrong attempts. Try again in 15 minutes."),
                LoginFailure.Disabled => ServiceResult<TokenPairDto>.Fail(ResultKind.Forbidden, "This account is disabled."),
                _ => ServiceResult<TokenPairDto>.Fail(ResultKind.Invalid, "Wrong username or password.")
            };
        }

        var role = (await auth.GetRolesAsync(user)).FirstOrDefault(AppRoles.IsStaff);
        if (role == null)
            return ServiceResult<TokenPairDto>.Fail(ResultKind.Invalid, "This is the staff sign-in. Patients sign in from the main page.", "not_staff");

        return ServiceResult<TokenPairDto>.Ok(await issuer.IssueAsync(user, role, null));
    }

    // Rotation: the presented token is spent and replaced; presenting a spent
    // one again means it leaked, and the user's whole chain is revoked.
    public async Task<ServiceResult<TokenPairDto>> RefreshAsync(string? refreshToken)
    {
        if (string.IsNullOrWhiteSpace(refreshToken)) return ServiceResult<TokenPairDto>.Fail(ResultKind.Invalid, Over);
        var stored = await refreshTokens.GetByHashAsync(Hashing.Sha256Hex(refreshToken));
        if (stored == null) return ServiceResult<TokenPairDto>.Fail(ResultKind.Invalid, Over);

        var now = DateTime.UtcNow;
        if (!stored.IsActive(now))
        {
            if (stored.RevokedAt != null) await refreshTokens.RevokeAllForUserAsync(stored.UserId);
            return ServiceResult<TokenPairDto>.Fail(ResultKind.Invalid, Over);
        }

        // Re-read the account each time so disabling it, a role change or a
        // device reset lands within one access-token lifetime.
        var user = await auth.FindActiveByIdAsync(stored.UserId);
        var role = user == null ? null : (await auth.GetRolesAsync(user)).FirstOrDefault();
        int? patientId = null;
        if (role == AppRoles.Patient) patientId = (await patients.GetByUserIdAsync(stored.UserId))?.Id;

        if (user == null || role == null || (role == AppRoles.Patient && patientId == null))
        {
            stored.RevokedAt = now;
            await refreshTokens.SaveChangesAsync();
            return ServiceResult<TokenPairDto>.Fail(ResultKind.Invalid, Over);
        }

        return ServiceResult<TokenPairDto>.Ok(await issuer.IssueAsync(user, role, patientId, spend: stored));
    }

    public async Task LogoutAsync(string? refreshToken)
    {
        if (string.IsNullOrWhiteSpace(refreshToken)) return;
        var stored = await refreshTokens.GetByHashAsync(Hashing.Sha256Hex(refreshToken));
        if (stored == null || stored.RevokedAt != null) return;
        stored.RevokedAt = DateTime.UtcNow;
        await refreshTokens.SaveChangesAsync();
    }

    public async Task<ServiceResult<MeDto>> MeAsync(string userId)
    {
        var user = await users.GetByIdAsync(userId);
        if (user == null) return ServiceResult<MeDto>.Fail(ResultKind.NotFound, "Not found.");
        var role = await users.GetRoleAsync(user) ?? "";
        return ServiceResult<MeDto>.Ok(new MeDto(user.Id, user.UserName ?? "", user.FullName, role));
    }

    public async Task<ServiceResult> ChangePasswordAsync(string userId, ChangePasswordDto dto)
    {
        if (!PasswordRules.IsAcceptable(dto.NewPassword))
            return ServiceResult.Fail(ResultKind.Invalid, "Use at least 8 characters with letters and numbers.");
        var user = await users.GetByIdAsync(userId);
        if (user == null) return ServiceResult.Fail(ResultKind.NotFound, "Not found.");
        var error = await users.ChangePasswordAsync(user, dto.CurrentPassword, dto.NewPassword);
        if (error != null) return ServiceResult.Fail(ResultKind.Invalid, error.Contains("Incorrect password") ? "The current password is wrong." : error);
        await refreshTokens.RevokeAllForUserAsync(userId);
        return ServiceResult.Ok("Password changed.");
    }
}
