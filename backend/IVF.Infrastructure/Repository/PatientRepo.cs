using IVF.Domain.Constants;
using IVF.Domain.IRepositories;
using IVF.Domain.Models;
using IVF.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace IVF.Infrastructure.Repository;

public class PatientRepo(AppDbContext db) : IPatientRepo
{
    public async Task<(List<Patient> Items, int Total)> GetPagedAsync(PatientQuery q)
    {
        var query = db.Patients.AsNoTracking().AsQueryable();
        if (q.Status is { } status) query = query.Where(p => p.Status == status);
        if (!string.IsNullOrWhiteSpace(q.Search))
        {
            var s = q.Search.Trim();
            var digits = new string(s.Where(char.IsDigit).ToArray());
            query = query.Where(p =>
                (p.FirstName != null && p.FirstName.Contains(s)) ||
                (p.LastName != null && p.LastName.Contains(s)) ||
                (p.PartnerName != null && p.PartnerName.Contains(s)) ||
                (digits.Length >= 3 && p.Phone.Contains(digits)));
        }

        var total = await query.CountAsync();
        var items = await query
            .Include(p => p.User).Include(p => p.Procedure).Include(p => p.RequestType)
            // Waiting requests first, newest within each.
            .OrderByDescending(p => p.SubmittedAt ?? p.CreatedAt)
            .Skip((q.Page - 1) * q.PageSize).Take(q.PageSize)
            .ToListAsync();
        return (items, total);
    }

    public Task<List<PatientStatusCount>> CountByStatusAsync() =>
        db.Patients.GroupBy(p => p.Status).Select(g => new PatientStatusCount(g.Key, g.Count())).ToListAsync();

    public Task<int> CountCreatedSinceAsync(DateTime since) => db.Patients.CountAsync(p => p.CreatedAt >= since);

    public Task<int> CountSubmittedSinceAsync(DateTime since) => db.Patients.CountAsync(p => p.SubmittedAt >= since);

    public Task<Patient?> GetDetailAsync(int id) =>
        db.Patients
            .Include(p => p.User)
            .Include(p => p.Procedure).Include(p => p.RequestType)
            .Include(p => p.Files.Where(f => f.ReplacedAt == null))
            .Include(p => p.History.OrderByDescending(h => h.At))
            .AsSplitQuery()
            .FirstOrDefaultAsync(p => p.Id == id);

    public Task<Patient?> GetByIdAsync(int id) => db.Patients.Include(p => p.User).FirstOrDefaultAsync(p => p.Id == id);

    public Task<Patient?> GetByUserIdAsync(string userId, bool withFiles = false)
    {
        IQueryable<Patient> q = db.Patients.Include(p => p.Procedure).Include(p => p.RequestType);
        if (withFiles) q = q.Include(p => p.Files.Where(f => f.ReplacedAt == null));
        return q.FirstOrDefaultAsync(p => p.UserId == userId);
    }

    public Task<bool> PhoneExistsAsync(string phone) => db.Patients.AnyAsync(p => p.Phone == phone);
    public Task<Patient?> GetByPhoneAsync(string phone) => db.Patients.FirstOrDefaultAsync(p => p.Phone == phone);

    public async Task AddAsync(Patient patient) => await db.Patients.AddAsync(patient);
    public async Task AddFileAsync(PatientFile file) => await db.PatientFiles.AddAsync(file);
    public async Task AddHistoryAsync(PatientHistory entry) => await db.PatientHistory.AddAsync(entry);

    public Task<PatientFile?> GetFileAsync(int patientId, int fileId) =>
        db.PatientFiles.AsNoTracking().FirstOrDefaultAsync(f => f.Id == fileId && f.PatientId == patientId);

    public Task<List<PatientFile>> GetCurrentFilesAsync(int patientId) =>
        db.PatientFiles.Where(f => f.PatientId == patientId && f.ReplacedAt == null).ToListAsync();

    public Task SaveChangesAsync() => db.SaveChangesAsync();
}
