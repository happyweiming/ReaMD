# Markdown Reader Web 0.1 Tasks

## Task 1: 固定依赖并搭建静态阅读器外壳

**Description:** 下载固定版本的本地依赖，建立具有工具栏、标签区、目录和正文区的静态页面。

**Acceptance criteria:**
- [x] 页面通过 Python 静态服务打开，无构建步骤和运行时 CDN。
- [x] 页面具有完整空状态、可访问控件和 CSP。

**Verification:**
- [x] 浏览器检查页面、可访问控件和本地资源；控制台检查留待最终验收。
- [x] 记录依赖版本、来源、许可和校验值。

**Dependencies:** None

**Files likely touched:** `web/index.html`、`web/src/styles.css`、`web/vendor/THIRD_PARTY.md`

**Estimated scope:** Medium

## Task 2: 打开示例和本地文件并管理多标签

**Description:** 加入三个内置样例、UTF-8 文件读取、拖放和单正文区的标签状态管理。

**Acceptance criteria:**
- [x] 示例和本地文件以独立标签打开，非法文件有错误提示。
- [x] 切换/关闭标签及滚动状态符合 W-02、W-08。

**Verification:**
- [x] 浏览器实际打开、拖放、切换和关闭文件。

**Dependencies:** Task 1

**Files likely touched:** `web/src/documents.js`、`web/src/samples.js`、`web/src/main.js`、`web/samples/diagram.svg`

**Estimated scope:** Medium

## Task 3: 渲染 Markdown、清理 HTML 并生成目录

**Description:** 接入 Markdown 解析、GFM、文字颜色、高亮、受限 URL 和标题目录。

**Acceptance criteria:**
- [x] W-03、W-04、W-07 的渲染与安全场景通过。
- [x] 中文、重复和跳级标题均有正确目录及唯一锚点。

**Verification:**
- [x] 浏览器检查 DOM、目录跳转和安全样例。

**Dependencies:** Task 2

**Files likely touched:** `web/src/renderer.js`、`web/src/main.js`、`web/src/styles.css`

**Estimated scope:** Medium

## Task 4: 实现当前文档搜索及状态恢复

**Description:** 实现正文文本匹配、结果遍历、ARIA 状态和每标签独立搜索状态。

**Acceptance criteria:**
- [x] 中文/英文搜索、循环遍历、清空和标签恢复符合 W-05。
- [x] 搜索不修改 SVG、脚本或样式节点。

**Verification:**
- [x] 浏览器验证匹配计数、结果导航和标签切换。

**Dependencies:** Task 3

**Files likely touched:** `web/src/search.js`、`web/src/main.js`、`web/src/styles.css`

**Estimated scope:** Medium

## Task 5: 按需渲染流程图和代码高亮

**Description:** 本地动态加载 Pele 与 highlight.js，支持流程图、代码和 diff，并处理加载错误和竞态。

**Acceptance criteria:**
- [x] W-06 的图表、错误和不支持类型场景通过。
- [x] 普通文档不加载增强库，过期结果不写回。

**Verification:**
- [x] 浏览器检查网络、SVG、代码高亮和快速标签切换。

**Dependencies:** Task 3

**Files likely touched:** `web/src/enhancements.js`、`web/src/main.js`、`web/src/styles.css`

**Estimated scope:** Medium

## Task 6: 完成主题、响应式、可访问性和全量验收

**Description:** 完善主题、窄屏目录、键盘操作和空/错误状态，执行全部 Web 验收。

**Acceptance criteria:**
- [ ] W-01 至 W-10 全部有实际验证结果。
- [x] 320/768/1024/1440px 无页面级横向溢出，控制台无错误。

**Verification:**
- [x] 浏览器截图、DOM、控制台、网络及交互检查。
- [x] 更新验收结果并提供局域网地址。

**Dependencies:** Tasks 4 and 5

**Files likely touched:** `web/index.html`、`web/src/main.js`、`web/src/styles.css`、`docs/acceptance.md`

**Estimated scope:** Medium

## Task 7: 改造现代 Chrome 风格标签栏

**Description:** 使用纯 CSS 实现现代 Chrome 式圆角当前标签、底部外扩连接和后台标签悬停，补充文档图标与打开新标签按钮。

