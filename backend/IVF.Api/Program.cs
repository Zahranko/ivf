using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Threading.RateLimiting;
using IVF.Api.Health;
using IVF.Api.WhatsApp;
using IVF.Application.Services.Imp;
using IVF.Application.Services.Interface;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;
using IVF.Infrastructure.Data;
using IVF.Infrastructure.Repository;
using IVF.Infrastructure.Seeding;
using IVF.Infrastructure.Storage;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

// Commands: `dotnet run -- migrate` and `dotnet run -- create-admin
// --username admin --name "Full Name"` (prompts for the password). They run
// before the JWT check so a fresh machine can set itself up.
var command = args.FirstOrDefault(a => !a.StartsWith('-') && !a.Contains('='));

var jwtSettings = builder.Configuration.GetSection("JwtSettings");
var jwtKey = jwtSettings["Key"];
if (command == null && (string.IsNullOrWhiteSpace(jwtKey) || jwtKey.Length < 32))
{
    throw new InvalidOperationException(
        "JwtSettings:Key is missing or shorter than 32 characters. Set it with 'dotnet user-secrets' locally " +
        "or the JwtSettings__Key environment variable in production; never in a tracked appsettings file.");
}

builder.Services.AddDbContextPool<AppDbContext>(o => o.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));
builder.Services.AddScoped<DbInitializer>();

// Repositories (Infrastructure)
builder.Services.AddScoped<IAuthRepo, AuthRepo>();
builder.Services.AddScoped<IUserRepo, UserRepo>();
builder.Services.AddScoped<IRefreshTokenRepo, RefreshTokenRepo>();
builder.Services.AddScoped<IOtpRepo, OtpRepo>();
builder.Services.AddScoped<IPatientRepo, PatientRepo>();
builder.Services.AddScoped(typeof(ILookupRepo<>), typeof(LookupRepo<>));
builder.Services.AddScoped<ISettingRepo, SettingRepo>();
// Uploads live outside any served folder: a Docker volume in production.
var storageRoot = builder.Configuration["Storage:Root"];
storageRoot = Path.IsPathRooted(storageRoot ?? "") ? storageRoot! : Path.Combine(builder.Environment.ContentRootPath, storageRoot ?? "App_Data/uploads");
builder.Services.AddSingleton<IFileStore>(new LocalFileStore(storageRoot));

// Services (Application)
builder.Services.AddScoped<ITokenService, TokenService>();
builder.Services.AddScoped<SessionIssuer>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IPatientAuthService, PatientAuthService>();
// decoy sign-in challenges for numbers that aren't patients (PatientAuthService)
builder.Services.AddMemoryCache();
builder.Services.AddScoped<IUserService, UserService>();
builder.Services.AddScoped<IPatientService, PatientService>();
builder.Services.AddScoped<IJourneyService, JourneyService>();
builder.Services.AddScoped(typeof(ILookupService<>), typeof(LookupService<>));
builder.Services.AddScoped<ISettingsService, SettingsService>();

// Sign-in codes over the hospital's WhatsApp platform (blank ApiKey = off).
builder.Services.AddHttpClient<IOtpSender, WhatsAppOtpSender>(http =>
{
    if (Uri.TryCreate(builder.Configuration["WhatsApp:BaseUrl"]?.TrimEnd('/') + "/", UriKind.Absolute, out var baseUrl))
        http.BaseAddress = baseUrl;
    http.Timeout = TimeSpan.FromSeconds(20);
});

builder.Services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database", tags: ["ready"]);

builder.Services.AddIdentity<User, IdentityRole>(o =>
    {
        // 8+ characters; the letters-and-digits rule is PasswordRules, so its
        // message can be in the reader's language.
        o.Password.RequiredLength = 8;
        o.Password.RequireDigit = false;
        o.Password.RequireLowercase = false;
        o.Password.RequireUppercase = false;
        o.Password.RequireNonAlphanumeric = false;
        o.Lockout.MaxFailedAccessAttempts = 5;
        o.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
        o.Lockout.AllowedForNewUsers = true;
        o.User.RequireUniqueEmail = false;
    })
    .AddEntityFrameworkStores<AppDbContext>()
    .AddDefaultTokenProviders();

// Uploads opt in to more with [RequestSizeLimit]; everything else is small.
const long MaxRequestBodyBytes = 1 * 1024 * 1024;
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = MaxRequestBodyBytes);

