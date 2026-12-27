import AppKit
import UniformTypeIdentifiers
import WebKit

struct NativeDocument {
    let documentID: String
    let fileName: String
    let source: String
    let baseURL: String
    let folderURL: URL?

    var jsonObject: [String: Any] {
        ["documentID": documentID, "fileName": fileName, "source": source, "baseURL": baseURL]
    }
}

enum DocumentError: LocalizedError {
    case unsupportedFile
    case invalidEncoding
    case noMarkdownFiles
    case fileTooLarge

    var errorDescription: String? {
        switch self {
        case .unsupportedFile:
            "仅支持 .md 和 .markdown 文件"
        case .invalidEncoding:
            "文件无法按 UTF-8 解码"
        case .noMarkdownFiles:
            "所选文件夹中没有 Markdown 文件"
        case .fileTooLarge:
            "文件超过 20 MiB 大小上限"
        }
    }
}

@MainActor
final class MainWindowController: NSWindowController {
    private let assetSchemeHandler = WebAssetSchemeHandler()
    private var pendingDocuments: [(document: NativeDocument, isReload: Bool)] = []
    private var openedDocuments: [String: NativeDocument] = [:]
    private var loadingDocumentIDs: Set<String> = []
    private var securityScopes: [String: (url: URL, references: Int)] = [:]
    private var errorQueue: [(error: Error, url: URL)] = []
    private var isPresentingError = false
    private var loadGeneration = 0
    private var webReady = false
    private var windowDragTimer: Timer?
    private var windowDragStartMouseLocation = NSPoint.zero
    private var windowDragStartOrigin = NSPoint.zero

