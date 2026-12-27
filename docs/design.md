# ReaMD 设计说明

状态：Native 0.2 与 Windows 原生实现

首个里程碑：Web 0.1 可交互验收版

## 1. Objective

为 MacBook M1 和 Windows x64 用户制作一个本地、只读、轻量的 Markdown 阅读器。最终交付物是原生 macOS 与 Windows 应用；Ubuntu 上运行的 Web 版本只用于快速查看效果和迭代验收，不替代原生应用。

目标用户需要同时处理多份技术文档，并希望快速定位关键词、按标题导航、查看 Mermaid 流程图，以及保留文档中的字色、高亮和代码差异。

首版成功标准：

- 用户可以在 Safari 中打开示例或本地 Markdown 文件，且文件不会被修改或上传。
- 目录、文内搜索、Mermaid、文字颜色/高亮和多标签形成完整可操作流程。
- 普通文档不加载图表运行库，隐藏标签不各自保留渲染页面。
- 浏览器验收通过后，原生外壳复用同一份渲染 HTML、CSS 和 JavaScript。

## 2. 范围与默认决策

### 2.1 P0：Web 0.1 与首个原生版本必须覆盖

- 打开本地 `.md`、`.markdown` 文件，全程只读；支持 UTF-8 和 UTF-8 BOM，无法解码或空文件均有明确状态。
- CommonMark 与常用 GFM：标题、列表、表格、只读任务列表、删除线、链接、图片和围栏代码块。
- 从标题生成层级目录，点击跳转到正文锚点；中文标题、重复标题和跳级标题均需处理。
- 当前文件关键词搜索、匹配计数、上一个/下一个及结果高亮；默认忽略英文字母大小写，不支持正则。
- ```` ```mermaid ```` 代码块中的流程图（`flowchart`/`graph`）；第一版使用官方 Mermaid.js 11.12.0 并按需加载，其他图表类型明确提示暂不支持。
- `==高亮==`、`<mark>`、受限的 `<span style="color:…">`。
- 代码语法高亮和 `diff` 代码块。
- 多标签打开、切换、关闭和滚动位置恢复。
- 浅色、深色和跟随系统主题。
- 原生版使用一个可见 WebView 渲染当前标签，后台标签只保留轻量文档状态。
- 原生版可通过状态栏图标、菜单或 Cmd/Ctrl+R 重新读取当前文件，更新现有标签而不重载 WebView；文件变化自动监听仍属于 P1。

### 2.2 P1：核心流程验收后再排期

- 原生多窗口和同窗口分屏。
- 文件夹浏览、跨文件全文搜索和文件变化自动刷新。
- Quick Look、PDF 导出、命令行打开。
- 其他 Mermaid 图表类型扩展；Mermaid 12 的 `neo` 外观需另行评估 Safari 17.4+ 基线。

### 2.3 非目标

- Markdown 编辑、保存和替换。
- 云同步、账户、插件系统、知识图谱和 AI 功能。
- 用 Web 版内存数据推断原生应用内存。
- 为首版引入完整前端框架或跨平台桌面运行时。

默认决策：多文件先指标签页；搜索先指当前文件；原生最低系统版本暂定 macOS 13，使用 `WKWebView`，不依赖 MarkdownReader 当前版本要求的 macOS 26 `WebPage`。

## 3. 技术路线

### 3.1 双轨结构

```text
web/src 与 web/vendor 中的共享渲染资源
       ├── Ubuntu：静态 Web 验收壳
       └── macOS：Swift/AppKit + WKWebView 原生壳
```

Ubuntu 当前没有 Node.js、Swift 或 Xcode，因此 Web 验收壳采用无构建步骤的 HTML、CSS 和原生 JavaScript 模块。Python 只提供静态文件服务，不处理文档，也不是最终应用依赖。

为保证 Web 与原生渲染一致，第一版的 Markdown 解析也放在共享 Web 渲染层中，而不是分别在 Web 和 Swift 中维护两套解析器。若 M1 实测显示解析成本明显，再评估将解析迁移到 `cmark-gfm`，并先做兼容性对照。

原生 WKWebView 不以 `file://` 加载 ES 模块，而是通过 `mdreader://app/index.html` 提供应用资源。同目录文档共享带引用计数的资源根；文档图片经路径校验后写回绝对 `mdreader://<document-root-id>/...` 地址，不能仅校验后继续保留相对地址。原生版默认空启动且不显示验收样例，Web 验收页保留示例入口，避免原生启动时提前加载 Mermaid 和代码高亮。

