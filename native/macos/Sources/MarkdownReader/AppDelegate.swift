import AppKit

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    private var windowController: MainWindowController?

    func applicationWillFinishLaunching(_ notification: Notification) {
        NSLog("Markdown Reader registering document open event handler")
        NSAppleEventManager.shared().setEventHandler(
            self,
            andSelector: #selector(handleOpenDocuments(_:replyEvent:)),
            forEventClass: kCoreEventClass,
            andEventID: kAEOpenDocuments
        )
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let controller = MainWindowController()
        windowController = controller
        installMenus()
        controller.presentWindow()
        NSLog("Markdown Reader initial zoom state; isZoomed=\(controller.window?.isZoomed == true)")
    }

    @objc func handleOpenDocuments(
        _ event: NSAppleEventDescriptor,
        replyEvent: NSAppleEventDescriptor
    ) {
        NSLog("Markdown Reader received document open event")
        guard let descriptorList = event.paramDescriptor(forKeyword: keyDirectObject) else {
            NSLog("Markdown Reader open event has no direct object")
            return
        }
        let descriptors: [NSAppleEventDescriptor]
        if descriptorList.descriptorType == typeAEList {
            descriptors = (0..<descriptorList.numberOfItems).compactMap { descriptorList.atIndex($0 + 1) }
        } else {
            descriptors = [descriptorList]
        }
        NSLog("Markdown Reader open event contains \(descriptors.count) items")
        let urls = descriptors.compactMap(fileURL(from:))
        NSLog("Markdown Reader decoded \(urls.count) document URLs")
        Task { @MainActor [weak self] in
            guard let self, let windowController else { return }
            windowController.presentWindow()
            for url in urls where isDirectory(url) {
                windowController.openFolder(url: url)
            }
            let documents = urls.filter { !self.isDirectory($0) }
            if !documents.isEmpty {
                windowController.openDocuments(urls: documents)
            }
        }
    }

    private func fileURL(from descriptor: NSAppleEventDescriptor) -> URL? {
        if descriptor.descriptorType == typeFileURL,
           let text = String(data: descriptor.data, encoding: .utf8),
           let url = URL(string: text), url.isFileURL {
            return url
        }
        if let text = descriptor.stringValue {
            if let url = URL(string: text), url.isFileURL {
                return url
            }
            if text.hasPrefix("/") {
                return URL(fileURLWithPath: text)
            }
        }
        if descriptor.descriptorType == typeBookmarkData {
            do {
                var isStale = false
                return try URL(
                    resolvingBookmarkData: descriptor.data,
                    options: [.withSecurityScope],
                    relativeTo: nil,
                    bookmarkDataIsStale: &isStale
                )
            } catch {
                NSLog("Markdown Reader could not resolve a document bookmark: \((error as NSError).code)")
            }
        }
        NSLog("Markdown Reader could not decode open event type \(descriptor.descriptorType)")
        return nil
    }

    private func isDirectory(_ url: URL) -> Bool {
        var directory: ObjCBool = false
        FileManager.default.fileExists(atPath: url.path, isDirectory: &directory)
        return directory.boolValue
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        windowController?.presentWindow()
        return true
    }

    private func installMenus() {
        guard let windowController else { return }
        let mainMenu = NSMenu()
        NSApplication.shared.mainMenu = mainMenu

        let applicationItem = NSMenuItem()
        mainMenu.addItem(applicationItem)
        let applicationMenu = NSMenu()
        applicationItem.submenu = applicationMenu
        applicationMenu.addItem(withTitle: "关于 ReaMD", action: nil, keyEquivalent: "")
        applicationMenu.addItem(.separator())
        applicationMenu.addItem(menuItem("检查更新…", action: #selector(MainWindowController.checkForUpdates(_:)), key: "", target: windowController))
        applicationMenu.addItem(.separator())
        applicationMenu.addItem(withTitle: "退出 ReaMD", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let fileItem = NSMenuItem()
        mainMenu.addItem(fileItem)
        let fileMenu = NSMenu(title: "文件")
        fileItem.submenu = fileMenu
        fileMenu.addItem(menuItem("打开…", action: #selector(MainWindowController.openFiles(_:)), key: "o", target: windowController))
        fileMenu.addItem(menuItem("打开文件夹…", action: #selector(MainWindowController.openFolder(_:)), key: "", target: windowController))
        fileMenu.addItem(menuItem("重新读取当前文档", action: #selector(MainWindowController.reloadDocument(_:)), key: "r", target: windowController))
        fileMenu.addItem(menuItem("关闭标签/窗口", action: #selector(MainWindowController.closeDocument(_:)), key: "w", target: windowController))

        let editItem = NSMenuItem()
        mainMenu.addItem(editItem)
        let editMenu = NSMenu(title: "编辑")
        editItem.submenu = editMenu
        editMenu.addItem(withTitle: "复制", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editMenu.addItem(.separator())
        editMenu.addItem(menuItem("查找", action: #selector(MainWindowController.find(_:)), key: "f", target: windowController))
        editMenu.addItem(menuItem("查找下一个", action: #selector(MainWindowController.findNext(_:)), key: "g", target: windowController))
        let previous = menuItem("查找上一个", action: #selector(MainWindowController.findPrevious(_:)), key: "g", target: windowController)
        previous.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(previous)

        let viewItem = NSMenuItem()
        mainMenu.addItem(viewItem)
        let viewMenu = NSMenu(title: "显示")
        viewItem.submenu = viewMenu
        viewMenu.addItem(menuItem("切换目录", action: #selector(MainWindowController.toggleSidebar(_:)), key: "b", target: windowController))
        viewMenu.addItem(menuItem("放大正文", action: #selector(MainWindowController.increaseFontSize(_:)), key: "+", target: windowController))
        viewMenu.addItem(menuItem("缩小正文", action: #selector(MainWindowController.decreaseFontSize(_:)), key: "-", target: windowController))
        viewMenu.addItem(menuItem("恢复默认字号", action: #selector(MainWindowController.resetFontSize(_:)), key: "0", target: windowController))
    }

    private func menuItem(_ title: String, action: Selector, key: String, target: MainWindowController) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
        item.keyEquivalentModifierMask = .command
        item.target = target
        return item
    }
}
