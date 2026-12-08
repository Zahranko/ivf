using System.ComponentModel.DataAnnotations;

namespace IVF.Application.DTOs;

// Every lookup DTO carries its Id (a lesson from AlAmalBusiness: a client
// can't reference what it can't get the id of).
public record LookupDto(int Id, string NameAr, string? NameEn, bool IsActive, int SortOrder);

public record SaveLookupDto(
    [Required, MinLength(2), MaxLength(120)] string NameAr,
    [MaxLength(120)] string? NameEn,
    bool IsActive = true);

public record ReorderDto([Required] List<int> Ids);