**Acceptance criteria:**
- [x] 深浅色下当前标签与正文连接，`+` 紧跟最后一个标签。
- [x] 320/1440px 无控件重叠，标题截断与横向滚动正常。
- [x] 文件选择、标签关闭和方向键行为无回归。

**Verification:**
- [x] 改前/改后及深浅色截图检查，headless 控制台 0 消息。
- [x] 实际点击 `+` 并使用方向键切换标签。
- [x] 新增 W-11 验收记录。

**Dependencies:** Task 6 的自动化部分

**Files touched:** `web/index.html`、`web/src/main.js`、`web/src/styles.css`、`docs/acceptance.md`

**Estimated scope:** Medium

## Task 8: 合并为单排极简标签栏并提供浮动搜索

**Description:** 移除标题栏品牌、常驻搜索、打开文件、主题和目录控件，将标签合并到唯一标题行；搜索改为按需浮层，其他入口移至状态栏和快捷键。

**Acceptance criteria:**
- [x] 顶部只有标签与 `+`，不再有两行工具栏。
- [x] Cmd/Ctrl+F 打开浮动搜索，Escape 关闭并清除高亮。
- [x] 目录、主题、打开文件和标签键盘行为保持可用。

**Verification:**
- [x] 浅色、深色、320px 和 1440px 截图检查，控制台 0 消息。
- [x] 实际验证搜索快捷键、Escape、状态栏搜索和 Cmd/Ctrl+B。
- [x] 新增 W-12 验收记录并清理旧 CSS/JS 引用。

**Dependencies:** Task 7

**Files touched:** `web/index.html`、`web/src/main.js`、`web/src/styles.css`、`docs/acceptance.md`

**Estimated scope:** Medium

## Task 9: 实现目录选中态与滚动跟随

**Description:** 为目录增加当前标题状态、点击选中、正文滚动跟随、标签状态恢复和必要的目录自动滚动，并补充无障碍语义。

**Acceptance criteria:**
- [x] 任意时刻至多一个目录项使用 `aria-current="location"`。
- [x] 点击和手动滚动均更新选中态，切换标签后恢复。
- [x] 目录仅在当前项超出可视区域时自动跟随，不强制反复居中。

**Verification:**
- [x] headless DOM 检查唯一当前项，控制台 0 消息。
- [x] 实际点击目录、滚动正文、切换标签并截图检查。
- [x] 更新设计文档并新增 W-13 验收记录。

**Dependencies:** Task 8

**Files touched:** `web/src/documents.js`、`web/src/renderer.js`、`web/src/main.js`、`web/src/styles.css`、`docs/design.md`、`docs/acceptance.md`

**Estimated scope:** Medium

## Task 10: 调研并替换为官方 Mermaid.js 视觉方案

**Description:** 对照 Pele/Obsidian、官方 Mermaid.js 和阅读器预览实践，将默认图表引擎替换为官方 Mermaid.js 11.12.0，并实现与正文一致的低饱和主题。

**Acceptance criteria:**
- [x] 流程图使用官方布局、曲线、圆角和低饱和配色，文字完整可读。
- [x] 深浅色重新渲染均正常，错误语法保留原文。
- [x] `securityLevel: "strict"`，SVG 与 foreignObject/XHTML 均经过清理，普通文档不加载图表库。

**Verification:**
- [x] 改前/改后及深浅色截图检查，标签 DOM 与控制台检查。
- [x] 验证错误语法、官方 SVG 和 `foreignobject` 集成点。
- [x] 更新设计、依赖和 W-14 验收记录，移除未使用的 Pele 资源。

**Dependencies:** Task 9

**Files touched:** `web/src/enhancements.js`、`web/src/main.js`、`web/src/styles.css`、`web/src/samples.js`、`web/vendor/mermaid/*`、`web/vendor/THIRD_PARTY.md`、`docs/design.md`、`docs/acceptance.md`

**Estimated scope:** Medium

## Task 11: 落地 P0/P1/P2 阅读体验增强

**Description:** 完成对比度和排版优化、Mermaid 放大交互、字号/行宽/主题偏好、米黄主题、圆角统一及长文验收样例。

