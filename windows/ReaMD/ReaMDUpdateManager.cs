using System.Net;
using System.Security.Cryptography;
using Velopack;
using Velopack.Sources;

namespace ReaMD;

public enum UpdateStatus
{
    NotInstalled,
    Portable,
    UpToDate,
    Available,
    Ready,
    Failed,
}

public sealed record UpdateCheckResult(UpdateStatus Status, UpdateInfo? Update = null, string? Message = null);

public sealed class ReaMDUpdateManager(IUpdateSource source, string updateAssetBaseUrl) : UpdateManager(
    source,
    new UpdateOptions
    {
        AllowVersionDowngrade = false,
        MaximumDeltasBeforeFallback = 0,
    })
{
    private static readonly HttpClient HttpClient = new() { Timeout = TimeSpan.FromSeconds(45) };

    public string UpdateAssetBaseUrl { get; } = updateAssetBaseUrl.TrimEnd('/');

    public bool CanUpdate => IsInstalled && !IsPortable;

    public async Task<UpdateCheckResult> CheckAsync(CancellationToken cancellationToken = default)
    {
        if (!CanUpdate)
        {
            var status = IsPortable ? UpdateStatus.Portable : UpdateStatus.NotInstalled;
            return new UpdateCheckResult(status, Message: "当前便携安装不支持应用内更新，请重新下载 Setup。");
        }

        try
        {
            var update = await CheckForUpdatesSafeAsync(cancellationToken);
            if (update is null)
                return new UpdateCheckResult(UpdateStatus.UpToDate);
            if (update.IsDowngrade)
                throw new UpdateManifestVerificationException("更新服务返回了较低版本，已阻止降级。");

            var asset = update.TargetFullRelease;
            if (string.IsNullOrEmpty(asset.SHA256))
                throw new UpdateManifestVerificationException("更新包缺少 SHA-256 校验值。");
            var manifestAddress = $"{UpdateAssetBaseUrl}/windows-update-manifest.json";
            var manifest = await ReadLimitedAsync(manifestAddress, 64 * 1024, cancellationToken);
            var signature = await ReadLimitedAsync($"{manifestAddress}.sig", 128, cancellationToken);

            UpdateManifestVerifier.Verify(
                manifest,
                signature,
                new UpdateVerificationExpectations(
                    "stable",
                    $"v{asset.Version}",
                    asset.Version.ToString(),
                    asset.FileName,
                    ParsePackageHash(asset.SHA256)),
                UpdateSigningKeys.Windows);

            return new UpdateCheckResult(UpdateStatus.Available, update);
        }
        catch (UpdateManifestVerificationException error)
        {
            return new UpdateCheckResult(UpdateStatus.Failed, Message: error.Message);
        }
        catch (HttpRequestException)
        {
            return new UpdateCheckResult(UpdateStatus.Failed, Message: "无法检查更新，请检查网络后重试。");
        }
        catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return new UpdateCheckResult(UpdateStatus.Failed, Message: "更新服务暂时繁忙，请稍后重试。");
        }
        catch (OperationCanceledException)
        {
            return new UpdateCheckResult(UpdateStatus.Failed, Message: "已取消检查更新。");
        }
        catch (Exception error)
        {
            ErrorLogger.Error(error);
            return new UpdateCheckResult(UpdateStatus.Failed, Message: "检查更新时发生未知错误。");
        }
    }

    public async Task<UpdateCheckResult> DownloadAndVerifyAsync(
        UpdateInfo update,
        Action<int>? progress,
        CancellationToken cancellationToken = default)
    {
        var asset = update.TargetFullRelease;
        try
        {
            await DownloadUpdatesAsync(update, progress, cancellationToken);
            var packagePath = Path.Combine(Locator.PackagesDir ?? throw new InvalidOperationException("无法定位更新包目录。"), asset.FileName);
            await using var package = File.OpenRead(packagePath);
            var packageHash = await SHA256.HashDataAsync(package, cancellationToken);

            var manifestAddress = $"{UpdateAssetBaseUrl}/windows-update-manifest.json";
            var manifest = await ReadLimitedAsync(manifestAddress, 64 * 1024, cancellationToken);
            var signature = await ReadLimitedAsync($"{manifestAddress}.sig", 128, cancellationToken);

            UpdateManifestVerifier.Verify(
                manifest,
                signature,
                new UpdateVerificationExpectations("stable", $"v{asset.Version}", asset.Version.ToString(), asset.FileName, packageHash),
                UpdateSigningKeys.Windows);

            return new UpdateCheckResult(UpdateStatus.Ready, update);
        }
        catch (UpdateManifestVerificationException error)
        {
            return new UpdateCheckResult(UpdateStatus.Failed, update, error.Message);
        }
        catch (OperationCanceledException)
        {
            return new UpdateCheckResult(UpdateStatus.Failed, update, "更新已取消，当前版本未发生变化。");
        }
        catch (Exception error)
        {
            ErrorLogger.Error(error);
            return new UpdateCheckResult(UpdateStatus.Failed, update, "下载更新失败，当前版本未发生变化。");
        }
    }

    public void InstallAndRestart(UpdateInfo update) => ApplyUpdatesAndRestart(update.TargetFullRelease);

    private async Task<UpdateInfo?> CheckForUpdatesSafeAsync(CancellationToken cancellationToken)
    {
        using var linkedCancellation = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        var checkTask = CheckForUpdatesAsync();
        await Task.WhenAny(checkTask, Task.Delay(Timeout.Infinite, linkedCancellation.Token));
        cancellationToken.ThrowIfCancellationRequested();
        return await checkTask;
    }

    private static byte[] ParsePackageHash(string value)
    {
        try
        {
            return Convert.FromHexString(value);
        }
        catch (FormatException)
        {
            throw new UpdateManifestVerificationException("更新包 SHA-256 校验值格式无效。");
        }
    }

    private static async Task<byte[]> ReadLimitedAsync(string url, int maximumBytes, CancellationToken cancellationToken)
    {
        using var response = await HttpClient.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException($"更新清单返回 HTTP {(int)response.StatusCode}。");

        if (response.Content.Headers.ContentLength > maximumBytes)
            throw new UpdateManifestVerificationException("更新清单超过允许大小。");

        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var buffer = new MemoryStream();
        var chunk = new byte[8192];
        int read;
        while ((read = await stream.ReadAsync(chunk, cancellationToken)) > 0)
        {
            if (buffer.Length + read > maximumBytes)
                throw new UpdateManifestVerificationException("更新清单超过允许大小。");
            buffer.Write(chunk, 0, read);
        }

        return buffer.ToArray();
    }
}
