namespace IVF.Domain.Models;

// What happened to a request and who did it: created, submitted, status
// changes, device and password resets.
public class PatientHistory
{
    public long Id { get; set; }
    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
    public string Action { get; set; } = string.Empty;
    public string? Note { get; set; }
    public string? ById { get; set; }
    public string? ByName { get; set; }
    public DateTime At { get; set; }
}
