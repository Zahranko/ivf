using System.ComponentModel.DataAnnotations;

namespace IVF.Application.DTOs;

public record StaffUserDto(string Id, string UserName, string FullName, string Role, bool IsActive, bool IsLockedOut, DateTime CreatedAt);

public record CreateStaffUserDto(
    [Required, MinLength(3), MaxLength(50)] string UserName,
    [Required, MinLength(2), MaxLength(100)] string FullName,
    [Required] string Role,
    [Required, MinLength(8), MaxLength(128)] string Password);

public record UpdateStaffUserDto(
    [Required, MinLength(2), MaxLength(100)] string FullName,
    [Required] string Role,
    bool IsActive);

public record ResetPasswordDto([Required, MinLength(8), MaxLength(128)] string NewPassword);