### 3.2 依赖

实现时锁定确切版本并保留第三方许可，运行时不访问 CDN：

| 依赖 | 用途 | 加载策略 |
|---|---|---|
| markdown-it | Markdown 到 HTML | 首屏加载 |
| markdown-it-mark | `==高亮==` | 首屏加载 |
| markdown-it-task-lists | GFM 只读任务列表 | 首屏加载，复选框固定为禁用状态 |
| DOMPurify | HTML 清理 | 首屏加载 |
| Mermaid.js 11.12.0 | 官方 Mermaid 语法与布局到 SVG | 检出 Mermaid 后动态加载，仅处理 flowchart/graph；`base` 自定义主题 |
| highlight.js | 代码与 diff 高亮 | 检出代码块后动态加载所需语言 |

MarkdownReader 主要用于借鉴按需加载、目录定位、主题联动和阅读状态管理；`pluk-inc/markdown-preview` 用于借鉴搜索、多标签和只读交互。只有实际复制源码或资源时才保留对应项目的版权与 MIT 许可文本，借鉴设计本身不冒充复用其代码。

视觉评审后，图表引擎由 Pele 改为官方 Mermaid.js，以获得更熟悉的布局、连线和标签表现。采用 `securityLevel: "strict"`、`base` 低饱和主题及与正文一致的字体；SVG 与 `foreignObject` 内的 XHTML 均经 DOMPurify 清理，并显式启用 `foreignobject` 集成点。Mermaid.js 比 Pele 运行成本更高，因此仍只在含流程图的文档中加载，主题变化时仅重渲染含图表的活动文档。

### 3.3 文档状态与渲染流程

```text
文件选择/拖放
  → 校验扩展名并读取 UTF-8/UTF-8 BOM 文本
  → Markdown 解析与标题 ID 生成
  → HTML 清理及 CSS 属性白名单
  → 当前 WebView/DOM 渲染
  → 按需加载 Mermaid.js 或代码高亮
  → 目录与当前文档搜索文本映射更新
```

标题 ID 由标题文本和递增序号共同生成，不能只依赖英文 slug，以免中文或重复标题产生空 ID、重复 ID。目录按标题层级组装，遇到跳级标题时保留原有顺序，不补造正文标题。

每个标签只保存：稳定 ID、文件名、原始文本、目录、当前标题、滚动位置和独立搜索状态。切出标签时释放其正文 DOM；切回时从原始文本重新渲染，并恢复该标签的当前标题、滚动位置和搜索界面。当前目录项使用 `aria-current="location"` 标记，正文滚动经动画帧节流后更新，目录仅在选中项超出可视区域时自动跟随。第一版不建立持久全文索引。

每次渲染携带“文档 ID + 渲染序号”。Mermaid.js、代码高亮等异步任务完成后必须再次核对当前活动文档及渲染序号，过期结果直接丢弃，防止快速切换标签时把旧文档图表插入新文档。

Web 0.1 的本地文件是读取时的快照，不监听后续外部修改。受浏览器文件权限限制，Web 版只保证内置示例图片、`data:` 图片和用户同时选择的图片；任意 Markdown 相对路径图片由原生版在授权目录内解析，不作为 Web 0.1 的通过条件。

## 4. 安全与隐私