// After AddIdentity, so JWT stays the default scheme.
builder.Services.AddAuthentication(o =>
{
    o.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    o.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
    o.DefaultScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(o =>
{
    // Claims keep their JWT names (sub, role, name): no guessing which URI a
    // handler version maps them to.
    o.MapInboundClaims = false;
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = jwtSettings["Issuer"],
        ValidAudience = jwtSettings["Audience"],
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey ?? new string('x', 32))),
        NameClaimType = "unique_name",
        RoleClaimType = "role",
        ClockSkew = TimeSpan.FromSeconds(30)
    };
    o.Events = new JwtBearerEvents
    {
        OnChallenge = async context =>
        {
            context.HandleResponse();
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            context.Response.ContentType = "application/json";
            var message = context.AuthenticateFailure is SecurityTokenExpiredException
                ? "Your session has expired. Please sign in again."
                : "You need to sign in to do that.";
            await context.Response.WriteAsJsonAsync(new { message });
        },
        OnForbidden = async context =>
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            context.Response.ContentType = "application/json";
            await context.Response.WriteAsJsonAsync(new { message = "You don't have permission to do that." });
        }
    };
});

// Secure by default: anything without its own [Authorize]/[AllowAnonymous]
// needs a signed-in user.
builder.Services.AddAuthorization(o => o.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

var whitelistedIps = builder.Configuration.GetSection("RateLimiterSettings:WhitelistedIps").Get<HashSet<string>>() ?? [];
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.OnRejected = async (context, ct) =>
    {
        var retry = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var ra) ? (int)Math.Ceiling(ra.TotalSeconds) : 60;
        context.HttpContext.Response.Headers.RetryAfter = retry.ToString();
        await context.HttpContext.Response.WriteAsJsonAsync(new
        {
            message = "طلبات كثيرة. انتظر قليلاً ثم حاول مرة أخرى. / Too many requests. Please wait a moment.",
            retryAfterSeconds = retry
        }, ct);
    };

    static string Ip(HttpContext c) => c.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    RateLimitPartition<string> Window(string key, int permits, int queue = 0) =>
        RateLimitPartition.GetSlidingWindowLimiter(key, _ => new SlidingWindowRateLimiterOptions
        {
            AutoReplenishment = true, PermitLimit = permits, QueueLimit = queue, Window = TimeSpan.FromMinutes(1), SegmentsPerWindow = 6
        });

    // Safety net per IP. Patients arrive from mobile networks (carrier NAT),
    // so it is generous; the per-account caps are what stop abuse.
    o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(c =>
        whitelistedIps.Contains(Ip(c)) ? RateLimitPartition.GetNoLimiter("wl") : Window($"g_{Ip(c)}", 2000, 50));

    o.AddPolicy("PerUserLimit", c =>
    {
        var user = c.User.FindFirstValue("sub");
        if (user != null) return Window($"u_{user}", 300, 20);
        return whitelistedIps.Contains(Ip(c)) ? RateLimitPartition.GetNoLimiter("wl") : Window($"a_{Ip(c)}", 60, 5);
    });
    o.AddPolicy("LoginLimit", c => whitelistedIps.Contains(Ip(c)) ? RateLimitPartition.GetNoLimiter("wl") : Window($"l_{Ip(c)}", 20));
    o.AddPolicy("OtpLimit", c => whitelistedIps.Contains(Ip(c)) ? RateLimitPartition.GetNoLimiter("wl") : Window($"o_{Ip(c)}", 20));
});

builder.Services.AddControllers().AddJsonOptions(o =>
{
    // Enums travel as their names ("Submitted"), never bare numbers.
    o.JsonSerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter());
});
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(o =>
{
    o.SwaggerDoc("v1", new OpenApiInfo { Title = "IVF API", Version = "v1" });
    o.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme { Type = SecuritySchemeType.Http, Scheme = "bearer", BearerFormat = "JWT", In = ParameterLocation.Header });
    o.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        { new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" } }, [] }
    });
});

