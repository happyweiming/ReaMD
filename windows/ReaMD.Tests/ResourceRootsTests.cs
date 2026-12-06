using Xunit;

namespace ReaMD.Tests;

public sealed class ResourceRootsTests
{
    [Fact]
    public void SameFolderSharesRootAndReleaseReturnsToZero()
    {
        string folder = CreateTemporaryDirectory();
        try
        {
            string first = Path.Combine(folder, "first.md");
            string second = Path.Combine(folder, "second.md");
            File.WriteAllText(first, "# First");
            File.WriteAllText(second, "# Second");
            var roots = new ResourceRoots();
            string firstRoot = roots.RegisterDocumentRoot(first);
            string secondRoot = roots.RegisterDocumentRoot(second);
            Assert.Equal(firstRoot, secondRoot);
            Assert.Equal(1, roots.DocumentRootCount);
            Assert.Equal(2, roots.DocumentReferenceCount);
            roots.ReleaseDocumentRoot(firstRoot);
            Assert.Equal(1, roots.DocumentReferenceCount);
            roots.ReleaseDocumentRoot(secondRoot);
            Assert.Equal(0, roots.DocumentRootCount);
            Assert.Equal(0, roots.DocumentReferenceCount);
        }
        finally
        {
            Directory.Delete(folder, recursive: true);
        }
    }

    [Fact]
    public async Task RejectsDirectoryLinkEscape()
    {
        string root = CreateTemporaryDirectory();
        string outside = CreateTemporaryDirectory();
        try
        {
            string secret = Path.Combine(outside, "secret.txt");
            File.WriteAllText(secret, "outside");
            Directory.CreateSymbolicLink(Path.Combine(root, "link"), outside);
            string markdown = Path.Combine(root, "document.md");
            File.WriteAllText(markdown, "# Document");
            var roots = new ResourceRoots();
            string baseURL = roots.RegisterDocumentRoot(markdown);
            string request = new Uri(new Uri(baseURL), "link/secret.txt").AbsoluteUri;
            await Assert.ThrowsAsync<UnauthorizedAccessException>(() => roots.ReadAsync(request));
        }
        finally
        {
            Directory.Delete(root, recursive: true);
            Directory.Delete(outside, recursive: true);
        }
    }

    private static string CreateTemporaryDirectory()
    {
        string path = Path.Combine(Path.GetTempPath(), "ReaMD.Tests", Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(path);
        return path;
    }
}
