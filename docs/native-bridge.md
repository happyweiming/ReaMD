# Native 0.2 桥接契约

## 原则

- 原生层只负责窗口、文件、权限和菜单；Web 层继续负责渲染与阅读状态。
- 文档内容只通过本地 JavaScript 调用传递，不启动 HTTP 服务。
- 文件读取失败与编码失败都由原生层显示错误，不向 Web 层注入空白文档。
- 相对图片只能访问对应文档所在目录；路径穿越、越权符号链接和远程图片必须拒绝。
- 应用自身资源从 `mdreader://app/index.html` 加载，避免 WKWebView 的 `file://` 模块访问控制导致静态空壳。

## 原生调用 Web

### `window.mdReaderOpenDocuments(documents)`

打开一组本地文档，最后一个主动打开的文档成为活动标签。重新读取后台标签只更新该标签的数据。

```js
[
  {
    documentID: "/Users/example/README.md",
    fileName: "README.md",
    source: "# Title",
    baseURL: "mdreader://<document-root-id>/",
    isReload: false
  }
]
```

- `fileName`：仅用于显示，不作为文件系统路径使用。
- `documentID`：标准化文件路径，用于去重、激活已有标签和关闭后的资源释放。
- `source`：已由原生层按 UTF-8 解码的文本，可能为空字符串。
- `baseURL`：由原生层注册的资源根 URL；Web 预览时为 `null`。
- `isReload` 为 `true` 时按文档 ID 更新内容，保留用户当前选中的标签。省略时按主动打开处理。
- 返回：`undefined`。读取错误在调用前由原生层处理。

### 菜单函数

| 函数 | 返回 | 用途 |
|---|---|---|
| `window.mdReaderOpenSearch()` | `undefined` | 显示并聚焦查找栏 |
| `window.mdReaderMoveSearch(delta)` | `undefined` | `1` 下一个，`-1` 上一个 |
| `window.mdReaderToggleSidebar()` | `undefined` | 切换目录 |
| `window.mdReaderReloadDocument()` | `undefined` | 按文档 ID 重新读取当前原生文件，不刷新 WebView |
| `window.mdReaderChangeFontSize(delta)` | `undefined` | 字号增减 1px，限制在 15–24px |
| `window.mdReaderResetFontSize()` | `undefined` | 恢复 17px |
| `window.mdReaderCloseTab()` | `boolean` | 关闭活动标签；返回关闭后是否仍有标签 |

## Web 调用原生

### `ready`

`window.webkit.messageHandlers.ready.postMessage({ generation: window.mdReaderNative.generation })`

桥接函数安装完成后发送。原生层只有收到与当前加载代数一致的 `ready` 才把待打开文档交给 Web，避免冷启动或旧页面误触发。10 秒未收到会显示可重试错误。

### `documentClosed`

`window.webkit.messageHandlers.documentClosed.postMessage({ documentID })`

关闭原生标签时发送。原生按文档 ID 移除当前文档，递减资源根和授权引用，最后一个引用移除时停止访问安全作用域。

### `preferencesChanged`

`window.webkit.messageHandlers.preferencesChanged.postMessage({ theme, fontSize, gutter, sidebarWidth, fontFamily })`

原生校验主题、字号、留白、侧栏宽度与字体预设后写入 `UserDefaults`。桥接字段 `gutter` 对应本地键 `readingGutter`，支持 32、70、120 三档。首次迁移时，旧版紧凑模式对应 32。

### `toggleZoom`

`window.webkit.messageHandlers.toggleZoom.postMessage({})`

双击标题栏空白区域时调用原生 `NSWindow.zoom`，双击页签或按钮不会触发。

### `startWindowDrag`

`postNativeMessage("startWindowDrag", {})`

标题栏空白区域首次鼠标按下时发送。macOS 记录按下时的鼠标与窗口坐标，在按住左键期间按坐标增量更新窗口位置，并在松开或窗口销毁时停止计时器。第二次点击和标签/按钮操作不会触发拖拽，因此双击缩放保持可用。

### `reloadDocument`

`postNativeMessage("reloadDocument", { documentID })`

按标准化文档 ID 重新读取当前文件并更新既有标签，保留其他标签、滚动位置和搜索状态；读取失败时保留旧内容。状态栏刷新图标和 Cmd/Ctrl+R 使用此消息，不重新加载 WebView。原生版禁用默认右键菜单，避免误触网页 Reload 清空 Web 层标签状态。

### `openFiles`

`window.webkit.messageHandlers.openFiles.postMessage({})`

请求原生 `NSOpenPanel`。无参数；没有取消或失败回调，取消选择不产生新标签。

### `documentChanged`

```js
window.webkit.messageHandlers.documentChanged.postMessage({
  fileName: "README.md"
})
```

当前标签变化时更新原生窗口标题。空文档使用 `MD Reader`。

## 原生标记

原生通过 `WKUserScript` 在文档开始加载时设置 `window.mdReaderNative = { platform: "macOS", generation, preferences }`。存在该标记时，`+` 按钮走原生文件面板；`generation` 防止旧页面就绪回调，`preferences` 恢复主题、字号和行宽。

## 图片 URL

原生文档的相对图片通过 `new URL(relativePath, baseURL)` 解析，并在校验后将绝对地址写回 `img.src`；仅做校验而不改写地址会让 DOM 错用应用页面的基地址。仅允许目标 URL 与当前 `baseURL` 同根。原生 scheme handler 再执行标准化、符号链接解析和目录归属检查。

## 外部链接

Web 层将 HTTP/HTTPS 链接交给 `openExternalURL` 消息。原生层再次校验协议，显示确认框，只有用户确认后才通过 `NSWorkspace` 打开；其他协议不交给系统。
