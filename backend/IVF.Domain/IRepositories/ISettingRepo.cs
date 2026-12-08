namespace IVF.Domain.IRepositories;

public interface ISettingRepo
{
    Task<Dictionary<string, string?>> GetAllAsync();
    Task<string?> GetAsync(string key);
    Task SetAsync(string key, string? value, string? byUserId);
    Task SaveChangesAsync();
}
