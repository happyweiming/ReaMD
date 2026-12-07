using System.Windows.Forms;
using Velopack;

namespace ReaMD;

public sealed class UpdateDialog : Form
{
    private readonly ReaMDUpdateManager updateManager;
    private readonly Label statusLabel = new() { AutoSize = false, Dock = DockStyle.Top, Height = 54, Padding = new Padding(12) };
    private readonly ProgressBar progressBar = new() { Dock = DockStyle.Top, Height = 20, Style = ProgressBarStyle.Continuous };
    private readonly Button downloadButton = new() { Text = "下载更新", Enabled = false, Width = 104 };
    private readonly Button installButton = new() { Text = "更新并重启", Enabled = false, Width = 112 };
    private readonly Button closeButton = new() { Text = "关闭", Width = 76, DialogResult = DialogResult.Cancel };
    private readonly CancellationTokenSource cancellation = new();
    private UpdateInfo? pendingUpdate;
    private bool working;
    private bool closing;

    public UpdateDialog(ReaMDUpdateManager updateManager)
    {
        this.updateManager = updateManager;
        Text = "ReaMD 更新";
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        ShowInTaskbar = false;
        ClientSize = new Size(460, 176);
        StartPosition = FormStartPosition.CenterParent;
        CancelButton = closeButton;

        var buttons = new FlowLayoutPanel
        {
            Dock = DockStyle.Bottom,
            FlowDirection = FlowDirection.RightToLeft,
            Height = 48,
            Padding = new Padding(10, 6, 10, 6),
        };
        buttons.Controls.Add(installButton);
        buttons.Controls.Add(downloadButton);
        buttons.Controls.Add(closeButton);
        Controls.Add(progressBar);
        Controls.Add(statusLabel);
        Controls.Add(buttons);

        downloadButton.Click += DownloadButton_Click;
        installButton.Click += InstallButton_Click;
        FormClosing += (_, _) =>
        {
            closing = true;
            cancellation.Cancel();
        };
        Shown += async (_, _) => await CheckAsync();
    }

    private async Task CheckAsync()
    {
        await RunAsync(async () =>
        {
            SetStatus("正在检查更新…");
            var result = await updateManager.CheckAsync(cancellation.Token);
            Apply(result);
        });
    }

    private async void DownloadButton_Click(object? sender, EventArgs e)
    {
        if (pendingUpdate is null)
            return;

        var update = pendingUpdate;
        await RunAsync(async () =>
        {
            SetStatus("正在下载更新…");
            var result = await updateManager.DownloadAndVerifyAsync(
                update,
                value => SafeSetProgress(Math.Clamp(value, 0, 100)),
                cancellation.Token);
            Apply(result);
        });
    }

    private void InstallButton_Click(object? sender, EventArgs e)
    {
        if (closing || pendingUpdate is null)
            return;

        var confirmation = MessageBox.Show(
            this,
            "更新将重启 ReaMD。当前打开的标签会关闭，但磁盘上的 Markdown 文件不会被修改。是否继续？",
            "确认更新",
            MessageBoxButtons.YesNo,
            MessageBoxIcon.Information);
        if (confirmation != DialogResult.Yes || closing)
            return;

        SetStatus("正在应用更新…");
        updateManager.InstallAndRestart(pendingUpdate);
    }

    private void Apply(UpdateCheckResult result)
    {
        if (closing || IsDisposed)
            return;

        pendingUpdate = result.Update;
        SafeSetProgress(result.Status switch
        {
            UpdateStatus.Available => 0,
            UpdateStatus.Ready => 100,
            _ => progressBar.Value,
        });
        downloadButton.Enabled = result.Status == UpdateStatus.Available;
        installButton.Enabled = result.Status == UpdateStatus.Ready;

        string message = result.Status switch
        {
            UpdateStatus.UpToDate => $"当前已是最新版本：{updateManager.CurrentVersion}",
            UpdateStatus.Available => $"发现新版本：{result.Update!.TargetFullRelease.Version}",
            UpdateStatus.Ready => "更新包已通过独立签名和 SHA-256 校验，可以安装。",
            UpdateStatus.Portable => result.Message ?? "便携版请重新下载 Setup 更新。",
            UpdateStatus.NotInstalled => result.Message ?? "当前实例不是由 Setup 安装的，无法应用内更新。",
            _ => result.Message ?? "检查更新失败，当前版本未发生变化。",
        };
        SetStatus(message);
    }

    private async Task RunAsync(Func<Task> action)
    {
        if (working || closing)
            return;

        working = true;
        downloadButton.Enabled = false;
        installButton.Enabled = false;
        try
        {
            await action();
        }
        finally
        {
            working = false;
        }
    }

    private void SafeSetProgress(int value)
    {
        if (closing || IsDisposed)
            return;

        try
        {
            if (InvokeRequired)
            {
                BeginInvoke(new Action(() => progressBar.Value = value));
            }
            else
            {
                progressBar.Value = value;
            }
        }
        catch (ObjectDisposedException)
        {
        }
        catch (InvalidOperationException)
        {
        }
    }

    private void SetStatus(string message)
    {
        if (!closing && !IsDisposed)
        {
            statusLabel.Text = message;
        }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            cancellation.Cancel();
            cancellation.Dispose();
        }

        base.Dispose(disposing);
    }
}
