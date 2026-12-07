# Windows 原生实现说明

## 技术路线

Windows 版使用 .NET 10 WinForms 和 Microsoft Edge WebView2，与 macOS 版共享 `web/` 中的 Markdown 解析、Mermaid、搜索、目录、主题和标签逻辑。未使用 Electron。

官方依据：

- [Get started with WebView2 in WinForms apps](https://learn.microsoft.com/en-us/microsoft-edge/webview2/get-started/winforms)
- [Using local content in WebView2 apps](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/working-with-local-content)
- [CoreWebView2CustomSchemeRegistration](https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2customschemeregistration)
- [CoreWebView2EnvironmentOptions constructor](https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2environmentoptions.-ctor)

## 视觉系统

Windows 与 macOS 共用 `web/styles/tokens.css`：17px 正文、812px 舒适行宽、232px 侧栏、32px 控件和中性炭灰深色主题。状态栏样式独立在 `web/styles/statusbar.css`，只保留目录、行宽、主题和字号图标，空状态仅保留 Logo、一个打开按钮和快捷键提示。

## 本地资源

`CoreWebView2CustomSchemeRegistration("mdreader")` 注册带 authority 的安全自定义协议，应用从 `mdreader://app/index.html` 启动。`WebResourceRequested` 仅拦截该协议，并逐级解析目录链接、校验真实路径归属和 20 MiB 上限。文档同目录共享引用计数资源根，关闭标签时释放。资源响应使用文件流，避免完整内存副本。

原生导航仅允许 `mdreader:`，禁止默认弹窗、下载、右键菜单和 DevTools。WebView2 使用 InPrivate 配置；偏好由原生 JSON 单独保存。渲染进程失败时自动恢复文档，浏览器进程失败时提示重试。

单元测试位于 `windows/ReaMD.Tests`，覆盖同目录资源共享、引用释放和 junction 越界拒绝。CI 冒烟还会通过 `CapturePreviewAsync` 保存实际 WebView2 渲染截图。

## 桥接

启动脚本建立与 macOS 一致的 `window.webkit.messageHandlers` 接口，将消息包装为 `chrome.webview.postMessage`。当前支持：

- `ready`：页面桥接就绪和待打开文档投递。
- `openFiles`：多选文件面板。
- `documentChanged` / `documentClosed`：窗口标题和资源释放。
- `preferencesChanged`：本地 JSON 偏好。
- `toggleZoom`：最大化与还原。
- `openExternalURL`：HTTP/HTTPS 确认后交给系统浏览器。

命令行文件和文件夹、原生拖放、Ctrl+O/F/W/B/R 和字号快捷键均可使用。标题栏空白处支持原生窗口拖动，双击可最大化/还原；右下角刷新图标或 Ctrl+R 仅重新读取当前文件，保留其他标签。WebView2 Runtime 缺失或页面初始化失败时显示明确错误。
