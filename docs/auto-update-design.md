> **状态（2026-12-08）**：macOS 的 Sparkle 方案已实现并端到端验证（run `47964872215`）后**整体移除**。原因是分发签名与公证需要付费 Apple Developer 凭据，成本高于收益；macOS 改为直接分发 DMG，发布 workflow 在有证书时签名公证、无证书时 ad-hoc 签名。本文档 macOS 部分仅作历史设计记录，**不再代表当前实现**。Windows 的 Velopack 方案保持不变且仍然有效。

# ReaMD 应用内更新设计

状态：待评审（已完成首轮风险复核并修订，尚未实施）  
日期：2026-12-07  
适用版本：以 v0.2.3 为当前基线，首个更新器版本建议为 v0.2.4

## 1. 背景与目标

ReaMD 当前通过 GitHub Releases 分发 macOS DMG 和 Windows ZIP。用户升级时必须手动下载、解压或覆盖安装。目标是在不改变本地只读阅读、不上传文档、不引入 Electron 的前提下，为 macOS 和 Windows 提供可信的应用内更新能力。

目标用户流程：

1. 用户在应用内选择“检查更新…”。
2. 应用检查正式版更新并展示版本号、更新说明和包大小。
3. 用户确认下载，查看明确进度。
4. 下载和签名校验完成后，用户点击“更新并重启”。
5. 应用完成替换并启动新版本；磁盘上的 Markdown 文件不发生变化。

成功标准不是“能下载新包”，而是旧版本能够安全、可恢复地升级到真实新版本，且错误签名、损坏包、断网和权限失败均不会破坏当前安装。

## 2. 当前约束

| 项目 | 当前状态 | 对更新设计的影响 |
|---|---|---|
| macOS | SwiftPM、AppKit、macOS 13+、arm64 | 使用 Sparkle 2，不更换应用架构 |
| macOS 沙盒 | 已启用，已有 `network.client` | 需要 Installer XPC；无需 Downloader XPC |
| macOS 分发 | DMG、ad-hoc 签名、未公证 | 更新包可复用 DMG；公开分发应升级 Developer ID 与公证 |
| macOS 版本 | `CFBundleShortVersionString=0.2.3`，`CFBundleVersion=1` | 下一版必须提升内部版本，不能继续固定为 1 |
| Windows | .NET 10、WinForms、WebView2、x64 | 使用 Velopack，保留现有技术栈 |
| Windows 分发 | 自包含单文件 EXE + ZIP | 首次安装改为 Setup 主入口，ZIP 可作为无更新便携版保留 |
| Release | 标签触发 macOS/Windows 构建并直接发布 | 改为构建、签名、验证后再公开稳定更新源 |
| 文档状态 | 不跨启动恢复标签 | 更新重启前必须提示标签关闭；不修改原文件 |
| 隐私 | 无账号、无遥测、无运行时 CDN | 更新仅发送必要网络请求，不携带文档信息 |

## 3. 默认决策

以下默认值可在评审时修改；未修改则作为后续实施依据：

1. 使用 **Sparkle 2（macOS）+ Velopack（Windows）**，分别接入，不自研替换 App/EXE 的安装器。
2. 只检查 GitHub **正式 Release**，不接收 prerelease，不提供静默强制更新。
3. 首版由用户主动检查并确认下载、确认重启；默认关闭后台自动检查和自动安装。
4. 继续使用公开仓库 `happyweiming/ReaMD` 和 GitHub Releases，客户端不配置 GitHub Token。
5. macOS 更新包和 appcast 均使用 EdDSA 签名；Windows 增加独立 Ed25519 签名的更新清单，并在安装前核对清单、目标版本和包哈希。HTTPS 和 SHA-256 只作为附加保护，不能替代签名。
6. macOS 公开更新版本以 Developer ID 签名和公证为发布门槛；Windows Authenticode 用于系统身份与 SmartScreen 体验，不能替代独立更新清单签名。
7. 更新前提示当前标签将关闭；本期不新增文档会话恢复，不持久化安全作用域书签。
8. 首个带更新器的 v0.2.4 必须由旧版用户手动安装一次；v0.2.3 无法追溯获得更新入口。
9. Windows 以按用户安装为默认，不要求管理员权限，不安装到系统级目录。
10. 不引入更新统计、账号、文档内容收集或常驻更新服务。

