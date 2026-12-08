using IVF.Domain.IRepositories;
using IVF.Domain.Models;
using Microsoft.AspNetCore.Identity;

namespace IVF.Infrastructure.Repository;

public class AuthRepo(UserManager<User> users) : IAuthRepo
{
    public async Task<(User? User, LoginFailure? Failure)> CheckPasswordAsync(string userName, string password)
    {
        var user = await users.FindByNameAsync(userName.Trim());
        if (user == null) return (null, LoginFailure.WrongCredentials);
        if (!user.IsActive) return (null, LoginFailure.Disabled);

        // Read LockoutEnd directly rather than IsLockedOutAsync, so the lock
        // holds even on an account whose LockoutEnabled was turned off.
        if (user.LockoutEnd is { } end && end > DateTimeOffset.UtcNow)
            return (null, LoginFailure.LockedOut);

        if (!await users.CheckPasswordAsync(user, password))
        {
            await users.AccessFailedAsync(user);
            return (null, LoginFailure.WrongCredentials);
        }

        if (await users.GetAccessFailedCountAsync(user) > 0) await users.ResetAccessFailedCountAsync(user);
        return (user, null);
    }

    public async Task<User?> FindActiveByIdAsync(string userId)
    {
        var user = await users.FindByIdAsync(userId);
        return user is { IsActive: true } ? user : null;
    }

    public Task<IList<string>> GetRolesAsync(User user) => users.GetRolesAsync(user);
}
