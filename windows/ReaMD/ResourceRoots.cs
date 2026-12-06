namespace ReaMD;

public sealed record ResourceContent(byte[] Data, string MimeType);

public sealed class ResourceRoots
{
    private sealed class RootEntry
    {
        public required string Url { get; init; }
        public required int References { get; set; }
    }

    private readonly Dictionary<string, RootEntry> entries = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, string> identifiersByRootPath = new(StringComparer.OrdinalIgnoreCase);

    public int DocumentRootCount => entries.Keys.Count(key => key != "app");
    public int DocumentReferenceCount => entries.Where(entry => entry.Key != "app").Sum(entry => entry.Value.References);

    public string RegisterApplicationRoot(string webRoot)
    {
        entries["app"] = new RootEntry { Url = webRoot, References = 1 };
        return "mdreader://app/index.html";
    }

    public string RegisterDocumentRoot(string filePath)
    {
        string root = Path.GetFullPath(Path.GetDirectoryName(filePath)!);
        if (identifiersByRootPath.TryGetValue(root, out string? existing))
        {
            entries[existing].References += 1;
            return $"mdreader://{existing}/";
        }

        string identifier = Guid.NewGuid().ToString("N");
        identifiersByRootPath[root] = identifier;
        entries[identifier] = new RootEntry { Url = root, References = 1 };
        return $"mdreader://{identifier}/";
    }

    public void ReleaseDocumentRoot(string baseURL)
    {
        var uri = new Uri(baseURL);
        if (uri.Host == "app" || !entries.TryGetValue(uri.Host, out RootEntry? entry)) return;
        entry.References -= 1;
        if (entry.References > 0) return;
        entries.Remove(uri.Host);
        foreach (string rootPath in identifiersByRootPath.Where(pair => pair.Value == uri.Host).Select(pair => pair.Key).ToArray())
        {
            identifiersByRootPath.Remove(rootPath);
        }
    }

    public async Task<ResourceContent> ReadAsync(string requestURL)
    {
        var uri = new Uri(requestURL);
        if (!entries.TryGetValue(uri.Host, out RootEntry? entry)) throw new FileNotFoundException();
        string relativePath = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/'));
        if (relativePath.Length == 0) throw new FileNotFoundException();
        string target = Path.GetFullPath(Path.Combine(entry.Url, relativePath));
        target = ResolveLinkTarget(target);
        if (!IsDescendant(target, entry.Url)) throw new UnauthorizedAccessException();

        return await Task.Run(() =>
        {
            var file = new FileInfo(target);
            if (!file.Exists) throw new FileNotFoundException();
            if (file.Length > 20 * 1024 * 1024) throw new IOException("Resource exceeds 20 MiB");
            string mimeType = file.Extension.ToLowerInvariant() switch
            {
                ".html" => "text/html; charset=utf-8",
                ".js" => "application/javascript; charset=utf-8",
                ".css" => "text/css; charset=utf-8",
                ".json" => "application/json; charset=utf-8",
                ".svg" => "image/svg+xml",
                ".png" => "image/png",
                ".jpg" or ".jpeg" => "image/jpeg",
                ".gif" => "image/gif",
                ".webp" => "image/webp",
                ".woff" => "font/woff",
                ".woff2" => "font/woff2",
                _ => "application/octet-stream",
            };
            return new ResourceContent(File.ReadAllBytes(target), mimeType);
        });
    }

    private static string ResolveLinkTarget(string target)
    {
        var attributes = File.GetAttributes(target);
        if (!attributes.HasFlag(FileAttributes.ReparsePoint)) return target;
        return File.ResolveLinkTarget(target, true)?.FullName ?? target;
    }

    private static bool IsDescendant(string target, string root)
    {
        string rootPath = Path.GetFullPath(root);
        string prefix = rootPath.EndsWith(Path.DirectorySeparatorChar) ? rootPath : rootPath + Path.DirectorySeparatorChar;
        return target.StartsWith(prefix, StringComparison.OrdinalIgnoreCase);
    }
}
