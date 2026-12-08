using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace IVF.Api.Controllers;

// Staff sign-in, plus refresh/logout/me shared by staff and patients.
[Route("api/[controller]")]
[EnableRateLimiting("PerUserLimit")]
public class AuthController(IAuthService auth) : ApiControllerBase
{
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("LoginLimit")]
    public async Task<IActionResult> Login(StaffLoginDto dto) => From(await auth.StaffLoginAsync(dto));

    // Anonymous by necessity: the access token has usually expired by now.
    [HttpPost("refresh")]
    [AllowAnonymous]
    public async Task<IActionResult> Refresh(RefreshDto dto)
    {
        var r = await auth.RefreshAsync(dto.RefreshToken);
        // Any refusal here means the session is over: always 401.
        return r.Success ? Ok(r.Data) : Unauthorized(new { message = r.Message });
    }

    // Always 200: clearing cookies must not depend on the token being known.
    [HttpPost("logout")]
    [AllowAnonymous]
    public async Task<IActionResult> Logout(RefreshDto dto)
    {
        await auth.LogoutAsync(dto.RefreshToken);
        return Ok(new { message = "Signed out." });
    }

    [HttpGet("me")]
    public async Task<IActionResult> Me() => From(await auth.MeAsync(UserId));

    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword(ChangePasswordDto dto) => From(await auth.ChangePasswordAsync(UserId, dto));
}
