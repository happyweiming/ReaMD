using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using NSec.Cryptography;

namespace ReaMD;

public sealed record UpdateSigningKey(string KeyId, byte[] PublicKey);

public sealed record UpdateVerificationExpectations(
    string Channel,
    string ReleaseTag,
    string Version,
    string PackageFileName,
    byte[] PackageSha256);

public sealed record VerifiedUpdateManifest(
    string KeyId,
    string ReleaseTag,
    string Version,
    string PackageFileName);

public sealed class UpdateManifestVerificationException(string message) : Exception(message);

public static partial class UpdateManifestVerifier
{
    private const int MaximumManifestBytes = 64 * 1024;
    private const string ExpectedSchema = "readmd.windows-update/1";

    [GeneratedRegex(@"^v?[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$")]
    private static partial Regex ReleaseTagPattern();

    [GeneratedRegex(@"^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$")]
    private static partial Regex VersionPattern();

    public static VerifiedUpdateManifest Verify(
        ReadOnlySpan<byte> manifestBytes,
        ReadOnlySpan<byte> signatureBytes,
        UpdateVerificationExpectations expectations,
        IReadOnlyCollection<UpdateSigningKey> trustedKeys)
    {
        if (manifestBytes.Length is 0 or > MaximumManifestBytes)
            throw new UpdateManifestVerificationException("更新清单大小无效。");
        if (signatureBytes.Length != SignatureAlgorithm.Ed25519.SignatureSize)
            throw new UpdateManifestVerificationException("更新清单签名长度无效。");
        if (trustedKeys.Count == 0)
            throw new UpdateManifestVerificationException("应用没有可用的更新签名公钥。");

        using var envelope = JsonDocument.Parse(manifestBytes);
        if (!envelope.RootElement.TryGetProperty("keyId", out var keyIdElement) ||
            keyIdElement.ValueKind != JsonValueType.String)
        {
            throw new UpdateManifestVerificationException("更新清单缺少有效的 keyId。");
        }

        var keyId = keyIdElement.GetString() ?? "";
        var signingKey = trustedKeys.FirstOrDefault(key => key.KeyId == keyId);
        if (signingKey is null)
            throw new UpdateManifestVerificationException("更新清单签名密钥不受信任。");

        var algorithm = SignatureAlgorithm.Ed25519;
        if (signingKey.PublicKey.Length != 32)
            throw new UpdateManifestVerificationException("应用配置的更新签名公钥长度无效。");
        PublicKey publicKey;
        try
        {
            publicKey = PublicKey.Import(algorithm, signingKey.PublicKey, KeyBlobFormat.RawPublicKey);
        }
        catch (CryptographicException)
        {
            throw new UpdateManifestVerificationException("应用配置的更新签名公钥无效。");
        }
        var signature = Signature.FromRawBlob(signatureBytes);
        if (!algorithm.Verify(publicKey, manifestBytes, signature))
            throw new UpdateManifestVerificationException("更新清单签名验证失败。");

        var manifest = JsonSerializer.Deserialize<UpdateManifestDocument>(
            manifestBytes,
            new JsonSerializerOptions
            {
               PropertyNameCaseInsensitive = false,
               ReadCommentHandling = JsonCommentHandling.Disallow,
               UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
            }) ?? throw new UpdateManifestVerificationException("更新清单格式无效。");

        if (manifest.SchemaVersion != ExpectedSchema || manifest.Channel != expectations.Channel)
            throw new UpdateManifestVerificationException("更新清单通道或版本不匹配。");
        if (!ReleaseTagPattern().IsMatch(manifest.ReleaseTag) || manifest.ReleaseTag != expectations.ReleaseTag)
            throw new UpdateManifestVerificationException("更新清单 Release 标签不匹配。");
        if (!VersionPattern().IsMatch(manifest.Version) || manifest.Version != expectations.Version)
            throw new UpdateManifestVerificationException("更新清单版本号不匹配。");
        if (Path.GetFileName(manifest.PackageFileName) != manifest.PackageFileName ||
            manifest.PackageFileName != expectations.PackageFileName)
            throw new UpdateManifestVerificationException("更新包文件名不匹配。");
        if (!TryParseSha256(manifest.PackageSha256, out var manifestHash) ||
            !CryptographicOperations.FixedTimeEquals(manifestHash, expectations.PackageSha256))
        {
            throw new UpdateManifestVerificationException("更新包 SHA-256 校验失败。");
        }

        return new VerifiedUpdateManifest(signingKey.KeyId, manifest.ReleaseTag, manifest.Version, manifest.PackageFileName);
    }

    private static bool TryParseSha256(string value, out byte[] hash)
    {
        hash = [];
        if (value.Length != 64 || !value.All(Uri.IsHexDigit))
            return false;

        try
        {
            hash = Convert.FromHexString(value);
            return true;
        }
        catch (FormatException)
        {
            return false;
        }
    }

    private sealed record UpdateManifestDocument(
        [property: JsonPropertyName("schemaVersion")] string SchemaVersion,
        [property: JsonPropertyName("channel")] string Channel,
        [property: JsonPropertyName("releaseTag")] string ReleaseTag,
        [property: JsonPropertyName("version")] string Version,
        [property: JsonPropertyName("packageFileName")] string PackageFileName,
        [property: JsonPropertyName("packageSha256")] string PackageSha256,
        [property: JsonPropertyName("keyId")] string KeyId);
}
