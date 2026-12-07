using System.Text;
using NSec.Cryptography;
using ReaMD;
using Xunit;

namespace ReaMD.Tests;

public class UpdateManifestVerifierTests
{
    private const string ExpectedVersion = "0.2.5";
    private const string ExpectedTag = "v0.2.5";
    private const string ExpectedFile = "com.liweiming.readmd-0.2.5-full.nupkg";
    private readonly byte[] packageHash = Convert.FromHexString(new string('a', 64));

    [Fact]
    public void Verify_AcceptsSignatureAndMatchingAssets()
    {
        var (publicKey, privateKey) = CreateKeys();
        var manifest = CreateManifest(ExpectedVersion, ExpectedFile, Convert.ToHexStringLower(packageHash));
        var result = UpdateManifestVerifier.Verify(
            manifest,
            Sign(privateKey, manifest),
            Expectations(),
            [new UpdateSigningKey("test-key", publicKey)]);

        Assert.Equal("test-key", result.KeyId);
        Assert.Equal(ExpectedTag, result.ReleaseTag);
    }

    [Fact]
    public void Verify_RejectsTamperedManifest()
    {
        var (publicKey, privateKey) = CreateKeys();
        var manifest = Encoding.UTF8.GetBytes(CreateManifest(ExpectedVersion, ExpectedFile, Convert.ToHexStringLower(packageHash)));
        manifest[^2] = (byte)(manifest[^2] == (byte)'1' ? '2' : '1');

        Assert.Throws<UpdateManifestVerificationException>(() => UpdateManifestVerifier.Verify(
            manifest,
            Sign(privateKey, manifest),
            Expectations(),
            [new UpdateSigningKey("test-key", publicKey)]));
    }

    [Fact]
    public void Verify_RejectsUntrustedKeyId()
    {
        var (publicKey, privateKey) = CreateKeys();
        var (_, otherPublicKey) = CreateKeys();
        var manifest = CreateManifest(ExpectedVersion, ExpectedFile, Convert.ToHexStringLower(packageHash));

        var error = Assert.Throws<UpdateManifestVerificationException>(() => UpdateManifestVerifier.Verify(
            manifest,
            Sign(privateKey, manifest),
            Expectations(),
            [new UpdateSigningKey("different-key", otherPublicKey)]));

        Assert.Contains("不受信任", error.Message);
    }

    [Fact]
    public void Verify_RejectsHashMismatch()
    {
        var (publicKey, privateKey) = CreateKeys();
        var manifest = CreateManifest(ExpectedVersion, ExpectedFile, new string('b', 64));

        Assert.Throws<UpdateManifestVerificationException>(() => UpdateManifestVerifier.Verify(
            manifest,
            Sign(privateKey, manifest),
            Expectations(),
            [new UpdateSigningKey("test-key", publicKey)]));
    }

    [Fact]
    public void Verify_RejectsPackageFileNameMismatch()
    {
        var (publicKey, privateKey) = CreateKeys();
        var manifest = CreateManifest(ExpectedVersion, "../other-0.2.5-full.nupkg", Convert.ToHexStringLower(packageHash));

        var error = Assert.Throws<UpdateManifestVerificationException>(() => UpdateManifestVerifier.Verify(
            manifest,
            Sign(privateKey, manifest),
            Expectations(),
            [new UpdateSigningKey("test-key", publicKey)]));

        Assert.Contains("文件名", error.Message);
    }

    [Fact]
    public void Verify_RejectsOversizedManifest()
    {
        var (publicKey, privateKey) = CreateKeys();
        var manifest = Encoding.UTF8.GetBytes(
            $$"""
              {"schemaVersion":"readmd.windows-update/1","channel":"stable","releaseTag":"{{ExpectedTag}}","version":"{{ExpectedVersion}}","packageFileName":"{{ExpectedFile}}","packageSha256":"{{new string('a', 64)}}","keyId":"test-key","padding":"{{new string('x', 65_536)}}"}
              """);

        Assert.Throws<UpdateManifestVerificationException>(() => UpdateManifestVerifier.Verify(
            manifest,
            Sign(privateKey, manifest),
            Expectations(),
            [new UpdateSigningKey("test-key", publicKey)]));
    }

    private static string CreateManifest(string version, string packageFileName, string sha256) =>
        $$"""
          {"schemaVersion":"readmd.windows-update/1","channel":"stable","releaseTag":"{{ExpectedTag}}","version":"{{version}}","packageFileName":"{{packageFileName}}","packageSha256":"{{sha256}}","keyId":"test-key"}
          """;

    private static UpdateVerificationExpectations Expectations() =>
        new("stable", ExpectedTag, ExpectedVersion, ExpectedFile, packageHash);

    private static (byte[] PublicKey, Key PrivateKey) CreateKeys()
    {
        var algorithm = SignatureAlgorithm.Ed25519;
        var key = Key.Create(algorithm, new KeyCreationParameters { ExportPolicy = KeyExportPolicies.AllowPlaintextExport });
        return (key.Export(algorithm, KeyBlobFormat.RawPublicKey), key);
    }

    private static byte[] Sign(Key privateKey, ReadOnlySpan<byte> manifest)
    {
        var algorithm = SignatureAlgorithm.Ed25519;
        return algorithm.Sign(privateKey, manifest).ToRawBlob();
    }
}
