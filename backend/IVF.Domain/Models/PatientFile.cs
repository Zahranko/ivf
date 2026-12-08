using IVF.Domain.Constants;

namespace IVF.Domain.Models;

// An uploaded file. The bytes live in the file store under StoredName (a
// random name with no extension, never derived from user input); only the
// API streams them, to staff or to the patient who owns them.
public class PatientFile
{
    public int Id { get; set; }
    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
    public PatientFileKind Kind { get; set; }
    public string StoredName { get; set; } = string.Empty;
    public string OriginalName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public DateTime UploadedAt { get; set; }
    // A re-upload replaces the file: the old row stays (audit), marked here.
    public DateTime? ReplacedAt { get; set; }
}
