using IVF.Domain.Models;

namespace IVF.Domain.IRepositories;

public interface IUserRepo
{
    Task<List<(User User, string Role)>> GetStaffAsync();
    Task<User?> GetByIdAsync(string id);
    Task<bool> UserNameExistsAsync(string userName, string? excludeId = null);
    // Identity's own errors folded into one message, or null on success.
    Task<string?> CreateAsync(User user, string? password, string role);
    Task<string?> UpdateAsync(User user);
    Task<string?> SetRoleAsync(User user, string role);
    Task<string?> ResetPasswordAsync(User user, string newPassword);
    Task<string?> GetRoleAsync(User user);
    Task<string?> ChangePasswordAsync(User user, string current, string next);
}
