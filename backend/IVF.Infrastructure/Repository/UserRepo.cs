using IVF.Domain.Constants;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;
using IVF.Infrastructure.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace IVF.Infrastructure.Repository;

public class UserRepo(AppDbContext db, UserManager<User> users) : IUserRepo
{
    public async Task<List<(User User, string Role)>> GetStaffAsync()
    {
        // One query: users joined to their (single) staff role.
        var rows = await (
            from u in db.Users
            join ur in db.UserRoles on u.Id equals ur.UserId
            join r in db.Roles on ur.RoleId equals r.Id
            where AppRoles.Staff.Contains(r.Name!)
            orderby u.FullName
            select new { u, Role = r.Name! }).AsNoTracking().ToListAsync();
        return rows.Select(x => (x.u, x.Role)).ToList();
    }

    public Task<User?> GetByIdAsync(string id) => users.FindByIdAsync(id);

    public Task<bool> UserNameExistsAsync(string userName, string? excludeId = null)
    {
        var normalized = users.NormalizeName(userName.Trim());
        return db.Users.AnyAsync(u => u.NormalizedUserName == normalized && (excludeId == null || u.Id != excludeId));
    }

    public async Task<string?> CreateAsync(User user, string? password, string role)
    {
        // null = an account with no password (patients: WhatsApp code only)
        var created = password == null ? await users.CreateAsync(user) : await users.CreateAsync(user, password);
        if (!created.Succeeded) return Errors(created);
        var added = await users.AddToRoleAsync(user, role);
        return added.Succeeded ? null : Errors(added);
    }

    public async Task<string?> UpdateAsync(User user) => Errors(await users.UpdateAsync(user));

    public async Task<string?> SetRoleAsync(User user, string role)
    {
        var current = await users.GetRolesAsync(user);
        if (current.Count == 1 && current[0] == role) return null;
        var removed = await users.RemoveFromRolesAsync(user, current);
        if (!removed.Succeeded) return Errors(removed);
        return Errors(await users.AddToRoleAsync(user, role));
    }

    public async Task<string?> ResetPasswordAsync(User user, string newPassword)
    {
        var token = await users.GeneratePasswordResetTokenAsync(user);
        var result = await users.ResetPasswordAsync(user, token, newPassword);
        if (!result.Succeeded) return Errors(result);
        // A reset also lifts a lockout.
        await users.SetLockoutEndDateAsync(user, null);
        await users.ResetAccessFailedCountAsync(user);
        return null;
    }

    public async Task<string?> GetRoleAsync(User user) => (await users.GetRolesAsync(user)).FirstOrDefault();

    public async Task<string?> ChangePasswordAsync(User user, string current, string next) =>
        Errors(await users.ChangePasswordAsync(user, current, next));

    private static string? Errors(IdentityResult r) =>
        r.Succeeded ? null : string.Join(" ", r.Errors.Select(e => e.Description));
}
