using IVF.Domain.Models;

namespace IVF.Domain.IRepositories;

public enum LoginFailure { WrongCredentials, Disabled, LockedOut }

public interface IAuthRepo
{
    // The user on success, or why not (worded by the caller: staff read
    // English, patients Arabic). Counts failures toward the lockout and
    // honours LockoutEnd itself.
    Task<(User? User, LoginFailure? Failure)> CheckPasswordAsync(string userName, string password);
    Task<User?> FindActiveByIdAsync(string userId);
    Task<IList<string>> GetRolesAsync(User user);
}
