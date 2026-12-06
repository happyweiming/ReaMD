import AppKit
import UniformTypeIdentifiers
import WebKit

struct NativeDocument {
    let fileName: String
    let source: String
    let baseURL: String

    var jsonObject: [String: Any] {
        ["fileName": fileName, "source": source, "baseURL": baseURL]
    }
}

enum DocumentError: LocalizedError {
    case unsupportedFile
    case invalidEncoding
    case noMarkdownFiles

    var errorDescription: String? {
        switch self {
        case .unsupportedFile:
            "仅支持 .md 和 .markdown 文件"
        case .invalidEncoding:
            "文件无法按 UTF-8 解码"
        case .noMarkdownFiles:
            "所选文件夹中没有 Markdown 文件"
        }
    }
}

@MainActor
final class MainWindowController: NSWindowController {
    private let assetSchemeHandler = WebAssetSchemeHandler()
    private var pendingDocuments: [NativeDocument] = []
    private var securityScopedURLs: [URL] = []
    private var webReady = false

    private lazy var webView: WKWebView = {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.setURLSchemeHandler(assetSchemeHandler, forURLScheme: "mdreader")

        let nativeMarker = WKUserScript(
            source: "window.mdReaderNative = { platform: 'macOS' }; document.documentElement.classList.add('md-native');",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        configuration.userContentController.addUserScript(nativeMarker)
        let messageHandler = WeakScriptMessageHandler(delegate: self)
        configuration.userContentController.add(messageHandler, name: "ready")
        configuration.userContentController.add(messageHandler, name: "openFiles")
        configuration.userContentController.add(messageHandler, name: "documentChanged")
        configuration.userContentController.add(messageHandler, name: "toggleZoom")
        configuration.userContentController.add(messageHandler, name: "openExternalURL")

        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = self
        return view
    }()

    init() {
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1120, height: 780),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = "MD Reader"
        window.minSize = NSSize(width: 720, height: 480)
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.center()

        super.init(window: window)
        embedWebView(in: window)
        loadWebApplication()
    }

    required init?(coder: NSCoder) {
        super.init(coder: coder)
    }

    func openDocuments(urls: [URL]) {
        NSLog("Markdown Reader opening documents: \(urls.count)")
        for url in urls {
            do {
                pendingDocuments.append(try loadDocument(from: url))
            } catch {
                presentError(error, for: url)
            }
        }
        flushPendingDocuments()
    }

    func handleScriptMessage(_ message: WKScriptMessage) {
        switch message.name {
        case "ready":
            NSLog("Markdown Reader web application ready")
            webReady = true
            flushPendingDocuments()
        case "openFiles":
            openFiles(nil)
        case "documentChanged":
            guard let body = message.body as? [String: Any],
                  let fileName = body["fileName"] as? String else { return }
            window?.title = fileName
        case "toggleZoom":
            window?.zoom(nil)
        case "openExternalURL":
            guard let body = message.body as? [String: Any],
                  let href = body["href"] as? String,
                  let url = URL(string: href),
                  ["http", "https"].contains(url.scheme?.lowercased() ?? "") else { return }
            let alert = NSAlert()
            alert.messageText = "打开外部链接？"
            alert.informativeText = url.absoluteString
            alert.addButton(withTitle: "取消")
            alert.addButton(withTitle: "打开")
            alert.alertStyle = .informational
            if alert.runModal() == .alertSecondButtonReturn {
                NSWorkspace.shared.open(url)
            }
        default:
            break
        }
    }

    @objc func openFiles(_ sender: Any?) {
        let panel = NSOpenPanel()
        panel.title = "打开 Markdown 文档"
        panel.prompt = "打开"
        panel.allowsMultipleSelection = true
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        panel.allowedContentTypes = [
            UTType(importedAs: "net.daringfireball.markdown"),
            UTType(importedAs: "public.markdown"),
        ]
        guard panel.runModal() == .OK else { return }
        openDocuments(urls: panel.urls)
    }

    @objc func openFolder(_ sender: Any?) {
        let panel = NSOpenPanel()
        panel.title = "打开 Markdown 文件夹"
        panel.prompt = "授权并打开"
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.allowsMultipleSelection = false
        guard panel.runModal() == .OK, let folder = panel.url else { return }
        openFolder(url: folder)
    }

    func openFolder(url: URL) {
        NSLog("Markdown Reader opening folder")
        let accessing = url.startAccessingSecurityScopedResource()
        if accessing {
            securityScopedURLs.append(url)
        }
        let contents = (try? FileManager.default.contentsOfDirectory(
            at: url,
            includingPropertiesForKeys: nil
        )) ?? []
        let documents = contents
            .filter { ["md", "markdown"].contains($0.pathExtension.lowercased()) }
            .sorted { $0.lastPathComponent < $1.lastPathComponent }
        if documents.isEmpty {
            presentError(DocumentError.noMarkdownFiles, for: url)
            return
        }
        openDocuments(urls: documents)
    }