## 4. 范围

### 4.1 本期范围

- 应用内手动检查更新。
- 显示更新说明、版本、下载进度、成功与错误状态。
- 下载、校验、安装并重启。
- 稳定版更新源、签名、CI 生成与发布。
- 无更新、已是最新、断网、签名失败、损坏包、权限不足和重启失败处理。
- 真实旧版到新版的端到端升级验收。

### 4.2 本期不做

- 静默下载或未经确认自动安装。
- 文档、主题插件或 Mermaid 运行库的独立热更新。
- 跨更新恢复标签、滚动位置和搜索状态。
- 自有账户、付费授权、遥测或更新分析后台。
- 企业集中管理、root/管理员安装和系统级服务。
- 自定义镜像调度；镜像仅在 GitHub 可用性证明不足时另行设计。

## 5. 方案比较与决策

| 方案 | 优点 | 主要问题 | 决策 |
|---|---|---|---|
| 自研 GitHub API 下载并替换程序 | 看似依赖少 | 需自行处理签名、原子替换、权限、重启、损坏包和回滚，安全风险高 | 拒绝 |
| 全平台统一 Electron/Tauri 更新器 | 一套更新体系 | 必须重写原生壳，违背轻量化目标 | 拒绝 |
| Sparkle + WinSparkle | 可共享 appcast 思路 | Windows 需额外互操作，当前 .NET 集成不如 Velopack 自然 | 不采用 |
| **Sparkle 2 + Velopack** | 各平台成熟、官方支持当前技术栈和 GitHub 发布 | 两套配置与发布产物，需要分别验收 | **采用** |

虽然有两套实现，但更新源、版本策略、发布门槛、错误语义和验收标准保持统一。

## 6. 总体架构

```text
用户点击“检查更新…”
        │
        ▼
平台更新适配器
  ├─ macOS: Sparkle 2 / appcast.xml
  └─ Windows: Velopack / GitHub Releases
        │
        ▼
只读取正式版更新元数据
        │
        ├─ 无更新 → 显示当前版本已是最新
        ├─ 网络错误 → 保留当前版本，允许稍后重试
        └─ 有更新 → 展示版本与更新说明
                      │
                      ▼
                用户确认下载
                      │
                      ▼
        HTTPS 下载 + 框架校验 + 更新签名验证
                      │
          ┌───────────┴───────────┐
          ▼                       ▼
       校验失败                 校验成功
  删除临时文件/不安装          等待用户确认重启
  当前版本保持可用                  │
                                  ▼
                         框架安装并启动新版本
```

共享 Web 渲染层、文档存储、资源授权和 Markdown 文件不参与更新协议。更新逻辑只存在于两个原生壳及发布流水线。

## 7. 版本、通道与更新基线

### 7.1 统一版本来源

新增单一版本描述文件，建议为 `config/version.json`：

```json
{
  "marketingVersion": "0.2.4",
  "buildNumber": 2
}
```

- `marketingVersion` 与标签 `v0.2.4` 一致，用于界面、DMG/Setup 文件名和 Release。
- `buildNumber` 是严格递增的正整数，用于 Sparkle 的 `CFBundleVersion` 和 `sparkle:version`。
- v0.2.3 的内部版本已经为 1，因此首个更新器版本使用 2；后续每版递增，禁止复用或下降。
- Windows 使用语义版本和 Velopack 清单，不复用 macOS 的 `CFBundleVersion` 比较逻辑。
- 发布脚本从同一版本文件生成 Info.plist、.NET 版本和包名，消除多处手工修改。

### 7.2 更新通道

- 仅提供面向用户的 `stable` 通道；Windows 打包和上传必须显式使用 `--channel stable`，不得依赖 vpk 默认的 `win` 通道。
- macOS 使用独立 `appcast.xml`；Windows 使用 vpk 生成的 `releases.stable.json` 和独立签名清单。
- Sparkle CLI 的 `--ed-key-file` 接收原始 32 字节 Ed25519 seed 的 Base64 字符串，不接收 OpenSSL PEM。CI Secret 必须按该格式保存。
- 测试使用独立仓库、Draft Release 或本地测试源，不与生产稳定源混用。
- 本地版本高于更新源时显示“当前版本已是最新”，不自动降级。

### 7.3 首次迁移

