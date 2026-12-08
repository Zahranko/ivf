using IVF.Domain.IRepositories;
using IVF.Domain.Models;
using IVF.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace IVF.Infrastructure.Repository;

public class LookupRepo<T>(AppDbContext db) : ILookupRepo<T> where T : LookupItem
{
    private DbSet<T> Set => db.Set<T>();

    public Task<List<T>> GetAllAsync(bool activeOnly) =>
        Set.AsNoTracking().Where(x => !activeOnly || x.IsActive).OrderBy(x => x.SortOrder).ThenBy(x => x.NameAr).ToListAsync();

    public Task<T?> GetByIdAsync(int id) => Set.FirstOrDefaultAsync(x => x.Id == id);

    public Task<bool> NameExistsAsync(string nameAr, int? excludeId = null) =>
        Set.AnyAsync(x => x.NameAr == nameAr.Trim() && (excludeId == null || x.Id != excludeId));

    public Task<bool> IsUsedAsync(int id) =>
        typeof(T) == typeof(Procedure)
            ? db.Patients.AnyAsync(p => p.ProcedureId == id)
            : db.Patients.AnyAsync(p => p.RequestTypeId == id);

    public async Task<int> NextSortOrderAsync() => (await Set.MaxAsync(x => (int?)x.SortOrder) ?? 0) + 1;

    public async Task AddAsync(T item) => await Set.AddAsync(item);
    public void Remove(T item) => Set.Remove(item);
    public Task SaveChangesAsync() => db.SaveChangesAsync();
}