- 默认不自动发出文档相关网络请求，不上传文件，不写入原文件。HTTP/HTTPS 链接仅在用户明确点击并确认后交给系统浏览器打开，使用 `noopener`/`noreferrer`；其他协议默认拒绝。
- Markdown 解析允许原始 HTML 输入，但输出必须经过 DOMPurify；移除脚本、iframe、事件属性和危险 URL。
- 清理后的 `style` 再通过 CSSOM 解析，仅保留合法的 `color` 和 `background-color` 两个长属性；不使用正则解析 CSS，不允许 `background` 简写或其他声明。
- 禁止远程脚本、对象、表单、frame 和自动网络连接；图片仅允许明确授权的本地资源、`data:` 和 `blob:`。
- Web 首版使用 CSP 基线：`default-src 'self'`、`script-src 'self'`、`style-src 'self' 'unsafe-inline'`、`connect-src 'none'`、`object-src 'none'`、`frame-src 'none'`、`base-uri 'none'`、`form-action 'none'`；`img-src` 仅允许上述图片来源。内联样式仍须经过白名单清理，CSP 的 `unsafe-inline` 只用于样式，不用于脚本。原生自定义协议可调整 `default-src`，但不得放宽脚本来源。
- Mermaid 解析失败或类型不支持时显示原因和原始代码，不执行图表中的脚本；异步结果还需通过渲染序号检查。
- 原生版使用非持久 WebView 数据存储、应用沙盒和用户授权的文件访问。
- 搜索高亮不处理 `script`、`style`、SVG 内部文本，避免破坏图表。

## 5. Commands

Web 预览（当前 Ubuntu 可执行）：

```bash
cd /home/liweiming/projects/markdown-reader
python3 -m http.server 5173 --directory web --bind 0.0.0.0
```

本机打开 `http://127.0.0.1:5173`；同一局域网的 M1 打开 `http://<Ubuntu-IP>:5173`。静态首版保存代码后刷新页面，不依赖 Node 热更新服务。HTTP 服务仅暴露 `web/` 目录，只在局域网验收期间运行，不主动暴露到公网。

原生构建（在 M1 上执行，Ubuntu 不可执行）：

```bash
cd /home/liweiming/projects/markdown-reader
./scripts/run-mac.command
```

脚本同步 `web/` 资源，使用 SwiftPM 构建 arm64 Release，生成并 ad-hoc 签名 `build/MarkdownReader.app`，然后启动应用。需要 Xcode 或 Command Line Tools 中的 Swift 工具链。调试构建使用：

```bash
CONFIG=debug ./scripts/run-mac.command
```

手动编译检查可执行 `cd native/macos && swift build -c release --arch arm64`。桥接输入输出约定见 `docs/native-bridge.md`。

生成 DMG 安装包：

```bash
./scripts/build-mac-dmg.sh
```

产物由 `scripts/build-mac-dmg.sh` 按 `config/version.json` 生成。也可将项目上传到 GitHub，工作流 `.github/workflows/macos-dmg.yml` 会在 macOS 构建机上编译、校验并上传 `ReaMD-macOS-arm64` 构建产物。工作流支持手动触发和 `v*` 标签；标签触发的 `Prepare ReaMD release` 只创建经过双平台构建、清单签名和校验的 Draft Release，真实升级验收后再通过 `Publish approved ReaMD release` 公开。当前为 ad-hoc 签名，未经过 Apple 公证。

在 macOS 项目根目录运行离线 WKWebView 回归检查，覆盖留白恢复、目录定位、文内链接、搜索、后台刷新、标签可见性和 Mermaid 预览。

```bash
mkdir -p build
swiftc scripts/check-reader.swift native/macos/Sources/MarkdownReader/WebAssetSchemeHandler.swift -o build/check-reader
build/check-reader web
```

生成应用后可执行 `build/check-reader build/ReaMD.app/Contents/Resources/Web` 复核实际打包的资源。

## 6. Project Structure

```text
docs/
  design.md             # 本设计与关键决策
  acceptance.md         # 分阶段验收和回归清单
  native-bridge.md      # 原生与 Web 的输入输出契约
tasks/                  # 设计确认后的实施计划
web/
  index.html            # Web 验收壳入口
  src/
    main.js             # 启动、事件协调与原生桥接
    renderer.js         # Markdown 渲染、清理和目录
    documents.js        # 标签及阅读状态
    search.js           # 文内搜索
    diagram-dialog.js   # 当前图表的 SVG 放大交互
    preferences.js      # 非敏感阅读偏好
    styles.css          # 语义设计变量与响应式布局
  samples/              # 应用内置验收文档
  vendor/               # 固定版本的第三方静态资源及许可
native/
  macos/
    Package.swift       # SwiftPM arm64 原生工程
    Sources/            # AppKit 窗口、文件与 scheme handler
    Resources/          # Info.plist 与沙盒权限
scripts/                # 预览、资源同步和 Mac 构建辅助脚本
```

