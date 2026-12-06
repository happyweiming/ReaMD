namespace ReaMD;

public static class ErrorLogger
{
    private static readonly string? path = Environment.GetEnvironmentVariable("REAMD_ERROR_LOG");

    public static bool Enabled => path is not null;

    public static void Info(string message)
    {
        if (path is null) return;
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.AppendAllText(path, $"{DateTimeOffset.Now:O} {message}{Environment.NewLine}");
    }

    public static void Error(Exception error)
    {
        Info(error.ToString());
    }
}