**Acceptance criteria:**
- [x] P0：颜色、正文层级、链接、代码和表格达到已确认改进目标。
- [x] P1：Mermaid 可缩放/拖动/适应窗口，字号和行宽可调且偏好可恢复。
- [x] P2：米黄主题、关键圆角和中英文长文样例完整可用。
- [x] W-15 与既有功能回归通过，控制台无错误。

**Verification:**
- [x] 计算语义颜色对比度并检查三种主题截图。
- [x] 实际测试图表放大键盘/指针操作、字号快捷键和偏好刷新恢复。
- [x] 检查长文、复杂图表、窄屏和既有 W-01 至 W-14 核心流程。

**Dependencies:** Task 10

**Files likely touched:** `web/index.html`、`web/src/main.js`、`web/src/enhancements.js`、`web/src/styles.css`、`web/src/samples.js`、`docs/acceptance.md`

**Estimated scope:** Medium

## Task 12: 实现 Native 0.1 原生源码与 M1 构建脚本

**Description:** 使用 SwiftPM/AppKit 实现原生窗口、文件读取、菜单、沙盒图片访问和 Web 桥接，并提供 arm64 一键构建打包脚本。

**Acceptance criteria:**
- [x] 原生与 Web 桥接契约完整，复用现有标签和阅读状态。
- [x] 支持文件面板、Finder 打开、UTF-8/BOM、菜单快捷键和只读权限。
- [x] 相对图片经过目录归属与符号链接检查，构建脚本生成 arm64 .app。

**Verification:**
- [x] plist、桥接符号、资源一致性、CSP 和 shell 语法检查通过。
- [x] 现有 Web 渲染回归无重复 ID、无控制台错误。
- [ ] 在 M1 上编译并运行（Task 13）。

**Dependencies:** Task 11

**Files touched:** `native/macos/**`、`scripts/*`、`web/index.html`、`web/src/documents.js`、`web/src/main.js`、`web/src/renderer.js`、`docs/native-bridge.md`

**Estimated scope:** Medium

## Task 13: 在 M1 上构建并执行 Native 0.1 实机验收

**Description:** 由用户在 M1 上运行一键构建脚本，验证原生文件、渲染、交互、权限、性能与安装行为。

**Acceptance criteria:**
- [ ] `scripts/run-mac.command` 成功生成并启动 arm64 应用。
- [ ] N-01 至 N-06 全部有实机结果。
- [ ] 记录 Release 内存基线并处理阻塞问题。

**Verification:**
- [ ] 构建日志无编译或签名错误。
- [ ] 原生文件和相对图片可用，无越权访问。
- [ ] 原生快捷键和 WebKit 渲染与 Web 验收版一致。

**Dependencies:** Task 12

**Files likely touched:** 依据 M1 构建结果决定。

## Task 14: 配置 DMG 打包与 macOS CI 构建产物

**Description:** 增加可复用的 DMG 打包脚本和 GitHub Actions macOS 工作流，自动编译 arm64、生成并校验 DMG、上传构建产物。

**Acceptance criteria:**
- [x] 打包脚本生成包含应用和 Applications 快捷方式的 arm64 DMG。
- [x] CI 支持手动和标签触发，并上传 MD-Reader-macOS-arm64。
- [x] 文档说明下载、安装及未公证提示。

**Verification:**
- [x] Shell 与 YAML 语法检查通过。
- [x] 在 macOS CI 上实际生成并下载 DMG（更新 E2E 中 Sparkle 下载了 `ReaMD-0.2.5-arm64.dmg`）。

**Dependencies:** Task 12

**Files touched:** `scripts/build-mac-dmg.sh`、`scripts/run-mac.command`、`.github/workflows/macos-dmg.yml`、`docs/design.md`、`docs/acceptance.md`

**Estimated scope:** Small

## Task 15: 构建、下载并校验 arm64 DMG 安装包

**Description:** 在 GitHub Actions 的 macOS runner 上完成 Swift 编译、资源打包、ad-hoc 签名和 DMG 校验，并下载构建产物。

