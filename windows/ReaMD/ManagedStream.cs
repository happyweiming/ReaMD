namespace ReaMD;

public sealed class ManagedStream : Stream
{
    private readonly Stream inner;

    public ManagedStream(Stream inner)
    {
        this.inner = inner;
    }

    public override bool CanRead => inner.CanRead;
    public override bool CanSeek => inner.CanSeek;
    public override bool CanWrite => inner.CanWrite;
    public override long Length => inner.Length;
    public override long Position { get => inner.Position; set => inner.Position = value; }
    public override void Flush() => inner.Flush();
    public override long Seek(long offset, SeekOrigin origin) => inner.Seek(offset, origin);
    public override void SetLength(long value) => inner.SetLength(value);
    public override void Write(byte[] buffer, int offset, int count) => inner.Write(buffer, offset, count);

    public override int Read(byte[] buffer, int offset, int count)
    {
        try
        {
            int read = inner.Read(buffer, offset, count);
            if (read == 0) Dispose(true);
            return read;
        }
        catch
        {
            Dispose(true);
            throw;
        }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) inner.Dispose();
        base.Dispose(disposing);
    }
}
