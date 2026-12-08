using IVF.Domain.Constants;
using IVF.Domain.Models;
using IVF.Infrastructure.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace IVF.Infrastructure.Seeding;

public class DbInitializer(AppDbContext db, RoleManager<IdentityRole> roles, UserManager<User> users)
{
    public async Task SeedAsync()
    {
        foreach (var role in AppRoles.All)
            if (!await roles.RoleExistsAsync(role))
                await roles.CreateAsync(new IdentityRole(role));

        // Starting lists so the patient form works on day one. Only when the
        // table is empty: after that they belong to the admin.
        if (!await db.Procedures.AnyAsync())
        {
            db.Procedures.AddRange(
                Lookup<Procedure>(1, "أطفال الأنابيب (IVF)", "IVF"),
                Lookup<Procedure>(2, "الحقن المجهري (ICSI)", "ICSI"),
                Lookup<Procedure>(3, "التلقيح الصناعي (IUI)", "IUI"),
                Lookup<Procedure>(4, "نقل الأجنة المجمدة", "Frozen embryo transfer"),
                Lookup<Procedure>(5, "تجميد البويضات", "Egg freezing"));
        }
        if (!await db.RequestTypes.AnyAsync())
        {
            db.RequestTypes.AddRange(
                Lookup<RequestType>(1, "بدء دورة علاج جديدة", "Start a new cycle"),
                Lookup<RequestType>(2, "استكمال علاج سابق", "Continue a previous treatment"),
                Lookup<RequestType>(3, "استشارة أولى", "First consultation"));
        }
        await db.SaveChangesAsync();
    }

    // For the `create-admin` command. Null on success, otherwise why not.
    public async Task<string?> CreateAdminAsync(string userName, string fullName, string password)
    {
        if (await users.FindByNameAsync(userName) != null) return $"A user named {userName} already exists.";
        var user = new User { UserName = userName, FullName = fullName, IsActive = true, CreatedAt = AppClock.Now, LockoutEnabled = true };
        var result = await users.CreateAsync(user, password);
        if (!result.Succeeded) return string.Join(" ", result.Errors.Select(e => e.Description));
        await users.AddToRoleAsync(user, AppRoles.Admin);
        return null;
    }

    private static T Lookup<T>(int order, string ar, string en) where T : LookupItem, new() =>
        new() { NameAr = ar, NameEn = en, SortOrder = order, IsActive = true };
}
