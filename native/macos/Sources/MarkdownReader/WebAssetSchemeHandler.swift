import UniformTypeIdentifiers
import WebKit

@MainActor
final class WebAssetSchemeHandler: NSObject, WKURLSchemeHandler {
    private struct RootEntry {
        let url: URL
        var references: Int
    }

    private var entries: [String: RootEntry] = [:]
    private var identifiersByRootPath: [String: String] = [:]
    private var resourceTasks: [ObjectIdentifier: Task<Void, Never>] = [:]

    var documentRootCount: Int {
        entries.keys.count { $0 != "app" }
    }

    var documentReferenceCount: Int {
        entries.reduce(0) { $0 + ($1.key == "app" ? 0 : $1.value.references) }
    }

    func registerApplicationRoot(for webRoot: URL) -> String {
        entries["app"] = RootEntry(
            url: webRoot.resolvingSymlinksInPath().standardizedFileURL,
            references: 1
        )
        return "mdreader://app/index.html"
    }

    func registerDocumentRoot(for fileURL: URL) -> String {
        let root = fileURL.deletingLastPathComponent().resolvingSymlinksInPath().standardizedFileURL
        let rootPath = root.path
        if let identifier = identifiersByRootPath[rootPath], entries[identifier] != nil {
            entries[identifier]?.references += 1
            return "mdreader://\(identifier)/"
        }

        let identifier = UUID().uuidString.lowercased()
        identifiersByRootPath[rootPath] = identifier
        entries[identifier] = RootEntry(url: root, references: 1)
        return "mdreader://\(identifier)/"
    }

    func releaseDocumentRoot(_ baseURL: String) {
        guard let url = URL(string: baseURL),
              let identifier = url.host,
              identifier != "app",
              var entry = entries[identifier] else { return }
        entry.references -= 1
        if entry.references > 0 {
            entries[identifier] = entry
            return
        }
        entries.removeValue(forKey: identifier)
        identifiersByRootPath = identifiersByRootPath.filter { $0.value != identifier }
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let taskIdentifier = ObjectIdentifier(task)
        resourceTasks[taskIdentifier]?.cancel()
        resourceTasks[taskIdentifier] = Task { @MainActor [weak self] in
            await self?.perform(task)
            self?.resourceTasks.removeValue(forKey: taskIdentifier)
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        let taskIdentifier = ObjectIdentifier(task)
        resourceTasks.removeValue(forKey: taskIdentifier)?.cancel()
    }

    private func perform(_ task: WKURLSchemeTask) async {
        do {
            guard let url = task.request.url,
                  let identifier = url.host,
                  let root = entries[identifier]?.url else {
                task.didFailWithError(URLError(.unsupportedURL))
                return
            }

            let relativePath = url.path.dropFirst()
            guard !relativePath.isEmpty else {
                task.didFailWithError(URLError(.fileDoesNotExist))
                return
            }

            let target = root
                .appendingPathComponent(String(relativePath))
                .resolvingSymlinksInPath()
                .standardizedFileURL
            guard isDescendant(target, of: root) else {
                task.didFailWithError(URLError(.noPermissionsToReadFile))
                return
            }

            let data = try await Task.detached(priority: .utility) {
                let values = try target.resourceValues(forKeys: [.fileSizeKey])
                if (values.fileSize ?? 0) > 20 * 1024 * 1024 {
                    throw URLError(.dataLengthExceedsMaximum)
                }
                return try Data(contentsOf: target)
            }.value
            try Task.checkCancellation()

            let mimeType = UTType(filenameExtension: target.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
            let response = URLResponse(
                url: url,
                mimeType: mimeType,
                expectedContentLength: data.count,
                textEncodingName: nil
            )
            task.didReceive(response)
            task.didReceive(data)
            task.didFinish()
        } catch is CancellationError {
            return
        } catch {
            NSLog("Markdown Reader resource error: \((error as NSError).code)")
            task.didFailWithError(error)
        }
    }

    private func isDescendant(_ target: URL, of root: URL) -> Bool {
        let rootPath = root.path.hasSuffix("/") ? root.path : root.path + "/"
        return target.path.hasPrefix(rootPath)
    }
}