    private lazy var webView: WKWebView = {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.setURLSchemeHandler(assetSchemeHandler, forURLScheme: "mdreader")

        let messageHandler = WeakScriptMessageHandler(delegate: self)
        configuration.userContentController.add(messageHandler, name: "ready")
        configuration.userContentController.add(messageHandler, name: "openFiles")
        configuration.userContentController.add(messageHandler, name: "documentChanged")
        configuration.userContentController.add(messageHandler, name: "documentClosed")
        configuration.userContentController.add(messageHandler, name: "preferencesChanged")
        configuration.userContentController.add(messageHandler, name: "toggleZoom")
        configuration.userContentController.add(messageHandler, name: "startWindowDrag")
        configuration.userContentController.add(messageHandler, name: "reloadDocument")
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
        window.title = "ReaMD"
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

    func presentWindow() {
        showWindow(self)
        NSApplication.shared.activate(ignoringOtherApps: true)
        window?.makeKeyAndOrderFront(self)
        window?.makeFirstResponder(webView)
    }

    func openDocuments(urls: [URL], folderURL: URL? = nil) {
        NSLog("Markdown Reader opening documents: \(urls.count)")
        Task { @MainActor [weak self] in
            await self?.loadDocuments(urls, folderURL: folderURL)
        }
    }

    private func loadDocuments(_ urls: [URL], folderURL: URL?, isReload: Bool = false) async {
        for url in urls {
            let documentID = canonicalDocumentID(for: url)
            guard !loadingDocumentIDs.contains(documentID) else { continue }
            loadingDocumentIDs.insert(documentID)
            defer { loadingDocumentIDs.remove(documentID) }
            let isNewDocument = openedDocuments[documentID] == nil
            if isReload && isNewDocument { continue }
            let addedFolderScope = !isNewDocument && folderURL != nil && openedDocuments[documentID]?.folderURL == nil
            if let folderURL, isNewDocument || addedFolderScope {
                retainSecurityScope(for: folderURL)
            }
            if isNewDocument {
                retainSecurityScope(for: url)
            }

            do {
                let source = try await readMarkdown(from: url)
                // The user may have closed this tab while the disk read was in progress.
                if isReload && openedDocuments[documentID] == nil { continue }
                if let existing = openedDocuments[documentID] {
                    let updated = NativeDocument(
                        documentID: documentID,
                        fileName: url.lastPathComponent,
                        source: source,
                        baseURL: existing.baseURL,
                        folderURL: existing.folderURL ?? folderURL
                    )
                    openedDocuments[documentID] = updated
                    upsertPendingDocument(updated, isReload: isReload)
                } else {
                    let document = NativeDocument(
                        documentID: documentID,
                        fileName: url.lastPathComponent,
                        source: source,
                        baseURL: assetSchemeHandler.registerDocumentRoot(for: url),
                        folderURL: folderURL
                    )
                    openedDocuments[documentID] = document
                    upsertPendingDocument(document)
                }
            } catch {
                if isNewDocument {
                    releaseSecurityScope(for: url)
                }
                if let folderURL, isNewDocument || addedFolderScope {
                    releaseSecurityScope(for: folderURL)
                }
                presentError(error, for: url)
            }
        }
        flushPendingDocuments()
        NSLog("Markdown Reader document batch complete; documents=\(openedDocuments.count), roots=\(assetSchemeHandler.documentRootCount), references=\(assetSchemeHandler.documentReferenceCount), scopes=\(securityScopes.count)")
    }

    private func readMarkdown(from url: URL) async throws -> String {
        guard ["md", "markdown"].contains(url.pathExtension.lowercased()) else {
            throw DocumentError.unsupportedFile
        }
        let data = try await Task.detached(priority: .userInitiated) {
            let values = try url.resourceValues(forKeys: [.fileSizeKey])
            if (values.fileSize ?? 0) > 20 * 1024 * 1024 {
                throw DocumentError.fileTooLarge
            }
            return try Data(contentsOf: url)
        }.value
        guard var source = String(data: data, encoding: .utf8) else {
            throw DocumentError.invalidEncoding
        }
        if source.hasPrefix("\u{FEFF}") {
            source.removeFirst()
        }
        return source
    }

    private func upsertPendingDocument(_ document: NativeDocument, isReload: Bool = false) {
        if let index = pendingDocuments.firstIndex(where: { $0.document.documentID == document.documentID }) {
            pendingDocuments[index] = (document, isReload)
        } else {
            pendingDocuments.append((document, isReload))
        }
    }

    private func canonicalDocumentID(for url: URL) -> String {
        url.resolvingSymlinksInPath().standardizedFileURL.path
    }

    private func retainSecurityScope(for url: URL) {
        let key = canonicalDocumentID(for: url)
        if var entry = securityScopes[key] {
            entry.references += 1
            securityScopes[key] = entry
            return
        }
        if url.startAccessingSecurityScopedResource() {
            securityScopes[key] = (url, 1)
        }
    }

    private func releaseSecurityScope(for url: URL) {
        let key = canonicalDocumentID(for: url)
        guard var entry = securityScopes[key] else { return }
        entry.references -= 1
        if entry.references > 0 {
            securityScopes[key] = entry
            return
        }
        entry.url.stopAccessingSecurityScopedResource()
        securityScopes.removeValue(forKey: key)
    }

    func handleScriptMessage(_ message: WKScriptMessage) {
        switch message.name {
        case "ready":
            guard let body = message.body as? [String: Any],
                  let generation = body["generation"] as? Int,
                  generation == loadGeneration else { return }
            NSLog("Markdown Reader web application ready")
            webReady = true
            flushPendingDocuments()
        case "preferencesChanged":
            guard let body = message.body as? [String: Any],
                  let fontSize = body["fontSize"] as? Int,
                  (15...24).contains(fontSize),
                  let theme = body["theme"] as? String,
                  ["system", "light", "dark", "sepia"].contains(theme) else { return }
            let defaults = UserDefaults.standard
            defaults.set(fontSize, forKey: "readingFontSize")
            if let lineWidth = body["lineWidth"] as? String, ["compact", "comfortable"].contains(lineWidth) {
                defaults.set(lineWidth, forKey: "readingLineWidth")
            }
            defaults.set(theme, forKey: "readingTheme")
            if let fontFamily = body["fontFamily"] as? String,
               ["reader", "system", "sans", "serif", "rounded"].contains(fontFamily) {
                defaults.set(fontFamily, forKey: "readingFontFamily")
            }
            if let gutter = body["gutter"] as? Int, [32, 70, 120].contains(gutter) {
                defaults.set(gutter, forKey: "readingGutter")
            }
            if let sidebarWidth = body["sidebarWidth"] as? Int, (180...480).contains(sidebarWidth) {
                defaults.set(sidebarWidth, forKey: "readingSidebarWidth")
            }
        case "openFiles":
            openFiles(nil)
        case "documentChanged":
            guard let body = message.body as? [String: Any],
                  let fileName = body["fileName"] as? String else { return }
            window?.title = fileName
        case "documentClosed":
            guard let body = message.body as? [String: Any],
                  let documentID = body["documentID"] as? String,
                  let document = openedDocuments.removeValue(forKey: documentID) else { return }
            pendingDocuments.removeAll { $0.document.documentID == documentID }
            assetSchemeHandler.releaseDocumentRoot(document.baseURL)
            releaseSecurityScope(for: URL(fileURLWithPath: document.documentID))
            if let folderURL = document.folderURL {
                releaseSecurityScope(for: folderURL)
            }
            NSLog("Markdown Reader document closed; roots=\(assetSchemeHandler.documentRootCount), references=\(assetSchemeHandler.documentReferenceCount), scopes=\(securityScopes.count)")
        case "toggleZoom":
            window?.zoom(nil)
            NSLog("Markdown Reader toggle zoom; isZoomed=\(window?.isZoomed == true)")
        case "startWindowDrag":
            startWindowDrag()
        case "reloadDocument":
            guard let body = message.body as? [String: Any],
                  let documentID = body["documentID"] as? String,
                  let document = openedDocuments[documentID] else { return }
            Task { @MainActor [weak self] in
                await self?.loadDocuments([URL(fileURLWithPath: documentID)], folderURL: document.folderURL, isReload: true)
            }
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

    private func startWindowDrag() {
        guard let window else { return }
        NSLog("Markdown Reader start window drag")
        windowDragTimer?.invalidate()
        windowDragStartMouseLocation = NSEvent.mouseLocation
        windowDragStartOrigin = window.frame.origin
        let timer = Timer(timeInterval: 1.0 / 60.0, repeats: true) { [weak self, weak window] timer in
            MainActor.assumeIsolated {
                guard let self else {
                    timer.invalidate()
                    return
                }
                guard let window else {
                    self.stopWindowDrag()
                    return
                }
                guard NSEvent.pressedMouseButtons & 1 != 0 else {
                    self.stopWindowDrag()
                    return
                }
                let location = NSEvent.mouseLocation
                window.setFrameOrigin(NSPoint(
                    x: self.windowDragStartOrigin.x + location.x - self.windowDragStartMouseLocation.x,
                    y: self.windowDragStartOrigin.y + location.y - self.windowDragStartMouseLocation.y
                ))
            }
        }
        windowDragTimer = timer
        RunLoop.main.add(timer, forMode: .common)
    }

    private func stopWindowDrag() {
        windowDragTimer?.invalidate()
        windowDragTimer = nil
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
        do {
            let contents = try FileManager.default.contentsOfDirectory(
                at: url,
                includingPropertiesForKeys: nil
            )
            let documents = contents
                .filter { ["md", "markdown"].contains($0.pathExtension.lowercased()) }
                .sorted { $0.lastPathComponent < $1.lastPathComponent }
            if documents.isEmpty {
                presentError(DocumentError.noMarkdownFiles, for: url)
                return
            }
            openDocuments(urls: documents, folderURL: url)
        } catch {
            presentError(error, for: url)
        }
    }

    @objc func reloadDocument(_ sender: Any?) {
        evaluateJavaScript("window.mdReaderReloadDocument()")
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
        loadGeneration += 1
        guard let webRoot = Bundle.main.resourceURL?.appendingPathComponent("Web")
                ?? Bundle.module.resourceURL?.appendingPathComponent("Web") else {
            presentError(DocumentError.unsupportedFile, for: URL(fileURLWithPath: "Web"))
            return
        }
        guard let indexURL = URL(string: assetSchemeHandler.registerApplicationRoot(for: webRoot)) else {
            presentError(DocumentError.unsupportedFile, for: webRoot)
            return
        }
        webView.configuration.userContentController.removeAllUserScripts()
        webView.configuration.userContentController.addUserScript(makeNativeScript())
        webView.load(URLRequest(url: indexURL))

        let generation = loadGeneration
        DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak self] in
            guard let self, loadGeneration == generation, !webReady else { return }
            presentLoadingError("页面桥接初始化超时，请重试。")
        }
    }

    private func makeNativeScript() -> WKUserScript {
        let defaults = UserDefaults.standard
        let fontSize = defaults.object(forKey: "readingFontSize") == nil
            ? 17
            : defaults.integer(forKey: "readingFontSize")
        let storedTheme = defaults.string(forKey: "readingTheme") ?? "system"
        let theme = ["system", "light", "dark", "sepia"].contains(storedTheme) ? storedTheme : "system"
        let storedFont = defaults.string(forKey: "readingFontFamily") ?? "reader"
        let fontFamily = ["reader", "system", "sans", "serif", "rounded"].contains(storedFont) ? storedFont : "reader"
        let legacyGutter = defaults.string(forKey: "readingLineWidth") == "compact" ? 32 : 70
        let storedGutter = defaults.object(forKey: "readingGutter") as? Int ?? legacyGutter
        let gutter = [32, 70, 120].contains(storedGutter) ? storedGutter : 70
        let storedSidebarWidth = defaults.object(forKey: "readingSidebarWidth") == nil
            ? 232
            : defaults.integer(forKey: "readingSidebarWidth")
        let sidebarWidth = min(480, max(180, storedSidebarWidth))
        let suppressReady = ProcessInfo.processInfo.environment["MD_READER_SUPPRESS_READY"] == "1"
        let source = "window.mdReaderNative = { platform: 'macOS', generation: \(loadGeneration), suppressReady: \(suppressReady), preferences: { theme: '\(theme)', fontSize: \(fontSize), gutter: \(gutter), sidebarWidth: \(sidebarWidth), fontFamily: '\(fontFamily)' } }; document.documentElement.classList.add('md-native');"
        return WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    private func restoreWebApplication() {
        NSLog("Markdown Reader restoring documents: \(openedDocuments.count)")
        for document in openedDocuments.values {
            upsertPendingDocument(document)
        }
        loadWebApplication()
    }

    private func presentLoadingError(_ message: String) {
        NSLog("Markdown Reader loading error: \(message)")
        guard let window else { return }
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.messageText = "阅读器加载失败"
        alert.informativeText = message
        alert.addButton(withTitle: "重试")
        alert.addButton(withTitle: "退出")
        alert.beginSheetModal(for: window) { response in
            if response == .alertFirstButtonReturn {
                self.restoreWebApplication()
            } else {
                NSApplication.shared.terminate(nil)
            }
        }
    }

    private func flushPendingDocuments() {
        guard webReady, !pendingDocuments.isEmpty else { return }
        let documents = pendingDocuments.map { pending in
            var payload = pending.document.jsonObject
            payload["isReload"] = pending.isReload
            return payload
        }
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
        errorQueue.append((error, url))
        presentNextError()
    }

    private func presentNextError() {
        guard !isPresentingError, !errorQueue.isEmpty else { return }
        let (error, url) = errorQueue.removeFirst()
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.messageText = "无法打开 \(url.lastPathComponent)"
        alert.informativeText = error.localizedDescription
        alert.addButton(withTitle: "好")
        guard let window else {
            alert.runModal()
            presentNextError()
            return
        }
        isPresentingError = true
        alert.beginSheetModal(for: window) { _ in
            self.isPresentingError = false
            self.presentNextError()
        }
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
        handleNavigationError(error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        handleNavigationError(error)
    }

    private func handleNavigationError(_ error: Error) {
        let nsError = error as NSError
        NSLog("Markdown Reader navigation failed: \(nsError.code)")
        guard !(nsError.domain == NSURLErrorDomain && nsError.code == NSURLErrorCancelled) else { return }
        presentLoadingError(nsError.localizedDescription)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        NSLog("Markdown Reader WebContent process terminated")
        restoreWebApplication()
    }
}
