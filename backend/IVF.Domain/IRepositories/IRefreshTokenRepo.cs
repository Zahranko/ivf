using IVF.Domain.Models;

namespace IVF.Domain.IRepositories;

public interface IRefreshTokenRepo
{
    Task<RefreshToken?> GetByHashAsync(string hash);
    Task AddAsync(RefreshToken token);
    Task RevokeAllForUserAsync(string userId);
    // Drops rows that are expired, or revoked before revokedBefore.
    Task DeleteSpentAsync(DateTime utcNow, DateTime revokedBefore);
    Task SaveChangesAsync();
}
