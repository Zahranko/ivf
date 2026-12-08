using IVF.Application.Common;
using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;

namespace IVF.Application.Services.Imp;

// Staff accounts (admin only). Patients are created from the patient side.
public class UserService(IUserRepo users, IRefreshTokenRepo refreshTokens) : IUserService
{
    public async Task<List<StaffUserDto>> GetStaffAsync() =>
        (await users.GetStaffAsync()).Select(x => ToDto(x.User, x.Role)).ToList();

    public async Task<ServiceResult<StaffUserDto>> CreateAsync(CreateStaffUserDto dto)
    {
        if (!AppRoles.IsStaff(dto.Role)) return ServiceResult<StaffUserDto>.Fail(ResultKind.Invalid, "Choose Admin, Manager or Employee.");
        if (!PasswordRules.IsAcceptable(dto.Password)) return ServiceResult<StaffUserDto>.Fail(ResultKind.Invalid, "Use at least 8 characters with letters and numbers.");
        var userName = dto.UserName.Trim();
        if (!userName.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '_' or '-'))
            return ServiceResult<StaffUserDto>.Fail(ResultKind.Invalid, "Usernames use English letters, numbers, dots, dashes and underscores.");
        if (await users.UserNameExistsAsync(userName)) return ServiceResult<StaffUserDto>.Fail(ResultKind.Conflict, "That username is taken.");

        var user = new User { UserName = userName, FullName = Collapse(dto.FullName), IsActive = true, CreatedAt = AppClock.Now, LockoutEnabled = true };
        var error = await users.CreateAsync(user, dto.Password, dto.Role);
        return error == null
            ? ServiceResult<StaffUserDto>.Ok(ToDto(user, dto.Role), "User created.")
            : ServiceResult<StaffUserDto>.Fail(ResultKind.Invalid, error);
    }

    public async Task<ServiceResult<StaffUserDto>> UpdateAsync(string id, UpdateStaffUserDto dto, Actor actor)
    {
        if (!AppRoles.IsStaff(dto.Role)) return ServiceResult<StaffUserDto>.Fail(ResultKind.Invalid, "Choose Admin, Manager or Employee.");
        var user = await users.GetByIdAsync(id);
        var currentRole = user == null ? null : await users.GetRoleAsync(user);
        if (user == null || currentRole == null || !AppRoles.IsStaff(currentRole))
            return ServiceResult<StaffUserDto>.Fail(ResultKind.NotFound, "User not found.");

        // An admin can't lock themselves out of the settings by accident.
        if (id == actor.UserId && (!dto.IsActive || dto.Role != AppRoles.Admin))
            return ServiceResult<StaffUserDto>.Fail(ResultKind.Invalid, "You can't disable your own account or remove your own admin role.");

        var revoke = user.IsActive && !dto.IsActive || currentRole != dto.Role;
        user.FullName = Collapse(dto.FullName);
        user.IsActive = dto.IsActive;
        var error = await users.UpdateAsync(user) ?? await users.SetRoleAsync(user, dto.Role);
        if (error != null) return ServiceResult<StaffUserDto>.Fail(ResultKind.Invalid, error);
        if (revoke) await refreshTokens.RevokeAllForUserAsync(user.Id);
        return ServiceResult<StaffUserDto>.Ok(ToDto(user, dto.Role), "Saved.");
    }

    public async Task<ServiceResult> ResetPasswordAsync(string id, string newPassword)
    {
        if (!PasswordRules.IsAcceptable(newPassword)) return ServiceResult.Fail(ResultKind.Invalid, "Use at least 8 characters with letters and numbers.");
        var user = await users.GetByIdAsync(id);
        var role = user == null ? null : await users.GetRoleAsync(user);
        if (user == null || role == null || !AppRoles.IsStaff(role)) return ServiceResult.Fail(ResultKind.NotFound, "User not found.");
        var error = await users.ResetPasswordAsync(user, newPassword);
        if (error != null) return ServiceResult.Fail(ResultKind.Invalid, error);
        await refreshTokens.RevokeAllForUserAsync(user.Id);
        return ServiceResult.Ok("Password reset.");
    }

    private static StaffUserDto ToDto(User u, string role) =>
        new(u.Id, u.UserName ?? "", u.FullName, role, u.IsActive, u.LockoutEnd > DateTimeOffset.UtcNow, u.CreatedAt);

    private static string Collapse(string s) => string.Join(' ', s.Split(' ', StringSplitOptions.RemoveEmptyEntries));
}