**Acceptance criteria:**
- [x] Build macOS DMG 工作流成功完成。
- [x] 本地下载 MD-Reader-0.1.0-arm64.dmg。
- [x] 记录 DMG 大小、SHA-256 和未公证安装提示。

**Verification:**
- [x] 运行 47596208538 的全部步骤成功，macOS runner 上实际启动应用并确认进程持续运行。
- [x] DMG 文件约 1.3 MB，SHA-256 为 `e1ca69ebcf625c8fe1963ca6a5ded6e1b1b1c5b300b333355c1a44cb4b5a18ae`。
- [ ] 在 M1 上实际安装并启动，继续 Native 验收。

**Dependencies:** Task 14

**Files produced:** `build/artifacts/MD-Reader-0.1.0-arm64.dmg`


## Task 16: 建立稳定文档身份、资源引用计数和异步读取

**Description:** 以标准化路径去重文档，按目录共享资源根，在标签关闭时释放授权和资源，并在后台读取有大小上限的 Markdown 与图片。

**Acceptance criteria:**
- [x] 重复打开同一文件不产生重复标签或资源根，关闭后引用正确归零。
- [x] 超过 20 MiB、非法编码和读取失败有准确错误，读取期间主线程不阻塞。

**Verification:** macOS CI 重复打开/关闭、同目录文件、越限文件和原有相对图片回归。

**Dependencies:** `docs/optimization-design.md`

**Files likely touched:** `MainWindowController.swift`、`WebAssetSchemeHandler.swift`、`documents.js`、`main.js`

**Estimated scope:** Medium

## Task 17: 实现加载恢复与原生偏好持久化

**Description:** 增加 ready 超时、导航错误页、WebContent 重载恢复和 UserDefaults 偏好桥接。

**Acceptance criteria:**
- [x] JS 未就绪有可见错误和重试，WebContent 终止后当前文档重新打开。
- [x] 重启后主题、字号和行宽恢复，文档不持久化。

**Verification:** CI 模拟终止/超时和重启偏好，原有冷启动无回归。

**Dependencies:** Task 16

**Files likely touched:** `MainWindowController.swift`、`preferences.js`、`main.js`

**Estimated scope:** Medium

## Task 18: 优化搜索与 Mermaid 缓存

**Description:** 搜索去抖并缓存节点与当前匹配，按当前主题和字号缓存已清理 Mermaid SVG，跳过纯行宽变化的重渲染。

**Acceptance criteria:**
- [x] 搜索计数和循环导航一致，缓存重渲染时失效。
- [x] Mermaid 缓存无重复 ID、无过期写回，源文档和偏好变化正确失效。

**Verification:** 长文搜索、快速切换、主题/字号/行宽变化和现有 Mermaid 浏览器回归。

**Dependencies:** Task 16

**Files likely touched:** `search.js`、`enhancements.js`、`documents.js`、`main.js`

**Estimated scope:** Medium

## Task 19: 完成图标状态栏与字号滑块

**Description:** 目录/行宽/主题/字号改为图标，移除搜索、只读和左下文件名，字号改为点击后拖动滑块。

**Acceptance criteria:**
- [x] 状态栏只保留指定控制，图标有动态可访问名称和可见焦点。
- [x] 滑块拖动即时改变 15–24px 字号，支持复位、Escape 和外部点击关闭。

**Verification:** 浏览器键盘/鼠标/触摸与窄屏检查，macOS 截图检查。

**Dependencies:** Task 17

**Files likely touched:** `index.html`、`styles.css`、`main.js`

**Estimated scope:** Medium

## Task 20: 执行回归并生成新版 DMG

**Description:** 更新桥接和验收文档，执行完整 macOS CI、浏览器回归、DMG 冷启动和构建产物校验。

**Acceptance criteria:**
- [x] 全部核心回归通过，无新增 JS/Swift 错误。
- [x] 新 arm64 DMG 已上传并替换本地下载文件，记录 SHA-256。

**Verification:** macOS CI、真实浏览器、DMG 挂载冷启动及校验和。

**Dependencies:** Tasks 16–19

## Task 21: 建立统一版本、buildNumber 与更新配置

**Description:** 将当前分散的 0.2.3 版本改为单一版本源，并为 macOS 内部 buildNumber、更新 feed 和密钥注入提供构建参数。

