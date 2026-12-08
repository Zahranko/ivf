namespace IVF.Domain.Models;

// Hashed with SHA-256; the raw value only lives in the client's cookie.
public class RefreshToken
{
    public long Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string TokenHash { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    public string? ReplacedByHash { get; set; }

    public bool IsActive(DateTime utcNow) => RevokedAt == null && ExpiresAt > utcNow;
}
