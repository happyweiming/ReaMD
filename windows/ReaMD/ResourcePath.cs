namespace ReaMD;

internal static class ResourcePath
{
    internal static string ResolvePhysicalPath(string path)
    {
        string fullPath = Path.GetFullPath(path);
        string root = Path.GetPathRoot(fullPath)!;
        string current = root;
        string remainder = fullPath[root.Length..];
        string[] components = remainder.Split(
            [Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar],
            StringSplitOptions.RemoveEmptyEntries);

        foreach (string component in components)
        {
            current = Path.Combine(current, component);
            var attributes = File.GetAttributes(current);
            if (!attributes.HasFlag(FileAttributes.ReparsePoint)) continue;
            FileSystemInfo info = File.Exists(current)
                ? new FileInfo(current)
                : new DirectoryInfo(current);
            var resolved = info.ResolveLinkTarget(returnFinalTarget: true);
            if (resolved is not null) current = resolved.FullName;
        }
        return current;
    }

    internal static bool IsDescendant(string target, string root)
    {
        string rootPath = Path.GetFullPath(root);
        string prefix = rootPath.EndsWith(Path.DirectorySeparatorChar) ? rootPath : rootPath + Path.DirectorySeparatorChar;
        return target.StartsWith(prefix, StringComparison.OrdinalIgnoreCase);
    }
}