**Acceptance criteria:**
- [x] `config/version.json` 包含 marketingVersion 0.2.4 与 buildNumber 2。
- [x] macOS Info.plist 的 CFBundleShortVersionString/CFBundleVersion 由版本文件生成。
- [x] Windows 版本和 Release 包名由同一版本文件派生。
- [x] 仓库不包含任何更新私钥。

**Verification:**
- [x] shell/Python 语法与 JSON 校验通过。
- [x] macOS CI 构建产物显示 0.2.4/2。
- [x] Windows CI 构建产物版本为 0.2.4。

**Dependencies:** `docs/auto-update-design.md`

**Files likely touched:** `config/version.json`、`scripts/build-mac-dmg.sh`、`native/macos/Resources/Info.plist`、`windows/ReaMD/ReaMD.csproj`、release workflows

**Estimated scope:** Medium

## Task 22: 用测试驱动实现 Windows 独立更新清单验签

**Description:** 实现 schema、keyId、通道、版本、包名和 SHA-256 验证，先以 xUnit 覆盖正反路径。

**Acceptance criteria:**
- [x] 有效 detached Ed25519 签名和匹配资产通过。
- [x] 签名错误、未知 keyId、字段篡改、包名/版本/通道/哈希不匹配全部失败。
- [x] 清单和签名大小有上限，底层解析异常统一为领域异常且不泄露密钥材料。
- [x] 现有 Windows 资源根测试继续通过。

**Verification:**
- [x] `dotnet test windows/ReaMD.Tests/ReaMD.Tests.csproj --configuration Release`
- [x] Windows CI 构建通过（运行 `47862654607`）。

**Dependencies:** Task 21

**Files likely touched:** `windows/ReaMD/UpdateManifest.cs`、`UpdateVerification.cs`、`ReaMD.csproj`、`ReaMD.Tests/UpdateVerificationTests.cs`

**Estimated scope:** Medium

## Task 23: 接入 Velopack 并区分 Setup、便携和待重启状态

**Description:** 在 Program 初始化 Velopack，在 MainForm 增加仅安装态可用的更新菜单和状态机。

**Acceptance criteria:**
- [x] Setup 安装实例显示“检查更新”，便携 ZIP 隐藏入口并提示手动下载。
- [ ] 检查、下载、验签、确认重启状态不能重复触发。
- [x] 清单验证和完整包哈希通过前不得调用外部更新器。
- [ ] 更新重启前提示当前标签会关闭，磁盘 Markdown 文件不被修改。

**Verification:**
- [x] Windows CI 单元测试与 GUI smoke 通过（运行 `47862654607`）。
- [x] 本地隔离 packages 目录完成 0.2.4 → 0.2.5 升级（运行 `47885700662`）。

**Dependencies:** Tasks 21–22

**Files likely touched:** `Program.cs`、`MainForm.cs`、`UpdateService.cs`、`ReaMD.csproj`、Windows workflow

**Estimated scope:** Medium

## Task 24: 接入 Sparkle 2 并解决非 Xcode framework 嵌入

**Description:** 为 SwiftPM/AppKit 应用接入 Sparkle 2.10.1、标准更新菜单和沙盒 XPC 要求。

**Acceptance criteria:**
- [x] `Sparkle.framework` 被嵌入 `Contents/Frameworks` 且 rpath 指向 loader 相对目录。
- [x] XPC、Autoupdate、Updater、framework、外层 App 分别签名。（CI 以 ad-hoc 身份验证签名顺序，Developer ID 下需复验）
- [x] Info.plist 注入 SUFeedURL、SUPublicEDKey 和沙盒/签名 feed 设置。
- [ ] 只读 DMG/App Translocation 有明确提示，现有阅读回归无变化。

**Verification:**
- [x] macOS 完整诊断通过，应用启动后 framework 可加载。
- [x] codesign 与 entitlements 检查通过。
- [x] 隔离 appcast 完成旧版到新版。（macOS run `47964872215`）

**Dependencies:** Task 21

**Files likely touched:** `Package.swift`、`AppDelegate.swift`、`UpdateController.swift`、`Info.plist`、`Entitlements.plist`、`build-mac-dmg.sh`、macOS workflows

