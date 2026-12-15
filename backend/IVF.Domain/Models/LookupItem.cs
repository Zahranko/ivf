namespace IVF.Domain.Models;

// The admin-managed lists staff choose from when they create a patient.
public abstract class LookupItem
{
    public int Id { get; set; }
    public string NameAr { get; set; } = string.Empty;
    public string? NameEn { get; set; }
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }
}

public class Procedure : LookupItem { }

public class RequestType : LookupItem { }
