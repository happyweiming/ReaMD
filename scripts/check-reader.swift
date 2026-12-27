import AppKit
import WebKit

// Run against the same offline resources and URL scheme as the macOS app.
@main
struct ReaderChecks {
    @MainActor
    static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        Task { @MainActor in
            do {
                try await run()
                print("Reader checks passed")
                exit(0)
            } catch {
                print("Reader checks failed", (error as NSError).userInfo)
                exit(1)
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 45) {
            print("Reader checks timed out")
            exit(1)
        }
        app.run()
    }

    @MainActor
    static func run() async throws {
        let root = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first ?? "web")
        let handler = WebAssetSchemeHandler()
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.setURLSchemeHandler(handler, forURLScheme: "mdreader")
        let setup = """
        window.mdReaderNative = {platform: 'macOS', preferences: {gutter: 120}};
        document.documentElement.classList.add('md-native');
        """
        configuration.userContentController.addUserScript(
            WKUserScript(source: setup, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )
        let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 1120, height: 780), configuration: configuration)
        let window = NSWindow(contentRect: view.frame, styleMask: .borderless, backing: .buffered, defer: false)
        window.contentView = view
        defer { window.contentView = nil }
        view.load(URLRequest(url: URL(string: handler.registerApplicationRoot(for: root))!))
        while try await view.evaluateJavaScript("typeof window.mdReaderOpenDocuments") as? String != "function" {
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        let passed = try await view.callAsyncJavaScript(#"""
        const get = selector => document.querySelector(selector);
        const check = (condition, detail) => {
          if (!condition) throw new Error(detail);
        };
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        const openDoc = (id, source, isReload = false) => {
          window.mdReaderOpenDocuments([{fileName: id, documentID: id, source, isReload}]);
        };
        const current = () => get(".outline-link.is-current")?.textContent;
        const paragraphs = "正文内容\n\n".repeat(35);
        const content = "# 文档\n\n[跳转](#验收标准)\n\n订单**状态**查询\n\n" + paragraphs
          + "## 验收标准\n\n" + paragraphs + "## 附录\n\n末尾";
        openDoc("a.md", content);
        check(getComputedStyle(get("article")).paddingLeft === "120px", "restored gutter");
        get("article a").click();
        check(current() === "验收标准", "Chinese link target");
        const headingTop = () => get("article h2").getBoundingClientRect().top;
        const before = headingTop();
        openDoc("a.md", "# 插入章节\n\n" + paragraphs + content, true);
        check(current() === "验收标准" && Math.abs(headingTop() - before) <= 1, "reload position");
        get(".outline-link:last-child").click();
        await wait(550);
        check(current() === "附录", "last section selection");

        const input = get("#search-input");
        input.value = "订单状态查询";
        input.dispatchEvent(new Event("input"));
        await wait(250);
        check(get("#search-summary").textContent === "1 / 1", "one match across bold text");
        check(document.querySelectorAll("mark.search-hit.is-current").length === 3, "highlight all parts");
        get("#search-close").click();
        check(get("article strong").textContent === "状态", "restore markup after searching");

        const batch = Array.from({length: 20}, (_, i) => ({
          documentID: "doc" + i, fileName: "doc" + i, source: "# Content"
        }));
        window.mdReaderOpenDocuments(batch);
        const strip = get(".tab-list").getBoundingClientRect();
        const tab = get(".document-tab.is-active").getBoundingClientRect();
        check(tab.left >= strip.left - 1 && tab.right <= strip.right + 1, "active tab visible");
        openDoc("a.md", "# Updated", true);
        check(get("article h1").textContent === "Content", "background reload keeps focus");

        const diagram = code => "```mermaid\n" + code + "\n```\n\n";
        const chain = Array.from({length: 22}, (_, i) => "A" + i + "[确认订单" + i + "]").join(" --> ");
        openDoc("diagrams.md", diagram("flowchart TD\nA[开始(入口)] -->|同意(通过)| B{继续?}")
          + diagram("graph TD\nA -->")
          + diagram("stateDiagram-v2\n[*] --> 开始\n开始 --> 完成 : 确认\n完成 --> [*]")
          + diagram("flowchart LR\n" + chain));
        while (get("pre.mermaid")) await wait(100);
        const blocks = [...document.querySelectorAll(".diagram-block")];
        check(blocks[0].querySelector("svg")?.textContent.includes("开始(入口)"), "flowchart labels");
        check(blocks[1].querySelector(".diagram-error pre")?.textContent.includes("A -->"), "invalid source");
        check(blocks[2].querySelector("svg")?.textContent.includes("完成"), "state diagram after error");
        const svg = blocks[2].querySelector("svg.mermaid-svg");
        blocks[2].querySelector(".diagram-expand-button").click();
        check(get("#diagram-dialog[open] #diagram-canvas svg") === svg, "diagram preview");
        const width = svg.getBoundingClientRect().width;
        get("#diagram-zoom-in").click();
        check(width > 0 && svg.getBoundingClientRect().width > width, "diagram zoom");
        get("#diagram-dialog-close").click();
        check(blocks[2].contains(svg), "diagram restored");

        const wide = blocks[3];
        const scroll = wide.querySelector(".diagram-scroll");
        const label = wide.querySelector("svg .node text");
        const fontSize = () => parseFloat(getComputedStyle(label).fontSize) * label.getScreenCTM().a;
        const reader = get("#reader-scroll");
        check(Math.abs(fontSize() - 17) < 0.1, "diagram matches reading font size");
        check(scroll.scrollWidth > scroll.clientWidth && reader.scrollWidth === reader.clientWidth,
          "overflow stays inside the diagram");
        scroll.scrollLeft = 175;
        wide.querySelector(".diagram-fit-button").click();
        check(scroll.scrollWidth <= scroll.clientWidth + 1, "fit inline width");
        wide.querySelector(".diagram-fit-button").click();
        check(Math.abs(scroll.scrollLeft - 175) <= 1, "restore horizontal position");
        const readerTop = reader.scrollTop;
        wide.querySelector(".diagram-expand-button").click();
        check(Math.abs(fontSize() - 17 * 1.25) < 0.1, "readable zoom on open");
        const viewport = get("#diagram-viewport");
        get("#diagram-zoom-fit").click();
        check(viewport.scrollWidth <= viewport.clientWidth + 1, "fit a very wide diagram below 25%");
        get("#diagram-zoom-fit").click();
        check(get("#diagram-zoom-reset").textContent === "125%", "return to reading scale");
        window.mdReaderChangeFontSize(1);
        check(get("#diagram-zoom-reset").textContent === "150%", "native shortcut zooms diagram");
        get("#diagram-dialog-close").click();
        check(Math.abs(fontSize() - 17) < 0.1 && Math.abs(scroll.scrollLeft - 175) <= 1
          && Math.abs(reader.scrollTop - readerTop) <= 1, "close restores diagram and document position");
        return true;
        """#, contentWorld: .page) as? Bool
        precondition(passed == true, "Reader checks did not complete")
    }
}
