using System.Security.Cryptography;
using IVF.Domain.IRepositories;

namespace IVF.Infrastructure.Storage;

// Files on local disk, under a root outside any served folder. Names are 32
// random hex characters with no extension, so a stored name can never be a
// path, and nothing here ever takes a name from the user.
public class LocalFileStore : IFileStore
{
    private readonly string _root;

    public LocalFileStore(string root)
    {
        _root = Path.GetFullPath(root);
        Directory.CreateDirectory(_root);
    }

    public async Task<string> SaveAsync(Stream content, CancellationToken ct = default)
    {
        var name = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        var path = PathOf(name)!;
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        try
        {
            await using var file = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, useAsync: true);
            await content.CopyToAsync(file, ct);
        }
        catch
        {
            File.Delete(path);
            throw;
        }
        return name;
    }

    public Stream? OpenRead(string storedName)
    {
        var path = PathOf(storedName);
        return path != null && File.Exists(path)
            ? new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, useAsync: true)
            : null;
    }

    public void Delete(string storedName)
    {
        var path = PathOf(storedName);
        if (path != null && File.Exists(path)) File.Delete(path);
    }

    // Two-level fan-out (ab/abcdef...) keeps any one folder small.
    private string? PathOf(string name)
    {
        if (name.Length != 32 || !name.All(Uri.IsHexDigit)) return null;
        return Path.Combine(_root, name[..2], name);
    }
}