- v0.2.3 及更早版本没有更新器，必须手动安装 v0.2.4。
- v0.2.4 安装后作为可信更新基线。
- 必须实际验证 v0.2.4 → v0.2.5，不能把 v0.2.4 的构建成功当作更新功能验收。

## 8. macOS 设计：Sparkle 2

### 8.1 客户端集成

- 通过 SwiftPM 引入 Sparkle 2，最低采用支持 signed feed 的 Sparkle 2.9 稳定版本，并在 `Package.swift` 中锁定经过安全审阅的具体版本；依赖锁文件 `native/macos/Package.resolved` 直接提交（记录 Sparkle 2.10.1 tag 对应的 commit `ab7d71291238df6e0492143b120c9b696a35f603`），macOS CI 构建时若解析结果与锁文件不一致会失败。
- 将同版本 `Sparkle.framework` 保留符号链接地嵌入 `Contents/Frameworks`，并在 SwiftPM 链接设置中配置 `@loader_path/../Frameworks` rpath；客户端库、`generate_appcast` 与签名工具不得混用版本。
- 新增 `UpdateController.swift`，持有 `SPUStandardUpdaterController`，将“检查更新…”菜单动作接到 `checkForUpdates:`。
- 使用 Sparkle 标准更新界面，不在 WebView 中自绘安装器。
- 检查更新前识别只读 DMG 挂载和 App Translocation；命中时提示先将 ReaMD 移入“应用程序”，不承诺原地更新。普通 `/Applications` 权限问题仍交由 Sparkle Installer XPC 处理。
- 默认关闭自动检查；只在用户主动点击时访问更新源。
- 应用退出前不需要自写安装逻辑，由 Sparkle 管理更新和重启。

建议配置：

```xml
<key>SUFeedURL</key>
<string>https://github.com/happyweiming/ReaMD/releases/latest/download/appcast.xml</string>
<key>SUPublicEDKey</key>
<string>发布时生成的公钥，不是私钥</string>
<key>SUEnableAutomaticChecks</key>
<false/>
<key>SUEnableInstallerLauncherService</key>
<true/>
<key>SURequireSignedFeed</key>
<true/>
<key>SUVerifyUpdateBeforeExtraction</key>
<true/>
<key>SUEnableSystemProfiling</key>
<false/>
```

`SURequireFeedBundleIdentifier` 只在其所需 Sparkle 版本成为稳定基线后启用，不依赖 beta 功能作为当前发布前提。

### 8.2 沙盒与签名

当前已有 `com.apple.security.network.client=true`，因此：

- 启用 Installer XPC，不启用 Downloader XPC。
- 在 entitlements 中增加与 bundle ID 对应的 Mach lookup 临时例外：
  - `com.liweiming.markdownreader-spks`
  - `com.liweiming.markdownreader-spki`
- 按 Sparkle 官方顺序分别签名 Installer XPC、Autoupdate、Updater.app 和 Sparkle.framework，最后签名外层 App；嵌套签名保留各自 entitlements。
- 外层 App 及需要 Hardened Runtime 的组件显式添加 `-o runtime`，不是沿用当前 ad-hoc 脚本的签名参数。
- 不使用 `codesign --deep` 代替嵌套组件签名；Developer ID 签名后执行公证和 stapler 验证。

### 8.3 appcast 与更新包

- 复用包含 `ReaMD.app` 的 DMG，保留符号链接和可执行权限。
- 使用 Sparkle `generate_appcast` 生成 appcast、EdDSA 签名和可选 delta，不手写签名。
- 通过锁定版本提供的下载 URL 前缀参数生成指向对应 GitHub Release 资产的 enclosure URL；生成后逐项验证 URL 实际可下载，不能使用构建目录路径或不存在的默认地址。
- delta 为可选项：生成时必须下载并保留所需历史 DMG，缺少历史基线包时只发布完整更新包。
- appcast 项至少包含：
  - `sparkle:version`：递增 buildNumber。
  - `sparkle:shortVersionString`：营销版本。
  - `sparkle:minimumSystemVersion`：13.0.0。
  - `sparkle:hardwareRequirements`：arm64（在当前 Sparkle 稳定基线支持时启用）。
  - 更新说明、发布日期、DMG URL、长度和 EdDSA 签名。
