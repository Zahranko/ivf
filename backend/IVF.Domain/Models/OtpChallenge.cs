namespace IVF.Domain.Models;

// One WhatsApp sign-in code. The id is what the browser holds between the
// password step and the code step; the code itself is only ever stored hashed.
public class OtpChallenge
{
    public Guid Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string CodeHash { get; set; } = string.Empty;
    // Hash of the device id that passed the password step: the code can only
    // be redeemed by the same browser.
    public string DeviceHash { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime LastSentAt { get; set; }
    public int SendCount { get; set; }
    public int FailedAttempts { get; set; }
    public DateTime? ConsumedAt { get; set; }
}
