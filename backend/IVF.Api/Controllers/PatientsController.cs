using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using IVF.Domain.IRepositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace IVF.Api.Controllers;

// Staff view of patients. Every staff role reads and reviews; creating and
// account actions are Admin/Manager (checked here and again in the service).
[Route("api/patients")]
[Authorize(Roles = AppRoles.StaffCsv)]
[EnableRateLimiting("PerUserLimit")]
public class PatientsController(IPatientService patients) : ApiControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] string? search, [FromQuery] RequestStatus? status, [FromQuery] int page = 1, [FromQuery] int pageSize = 25) =>
        Ok(await patients.GetPagedAsync(new PatientQuery(search, status, page, pageSize)));

    [HttpGet("stats")]
    public async Task<IActionResult> Stats() => Ok(await patients.GetStatsAsync());

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id) => From(await patients.GetAsync(id));

    [HttpPost]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<IActionResult> Create(CreatePatientDto dto) => From(await patients.CreateAsync(dto, Actor));

    [HttpPut("{id:int}/status")]
    public async Task<IActionResult> SetStatus(int id, SetStatusDto dto) => From(await patients.SetStatusAsync(id, dto, Actor));

    [HttpPut("{id:int}/note")]
    public async Task<IActionResult> SetNote(int id, StaffNoteDto dto) => From(await patients.SetStaffNoteAsync(id, dto.StaffNote, Actor));

    [HttpPost("{id:int}/reset-device")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<IActionResult> ResetDevice(int id) => From(await patients.ResetDeviceAsync(id, Actor));

    [HttpPost("{id:int}/reset-password")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<IActionResult> ResetPassword(int id, ResetPasswordDto dto) => From(await patients.ResetPasswordAsync(id, dto.NewPassword, Actor));

    [HttpPut("{id:int}/active")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<IActionResult> SetActive(int id, SetActiveDto dto) => From(await patients.SetActiveAsync(id, dto.IsActive, Actor));

    [HttpGet("{id:int}/files/{fileId:int}")]
    public async Task<IActionResult> File(int id, int fileId) => Stream(await patients.OpenFileAsync(id, fileId));
}
