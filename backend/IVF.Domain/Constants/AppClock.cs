namespace IVF.Domain.Constants;

// The one clock for every business timestamp: Jordan (Asia/Amman) time, as in
// AlAmalBusiness. Never use DateTime.Now: the VPS and SQL containers may run
// on another zone, and the console shows stored values as-is. A fixed +3 on
// purpose: Jordan has had no DST since 2022, and an unpatched Windows rule
// would still apply +2 in winter. Auth internals (JWT expiry, refresh tokens,
// OTP expiry) stay on UtcNow: they are never shown, only compared.
public static class AppClock
{
    public static readonly TimeSpan JordanOffset = TimeSpan.FromHours(3);
    public static DateTime Now => DateTime.SpecifyKind(DateTime.UtcNow + JordanOffset, DateTimeKind.Unspecified);
    public static DateTime Today => Now.Date;
}
