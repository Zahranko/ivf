using IVF.Application.DTOs;
using IVF.Application.Services.Interface;
using IVF.Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace IVF.Api.Controllers;

[Route("api/users")]
[Authorize(Roles = AppRoles.Admin)]
[EnableRateLimiting("PerUserLimit")]
public class UsersController(IUserService users) : ApiControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List() => Ok(await users.GetStaffAsync());

    [HttpPost]
    public async Task<IActionResult> Create(CreateStaffUserDto dto) => From(await users.CreateAsync(dto));

    [HttpPut("{id}")]
    public async Task<IActionResult> Update(string id, UpdateStaffUserDto dto) => From(await users.UpdateAsync(id, dto, Actor));

    [HttpPost("{id}/reset-password")]
    public async Task<IActionResult> ResetPassword(string id, ResetPasswordDto dto) => From(await users.ResetPasswordAsync(id, dto.NewPassword));
}
