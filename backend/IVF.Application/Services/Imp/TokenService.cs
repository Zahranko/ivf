using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;

namespace IVF.Application.Services.Imp;

public class TokenService(IConfiguration config) : ITokenService
{
    public string GenerateToken(string userId, string userName, string fullName, string role, int? patientId)
    {
        var jwt = config.GetSection("JwtSettings");
        var creds = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt["Key"]!)), SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, userId),
            new(JwtRegisteredClaimNames.UniqueName, userName),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            // The web app reads name and role from the token instead of
            // calling /me on every page.
            new(JwtRegisteredClaimNames.Name, string.IsNullOrWhiteSpace(fullName) ? userName : fullName),
            new("role", role)
        };
        if (patientId is { } pid) claims.Add(new Claim(AppClaims.PatientId, pid.ToString()));

        var token = new JwtSecurityToken(
            issuer: jwt["Issuer"],
            audience: jwt["Audience"],
            claims: claims,
            expires: DateTime.UtcNow.AddMinutes(jwt.GetValue<int?>("ExpiryMinutes") ?? 15),
            signingCredentials: creds);
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
