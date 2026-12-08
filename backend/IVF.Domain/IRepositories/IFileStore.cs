namespace IVF.Domain.IRepositories;

// Where uploaded bytes live. Local disk today (a Docker volume on the VPS);
// this is the only seam to change for object storage later.
public interface IFileStore
{
    // Writes the stream under a new random name and returns it.
    Task<string> SaveAsync(Stream content, CancellationToken ct = default);
    Stream? OpenRead(string storedName);
    void Delete(string storedName);
}
