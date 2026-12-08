using IVF.Api.Infrastructure;
using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace IVF.Api.Controllers;

// The patient's own request. Every action is the caller's own file, found
// from the token: no route carries a patient id.
[Route("api/journey")]
[Authorize(Roles = AppRoles.Patient)]
[EnableRateLimiting("PerUserLimit")]
public class JourneyController(IJourneyService journey, ISettingsService settings) : ApiControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get() => From(await journey.GetAsync(UserId));

    [HttpPut("profile")]
    public async Task<IActionResult> SaveProfile(SaveProfileDto dto) => From(await journey.SaveProfileAsync(UserId, dto));

    // The file is the raw request body (streamed to disk, never buffered),
    // its name in X-File-Name. Kinds: IdentityVideo, IdCard,
    // ResidenceOrMarriage, SignedConsent.
    [HttpPost("files/{kind}")]
    [RequestSizeLimit(64L * 1024 * 1024)]
    [DisableFormValueModelBinding]
    public async Task<IActionResult> Upload(PatientFileKind kind, CancellationToken ct) =>
        From(await journey.UploadAsync(UserId, kind, Request.Body, FileNameHeader(Request), Request.ContentLength, ct));

    [HttpGet("files/{fileId:int}")]
    public async Task<IActionResult> OpenFile(int fileId) => Stream(await journey.OpenOwnFileAsync(UserId, fileId));

    [HttpGet("consent-form")]
    public async Task<IActionResult> ConsentForm() => Stream(await settings.OpenConsentFormAsync());

    [HttpPost("submit")]
    public async Task<IActionResult> Submit() => From(await journey.SubmitAsync(UserId));
}