**Estimated scope:** Large

## Task 25: 改造 Draft-first 发布流水线与测试更新源

**Description:** 双平台构建产物统一进入一个 Draft Release，隔离测试通过后才公开稳定更新源。

**Acceptance criteria:**
- [x] vpk 显式使用 stable 通道，生产不调用 `vpk upload --publish`。
- [ ] 唯一汇总 Job 创建 Draft，所有资产 SHA-256 一致。
- [x] appcast、Windows manifest 和 sig 使用锁定版本的 Sparkle/NSec/OpenSSL 工具生成并验证。（反向篡改用例仍未覆盖，见 U-06）
- [x] 私钥仅来自 CI Secret，日志无密钥值。

**Verification:**
- [x] YAML 语法检查。
- [x] update-test workflow 从测试公钥构建并完成升级。（macOS `47964872215`、Windows `47952219360`）
- [ ] production release workflow 默认停在审批门槛。

**Dependencies:** Tasks 22–24

**Files likely touched:** `.github/workflows/release.yml`、`.github/workflows/update-test.yml`、`scripts/release/*`

**Estimated scope:** Large

## Task 26: 执行双平台真实升级和全量回归

**Description:** 使用隔离 v0.2.4/v0.2.5 构建完成真实升级、异常路径和既有阅读功能验收。

**Acceptance criteria:**
- [x] macOS/Windows 均从 0.2.4 成功升级到 0.2.5 并显示正确版本。（macOS `47964872215`、Windows `47952219360`）
- [ ] 错误签名、篡改清单、损坏包、断网、取消和便携模式均安全失败。
- [x] 现有文件、目录、搜索、Mermaid、复制、刷新和窗口交互回归通过。
- [ ] Release 附件与 SHA256SUMS 下载验证通过。

**Verification:**
- [x] macOS diagnostic run、Windows unit/GUI run、update E2E run 记录。
- [ ] 人工检查更新界面截图和错误文案。

**Dependencies:** Tasks 21–25

**Files likely touched:** `docs/acceptance.md`、workflows、tests and release scripts

**Estimated scope:** Medium

## Checkpoint: Remote Update Ready For Production Review

- [ ] Tasks 21–26 全部完成且 CI 通过
- [ ] 生产密钥和凭据已另行配置，仓库无秘密
- [ ] M1/Windows 实机验收通过后方可公开稳定更新源

## Task 27: 修正 Sparkle 原始 seed 密钥与发布产物校验

**Description:** 按 Sparkle CLI 源码要求使用 Base64 原始 32 字节 seed，并允许 Velopack packId 前缀的 Setup 文件名。

**Acceptance criteria:**
- [x] 生产和测试 Sparkle Secrets 均为原始 seed Base64，不是 PEM。
- [x] 公钥与私钥由同一密钥对生成且已验证可重建。
- [x] publish-release 接受 `*Setup.exe`。
- [x] 更新对话框不在操作可能仍运行时 Dispose CancellationTokenSource。

**Verification:** macOS update-test 重新运行并通过 appcast 生成。

**Dependencies:** Tasks 24–25

## Task 28: 开启仓库安全与分支保护

**Description:** 为包含更新签名流程的项目启用基础供应链保护。

**Acceptance criteria:**
- [x] Secret Scanning 和 push protection 已开启。
- [x] Vulnerability alerts、Dependabot security updates 和自动修复已开启。
- [x] `.github/dependabot.yml` 覆盖 Actions、NuGet 和 SwiftPM。
- [x] `main` 要求 PR review 和 Windows/macOS 状态检查。

**Verification:** GitHub API 返回相应配置。

**Dependencies:** Windows/macOS workflow 已增加 push/PR 触发。

## Task 29: 完成 macOS 更新 E2E 和真实证书公证验收

**Description:** 使用修正后的密钥配置和通用 GUI 定位完成 macOS 0.2.4 → 0.2.5 真实升级。

**Acceptance criteria:**
- [x] appcast 生成和签名成功。（生成侧已验证，客户端验签待 UI E2E）
- [x] Sparkle UI 可找到并触发更新。
- [x] 应用安装目录版本最终变为 0.2.5。
- [ ] Developer ID 签名和 stapled notarization 成功（需要用户提供证书 Secrets）。

