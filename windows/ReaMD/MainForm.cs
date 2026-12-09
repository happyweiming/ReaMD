using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Velopack.Sources;

namespace ReaMD;

public sealed class MainForm : Form
{
    private const int WmNcLButtonDown = 0x00A1;
    private const int HtCaption = 2;

    [DllImport("user32.dll")]
    private static extern bool ReleaseCapture();

    [DllImport("user32.dll")]
    private static extern IntPtr SendMessage(IntPtr hWnd, int message, IntPtr wParam, IntPtr lParam);

    private readonly ReaMDUpdateManager updateManager = new(
        new GithubSource("https://github.com/happyweiming/ReaMD", accessToken: null, prerelease: false),
        "https://github.com/happyweiming/ReaMD/releases/latest/download");
    private readonly ToolStripMenuItem updateMenuItem = new("检查更新(&U)…");
    private readonly WebView2 webView = new() { Dock = DockStyle.Fill };
    private readonly ResourceRoots roots = new();
    private readonly Dictionary<string, NativeDocument> openedDocuments = new();
    private readonly List<NativeDocument> pendingDocuments = new();
    private readonly HashSet<string> loadingDocumentIDs = new(StringComparer.OrdinalIgnoreCase);
    private readonly string[] startupPaths;
    private readonly bool smokeTest;
    private readonly string preferencesPath;
    private readonly ReaderPreferences preferences;
    private readonly System.Windows.Forms.Timer readyTimer = new() { Interval = 10_000 };
    private bool webReady;

    public MainForm(string[] args)
    {
        startupPaths = args.Where(arg => arg != "--smoke-test").ToArray();
        smokeTest = args.Contains("--smoke-test");
        preferencesPath = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "ReaMD",
            "preferences.json");
        preferences = ReaderPreferences.Load(preferencesPath);

        Text = "ReaMD";
        Width = 1120;
        Height = 780;
        MinimumSize = new Size(720, 480);
        StartPosition = FormStartPosition.CenterScreen;
        KeyPreview = true;
        AllowDrop = true;
        string iconPath = Path.Combine(AppContext.BaseDirectory, "readmd.ico");
        if (File.Exists(iconPath)) Icon = new Icon(iconPath);

