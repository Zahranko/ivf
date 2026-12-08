using IVF.Domain.Constants;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;
using IVF.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace IVF.Infrastructure.Repository;

public class SettingRepo(AppDbContext db) : ISettingRepo
{
    public Task<Dictionary<string, string?>> GetAllAsync() =>
        db.AppSettings.AsNoTracking().ToDictionaryAsync(s => s.Key, s => s.Value);

    public async Task<string?> GetAsync(string key) =>
        (await db.AppSettings.AsNoTracking().FirstOrDefaultAsync(s => s.Key == key))?.Value;

    public async Task SetAsync(string key, string? value, string? byUserId)
    {
        var row = await db.AppSettings.FirstOrDefaultAsync(s => s.Key == key);
        if (row == null) db.AppSettings.Add(row = new AppSetting { Key = key });
        row.Value = value;
        row.UpdatedAt = AppClock.Now;
        row.UpdatedById = byUserId;
    }

    public Task SaveChangesAsync() => db.SaveChangesAsync();
}
