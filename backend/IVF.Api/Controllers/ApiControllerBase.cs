using System.Security.Claims;
using IVF.Application.Common;
using IVF.Domain.Constants;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;

namespace IVF.Api.Controllers;

// Turns a ServiceResult into a response. Every error body is
// { message, code?, retryAfterSeconds? }, the shape the web app expects.
[ApiController]
public abstract class ApiControllerBase : ControllerBase
{
    // Inbound claim mapping is off (Program.cs), so claims keep their JWT names.
    protected string UserId => User.FindFirstValue("sub")!;

    protected Actor Actor => new(
        UserId,
        User.FindFirstValue("name") ?? User.Identity?.Name ?? "",
        User.FindFirstValue("role") ?? "");

    protected IActionResult From(ServiceResult r) => r.Success ? Ok(new { message = r.Message }) : Error(r);

    protected IActionResult From<T>(ServiceResult<T> r) => r.Success ? Ok(r.Data) : Error(r);

    protected IActionResult Error(ServiceResult r)
    {
        if (r.RetryAfterSeconds is { } s) Response.Headers.RetryAfter = s.ToString();
        var status = r.Kind switch
        {
            ResultKind.NotFound => StatusCodes.Status404NotFound,
            ResultKind.Forbidden => StatusCodes.Status403Forbidden,
            ResultKind.Conflict => StatusCodes.Status409Conflict,
            ResultKind.TooMany => StatusCodes.Status429TooManyRequests,
            ResultKind.Unavailable => StatusCodes.Status503ServiceUnavailable,
            _ => StatusCodes.Status400BadRequest
        };
        return StatusCode(status, new { message = r.Message, code = r.Code, retryAfterSeconds = r.RetryAfterSeconds });
    }

    // Streams a stored file inline (with range support, so videos seek) and
    // never lets the browser guess a different type.
    protected IActionResult Stream(ServiceResult<IVF.Application.DTOs.FileStreamResult> r)
    {
        if (!r.Success) return Error(r);
        var f = r.Data!;
        var disposition = new ContentDispositionHeaderValue("inline");
        disposition.SetHttpFileName(f.FileName);
        Response.Headers.ContentDisposition = disposition.ToString();
        Response.Headers.CacheControl = "private, no-store";
        return File(f.Content, f.ContentType, enableRangeProcessing: true);
    }

    protected static string? FileNameHeader(HttpRequest request)
    {
        var raw = request.Headers["X-File-Name"].ToString();
        return string.IsNullOrEmpty(raw) ? null : Uri.UnescapeDataString(raw);
    }
}
