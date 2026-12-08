using IVF.Domain.Models;

namespace IVF.Domain.IRepositories;

public interface ILookupRepo<T> where T : LookupItem
{
    Task<List<T>> GetAllAsync(bool activeOnly);
    Task<T?> GetByIdAsync(int id);
    Task<bool> NameExistsAsync(string nameAr, int? excludeId = null);
    Task<bool> IsUsedAsync(int id);
    Task<int> NextSortOrderAsync();
    Task AddAsync(T item);
    void Remove(T item);
    Task SaveChangesAsync();
}