- 使用 signed feed；修改 appcast 或更新说明后必须重新生成签名。
- `releases/latest/download/appcast.xml` 只在正式 Release 发布后指向新稳定版本。

### 8.4 隔离测试更新源

- 生产 Info.plist 固定使用正式 `SUFeedURL`，不允许用户通过普通环境变量改变更新源或绕过签名。
- 测试构建在**构建时**注入独立 `SUFeedURL`，并使用独立测试 EdDSA 密钥对；生产私钥和测试私钥不得复用。
- 测试 appcast 指向隔离 HTTP 测试服务或独立测试仓库，旧版和新版测试 App 都使用该测试源。
- Draft Release 用于检查最终产物；`releases/latest` 的生产更新源只在端到端验收完成后公开。

### 8.5 密钥

- 私钥仅存于受控签名环境或 CI Secret。Sparkle CLI 接收的是原始 32 字节 seed 的 Base64 字符串，通过标准输入交给 `--ed-key-file -`；禁止命令行明文私钥、仓库文件、日志和 artifact。
- 公钥只包含 `SUPublicEDKey`，可以公开。
- CI 建议 Secret 名称：`SPARKLE_EDDSA_PRIVATE_KEY`；名称不是密钥内容。
- Developer ID 和公证凭据分别管理，不与 EdDSA 私钥复用。
- 密钥轮换按 Sparkle 官方约束执行，不在同一更新中同时更换 Developer ID 与 EdDSA 信任链。

## 9. Windows 设计：Velopack

### 9.1 客户端集成

- 在 `ReaMD.csproj` 添加 Velopack NuGet，CI 的 vpk 与客户端包使用相同版本。
- 在 `Program.Main` 起始处调用 `VelopackApp.Build().Run()`，然后初始化日志、异常处理和 WinForms。
- 新增 `UpdateService.cs`，封装：
  - `GithubSource("https://github.com/happyweiming/ReaMD", accessToken: null, prerelease: false)`。
  - `CheckForUpdatesAsync()`。
  - `DownloadUpdatesAsync()` 及进度回调。
  - 独立签名清单验证、目标版本/包名/哈希一致性检查。
  - 仅在上述检查全部通过后调用 `ApplyUpdatesAndRestart()`。
- `MainForm` 只负责界面状态和确认，不拼接下载 URL、不自行替换 EXE。
- 更新入口使用原生菜单/对话框，与 macOS 保持相同的“检查、下载、重启”语义。

### 9.2 Windows 独立更新信任链

Velopack 的通道清单和包哈希用于发现与完整性检查，但不作为 GitHub 被篡改时的唯一身份依据。增加两个 Release 资产：

- `windows-update-manifest.json`：描述允许安装的目标版本。
- `windows-update-manifest.json.sig`：对清单**原始字节**的 Ed25519 detached 签名（分离签名）。

清单采用 UTF-8 JSON，`schemaVersion` 固定为 `readmd.windows-update/1`，字段如下：

```json
{
  "schemaVersion": "readmd.windows-update/1",
  "channel": "stable",
  "releaseTag": "v0.2.5",
  "version": "0.2.5",
  "packageFileName": "com.liweiming.readmd-0.2.5-full.nupkg",
  "packageSha256": "小写十六进制完整包哈希",
  "keyId": "readmd-windows-2026-01"
}
```

签名直接覆盖文件原始字节，验证时先读字节验签再解析 JSON，避免 JSON 重排或空白变化造成歧义。文件名以 vpk 实际产物为准。清单与签名分别使用 `releases/latest/download/windows-update-manifest.json` 和对应 `.sig` 稳定地址，且必须与 Velopack 选中的 Release 一致。Ed25519 实现必须选用经过审阅、与 .NET 10 兼容的密码学库，不自行实现算法。

应用内只嵌入公钥和允许的 `keyId`，私钥保存在独立 CI Secret `WINDOWS_UPDATE_SIGNING_PRIVATE_KEY`。执行顺序：

1. 从预期 HTTPS Release 地址读取清单和签名，限制文件大小并拒绝非预期格式。
2. 使用内置公钥验证 detached 签名，再校验 schema `readmd.windows-update/1`、通道和 keyId。
3. 将清单版本、releaseTag 和包名与 Velopack 返回的目标资产逐项比较。
4. 下载完成后、调用安装前，计算本地完整包 SHA-256，与清单比较。
5. 任一检查失败均不得调用 `ApplyUpdatesAndRestart`，当前安装保持可用。

