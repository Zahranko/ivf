namespace IVF.Domain.Models;

public class AppSetting
{
    public string Key { get; set; } = string.Empty;
    public string? Value { get; set; }
    public DateTime UpdatedAt { get; set; }
    public string? UpdatedById { get; set; }
}

// A file kept in the file store (the consent form), as saved in AppSettings.
public record StoredFileRef(string StoredName, string OriginalName, string ContentType, long SizeBytes, DateTime UploadedAt);
