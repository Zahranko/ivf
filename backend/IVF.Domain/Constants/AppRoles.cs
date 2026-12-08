namespace IVF.Domain.Constants;

// Fixed role names, seeded by DbInitializer. Admin/Manager/Employee are staff
// ("system users"); Patient is the other kind of account, created by staff
// and signed in with phone + password + a WhatsApp code from one device.
public static class AppRoles
{
    public const string Admin = nameof(Admin);
    public const string Manager = nameof(Manager);
    public const string Employee = nameof(Employee);
    public const string Patient = nameof(Patient);

    public static readonly string[] All = [Admin, Manager, Employee, Patient];
    public static readonly string[] Staff = [Admin, Manager, Employee];

    // For [Authorize(Roles = ...)], which takes one comma-separated string.
    public const string StaffCsv = Admin + "," + Manager + "," + Employee;
    public const string AdminOrManager = Admin + "," + Manager;

    public static bool IsStaff(string role) => Staff.Contains(role);
}
