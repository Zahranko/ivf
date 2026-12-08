using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace IVF.Api.Controllers;

// Patient sign-in: start (phone + password -> WhatsApp code), verify (code ->
// session), resend. All anonymous, all on the tight per-IP OTP limiter; the
// per-account lockout and code caps live in PatientAuthService.
[Route("api/patient-auth")]
[AllowAnonymous]
[EnableRateLimiting("OtpLimit")]
public class PatientAuthController(IPatientAuthService auth) : ApiControllerBase
{
    [HttpPost("start")]
    public async Task<IActionResult> Start(PatientLoginDto dto) => From(await auth.StartAsync(dto));

    [HttpPost("verify")]
    public async Task<IActionResult> Verify(VerifyOtpDto dto) => From(await auth.VerifyAsync(dto));

    [HttpPost("resend")]
    public async Task<IActionResult> Resend(ResendOtpDto dto) => From(await auth.ResendAsync(dto));
}
