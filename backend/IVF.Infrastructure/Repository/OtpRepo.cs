using IVF.Domain.IRepositories;
using IVF.Domain.Models;
using IVF.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace IVF.Infrastructure.Repository;

public class OtpRepo(AppDbContext db) : IOtpRepo
{
    public Task<OtpChallenge?> GetAsync(Guid id) => db.OtpChallenges.FirstOrDefaultAsync(c => c.Id == id);

    public async Task AddAsync(OtpChallenge challenge) => await db.OtpChallenges.AddAsync(challenge);

    // SendCount counts resends too, so a challenge resent three times
    // weighs three.
    public async Task<int> CountSentSinceAsync(string userId, DateTime sinceUtc) =>
        await db.OtpChallenges.Where(c => c.UserId == userId && c.LastSentAt >= sinceUtc).SumAsync(c => (int?)c.SendCount) ?? 0;

    public Task ExpireOpenAsync(string userId, DateTime utcNow) =>
        db.OtpChallenges.Where(c => c.UserId == userId && c.ConsumedAt == null && c.ExpiresAt > utcNow)
            .ExecuteUpdateAsync(s => s.SetProperty(c => c.ExpiresAt, utcNow));

    public Task DeleteOlderThanAsync(DateTime utcCutoff) =>
        db.OtpChallenges.Where(c => c.CreatedAt < utcCutoff).ExecuteDeleteAsync();

    public Task SaveChangesAsync() => db.SaveChangesAsync();
}
