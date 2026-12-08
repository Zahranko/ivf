using IVF.Domain.Models;

namespace IVF.Domain.IRepositories;

public interface IOtpRepo
{
    Task<OtpChallenge?> GetAsync(Guid id);
    Task AddAsync(OtpChallenge challenge);
    // Codes sent to this user since `sinceUtc`: the per-account send cap.
    Task<int> CountSentSinceAsync(string userId, DateTime sinceUtc);
    // Closes every open code of the user (a new one replaces them).
    Task ExpireOpenAsync(string userId, DateTime utcNow);
    Task DeleteOlderThanAsync(DateTime utcCutoff);
    Task SaveChangesAsync();
}
