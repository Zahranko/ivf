using IVF.Domain.IRepositories;
using IVF.Domain.Models;
using IVF.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace IVF.Infrastructure.Repository;

public class RefreshTokenRepo(AppDbContext db) : IRefreshTokenRepo
{
    public Task<RefreshToken?> GetByHashAsync(string hash) => db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash);

    public async Task AddAsync(RefreshToken token) => await db.RefreshTokens.AddAsync(token);

    public Task RevokeAllForUserAsync(string userId)
    {
        var now = DateTime.UtcNow;
        return db.RefreshTokens.Where(t => t.UserId == userId && t.RevokedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, now));
    }

    public Task DeleteSpentAsync(DateTime utcNow, DateTime revokedBefore) =>
        db.RefreshTokens.Where(t => t.ExpiresAt <= utcNow || (t.RevokedAt != null && t.RevokedAt < revokedBefore))
            .ExecuteDeleteAsync();

    public Task SaveChangesAsync() => db.SaveChangesAsync();
}
