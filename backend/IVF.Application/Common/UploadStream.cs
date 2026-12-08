namespace IVF.Application.Common;

// A read-only stream that first replays the bytes already read to sniff the
// file type, then continues from the source, and refuses to run past a size
// cap (a request body can't be trusted to match its Content-Length).
public sealed class UploadStream(byte[] head, int headLength, Stream rest, long maxBytes) : Stream
{
    private int _headPos;
    public long BytesRead { get; private set; }

    public override int Read(byte[] buffer, int offset, int count) => ReadAsync(buffer, offset, count).GetAwaiter().GetResult();

    public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken ct = default)
    {
        int n;
        if (_headPos < headLength)
        {
            n = Math.Min(buffer.Length, headLength - _headPos);
            head.AsMemory(_headPos, n).CopyTo(buffer);
            _headPos += n;
        }
        else
        {
            n = await rest.ReadAsync(buffer, ct);
        }
        BytesRead += n;
        if (BytesRead > maxBytes) throw new FileTooLargeException();
        return n;
    }

    public override Task<int> ReadAsync(byte[] buffer, int offset, int count, CancellationToken ct) =>
        ReadAsync(buffer.AsMemory(offset, count), ct).AsTask();

    public override bool CanRead => true;
    public override bool CanSeek => false;
    public override bool CanWrite => false;
    public override long Length => throw new NotSupportedException();
    public override long Position { get => BytesRead; set => throw new NotSupportedException(); }
    public override void Flush() { }
    public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
    public override void SetLength(long value) => throw new NotSupportedException();
    public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();

    // Reads up to `size` bytes (fewer only at end of stream).
    public static async Task<(byte[] Buffer, int Length)> ReadHeadAsync(Stream source, int size, CancellationToken ct)
    {
        var buf = new byte[size];
        var total = 0;
        while (total < size)
        {
            var n = await source.ReadAsync(buf.AsMemory(total, size - total), ct);
            if (n == 0) break;
            total += n;
        }
        return (buf, total);
    }
}

public sealed class FileTooLargeException : Exception;
