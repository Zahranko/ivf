using IVF.Domain.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace IVF.Infrastructure.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : IdentityDbContext<User, IdentityRole, string>(options)
{
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<OtpChallenge> OtpChallenges => Set<OtpChallenge>();
    public DbSet<Patient> Patients => Set<Patient>();
    public DbSet<PatientFile> PatientFiles => Set<PatientFile>();
    public DbSet<PatientHistory> PatientHistory => Set<PatientHistory>();
    public DbSet<Procedure> Procedures => Set<Procedure>();
    public DbSet<RequestType> RequestTypes => Set<RequestType>();
    public DbSet<AppSetting> AppSettings => Set<AppSetting>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        // First: without it Identity's own configuration (and .NET 10's
        // passkey entities) isn't applied and migrations fail with
        // "requires a primary key".
        base.OnModelCreating(b);

        b.Entity<User>(e =>
        {
            e.Property(x => x.FullName).HasMaxLength(100);
            e.HasOne(x => x.Patient).WithOne(x => x.User).HasForeignKey<Patient>(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<RefreshToken>(e =>
        {
            e.Property(x => x.UserId).HasMaxLength(450);
            e.Property(x => x.TokenHash).HasMaxLength(64);
            e.Property(x => x.ReplacedByHash).HasMaxLength(64);
            e.HasIndex(x => x.TokenHash).IsUnique();
            e.HasIndex(x => x.UserId);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<OtpChallenge>(e =>
        {
            e.Property(x => x.UserId).HasMaxLength(450);
            e.Property(x => x.CodeHash).HasMaxLength(64);
            e.Property(x => x.DeviceHash).HasMaxLength(64);
            e.HasIndex(x => new { x.UserId, x.CreatedAt });
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Patient>(e =>
        {
            e.Property(x => x.Phone).HasMaxLength(20);
            e.HasIndex(x => x.Phone).IsUnique();
            e.Property(x => x.FirstName).HasMaxLength(60);
            e.Property(x => x.LastName).HasMaxLength(60);
            e.Property(x => x.PartnerName).HasMaxLength(120);
            e.Property(x => x.StaffNote).HasMaxLength(2000);
            e.Property(x => x.MessageToPatient).HasMaxLength(1000);
            e.Property(x => x.CreatedById).HasMaxLength(450);
            e.Property(x => x.ReviewedById).HasMaxLength(450);
            e.Property(x => x.DeviceHash).HasMaxLength(64);
            e.Property(x => x.DeviceLabel).HasMaxLength(200);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Step).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(x => x.Status);
            e.HasIndex(x => x.SubmittedAt);
            e.HasOne(x => x.Procedure).WithMany().HasForeignKey(x => x.ProcedureId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.RequestType).WithMany().HasForeignKey(x => x.RequestTypeId).OnDelete(DeleteBehavior.Restrict);
            e.Ignore(x => x.DisplayName);
        });

        b.Entity<PatientFile>(e =>
        {
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(30);
            e.Property(x => x.StoredName).HasMaxLength(64);
            e.Property(x => x.OriginalName).HasMaxLength(255);
            e.Property(x => x.ContentType).HasMaxLength(100);
            e.HasIndex(x => new { x.PatientId, x.Kind });
            e.HasOne(x => x.Patient).WithMany(x => x.Files).HasForeignKey(x => x.PatientId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<PatientHistory>(e =>
        {
            e.Property(x => x.Action).HasMaxLength(40);
            e.Property(x => x.Note).HasMaxLength(2000);
            e.Property(x => x.ById).HasMaxLength(450);
            e.Property(x => x.ByName).HasMaxLength(100);
            e.HasIndex(x => x.PatientId);
            e.HasOne(x => x.Patient).WithMany(x => x.History).HasForeignKey(x => x.PatientId).OnDelete(DeleteBehavior.Cascade);
        });

        foreach (var lookup in new[] { typeof(Procedure), typeof(RequestType) })
        {
            b.Entity(lookup, e =>
            {
                e.Property(nameof(LookupItem.NameAr)).HasMaxLength(120);
                e.Property(nameof(LookupItem.NameEn)).HasMaxLength(120);
                e.HasIndex(nameof(LookupItem.NameAr)).IsUnique();
            });
        }

        b.Entity<AppSetting>(e =>
        {
            e.HasKey(x => x.Key);
            e.Property(x => x.Key).HasMaxLength(64);
            e.Property(x => x.UpdatedById).HasMaxLength(450);
        });
    }
}
