using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace IVF.Infrastructure.Data;

// Lets `dotnet ef` build the context without running Program.cs (which
// refuses to start without a JWT key). Connection from IVF_EF_CONNECTION, or
// the local dev server.
public class DesignTimeFactory : IDesignTimeDbContextFactory<AppDbContext>
{
    public AppDbContext CreateDbContext(string[] args)
    {
        var cs = Environment.GetEnvironmentVariable("IVF_EF_CONNECTION")
                 ?? @"Server=localhost\MSSQLSERVER01;Database=IVF;Trusted_Connection=True;TrustServerCertificate=True";
        return new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(cs).Options);
    }
}
