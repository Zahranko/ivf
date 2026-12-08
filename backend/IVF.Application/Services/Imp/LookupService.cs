using IVF.Application.Common;
using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;

namespace IVF.Application.Services.Imp;

// The managed lists (procedures, request types), one generic service for
// both, following AlAmalBusiness's lookup template: uniqueness check in the
// repo, IsActive travels in the same save DTO.
public class LookupService<T>(ILookupRepo<T> repo) : ILookupService<T> where T : LookupItem, new()
{
    public async Task<List<LookupDto>> GetAllAsync(bool activeOnly) => (await repo.GetAllAsync(activeOnly)).Select(ToDto).ToList();

    public async Task<ServiceResult<LookupDto>> CreateAsync(SaveLookupDto dto)
    {
        var name = Collapse(dto.NameAr);
        if (name.Length < 2) return ServiceResult<LookupDto>.Fail(ResultKind.Invalid, "Enter the Arabic name.");
        if (await repo.NameExistsAsync(name)) return ServiceResult<LookupDto>.Fail(ResultKind.Conflict, "An item with this name already exists.");
        var item = new T { NameAr = name, NameEn = Blank(dto.NameEn), IsActive = dto.IsActive, SortOrder = await repo.NextSortOrderAsync() };
        await repo.AddAsync(item);
        await repo.SaveChangesAsync();
        return ServiceResult<LookupDto>.Ok(ToDto(item), "Added.");
    }

    public async Task<ServiceResult<LookupDto>> UpdateAsync(int id, SaveLookupDto dto)
    {
        var item = await repo.GetByIdAsync(id);
        if (item == null) return ServiceResult<LookupDto>.Fail(ResultKind.NotFound, "Not found.");
        var name = Collapse(dto.NameAr);
        if (name.Length < 2) return ServiceResult<LookupDto>.Fail(ResultKind.Invalid, "Enter the Arabic name.");
        if (await repo.NameExistsAsync(name, id)) return ServiceResult<LookupDto>.Fail(ResultKind.Conflict, "An item with this name already exists.");
        item.NameAr = name;
        item.NameEn = Blank(dto.NameEn);
        item.IsActive = dto.IsActive;
        await repo.SaveChangesAsync();
        return ServiceResult<LookupDto>.Ok(ToDto(item), "Saved.");
    }

    public async Task<ServiceResult> DeleteAsync(int id)
    {
        var item = await repo.GetByIdAsync(id);
        if (item == null) return ServiceResult.Fail(ResultKind.NotFound, "Not found.");
        if (await repo.IsUsedAsync(id))
            return ServiceResult.Fail(ResultKind.Conflict, "Patients have chosen this item. Hide it instead, so it stops being offered.");
        repo.Remove(item);
        await repo.SaveChangesAsync();
        return ServiceResult.Ok("Deleted.");
    }

    public async Task<ServiceResult> ReorderAsync(List<int> ids)
    {
        var all = await repo.GetAllAsync(activeOnly: false);
        if (ids.Count != all.Count || ids.Distinct().Count() != ids.Count || ids.Any(id => all.All(a => a.Id != id)))
            return ServiceResult.Fail(ResultKind.Invalid, "Send every item exactly once.");
        for (var i = 0; i < ids.Count; i++)
        {
            var item = await repo.GetByIdAsync(ids[i]);
            item!.SortOrder = i + 1;
        }
        await repo.SaveChangesAsync();
        return ServiceResult.Ok("Order saved.");
    }

    private static LookupDto ToDto(T x) => new(x.Id, x.NameAr, x.NameEn, x.IsActive, x.SortOrder);
    private static string Collapse(string? s) => string.Join(' ', (s ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries));
    private static string? Blank(string? s) { var v = Collapse(s); return v.Length == 0 ? null : v; }
}
