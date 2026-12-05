import WebKit

final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var delegate: MainWindowController?

    init(delegate: MainWindowController) {
        self.delegate = delegate
        super.init()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        Task { @MainActor [weak delegate] in
            delegate?.handleScriptMessage(message)
        }
    }
}