// The web app's server proxies every request and forwards the visitor's IP.
// It is trusted by a shared secret, not by address (the AlAmalBusiness
// pattern): X-Forwarded-* is stripped from any request without the secret,
// so no client can claim another IP and slip the rate limits.
const string ProxySecretHeader = "X-Proxy-Secret";
var proxySecret = builder.Configuration["ForwardedHeaders:ProxySecret"];
var proxySecretBytes = string.IsNullOrWhiteSpace(proxySecret) || proxySecret.Length < 32 ? null : Encoding.UTF8.GetBytes(proxySecret);
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownIPNetworks.Clear();
    o.KnownProxies.Clear();
});

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddPolicy("Frontend", p => p.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();

if (command is "migrate" or "create-admin")
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    var init = scope.ServiceProvider.GetRequiredService<DbInitializer>();
    await init.SeedAsync();
    if (command == "migrate") { Console.WriteLine("Database is up to date."); return; }

    string? Arg(string name) { var i = Array.IndexOf(args, name); return i >= 0 && i + 1 < args.Length ? args[i + 1] : null; }
    var userName = Arg("--username") ?? "admin";
    var fullName = Arg("--name") ?? "Administrator";
    var password = Environment.GetEnvironmentVariable("IVF_ADMIN_PASSWORD") ?? ReadSecret($"Password for {userName}: ");
    if (!IVF.Application.Common.PasswordRules.IsAcceptable(password))
    {
        Console.Error.WriteLine("Use at least 8 characters with letters and numbers.");
        Environment.ExitCode = 1;
        return;
    }
    var error = await init.CreateAdminAsync(userName, fullName, password);
    Console.WriteLine(error ?? $"Admin {userName} created.");
    if (error != null) Environment.ExitCode = 1;
    return;
}

using (var scope = app.Services.CreateScope())
{
    if (app.Configuration.GetValue("Database:MigrateOnStartup", false))
        await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.MigrateAsync();
    await scope.ServiceProvider.GetRequiredService<DbInitializer>().SeedAsync();
}

if (proxySecretBytes == null)
    app.Logger.LogWarning("ForwardedHeaders:ProxySecret is not set (or shorter than 32 characters); X-Forwarded-For is ignored.");
if (!app.Services.CreateScope().ServiceProvider.GetRequiredService<IOtpSender>().IsEnabled)
    app.Logger.LogWarning("WhatsApp:ApiKey is not set: patient sign-in codes are {Mode}.",
        app.Environment.IsDevelopment() ? "shown on the page (Development only)" : "NOT sent, so patients cannot sign in");

app.Use(async (context, next) =>
{
    var headers = context.Request.Headers;
    var trusted = proxySecretBytes != null
        && headers.TryGetValue(ProxySecretHeader, out var presented)
        && CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(presented.ToString()), proxySecretBytes);
    headers.Remove(ProxySecretHeader);
    if (!trusted)
    {
        headers.Remove("X-Forwarded-For");
        headers.Remove("X-Forwarded-Proto");
        headers.Remove("X-Forwarded-Host");
    }
    await next();
});
app.UseForwardedHeaders();
app.UseExceptionHandler("/error");

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
else
{
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.UseRouting();
app.UseCors("Frontend");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

app.MapHealthChecks("/health", new Microsoft.AspNetCore.Diagnostics.HealthChecks.HealthCheckOptions { Predicate = _ => false })
    .AllowAnonymous().DisableRateLimiting();
app.MapHealthChecks("/health/ready", new Microsoft.AspNetCore.Diagnostics.HealthChecks.HealthCheckOptions { Predicate = c => c.Tags.Contains("ready") })
    .AllowAnonymous().DisableRateLimiting();

app.Map("/error", (HttpContext context) =>
{
    var error = context.Features.Get<Microsoft.AspNetCore.Diagnostics.IExceptionHandlerFeature>()?.Error;
    if (error is BadHttpRequestException bad)
    {
        context.Response.StatusCode = bad.StatusCode;
        return Results.Json(new
        {
            message = bad.StatusCode == StatusCodes.Status413PayloadTooLarge ? "الملف كبير جداً. / The file is too large." : "The request could not be read."
        }, statusCode: bad.StatusCode);
    }
    return Results.Json(new
    {
        message = "حدث خطأ غير متوقع. / An unexpected error occurred.",
        detail = app.Environment.IsDevelopment() ? error?.ToString() : null
    }, statusCode: StatusCodes.Status500InternalServerError);
}).AllowAnonymous();

app.Run();

static string ReadSecret(string prompt)
{
    Console.Write(prompt);
    if (Console.IsInputRedirected) return Console.ReadLine() ?? "";
    var sb = new StringBuilder();
    while (true)
    {
        var key = Console.ReadKey(intercept: true);
        if (key.Key == ConsoleKey.Enter) break;
        if (key.Key == ConsoleKey.Backspace) { if (sb.Length > 0) sb.Length--; continue; }
        sb.Append(key.KeyChar);
    }
    Console.WriteLine();
    return sb.ToString();
}
