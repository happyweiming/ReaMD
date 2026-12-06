import AppKit

@MainActor
final class MarkdownReaderApplication: NSApplication {
    var documentOpenHandler: (([URL]) -> Void)?
    var folderOpenHandler: ((URL) -> Void)?

    override func openFile(_ filename: String) -> Bool {
        let url = URL(fileURLWithPath: filename)
        if isDirectory(url) {
            folderOpenHandler?(url)
        } else {
            documentOpenHandler?([url])
        }
        return true
    }

    override func openFiles(_ filenames: [String]) {
        var documents: [URL] = []
        for filename in filenames {
            let url = URL(fileURLWithPath: filename)
            if isDirectory(url) {
                folderOpenHandler?(url)
            } else {
                documents.append(url)
            }
        }
        if !documents.isEmpty {
            documentOpenHandler?(documents)
        }
    }

    private func isDirectory(_ url: URL) -> Bool {
        var directory: ObjCBool = false
        FileManager.default.fileExists(atPath: url.path, isDirectory: &directory)
        return directory.boolValue
    }
}
