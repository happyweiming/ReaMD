# Implementation Plan: Markdown Reader Web 0.1

## Overview

在 Ubuntu 上实现无构建步骤的 Web 验收版，直接服务本地静态资源。渲染层保持可嵌入 WKWebView，首版覆盖本地只读打开、目录、当前文档搜索、多标签、Mermaid.js 流程图、代码高亮、文字颜色和安全清理。

## Architecture Decisions

- 使用原生 ES Modules 和自托管 UMD 依赖，不引入 Node 构建链或运行时 CDN。
- 仅当前标签拥有正文 DOM；每个标签保存原始文本和独立阅读状态。
- markdown-it 输出先经 DOMPurify，再进行受限 DOM 后处理；应用只把已清理 HTML 放入正文。
- Mermaid.js 和 highlight.js 通过本地脚本按需加载；异步结果使用文档 ID 与渲染序号防竞态。
- 首版 Mermaid.js 浏览器包只处理 flowchart/graph；其他 Mermaid 类型显示不支持提示。

## Task List

### Phase 1: Foundation

- [x] Task 1: 固定依赖并搭建静态阅读器外壳
- [x] Task 2: 打开示例和本地文件并管理多标签

### Checkpoint: Foundation

- [ ] 页面可启动，示例与本地文件可只读打开，标签切换和关闭正确

### Phase 2: Core Features

- [x] Task 3: 渲染 Markdown、清理 HTML 并生成目录
- [x] Task 4: 实现当前文档搜索及状态恢复
- [x] Task 5: 按需渲染流程图和代码高亮

### Checkpoint: Core Features

- [ ] W-01 至 W-08 的实际浏览器流程通过
- [ ] 快速切换标签不会出现过期异步内容

### Phase 3: Polish

- [ ] Task 6: 完成主题、响应式、可访问性和全量验收
- [x] Task 7: 改造现代 Chrome 风格标签栏
- [x] Task 8: 合并为单排极简标签栏并提供浮动搜索
- [x] Task 9: 实现目录选中态与滚动跟随
- [x] Task 10: 调研并替换为官方 Mermaid.js 视觉方案
- [x] Task 11: 落地 P0/P1/P2 阅读体验增强
- [x] Task 12: 实现 Native 0.1 原生源码与 M1 构建脚本
- [ ] Task 13: 在 M1 上构建并执行 Native 0.1 实机验收
- [x] Task 14: 配置 DMG 打包与 macOS CI 构建产物
- [x] Task 15: 构建、下载并校验 arm64 DMG 安装包

### Checkpoint: Complete

- [ ] W-01 至 W-10 全部验证
- [ ] 无控制台错误，无运行时外部依赖请求
- [ ] 提供局域网验收地址和本轮已知限制

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| 第三方浏览器包的全局名称或文件布局不同 | High | 固定确切版本，引入前检查包文件及官方说明 |
| 原始 HTML 或 SVG 引入 XSS | High | DOMPurify HTML-only、禁止脚本、CSSOM 白名单、CSP、安全样例实测 |
| 异步图表在标签切换后写回错误文档 | High | 文档 ID + 渲染序号，异步完成后复核 |
| 搜索高亮破坏图表或正文 DOM | Medium | 仅处理正文文本节点，排除 SVG/脚本/样式，搜索前解包旧标记 |
| Web 文件权限与原生不同 | Medium | Web 明确快照和相对图片限制，不将其当作原生验收 |

## Open Questions

无阻塞问题，采用已确认设计中的默认决策。


## Phase 4: Native 0.2 优化与状态栏

- [x] Task 16: 建立稳定文档身份、资源引用计数和异步读取
- [x] Task 17: 实现加载恢复与原生偏好持久化
- [x] Task 18: 优化搜索与 Mermaid 缓存
- [x] Task 19: 完成图标状态栏与字号滑块
- [x] Task 20: 执行回归并生成新版 DMG

### Checkpoint: Native 0.2

- [x] 重复打开/关闭不累积资源，崩溃可恢复文档，偏好跨启动恢复
- [x] 大文件和错误路径有明确反馈，原有核心流程通过
- [x] 状态栏仅保留指定图标控制，字号可拖动调节
- [x] 设计见 `docs/optimization-design.md`，新版 arm64 DMG 已校验

## Phase 5: Remote Update v0.2.4

- [x] Task 21: 建立统一版本、buildNumber 与更新配置
- [x] Task 22: 用测试驱动实现 Windows 独立更新清单验签
- [x] Task 23: 接入 Velopack 并区分 Setup、便携和待重启状态
- [ ] Task 24: 接入 Sparkle 2 并解决非 Xcode framework 嵌入
- [ ] Task 25: 改造 Draft-first 发布流水线与测试更新源
- [ ] Task 26: 执行双平台真实升级和全量回归

- [x] Task 27: 修正 Sparkle 原始 seed 密钥与发布产物校验
- [x] Task 28: 开启 Secret Scanning、Dependabot 与主分支保护
- [ ] Task 29: 完成 macOS 更新 E2E 和真实证书公证验收

### Checkpoint: Remote Update Foundation

- [ ] Windows 单元测试证明有效签名/哈希通过，签名错误、字段篡改和哈希不一致全部失败
- [ ] macOS CI 构建的 DMG 能加载 Sparkle.framework，现有应用功能无回归
- [ ] Windows Setup 显示更新入口，便携 ZIP 不显示更新入口
- [ ] 隔离测试源完成 v0.2.4 → v0.2.5，未修改生产更新源

### Key Technical Decisions

- Sparkle 固定到官方 2.10.1 stable，并使用 `Package.resolved` 锁定解析结果。
- Velopack 固定到官方 1.2.161，vpk 与客户端保持同一版本。
- Windows Ed25519 验证固定使用 NSec.Cryptography 26.4.0；签名由独立密钥完成，不依赖 Authenticode 作为更新包身份依据。
- macOS 生产 `SUPublicEDKey` 通过构建注入；仓库不保存私钥。Windows 测试公钥可进入仓库，正式公钥和私钥分离管理。
