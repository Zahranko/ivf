using IVF.Domain.Constants;

namespace IVF.Application.Common;

// What each upload may be, decided by the file's first bytes rather than the
// name or the browser's content type (both are whatever the client says).
public static class FileRules
{
    public const long MaxVideoBytes = 60L * 1024 * 1024;
    public const long MaxImageBytes = 15L * 1024 * 1024;
    public const long MaxDocumentBytes = 20L * 1024 * 1024;

    public record Sniffed(string ContentType, string Extension);

    public static long MaxBytes(PatientFileKind kind) => kind switch
    {
        PatientFileKind.IdentityVideo => MaxVideoBytes,
        PatientFileKind.SignedConsent => MaxDocumentBytes,
        _ => MaxImageBytes
    };

    public static Sniffed? Sniff(ReadOnlySpan<byte> h)
    {
        if (h.Length >= 4 && h[0] == 0x25 && h[1] == 0x50 && h[2] == 0x44 && h[3] == 0x46) return new("application/pdf", ".pdf");
        if (h.Length >= 3 && h[0] == 0xFF && h[1] == 0xD8 && h[2] == 0xFF) return new("image/jpeg", ".jpg");
        if (h.Length >= 8 && h[0] == 0x89 && h[1] == 0x50 && h[2] == 0x4E && h[3] == 0x47) return new("image/png", ".png");
        if (h.Length >= 12 && h[0] == 0x52 && h[1] == 0x49 && h[2] == 0x46 && h[3] == 0x46
            && h[8] == 0x57 && h[9] == 0x45 && h[10] == 0x42 && h[11] == 0x50) return new("image/webp", ".webp");
        if (h.Length >= 4 && h[0] == 0x1A && h[1] == 0x45 && h[2] == 0xDF && h[3] == 0xA3) return new("video/webm", ".webm");
        if (h.Length >= 12 && h[4] == 0x66 && h[5] == 0x74 && h[6] == 0x79 && h[7] == 0x70)
        {
            var brand = System.Text.Encoding.ASCII.GetString(h.Slice(8, 4));
            return brand switch
            {
                "heic" or "heix" or "heim" or "heis" or "mif1" or "msf1" => new("image/heic", ".heic"),
                "qt  " => new("video/quicktime", ".mov"),
                _ => new("video/mp4", ".mp4")
            };
        }
        return null;
    }

    public static bool Allowed(PatientFileKind kind, Sniffed s) => kind switch
    {
        PatientFileKind.IdentityVideo => s.ContentType.StartsWith("video/"),
        // A signed paper may come back scanned (PDF) or photographed.
        PatientFileKind.SignedConsent => s.ContentType == "application/pdf" || s.ContentType.StartsWith("image/"),
        _ => s.ContentType.StartsWith("image/") || s.ContentType == "application/pdf"
    };
}