清单签名密钥与 Authenticode、Sparkle EdDSA 和 GitHub Token 分开管理。密钥轮换采用 `keyId` 过渡：先在仍受旧密钥信任的版本中增加新公钥，再切换新清单签名，最后在新基线中停用旧公钥；不得无过渡直接替换信任根。

### 9.3 界面状态机

```text
Idle → Checking → UpToDate
                 → UpdateAvailable → Downloading → Verifying → ReadyToInstall → Restarting
                 → CheckFailed          │                  │
                                      DownloadFailed      VerifyFailed
```

约束：

- Checking、Downloading、Verifying 和 Restarting 期间禁止重复触发。
- 只有用户确认后才能下载和安装；只有独立清单验签与包哈希检查通过后才进入 ReadyToInstall。
- 取消或失败不删除当前安装，不显示虚假成功。
- 调用 `ApplyUpdatesAndRestart` 前提示标签关闭并完成日志收尾。
- 不保存或恢复会话，但保留现有阅读偏好。

### 9.4 安装与发布形态

- 首次分发主入口改为 Velopack 生成的 Setup（当前为 `com.liweiming.readmd-stable-Setup.exe`），默认按用户安装；校验应匹配 `Setup.exe` 后缀而非固定仓库展示名。
- 发布目录继续使用 `dotnet publish --self-contained true -r win-x64`，再由 vpk 打包。
- 使用 vpk 生成 Setup、完整更新包、稳定通道清单及可选 delta；清单格式以锁定版本的实际产物为准，不手写。
- `packId` 使用稳定且唯一的 `com.liweiming.readmd`，`mainExe` 为 `ReaMD.exe`。
- 可保留 `ReaMD-windows-x64.zip` 作为便携版，但必须明确“便携版不提供应用内更新”；更新文档以 Setup 为默认入口。
- 通过 Velopack 安装状态和其生成的安装元数据识别 Setup 安装与便携运行，不能只根据 EXE 文件名猜测。便携模式隐藏或禁用“检查更新”，并提示“便携版请手动下载新版”；只有 Setup 安装实例显示更新入口。
- v0.2.3 ZIP 用户首次迁移到 Setup 时需要手动安装一次。

### 9.5 更新源与限流

- 公共仓库使用 `GithubSource`，不传 Token，不检查 prerelease。
- GitHub 未认证 API 存在每 IP 每小时 60 次限制，因此首版不轮询、不启动时频繁检查。
- 若后续需要镜像，使用 `SimpleWebSource` 指向静态 HTTPS 目录；镜像内容必须与签名发布产物一致。

## 10. Release 与 CI 设计

### 10.1 发布顺序

```text
创建版本标签
  → 读取统一版本文件并校验标签一致
  → 双平台构建与现有测试
  → macOS 嵌套签名、公证、DMG、appcast 与 EdDSA 签名
  → Windows vpk --channel stable 打包、Setup、通道清单
  → Windows 独立更新清单及 Ed25519 签名
  → 生成 SHA-256 和更新源校验报告
  → 在隔离测试源执行真实旧版升级与负向测试
  → 唯一 Release 汇总 Job 创建 Draft Release
  → 发布评审/生产环境批准
  → 公开正式 Release，稳定更新源生效
```

- 构建 Job 只产生 artifact，不分别创建 Release。唯一的 Release 汇总 Job 下载 macOS、Windows、清单和签名产物，统一生成校验文件并创建 Draft，避免重复 Release 和覆盖。
- 生产发布不使用 `vpk upload --publish`；vpk 只负责打包。正式发布由汇总 Job 在验证后创建并公开，Draft 阶段不设置 `--publish`。
- 隔离测试使用已发布的测试仓库或本地测试源，不能依赖生产 Draft 被 `GithubSource(prerelease: false)` 或生产 appcast 读取；用于测试的候选包必须与最终 Draft 资产保持相同 SHA-256。
- 首个更新器版本必须人工批准；后续版本可保留 GitHub Environment 的生产审批门槛。
- 稳定源必须在验证完成后才公开。不能在 appcast 已指向新包时才进行首次安装测试。

### 10.2 CI 权限与凭据

