using IVF.Domain.Constants;
using IVF.Domain.Models;

namespace IVF.Domain.IRepositories;

public record PatientQuery(string? Search, RequestStatus? Status, int Page, int PageSize);

public record PatientStatusCount(RequestStatus Status, int Count);

public interface IPatientRepo
{
    Task<(List<Patient> Items, int Total)> GetPagedAsync(PatientQuery query);
    Task<List<PatientStatusCount>> CountByStatusAsync();
    Task<int> CountCreatedSinceAsync(DateTime since);
    Task<int> CountSubmittedSinceAsync(DateTime since);

    // With lookups, current files and history.
    Task<Patient?> GetDetailAsync(int id);
    Task<Patient?> GetByIdAsync(int id);
    Task<Patient?> GetByUserIdAsync(string userId, bool withFiles = false);
    Task<bool> PhoneExistsAsync(string phone);
    Task<Patient?> GetByPhoneAsync(string phone);

    Task AddAsync(Patient patient);
    Task AddFileAsync(PatientFile file);
    Task AddHistoryAsync(PatientHistory entry);
    Task<PatientFile?> GetFileAsync(int patientId, int fileId);
    Task<List<PatientFile>> GetCurrentFilesAsync(int patientId);
    Task SaveChangesAsync();
}
