using IVF.Application.Common;
using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;
using Microsoft.Extensions.Configuration;

namespace IVF.Application.Services.Imp;

// The one choke point that mints a session (access token + rotating refresh
// token), shared by staff sign-in, the patient code step and refresh.
public class SessionIssuer(IRefreshTokenRepo refreshTokens, ITokenService tokens, IConfiguration config)
{
    private int AccessMinutes => config.GetValue<int?>("JwtSettings:ExpiryMinutes") ?? 15;
    private int RefreshDays => config.GetValue<int?>("JwtSettings:RefreshDays") ?? 7;
    private int RevokedRetentionHours => config.GetValue<int?>("JwtSettings:RevokedRetentionHours") ?? 48;

    private static long _lastSweepTicks;

    public async Task<TokenPairDto> IssueAsync(User user, string role, int? patientId, RefreshToken? spend = null)
    {
        var now = DateTime.UtcNow;
        var access = tokens.GenerateToken(user.Id, user.UserName ?? "", user.FullName, role, patientId);

        var raw = Hashing.NewUrlToken();
        var record = new RefreshToken { UserId = user.Id, TokenHash = Hashing.Sha256Hex(raw), CreatedAt = now, ExpiresAt = now.AddDays(RefreshDays) };
        await refreshTokens.AddAsync(record);
        if (spend != null)
        {
            spend.RevokedAt = now;
            spend.ReplacedByHash = record.TokenHash;
        }
        await refreshTokens.SaveChangesAsync();
        await SweepAsync(now);

        return new TokenPairDto(access, raw, AccessMinutes * 60, RefreshDays * 24 * 60 * 60);
    }

    // Spent rows are cleared on a clock (once an hour per process), claimed
    // before the work so two sign-ins don't both sweep. Never throws.
    private async Task SweepAsync(DateTime now)
    {
        var last = Interlocked.Read(ref _lastSweepTicks);
        if (last != 0 && now.Ticks - last < TimeSpan.FromHours(1).Ticks) return;
        if (Interlocked.CompareExchange(ref _lastSweepTicks, now.Ticks, last) != last) return;
        try { await refreshTokens.DeleteSpentAsync(now, now.AddHours(-RevokedRetentionHours)); }
        catch { /* cleanup must not fail a sign-in */ }
    }
}