- `GITHUB_TOKEN` 只用于构建侧上传 Release，不下发到应用。
- Apple 证书、公证凭据、Sparkle 私钥、Windows 更新清单私钥和可选 Windows Authenticode 证书分别保存为 CI Secrets。
- 日志只记录版本、签名是否成功、校验结果和错误码，不打印私钥、证书密码或完整认证头。
- 第三方工具锁定版本；Sparkle 客户端包、Sparkle 签名工具、Velopack NuGet 和 vpk 的版本均需审阅。
- 发布 Job 依赖所有构建和测试 Job 成功，不允许部分平台失败后仍公开对应稳定更新源。

### 10.3 发布产物

macOS：

- `ReaMD-<version>-arm64.dmg`
- `appcast.xml`
- 可选 delta 包
- 签名与公证校验结果

Windows：

- Velopack 生成的 `*Setup.exe`
- vpk 完整更新包和 `releases.stable.json` 稳定通道清单
- `windows-update-manifest.json` 与 `windows-update-manifest.json.sig`
- 可选 delta 包
- 可选便携 ZIP

公共校验：

- `SHA256SUMS.txt`
- `CHANGELOG.md` 中面向用户的更新说明

## 11. 安全与隐私

| 威胁 | 防护 |
|---|---|
| 网络中间人替换更新包 | HTTPS、框架校验、EdDSA/平台签名；验签失败绝不安装 |
| GitHub Release 或更新清单被篡改 | macOS 使用更新包与 appcast 签名；Windows 使用独立 Ed25519 清单签名和包哈希；私钥不放在托管服务器 |
| 恶意降级 | 单调递增内部版本和框架版本比较，不提供强制降级入口 |
| 其他产品更新包误装 | bundle ID、稳定 packId、签名验证；稳定支持后启用 feed bundle identifier |
| CI 私钥泄露 | 最小权限 Secret、日志脱敏、密钥轮换和撤销旧发布 |
| 更新中断破坏当前安装 | 使用框架的临时目录、校验和安装流程；失败保留旧版本 |
| 更新说明注入脚本 | 使用 Sparkle 标准安全界面，不将远程 HTML 注入 ReaMD 文档 WebView |
| 文档隐私泄露 | 请求只包含更新所需元数据，不发送文档路径、正文、搜索词或授权信息 |

更新网络请求可能天然暴露用户 IP、时间和标准客户端元数据，但不得额外加入设备标识、文档标识或遥测参数。

## 12. 异常与交互文案

| 场景 | 行为 | 建议文案 |
|---|---|---|
| 无更新 | 不下载，不停留加载态 | 当前已是最新版本 |
| 本地版本更新 | 不降级 | 当前版本已高于正式更新源版本 |
| 离线/超时 | 保留当前版本，允许重试 | 无法检查更新，请检查网络后重试 |
| GitHub 限流 | 不循环请求 | 更新服务暂时繁忙，请稍后重试 |
| 下载中断 | 删除未完成临时文件，不安装 | 下载未完成，当前版本未发生变化 |
| 签名或清单无效 | 禁止安装，不自动重试 | 更新校验失败，已阻止安装 |
| Windows 清单与目标包不一致 | 禁止进入 ReadyToInstall | 更新包身份校验失败，当前版本未发生变化 |
| 从便携版或非可更新位置启动 | 不开始下载，给出手动安装指引 | 请使用 Setup 安装，或将 ReaMD 移入“应用程序”后再更新 |
| 权限不足 | 不提权绕过，不破坏旧版 | 当前位置无法完成更新，请检查安装目录权限 |
| 安装后重启失败 | 保留日志并给出手动启动路径 | 更新已处理，但应用未能自动重启 |
| 用户取消 | 返回空闲状态 | 已取消，当前版本未发生变化 |

错误界面不展示堆栈、私钥或完整远程响应；诊断日志记录框架错误码和更新阶段。

## 13. 性能与资源约束

- 默认无后台定时检查、无常驻更新进程。
- 不更新时不得因更新模块新增持续计时器或轮询。
- 下载和安装只发生在明确用户操作之后。
- 记录 Sparkle/Velopack 引入后的安装包体积、空闲 RSS 和更新时峰值 RSS，与 v0.2.3 基线对比。
- delta 更新是后续优化，不得为了 delta 延后完整包的安全更新链路。

## 14. 测试策略

### 14.1 构建与静态校验

