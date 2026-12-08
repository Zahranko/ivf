namespace IVF.Application.Common;

// "iPhone · Safari": enough for staff to recognise the device a patient is
// tied to. Not a security check (a user agent is whatever the browser says).
public static class UserAgents
{
    public static string? Describe(string? ua)
    {
        if (string.IsNullOrWhiteSpace(ua)) return null;
        string device =
            ua.Contains("iPhone") ? "iPhone" :
            ua.Contains("iPad") ? "iPad" :
            ua.Contains("Android") ? "Android" :
            ua.Contains("Windows") ? "Windows" :
            ua.Contains("Mac OS") ? "Mac" : "Device";
        string browser =
            ua.Contains("SamsungBrowser") ? "Samsung Internet" :
            ua.Contains("Edg/") ? "Edge" :
            ua.Contains("CriOS") || (ua.Contains("Chrome/") && !ua.Contains("Edg/")) ? "Chrome" :
            ua.Contains("FxiOS") || ua.Contains("Firefox/") ? "Firefox" :
            ua.Contains("Safari/") ? "Safari" : "Browser";
        return $"{device} · {browser}";
    }
}
