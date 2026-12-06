import UniformTypeIdentifiers
import WebKit

@MainActor
final class WebAssetSchemeHandler: NSObject, WKURLSchemeHandler {
    private var roots: [String: URL] = [:]

    func registerApplicationRoot(for webRoot: URL) -> String {
        roots["app"] = webRoot.resolvingSymlinksInPath().standardizedFileURL
        return "mdreader://app/index.html"
    }

    func registerDocumentRoot(for fileURL: URL) -> String {
        let identifier = UUID().uuidString.lowercased()
        let root = fileURL.deletingLastPathComponent().resolvingSymlinksInPath().standardizedFileURL
        roots[identifier] = root
        return "mdreader://\(identifier)/"
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url,
              let identifier = url.host,
              let root = roots[identifier] else {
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

        do {
            let data = try Data(contentsOf: target)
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
        } catch {
            NSLog("Markdown Reader resource error: \(error)")
            if ProcessInfo.processInfo.environment["MD_READER_SMOKE_TEST"] == "1" {
                let rootExists = FileManager.default.fileExists(atPath: root.path)
                let targetExists = FileManager.default.fileExists(atPath: target.path)
                NSLog("Markdown Reader resource diagnostic: url=\(url), root=\(root.path), target=\(target.path), rootExists=\(rootExists), targetExists=\(targetExists)")
            }
            task.didFailWithError(error)
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    private func isDescendant(_ target: URL, of root: URL) -> Bool {
        let rootPath = root.path.hasSuffix("/") ? root.path : root.path + "/"
        return target.path.hasPrefix(rootPath)
    }
}