- 保留现有 macOS 全量诊断、Windows 单元测试和 GUI 冒烟。
- 校验版本文件、标签、Info.plist、appcast、vpk 稳定通道清单和 Windows 独立签名清单一致。
- 校验 appcast、EdDSA、Windows Ed25519 detached 签名、沙盒 entitlement、嵌套签名、公证及安装包 SHA-256。
- 扫描日志和 artifact，确保没有私钥、证书密码或访问令牌。

### 14.2 测试更新源

- macOS 使用构建时注入的隔离 appcast 和两套真实签名的旧/新 App，测试密钥与生产密钥分离。
- Windows 优先使用 `SimpleFileSource` 或隔离 Release 测试完整安装链路，同时生成独立测试清单与签名；再验证公开 `GithubSource` 和生产公钥验证流程。
- 测试源不得覆盖生产稳定源；生产源只执行最终只读检查。

### 14.3 必测端到端场景

1. v0.2.4 → v0.2.5 成功更新并重启，显示正确版本。
2. 已是最新与本地版本更高，均不下载、不降级。
3. 无网络、超时、限流和下载中断后旧版可继续使用。
4. 错误 EdDSA、错误 Windows 清单签名、被替换包、损坏 DMG/nupkg 和无效清单均被拒绝。
5. Windows 清单版本、releaseTag、通道、包名或包哈希与目标资产任一不一致时均不得安装。
6. 下载或安装取消后旧版可继续使用。
7. 安装目录只读、权限不足、DMG 内运行、App Translocation 和 Windows 便携模式均有明确行为；不可更新时不得开始下载。
8. 更新前出现标签关闭提示，更新后阅读偏好保留。
9. 更新前后测试 Markdown 与图片哈希不变；抓包确认无文档信息、系统画像或自定义遥测参数。
10. 旧版升级失败后可再次启动，不留下半安装 App/EXE。
11. macOS M1 实机与 Windows 实机各完成一次 Setup/安装基线和后续更新。

## 15. 验收标准

- U-01：应用内可手动检查正式更新，无更新时反馈明确。
- U-02：有更新时展示版本、说明、大小和确认入口。
- U-03：下载有进度且不能重复触发，取消不破坏旧版。
- U-04：只有通过框架校验和独立更新签名验证的包可以安装；Windows 还需通过清单身份和完整包哈希检查。
- U-05：更新后自动启动新版本，版本号正确。
- U-06：错误签名、损坏包、断网和权限失败均保留可启动的旧版。
- U-07：不自动降级，不接收 prerelease，不循环请求更新源。
- U-08：更新过程不修改或上传 Markdown 文件，不收集文档信息。
- U-09：macOS 沙盒、嵌套签名、Developer ID 和公证检查通过。
- U-10：Windows Setup 按用户安装成功，后续无需手动覆盖即可更新；便携 ZIP 不展示可用更新入口。
- U-11：现有阅读、搜索、Mermaid、复制、刷新、窗口交互和偏好回归通过。
- U-12：M1 与 Windows 实机完成真实旧版到新版验收后才开放稳定更新源。

## 16. 项目结构约定

以下为实施时的目标结构，不代表这些文件已经存在：

```text
config/
  version.json                 # 唯一版本与 buildNumber 来源
native/macos/Sources/MarkdownReader/
  UpdateController.swift       # Sparkle 控制器与菜单衔接
windows/ReaMD/
  UpdateService.cs             # Velopack 检查、下载与安装编排
scripts/
  release/                     # 版本校验、签名、appcast/vpk 辅助脚本
docs/
  auto-update-design.md        # 本文档
  acceptance.md                # 增加 U-01 至 U-12 验收结果
.github/workflows/
  release.yml                  # 签名、测试、Draft、正式发布的门禁
```

保持 Swift/C# 现有命名和小型原生适配器，不把平台更新逻辑放入共享 `web/`。

## 17. 当前命令与实施约束

文档编写时已有命令：

```bash
./scripts/build-mac-dmg.sh
dotnet test windows/ReaMD.Tests/ReaMD.Tests.csproj --configuration Release
```

Windows vpk 打包与集中发布的目标形式：

