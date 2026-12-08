using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using IVF.Domain.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace IVF.Api.Controllers;

// The managed lists. Staff read them (for filters and the patient file);
// only the admin changes them. Patients get theirs inside GET /api/journey.
[Authorize(Roles = AppRoles.StaffCsv)]
[EnableRateLimiting("PerUserLimit")]
public abstract class LookupControllerBase<T>(ILookupService<T> service) : ApiControllerBase where T : LookupItem
{
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] bool activeOnly = false) => Ok(await service.GetAllAsync(activeOnly));

    [HttpPost]
    [Authorize(Roles = AppRoles.Admin)]
    public async Task<IActionResult> Create(SaveLookupDto dto) => From(await service.CreateAsync(dto));

    [HttpPut("{id:int}")]
    [Authorize(Roles = AppRoles.Admin)]
    public async Task<IActionResult> Update(int id, SaveLookupDto dto) => From(await service.UpdateAsync(id, dto));

    [HttpDelete("{id:int}")]
    [Authorize(Roles = AppRoles.Admin)]
    public async Task<IActionResult> Delete(int id) => From(await service.DeleteAsync(id));

    [HttpPut("order")]
    [Authorize(Roles = AppRoles.Admin)]
    public async Task<IActionResult> Reorder(ReorderDto dto) => From(await service.ReorderAsync(dto.Ids));
}

[Route("api/lookups/procedures")]
public class ProceduresController(ILookupService<Procedure> s) : LookupControllerBase<Procedure>(s);

[Route("api/lookups/request-types")]
public class RequestTypesController(ILookupService<RequestType> s) : LookupControllerBase<RequestType>(s);