    @objc func closeDocument(_ sender: Any?) {
        webView.evaluateJavaScript("window.mdReaderCloseTab()") { result, _ in
            if let hasRemainingTabs = result as? Bool, hasRemainingTabs {
                return
            }
            self.window?.close()
        }
    }

    @objc func find(_ sender: Any?) {
        evaluateJavaScript("window.mdReaderOpenSearch()")
    }

    @objc func findNext(_ sender: Any?) {
        evaluateJavaScript("window.mdReaderMoveSearch(1)")
    }

    @objc func findPrevious(_ sender: Any?) {
        evaluateJavaScript("window.mdReaderMoveSearch(-1)")
    }

    @objc func toggleSidebar(_ sender: Any?) {
        evaluateJavaScript("window.mdReaderToggleSidebar()")
    }

    @objc func increaseFontSize(_ sender: Any?) {
        evaluateJavaScript("window.mdReaderChangeFontSize(1)")
    }

    @objc func decreaseFontSize(_ sender: Any?) {
        evaluateJavaScript("window.mdReaderChangeFontSize(-1)")
    }

    @objc func resetFontSize(_ sender: Any?) {
        evaluateJavaScript("window.mdReaderResetFontSize()")
    }

    private func embedWebView(in window: NSWindow) {
        guard let contentView = window.contentView else { return }
        webView.translatesAutoresizingMaskIntoConstraints = false
        contentView.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.leadingAnchor.constraint(equalTo: contentView.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: contentView.trailingAnchor),
            webView.topAnchor.constraint(equalTo: contentView.topAnchor),
            webView.bottomAnchor.constraint(equalTo: contentView.bottomAnchor),
        ])
    }

    private func loadWebApplication() {
        webReady = false
        guard let webRoot = Bundle.main.resourceURL?.appendingPathComponent("Web")
                ?? Bundle.module.resourceURL?.appendingPathComponent("Web") else {
            presentError(DocumentError.unsupportedFile, for: URL(fileURLWithPath: "Web"))
            return
        }
        guard let indexURL = URL(string: assetSchemeHandler.registerApplicationRoot(for: webRoot)) else {
            presentError(DocumentError.unsupportedFile, for: webRoot)
            return
        }
        webView.load(URLRequest(url: indexURL))
    }

    private func loadDocument(from url: URL) throws -> NativeDocument {
        guard ["md", "markdown"].contains(url.pathExtension.lowercased()) else {
            throw DocumentError.unsupportedFile
        }

        let accessing = url.startAccessingSecurityScopedResource()
        if accessing {
            securityScopedURLs.append(url)
        }

        let data = try Data(contentsOf: url)
        guard var source = String(data: data, encoding: .utf8) else {
            throw DocumentError.invalidEncoding
        }
        if source.hasPrefix("\u{FEFF}") {
            source.removeFirst()
        }

        return NativeDocument(
            fileName: url.lastPathComponent,
            source: source,
            baseURL: assetSchemeHandler.registerDocumentRoot(for: url)
        )
    }

    private func flushPendingDocuments() {
        guard webReady, !pendingDocuments.isEmpty else { return }
        let documents = pendingDocuments.map(\.jsonObject)
        pendingDocuments.removeAll()

        do {
            let data = try JSONSerialization.data(withJSONObject: documents)
            guard let json = String(data: data, encoding: .utf8) else { return }
            evaluateJavaScript("window.mdReaderOpenDocuments(\(json))")
        } catch {
            presentError(error, for: URL(fileURLWithPath: "Markdown"))
        }
    }

    private func evaluateJavaScript(_ script: String) {
        webView.evaluateJavaScript(script) { _, error in
            if let error {
                if ProcessInfo.processInfo.environment["MD_READER_SMOKE_TEST"] == "1" {
                    NSLog("Markdown Reader JavaScript error: \(error)")
                } else {
                    NSLog("Markdown Reader JavaScript error: \((error as NSError).code)")
                }
            }
        }
    }

    private func presentError(_ error: Error, for url: URL) {
        NSLog("Markdown Reader error opening document: \((error as NSError).code)")
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.messageText = "无法打开 \(url.lastPathComponent)"
        alert.informativeText = error.localizedDescription
        alert.addButton(withTitle: "好")
        alert.runModal()
    }
}

extension MainWindowController: WKNavigationDelegate {
    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        let scheme = navigationAction.request.url?.scheme?.lowercased() ?? ""
        decisionHandler(["file", "mdreader"].contains(scheme) ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        NSLog("Markdown Reader navigation failed: \((error as NSError).code)")
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        NSLog("Markdown Reader provisional navigation failed: \((error as NSError).code)")
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        NSLog("Markdown Reader WebContent process terminated")
    }
}