`web/src` 与 `web/vendor` 是共享渲染资源；Web 特有文件选择逻辑不得渗入原生文件访问层。

## 7. Code Style

- 使用原生 ES Modules，函数和变量采用 `camelCase`，文件名采用 `kebab-case.js`。
- 优先小函数和直接数据流，不引入通用事件总线或过早抽象。
- CSS 使用语义变量和 4px 间距基准，不为视觉装饰牺牲正文密度。
- 所有按钮可键盘操作；图标按钮提供可访问名称；动态搜索结果通过 live region 宣告。

```js
export function createDocumentTab(fileName, source) {
  return {
    id: crypto.randomUUID(),
    fileName,
    source,
    scrollTop: 0,
  };
}
```

## 8. Testing Strategy

- 每个垂直切片完成后执行对应验收项，再进入下一切片。
- 浏览器检查实际渲染、交互、控制台和网络，不只检查源码或页面能否导入。
- 至少覆盖 320、768、1024、1440px 布局，重点保证 Mac 桌面窗口尺寸。
- 原生版必须在 M1 实机验收文件权限、快捷键、窗口行为和 WebKit 兼容性。
- 性能只测量 M1 Release 构建，合并统计主进程和 WebKit 子进程。

## 9. Boundaries

- Always：保持只读和本地处理；清理不可信 HTML；维护验收清单；每轮验证真实用户流程。
- Ask first：增加本设计之外的依赖、改变最低 macOS 版本、引入远程服务、扩大功能范围或改变共享解析架构。
- Never：修改用户 Markdown 原文件；上传文档；提交凭据；直接放开任意 HTML/JavaScript；编辑第三方 vendor 源码；把 Web 预览宣称为原生性能验收。

## 10. Success Criteria

Web 0.1 完成时，`docs/acceptance.md` 的 W-01 至 W-10 全部通过，页面无控制台错误，无文档相关外部网络请求。

首个原生版本完成时，N-01 至 N-06 全部通过，并记录普通文档、五个后台标签和多图文档三组 M1 Release 内存基线。具体 MB 优化目标在取得基线后由用户确认。

## 11. 阅读体验增强（已确认 P0/P1/P2）

- 语义颜色满足功能性文字至少 4.5:1 的目标；采用 17px/1.78 正文基线，优化段落、标题、列表、链接、代码和表格。
- Mermaid 支持点击或键盘打开放大视图，SVG 可缩放、拖动、适应窗口，Escape 关闭并恢复阅读位置；只操作当前图表。
- 正文字号支持 Cmd/Ctrl `+`、`-`、`0`，范围 15–24px；提供紧凑/舒适两档行宽，正文与 UI 独立缩放。
- 主题包括跟随系统、浅色、深色和低眩光米黄；图表主题随阅读主题重新渲染。
- 字号、行宽和主题偏好只保存非敏感设置；统一关键组件圆角与间距，不引入渐变和额外装饰。
- 增加中英文长文、深层列表、长表格及 20+ 节点流程图样例，覆盖 100%/125%/150% 字号和目录回归。

## 12. Open Questions

以下默认值可在实施前修改；不修改则按默认值推进：

1. 当前 M1 的 macOS 版本未提供：默认以 macOS 13 + `WKWebView` 为兼容基线。
2. “同时预览多个文件”是否必须同窗口并排：默认首版标签页，多窗口/分屏进入 P1。
3. 关键词搜索是否必须首版覆盖整个文件夹：默认首版仅当前文件。
4. Mermaid 兼容性：默认使用官方 Mermaid.js 11.12.0，避免 Mermaid 12 的 Safari 17.4+ 基线；macOS 13 Safari 的实际表现仍需在 M1 上确认。

## 13. 应用内更新（设计待评审）

远程应用更新仅保留 Windows 的 Velopack 方案。macOS 的 Sparkle 方案已实现并验证后整体移除：分发签名与公证需要付费 Apple Developer 凭据，成本高于收益，macOS 改为直接分发 DMG。历史设计见 `docs/auto-update-design.md`（macOS 部分已作废）。