```powershell
vpk pack --channel stable --runtime win-x64 --packId com.liweiming.readmd --packVersion <version> --packDir build/windows-x64 --mainExe ReaMD.exe
# 唯一 Release 汇总 Job：先创建 Draft，不在此处公开稳定更新源
gh release create v<version> --draft --title "ReaMD <version>"
# 隔离更新验收和生产审批完成后，再公开同一个 Release
gh release edit v<version> --draft=false
```

生产流程不使用 `vpk upload --publish`，也不在 macOS、Windows 构建 Job 中分别创建 Release。若隔离测试使用 `vpk upload github`，必须显式提供 `--channel stable` 和 `--token ${{ secrets.GITHUB_TOKEN }}`，不传 `--publish`，并避免与唯一 Release 汇总 Job 同时管理同一个 Release。

这些命令是设计目标，当前仓库尚未接入，执行前必须锁定 vpk 与 Velopack 版本并按其实际 CLI 复核；资产上传路径和发布审批由 `release.yml` 统一实现。

边界：

- Always：验证更新签名、保留旧版可用、使用测试更新源、运行现有回归、保护密钥和文档隐私。
- Ask first：启用后台自动检查/安装、增加镜像或遥测、改变最低系统版本、引入额外更新服务、持久化文档授权。
- Never：提交私钥或证书密码、自写未验签替换器、强制降级、静默修改用户文档、把构建成功当作升级验收。

## 18. 回滚策略

- 首选发布更高版本的修复包，而不是引导用户降级。
- 新更新源出现严重问题时，立即停止后续发布，将有问题的 Release 转回 Draft 或撤销其稳定通道资格，使 `releases/latest` 回到最近一个已验证版本。
- 如需紧急替换 appcast，只能使用最后一次已验证的 appcast 原始文件及其有效签名；修改内容后必须重新签名。Windows 同时恢复已验证的稳定通道清单、独立签名清单和包哈希，不能只改其中一个文件。
- 撤回后分别验证 macOS appcast、Windows GithubSource 和独立清单指向同一已知良好版本。已经安装问题版本的用户不会被强制降级，应通过更高版本修复包处理。
- 保留旧 Release 和安装包，不用删除旧版来掩盖问题；问题包撤回后保留必要证据，再限制其下载。
- 错误包尚未公开时，仅删除 Draft 或隔离测试源；已公开时按安全事件处理，评估 GitHub Token、更新私钥和代码签名凭据是否需要轮换。
- 回滚后验证旧版仍能启动，稳定源不会继续推送问题版本。

## 19. 待评审事项

以下不阻碍确定技术方向，但会影响发布体验：

1. Apple Developer ID 与公证凭据是否已具备；默认作为 macOS 公开更新门槛。
2. Windows 更新清单私钥由谁保管、如何轮换；Authenticode 是否配置。默认更新清单签名必需，Authenticode 可先完成技术验收，但公开版须说明 SmartScreen。
3. 是否长期保留无更新便携 ZIP；默认保留并明确区别，Setup 是主入口。
4. GitHub 在目标用户网络中的可达性；默认可用性不足时再增加静态 HTTPS 镜像。
5. 后续是否提供“启动时检查一次”的可选偏好；默认关闭，不在本期自动开启。

## 20. 官方依据

- Sparkle 基本接入、EdDSA、版本与 appcast：https://sparkle-project.org/documentation/
- Sparkle 沙盒与 XPC：https://sparkle-project.org/documentation/sandboxing/
- Sparkle 发布与签名：https://sparkle-project.org/documentation/publishing/
- Sparkle 安全修复记录：https://sparkle-project.org/documentation/security-and-reliability/
- Velopack .NET 接入：https://docs.velopack.io/getting-started/csharp
- Velopack 更新源与 GitHub 限流：https://docs.velopack.io/integrating/update-sources
- Velopack 通道与 `releases.stable.json`：https://docs.velopack.io/packaging/channels
- Velopack 安装位置与 Setup 行为：https://docs.velopack.io/packaging/installer
- Velopack CLI、token 与 Draft/publish 参数：https://docs.velopack.io/reference/cli/content/vpk-windows
- Velopack GitHub Actions：https://docs.velopack.io/distributing/github-actions
- Velopack 安装并重启：https://docs.velopack.io/reference/cs/Velopack/UpdateManager/methods/ApplyUpdatesAndRestart

实施时必须重新核对锁定版本的官方文档与安全修复，不以本文替代依赖版本的发布说明。