        Controls.Add(webView);
        updateMenuItem.Enabled = updateManager.CanUpdate;
        updateMenuItem.Click += (_, _) => ShowUpdateDialog();
        var helpMenu = new ToolStripMenuItem("帮助(&H)");
        helpMenu.DropDownItems.Add(updateMenuItem);
        var menuStrip = new MenuStrip();
        menuStrip.Items.Add(helpMenu);
        MainMenuStrip = menuStrip;
        Controls.Add(menuStrip);
        menuStrip.BringToFront();
        webView.CreationProperties = new CoreWebView2CreationProperties { IsInPrivateModeEnabled = true };
        Shown += async (_, _) => await InitializeAsync();
        DragEnter += MainForm_DragEnter;
        DragDrop += MainForm_DragDrop;
        KeyDown += MainForm_KeyDown;
        readyTimer.Tick += (_, _) =>
        {
            readyTimer.Stop();
            if (!webReady) ShowRetry("页面桥接初始化超时，请重试。");
        };
        if (smokeTest)
        {
            var watchdog = new System.Windows.Forms.Timer { Interval = 20_000 };
            watchdog.Tick += (_, _) =>
            {
                watchdog.Stop();
                ErrorLogger.Info($"Smoke timeout: ready={webReady}, opened={openedDocuments.Count}, pending={pendingDocuments.Count}");
                Environment.ExitCode = 3;
                Close();
            };
            watchdog.Start();
        }
    }

    private async Task InitializeAsync()
    {
        ErrorLogger.Info("InitializeAsync");
        try
        {
            string userDataFolder = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "ReaMD",
                "WebView2");
            var scheme = new CoreWebView2CustomSchemeRegistration("mdreader")
            {
                HasAuthorityComponent = true,
                TreatAsSecure = true,
            };
            var options = new CoreWebView2EnvironmentOptions(
                additionalBrowserArguments: null,
                language: null,
                targetCompatibleBrowserVersion: null,
                allowSingleSignOnUsingOSPrimaryAccount: false,
                customSchemeRegistrations: new List<CoreWebView2CustomSchemeRegistration> { scheme });
            var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: userDataFolder, options: options);
            await webView.EnsureCoreWebView2Async(environment);
            ErrorLogger.Info("WebView2 initialized");
            webView.CoreWebView2.AddWebResourceRequestedFilter("mdreader://*", CoreWebView2WebResourceContext.All);
            webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
            webView.CoreWebView2.Settings.IsStatusBarEnabled = false;
            webView.CoreWebView2.Settings.AreDevToolsEnabled = false;
            webView.CoreWebView2.NavigationStarting += (_, args) =>
            {
                args.Cancel = !args.Uri.StartsWith("mdreader://", StringComparison.OrdinalIgnoreCase);
            };
            webView.CoreWebView2.NewWindowRequested += (_, args) => args.Handled = true;
            webView.CoreWebView2.DownloadStarting += (_, args) => args.Cancel = true;
            webView.CoreWebView2.WebResourceRequested += CoreWebView2_WebResourceRequested;
            webView.CoreWebView2.WebMessageReceived += CoreWebView2_WebMessageReceived;
            webView.CoreWebView2.ProcessFailed += (_, args) => HandleProcessFailed(args.ProcessFailedKind);
            await webView.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(BuildNativeScript());
            ErrorLogger.Info("Native script installed");
            webView.CoreWebView2.NavigationCompleted += async (_, args) =>
            {
                ErrorLogger.Info($"Navigation completed: {args.IsSuccess}");
                if (args.IsSuccess && (smokeTest || ErrorLogger.Enabled))
                {
                    string state = await webView.CoreWebView2.ExecuteScriptAsync(
                        "JSON.stringify({native:Boolean(window.mdReaderNative), webkit:Boolean(window.webkit?.messageHandlers?.ready), documents:typeof window.mdReaderOpenDocuments, bridge:Boolean(window.chrome?.webview)})");
                    ErrorLogger.Info($"Page state: {state}");
                }
            };
            NavigateToApplication();
            if (startupPaths.Length > 0) _ = OpenDocumentsAsync(startupPaths);
        }
        catch (WebView2RuntimeNotFoundException error)
        {
            ErrorLogger.Error(error);
            Environment.ExitCode = 2;
            MessageBox.Show(
                "未检测到 Microsoft Edge WebView2 Runtime。请从微软官网下载并安装后重试。",
                "ReaMD 无法启动",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            Close();
        }
        catch (Exception error)
        {
            ErrorLogger.Error(error);
            Environment.ExitCode = 1;
            ShowRetry(error.Message);
        }
    }

    private string BuildNativeScript()
    {
        string theme = preferences.Theme;
        int fontSize = preferences.FontSize;
        int sidebarWidth = preferences.SidebarWidth;
        int gutter = preferences.Gutter;
        string fontFamily = preferences.FontFamily;
        return $$"""
            window.mdReaderNative = {
              platform: 'Windows',
              generation: 1,
              suppressReady: false,
              preferences: { theme: '{{theme}}', fontSize: {{fontSize}}, gutter: {{gutter}}, sidebarWidth: {{sidebarWidth}}, fontFamily: '{{fontFamily}}' }
            };
            document.documentElement.classList.add('md-native');
            """;
    }

    private void NavigateToApplication()
    {
        webReady = false;
        readyTimer.Stop();
        readyTimer.Start();
        string webRoot = Path.Combine(AppContext.BaseDirectory, "Web");
        webView.CoreWebView2.Navigate(roots.RegisterApplicationRoot(webRoot));
        ErrorLogger.Info("Navigation requested");
    }

    private void RestoreWebApplication()
    {
        foreach (var document in openedDocuments.Values) UpsertPendingDocument(document);
        NavigateToApplication();
    }

    private void HandleProcessFailed(CoreWebView2ProcessFailedKind kind)
    {
        ErrorLogger.Info($"WebView2 process failed: {kind}");
        if (kind is CoreWebView2ProcessFailedKind.RenderProcessExited or CoreWebView2ProcessFailedKind.RenderProcessUnresponsive)
        {
            RestoreWebApplication();
        }
        else
        {
            ShowRetry("浏览器组件已停止，请重试。当前文档会在恢复后重新打开。");
        }
    }

    private void StartWindowDrag()
    {
        ReleaseCapture();
        SendMessage(Handle, WmNcLButtonDown, (IntPtr)HtCaption, IntPtr.Zero);
    }

    private void ShowRetry(string message)
    {
        var response = MessageBox.Show(
            message,
            "ReaMD 加载失败",
            MessageBoxButtons.RetryCancel,
            MessageBoxIcon.Warning);
        if (response == DialogResult.Retry) RestoreWebApplication();
    }

    private async void CoreWebView2_WebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        try
        {
            using var message = JsonDocument.Parse(args.WebMessageAsJson);
            var root = message.RootElement;
            string type = root.GetProperty("type").GetString() ?? "";
            var body = root.GetProperty("body");
            switch (type)
            {
                case "ready":
                    if (body.GetProperty("generation").GetInt32() != 1) return;
                    webReady = true;
                    ErrorLogger.Info("Web application ready");
                    readyTimer.Stop();
                    await SendPendingDocumentsAsync();
                    break;
                case "documentChanged":
                    Text = body.GetProperty("fileName").GetString() ?? "ReaMD";
                    break;
                case "documentClosed":
                    CloseDocument(body.GetProperty("documentID").GetString() ?? "");
                    break;
                case "preferencesChanged":
                    SavePreferences(body);
                    break;
                case "toggleZoom":
                    WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized;
                    break;
                case "startWindowDrag":
                    StartWindowDrag();
                    break;
                case "reloadDocument":
                    string documentID = body.GetProperty("documentID").GetString() ?? "";
                    if (openedDocuments.TryGetValue(documentID, out var document))
                    {
                        _ = OpenDocumentsAsync(new[] { documentID }, document.FolderURL);
                    }
                    break;
                case "openFiles":
                    OpenFiles();
                    break;
                case "openExternalURL":
                    OpenExternalURL(body.GetProperty("href").GetString() ?? "");
                    break;
            }
        }
        catch (Exception error)
        {
            Debug.WriteLine($"ReaMD bridge error: {error.Message}");
        }
    }

    private async void CoreWebView2_WebResourceRequested(object? sender, CoreWebView2WebResourceRequestedEventArgs args)
    {
        var deferral = args.GetDeferral();
        ErrorLogger.Info($"Resource requested: {args.Request.Uri}");
        try
        {
            var content = await roots.ReadAsync(args.Request.Uri);
            var stream = new ManagedStream(content.Content);
            args.Response = webView.CoreWebView2.Environment.CreateWebResourceResponse(
                stream,
                200,
                "OK",
                $"Content-Type: {content.MimeType}\r\nContent-Length: {content.Length}\r\nX-Content-Type-Options: nosniff");
        }
        catch (UnauthorizedAccessException)
        {
            args.Response = webView.CoreWebView2.Environment.CreateWebResourceResponse(null, 403, "Forbidden", "");
        }
        catch (FileNotFoundException)
        {
            args.Response = webView.CoreWebView2.Environment.CreateWebResourceResponse(null, 404, "Not Found", "");
        }
        catch (Exception)
        {
            args.Response = webView.CoreWebView2.Environment.CreateWebResourceResponse(null, 500, "Error", "");
        }
        finally
        {
            deferral.Complete();
        }
    }

    private void ShowUpdateDialog()
    {
        if (!updateMenuItem.Enabled)
            return;
        using var dialog = new UpdateDialog(updateManager);
        dialog.ShowDialog(this);
    }

    private void OpenFiles()
    {
        using var dialog = new OpenFileDialog
        {
            Title = "打开 Markdown 文档",
            Filter = "Markdown 文件 (*.md;*.markdown)|*.md;*.markdown",
            Multiselect = true,
        };
        if (dialog.ShowDialog(this) == DialogResult.OK) _ = OpenDocumentsAsync(dialog.FileNames);
    }

    private void OpenFolder()
    {
        using var dialog = new FolderBrowserDialog { Description = "授权并打开 Markdown 文件夹" };
        if (dialog.ShowDialog(this) != DialogResult.OK) return;
        string[] documents = Directory.GetFiles(dialog.SelectedPath)
            .Where(path => new[] { ".md", ".markdown" }.Contains(Path.GetExtension(path).ToLowerInvariant()))
            .OrderBy(path => Path.GetFileName(path), StringComparer.OrdinalIgnoreCase)
            .ToArray();
        if (documents.Length == 0)
        {
            ShowError("所选文件夹中没有 Markdown 文件", dialog.SelectedPath);
            return;
        }
        _ = OpenDocumentsAsync(documents, dialog.SelectedPath);
    }

    private async Task OpenDocumentsAsync(IEnumerable<string> paths, string? folderURL = null)
    {
        foreach (string path in paths)
        {
            string documentID = Path.GetFullPath(path);
            if (!loadingDocumentIDs.Add(documentID)) continue;
            try
            {
                string source = await ReadMarkdownAsync(documentID);
                if (openedDocuments.TryGetValue(documentID, out var existing))
                {
                    var updated = existing with
                    {
                        FileName = Path.GetFileName(documentID),
                        Source = source,
                        FolderURL = existing.FolderURL ?? folderURL,
                    };
                    openedDocuments[documentID] = updated;
                    UpsertPendingDocument(updated);
                }
                else
                {
                    var document = new NativeDocument(
                        documentID,
                        Path.GetFileName(documentID),
                        source,
                        roots.RegisterDocumentRoot(documentID),
                        folderURL);
                    openedDocuments[documentID] = document;
                    UpsertPendingDocument(document);
                }
            }
            catch (Exception error)
            {
                ErrorLogger.Error(error);
                ShowError(error.Message, documentID);
            }
            finally
            {
                loadingDocumentIDs.Remove(documentID);
            }
        }
        await SendPendingDocumentsAsync();
    }

    private static async Task<string> ReadMarkdownAsync(string path)
    {
        string extension = Path.GetExtension(path).ToLowerInvariant();
        if (extension is not (".md" or ".markdown")) throw new InvalidDataException("仅支持 .md 和 .markdown 文件");
        return await Task.Run(() =>
        {
            var file = new FileInfo(path);
            if (file.Length > 20 * 1024 * 1024) throw new InvalidDataException("文件超过 20 MiB 大小上限");
            return new UTF8Encoding(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: true)
                .GetString(File.ReadAllBytes(path))
                .TrimStart('\uFEFF');
        });
    }

    private void UpsertPendingDocument(NativeDocument document)
    {
        int index = pendingDocuments.FindIndex(item => item.DocumentID == document.DocumentID);
        if (index >= 0) pendingDocuments[index] = document;
        else pendingDocuments.Add(document);
    }

    private async Task SendPendingDocumentsAsync()
    {
        if (!webReady || pendingDocuments.Count == 0) return;
        var documents = pendingDocuments.Select(document => document.ToJsonObject()).ToArray();
        pendingDocuments.Clear();
        string json = JsonSerializer.Serialize(documents);
        await webView.CoreWebView2.ExecuteScriptAsync($"window.mdReaderOpenDocuments({json})");
        if (smokeTest && openedDocuments.Count > 0)
        {
            string screenshotPath = Path.Combine(AppContext.BaseDirectory, "ReaMD-smoke.png");
            await using (var screenshot = File.Create(screenshotPath))
            {
                await webView.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, screenshot);
            }
            Console.WriteLine("ReaMD smoke test document opened");
            var timer = new System.Windows.Forms.Timer { Interval = 1500 };
            timer.Tick += (_, _) =>
            {
                timer.Stop();
                timer.Dispose();
                Close();
            };
            timer.Start();
        }
    }

    private void CloseDocument(string documentID)
    {
        if (!openedDocuments.Remove(documentID, out var document)) return;
        roots.ReleaseDocumentRoot(document.BaseURL);
    }

    private void SavePreferences(JsonElement body)
    {
        int sidebarWidth = body.TryGetProperty("sidebarWidth", out var widthElement) && widthElement.TryGetInt32(out int width)
            ? width
            : preferences.SidebarWidth;
        var next = new ReaderPreferences
        {
            Theme = body.GetProperty("theme").GetString() ?? "system",
            FontSize = body.GetProperty("fontSize").GetInt32(),
            LineWidth = body.TryGetProperty("lineWidth", out var lineWidthElement)
                ? lineWidthElement.GetString() ?? "comfortable"
                : preferences.LineWidth,
            FontFamily = body.TryGetProperty("fontFamily", out var fontElement)
                && fontElement.GetString() is string fontId
                && new[] { "reader", "system", "sans", "serif", "rounded" }.Contains(fontId)
                ? fontId
                : "reader",
            Gutter = body.TryGetProperty("gutter", out var gutterElement) && gutterElement.TryGetInt32(out int gutterValue)
                && gutterValue is 32 or 70 or 120
                ? gutterValue
                : 70,
            SidebarWidth = sidebarWidth is >= 180 and <= 480 ? sidebarWidth : 232,
        };
        next.Save(preferencesPath);
    }

    private void OpenExternalURL(string href)
    {
        if (!Uri.TryCreate(href, UriKind.Absolute, out var url) ||
            (url.Scheme != Uri.UriSchemeHttp && url.Scheme != Uri.UriSchemeHttps)) return;
        var response = MessageBox.Show(
            $"即将在系统浏览器中打开：\n\n{url.AbsoluteUri}",
            "打开外部链接？",
            MessageBoxButtons.YesNo,
            MessageBoxIcon.Information);
        if (response == DialogResult.Yes) Process.Start(new ProcessStartInfo(url.AbsoluteUri) { UseShellExecute = true });
    }

    private void ShowError(string message, string path)
    {
        MessageBox.Show(this, $"{Path.GetFileName(path)}\n\n{message}", "无法打开文档", MessageBoxButtons.OK, MessageBoxIcon.Warning);
    }

    private void MainForm_DragEnter(object? sender, DragEventArgs args)
    {
        args.Effect = args.Data?.GetDataPresent(DataFormats.FileDrop) == true ? DragDropEffects.Copy : DragDropEffects.None;
    }

    private void MainForm_DragDrop(object? sender, DragEventArgs args)
    {
        if (args.Data?.GetData(DataFormats.FileDrop) is not string[] paths || paths.Length == 0) return;
        string? folder = paths.Length == 1 && Directory.Exists(paths[0]) ? paths[0] : null;
        if (folder is not null)
        {
            string[] documents = Directory.GetFiles(folder)
                .Where(path => new[] { ".md", ".markdown" }.Contains(Path.GetExtension(path).ToLowerInvariant()))
                .ToArray();
            _ = OpenDocumentsAsync(documents, folder);
        }
        else
        {
            _ = OpenDocumentsAsync(paths);
        }
    }

    private void MainForm_KeyDown(object? sender, KeyEventArgs args)
    {
        if (!args.Control) return;
        if (args.Control && args.Shift && args.KeyCode == Keys.U && updateMenuItem.Enabled)
        {
            ShowUpdateDialog();
            args.SuppressKeyPress = true;
            return;
        }
        if (args.Shift && args.KeyCode == Keys.O)
        {
            OpenFolder();
            args.SuppressKeyPress = true;
            return;
        }
        switch (args.KeyCode)
        {
            case Keys.O:
                OpenFiles();
                break;
            case Keys.F:
                _ = webView.CoreWebView2.ExecuteScriptAsync("window.mdReaderOpenSearch()");
                break;
            case Keys.W:
                _ = webView.CoreWebView2.ExecuteScriptAsync("window.mdReaderCloseTab()");
                break;
            case Keys.B:
                _ = webView.CoreWebView2.ExecuteScriptAsync("window.mdReaderToggleSidebar()");
                break;
            case Keys.R:
                _ = webView.CoreWebView2.ExecuteScriptAsync("window.mdReaderReloadDocument()");
                break;
            case Keys.Oemplus:
            case Keys.Add:
                _ = webView.CoreWebView2.ExecuteScriptAsync("window.mdReaderChangeFontSize(1)");
                break;
            case Keys.OemMinus:
            case Keys.Subtract:
                _ = webView.CoreWebView2.ExecuteScriptAsync("window.mdReaderChangeFontSize(-1)");
                break;
            case Keys.D0:
            case Keys.NumPad0:
                _ = webView.CoreWebView2.ExecuteScriptAsync("window.mdReaderResetFontSize()");
                break;
            default:
                return;
        }
        args.SuppressKeyPress = true;
    }
}
