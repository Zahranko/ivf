namespace IVF.Application.Common;

// The signed-in staff member doing something, taken from the token by the
// controller.
public record Actor(string UserId, string Name, string Role)
{
    public bool IsAdmin => Role == IVF.Domain.Constants.AppRoles.Admin;
    public bool CanManagePatients => Role is IVF.Domain.Constants.AppRoles.Admin or IVF.Domain.Constants.AppRoles.Manager;
}