**Verification:** macOS update-test 和 tag prepare-release/publish E2E。

**Dependencies:** Tasks 27–28

## Task 30: 稳定 macOS 崩溃恢复与更新 E2E 定位

**Description:** 修正诊断工作流误杀其它实例 WebContent 的问题，补齐依赖锁文件，并让更新 E2E 自带可访问性转储。

**Acceptance criteria:**
- [x] 诊断工作流以启动前后 WebContent PID 差集定位本应用实例的进程。
- [x] 进程清单和 PID 差集文件进入诊断 artifact。
- [x] `native/macos/Package.resolved` 提交并锁定 Sparkle 2.10.1 的 commit。
- [x] Sparkle 更新对话框按钮可被自动定位并点击。

**Verification:** `diagnose-app` 的 “Verify WebContent recovery and resource release” 步骤通过；macOS `macos-update-test` 的 `click-attempts.log` 记录按钮清单。

**Dependencies:** Tasks 24、27、29

## Task 31: 修正版本覆盖与 Sparkle XPC 签名

**Description:** 修复两处会让 macOS 应用内更新静默失效的真实缺陷，并让 E2E 能证明安装落地。

**Acceptance criteria:**
- [x] `read-version.sh` 尊重 `MARKETING_VERSION`/`BUILD_NUMBER`/`SPARKLE_FEED_URL`/`WINDOWS_UPDATE_SOURCE` 环境覆盖，缺字段仍报错。
- [x] `build-mac-dmg.sh` 把 `VERSION` 作为 `MARKETING_VERSION` 别名，删除自引用赋值。
- [x] `release.yml` 通过共享脚本读取版本，不再自带 sed 解析。
- [x] Sparkle 的 `Downloader.xpc` 与 `Installer.xpc` 一样以宿主身份重签。
- [x] E2E 挂载 DMG 断言 `CFBundleShortVersionString`/`CFBundleVersion` 与期望一致。
- [x] `hdiutil verify` 改为递增退避重试并在失败时输出 `hdiutil info`。

**Verification:** macOS 更新 E2E `47964872215` 通过：0.2.4/2 与 0.2.5/3 两个隔离包 → 检查更新 → 点击"安装更新" → 下载 DMG → 安装目录版本变为 0.2.5。

**Dependencies:** Tasks 24、27、29、30

## Task 32: 移除 macOS 应用内更新（Sparkle）

**Description:** 分发签名与公证需要付费 Apple Developer 凭据，成本高于收益。整体移除 macOS 应用内更新，macOS 改为直接分发 DMG；Windows Velopack 更新保持不变。本任务取代 Task 24、29、30 中的 macOS 更新部分。

**Acceptance criteria:**
- [x] 删除 `import Sparkle`、`SPUStandardUpdaterController`、`checkForUpdates` 与两个保护弹窗（约 42 行）。
- [x] 删除「检查更新…」菜单项。
- [x] 移除 SwiftPM Sparkle 依赖、`Package.resolved` 与多余的 rpath linker 设置。
- [x] 移除 Info.plist 的 `SUFeedURL`/`SUPublicEDKey`/`SUEnableAutomaticChecks`/`SUEnableInstallerLauncherService`。
- [x] 移除 entitlements 中 Sparkle 的两个 mach-lookup 例外。
- [x] 移除构建脚本的 Sparkle.framework 查找、拷贝与 5 处嵌套签名。
- [x] 删除 `generate-mac-appcast.sh` 与 `macos-update-test.yml`；清理 `configure-mac-info.sh`、`read-version.sh`、`config/version.json`。
- [x] `release.yml` 改为有证书则签名公证、无证书则 ad-hoc；`publish-release.yml` 不再要求 appcast.xml。
- [x] 诊断工作流不再断言 Sparkle.framework 与 rpath。
- [ ] 移除后 macOS 全量阅读回归与 Windows 回归通过。

**Verification:** PR 检查 `diagnose-app` 与 `build-windows`；合并后 main 的 push 检查。

**Dependencies:** Tasks 24、29、30、31
