using IVF.Api.Infrastructure;
using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace IVF.Api.Controllers;

[Route("api/settings")]
[Authorize(Roles = AppRoles.StaffCsv)]
[EnableRateLimiting("PerUserLimit")]
public class SettingsController(ISettingsService settings) : ApiControllerBase
{
    [HttpGet("general")]
    [Authorize(Roles = AppRoles.Admin)]
    public async Task<IActionResult> Get() => Ok(await settings.GetGeneralAsync());

    [HttpPut("general")]
    [Authorize(Roles = AppRoles.Admin)]
    public async Task<IActionResult> Save(SaveGeneralSettingsDto dto) => From(await settings.SaveGeneralAsync(dto, Actor));

    // Raw PDF body, name in X-File-Name.
    [HttpPost("consent-form")]
    [Authorize(Roles = AppRoles.Admin)]
    [RequestSizeLimit(24L * 1024 * 1024)]
    [DisableFormValueModelBinding]
    public async Task<IActionResult> UploadConsent(CancellationToken ct) =>
        From(await settings.UploadConsentFormAsync(Request.Body, FileNameHeader(Request), Actor, ct));

    [HttpGet("consent-form")]
    public async Task<IActionResult> ConsentForm() => Stream(await settings.OpenConsentFormAsync());
}
