# ReaMD 阅读体验与目录交互设计

状态：设计待评审，尚未实施。
适用版本：0.2.7（暂定）。
关联文档：`docs/optimization-design.md`（Native 0.2 状态栏与偏好）、`docs/native-bridge.md`。

## 1. 背景与目标

用户反馈集中在三点：

1. 宽屏下正文被压在屏幕中间一条窄带里，观感"局促"。
2. 目录选中态过重（整行底色 + 蓝色竖条），且点击短章节的目录项后选中态立刻跳到下一节，点不中。
3. 正文排版与字体不如浏览器 Markdown 插件耐看，且希望能自行切换字体。

本轮目标：把正文宽度改为"固定留白 + 文本自适应"，简化目录选中态并修复点击选中被抢占的缺陷，微调正文排版，新增字体预设切换。全部改动保持本地离线、只读、不引入运行时依赖与字体文件。

## 2. 现状测量（问题定位依据）

| 现象 | 代码位置 | 实测结论 |
|---|---|---|
| 正文窄 | `web/src/styles.css:492` `width: min(100%, var(--reading-max-width))`；`web/styles/tokens.css:47` `--reading-max-width: 812px`；`web/src/main.js:78` 紧凑 760 / 舒适 812 | 宽度被写死，宽屏留白无限增长 |
| 有效文本更窄 | `web/src/styles.css:1` 全局 `box-sizing: border-box`；`:495` 左右内边距 `clamp(24px, 5vw, 56px)` | 宽屏下 **812 − 56×2 = 700px** 才是排字宽度 |
| 选中态过重 | `web/src/styles.css:425` `background: var(--accent-soft)`；`:431` `::before` 2px 蓝竖条 | 整行底色 + 竖条同时存在 |
| 点击选中被抢 | `web/src/main.js:310` `scrollIntoView({block:"start"})` 落点偏移 0；`:281` 判定线 `容器top + 96`；`styles.css:488` `scroll-padding-top: 32px` | 三处偏移互不一致，短章节必然被下一节抢占 |
| 目录无层级区分 | `web/src/styles.css` `.outline-link` 统一 `font-size: var(--text-sm)`（12px），仅选中项 `font-weight: 550` | 一级标题与六级标题视觉等重 |
| 滚动条偏宽 | `web/src/styles.css:1003` 统一 `width: 6px` | 目录与正文同宽 |
| 排版偏松/中文负字距 | `styles.css:499` `line-height: 1.78`；`:585` 段距 `1.3em`；`:574` 标题 `letter-spacing: -0.01em`；`:500` `font-feature-settings` 含 `tnum`；全文件无 `font-smoothing` | 行高与段距偏大；中文标题负字距不合适；散文用了等宽数字 |

结论：**"局促"的主因是横向空间（700px 有效宽），不是行距**。行高 1.78 实际偏松。字体是次要因素。

## 3. 默认决策

- 留白固定、文本自适应，但保留一个宽松上限，避免超宽屏出现超长行。
- 上限默认 1400px，本期不开放用户调节。
- 行宽按钮语义由"紧凑/舒适两档宽度"改为"留白三档"。
- 目录选中态只用文字颜色表达；字重只用于表达层级，两者不再互相覆盖。
- 字体预设只使用系统已安装字体，不内置字体文件、不联网加载。
- 默认字体本期仍为现有系统栈；"对齐某浏览器插件字体"待拿到该插件实测样式后另行决定（见 §10）。
- Mermaid 整图缩放问题（此前分析的 P0）不在本轮范围。

## 4. 范围

### 4.1 本期范围

- R1 正文宽度自适应与留白档位
- R2 目录选中态简化
- R3 目录点击选中被抢占（缺陷修复）
- R4 目录滚动条收窄
- R5 目录层级字重
- R6 正文排版微调
- R7 字体预设选择与切换

### 4.2 本期不做

- Mermaid 整图等比压缩导致字号偏小（P0）：需要单独决定"横向滚动 vs 缩放"的交互，与本轮耦合低。
- 用户自定义任意字体名/加载本地字体文件。
- 上限宽度开放调节、每文档独立排版记忆。
- 目录折叠、拖拽排序、多级展开。

## 5. R1 正文宽度自适应

### 5.1 目标形态

文本宽度 = 阅读容器宽度 − 2×留白，随窗口增长；留白为固定像素值，不随屏幕比例放大。超过上限后居中，两侧留白自然增大。

### 5.2 参数

新增 token：

- `--reading-gutter`：单侧留白，默认 `64px`。
- `--reading-cap`：文本区上限，默认 `1400px`。

`.markdown-body` 改为：

```css
.markdown-body {
  width: auto;
  max-width: var(--reading-cap);
  margin: 0 auto;
  padding: clamp(40px, 6vw, 64px) var(--reading-gutter) 96px;
}
```

要点：`max-width` 作用于 border-box，因此上限含留白；1400px 上限下有效文本约 1272px。移除 `--reading-max-width`：已核对全仓仅三处引用（`tokens.css:47` 定义、`main.js:81` 写入、`styles.css:492` 使用），可一并删除，无其他依赖。

### 5.3 留白档位与按钮语义

`width-button`（`web/index.html:96`）由两档宽度切换改为三档留白循环：

| 档位 | gutter | 说明 |
|---|---|---|
| 紧凑 | 32px | 文本更宽，适合大屏专注 |
| 标准 | 64px | 默认 |
| 宽松 | 120px | 接近旧版观感 |

按钮 `aria-label` 与 `title` 改为"当前留白 64px，点击切换"。图标沿用现有行宽图标。

### 5.4 窄屏处理

`max-width: 820px` 断点下，`--reading-gutter` 强制为 `20px`，避免移动端文本被留白吃掉。该覆盖写在媒体查询内，不影响用户档位偏好值。

### 5.5 偏好迁移

- 新增偏好键 `readingGutter`（数值，合法集合 {32, 64, 120}，默认 64）。
- 旧键 `lineWidth` 废弃。加载时若无 `readingGutter` 而有 `lineWidth`：`compact → 32`，`comfortable → 64`。
- 三端同步：Web `preferences.js`、macOS `UserDefaults`、Windows `preferences.json`。旧键保留但不再读取，避免降级时崩溃。

## 6. R2 目录选中态简化

`.outline-link.is-current`（`styles.css:425`）：

- 删除 `background: var(--accent-soft)`。
- 删除整个 `.outline-link.is-current::before` 规则块（`:431`）。
- 保留 `color: var(--accent)`。
- 删除 `font-weight: 550`（字重改由 R5 的层级规则决定，避免选中态覆盖层级）。

`.outline-link:hover` 的背景保留：它是瞬态指针反馈，与持久选中态语义不同。

`aria-current="location"` 逻辑不变（`main.js:264`），无障碍语义不受影响。

## 7. R3 目录点击选中被抢占（缺陷）

### 7.1 根因

点击目录 → `scrollIntoView({block:"start"})` 把标题对齐到容器顶部（偏移 0）→ 滚动事件触发 spy → spy 取"最后一个 `top ≤ 容器top+96`"的标题。当章节只有一行时，下一节标题落在顶部 96px 内，立即覆盖刚点击的项。`scroll-padding-top: 32px` 与 96px 判定线也不一致。

### 7.2 修复方案（两处一起做）

1. **统一偏移常量**：在 `main.js` 定义 `HEADING_ACTIVATION_OFFSET = 96`，spy 判定线使用该常量；同时把 `.reader-scroll` 的 `scroll-padding-top` 设为 `96px`。`scrollIntoView({block:"start"})` 会尊重 `scroll-padding-top`，标题因此正好落在判定线上，spy 与点击结果一致。
2. **导航锁**：`navigateToHeading` 设置 `pendingHeadingId` 与解锁定时器；在锁生效期间 `updateCurrentHeadingFromScroll` 直接返回，不改选中态。解锁条件：收到 `scrollend` 事件，或 400ms 兜底超时（`scrollend` 在部分 WebKit 版本不可用）。解锁后再跑一次 spy 以恢复正常跟随。

只做第 1 点在"标题紧挨标题"的极端文档下仍可能被抢，因此两点都做。

### 7.3 连带影响

`scroll-padding-top` 由 32px 改为 96px 会影响所有 `block:"start"` 的滚动定位。已核对：搜索跳转用的是 `web/src/search.js:41` 的 `scrollIntoView({block:"center"})`，居中定位基本不受 scroll-padding 影响，因此风险较低；仍需回归确认命中项在接近容器顶部时不被裁切。目录自身的居中滚动（`main.js:246`）直接算 `scrollTop`，不受影响。

## 8. R4 / R5 目录视觉

### R4 滚动条

在现有分组滚动条规则之外，为目录单独覆盖：

```css
.outline::-webkit-scrollbar { width: 4px; }
.outline::-webkit-scrollbar-thumb { border-radius: 2px; }
```

其余容器保持 6px。`scrollbar-width: thin` 保留。

### R5 层级字重

`renderer.js:205` 已写入 `data-level`（1–6），直接加规则：

```css
.outline-link[data-level="1"] { font-size: 13px; font-weight: 650; }
.outline-link[data-level="2"] { font-weight: 550; }
```

三至六级维持 12px / 400。选中态只改颜色，不改字重，因此一级标题选中时仍保持加粗。

## 9. R6 正文排版微调

| 项 | 现值 | 新值 | 位置 |
|---|---|---|---|
| 行高 | 1.78 | 1.70 | `styles.css:499` |
| 段距 | 1.3em | 1.15em | `styles.css:585` |
| 标题字距 | -0.01em | normal | `styles.css:574` |
| 字体平滑 | 未设置 | `-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;` | `.markdown-body` |
| 数字特性 | `kern, liga, tnum` | `kern, liga`；`tnum` 移到 `.markdown-body table` | `styles.css:500` |

理由：中文标题不需要负字距；散文用等宽数字会破坏节奏；抗锯齿在浅底上更清爽。行高与段距同时收紧，避免只改其一造成新的不平衡。

## 10. R7 字体预设与切换

### 10.1 预设（仅系统字体）

| id | 名称 | 字体栈 |
|---|---|---|
| `system` | 系统默认（默认值） | 现有 `--font-reading` 栈 |
| `sans` | 无衬线 | `"Helvetica Neue", Helvetica, Arial, "PingFang SC", "Microsoft YaHei", sans-serif` |
| `serif` | 衬线 | `Georgia, "Times New Roman", "Songti SC", "SimSun", serif` |
| `rounded` | 圆体 | `"SF Pro Rounded", "PingFang SC", "Microsoft YaHei", sans-serif` |

约束：不内置字体文件、不发起网络请求。用户系统缺失首选字体时按栈回退，因此同一预设在 macOS 与 Windows 上观感可能不同——这是既定取舍，需在 UI 文案中说明"使用系统已安装字体"。

### 10.2 默认值待确认

用户希望以某浏览器 Markdown 插件的字体为默认。**当前无法确定该插件的实际字体栈**，故本期默认仍为 `system`。补齐方式二选一：

- 用户提供插件名称，查其公开 CSS；
- 通过用户真实浏览器打开该插件预览页，读取 computed style（字体栈、字号、行高、字距），据此新增一个预设并设为默认。

在该信息到位前，不擅自猜测并宣称"已对齐插件字体"。

### 10.3 交互与持久化

- 状态栏新增字体图标按钮，位置紧邻字号按钮，复用字号浮层的弹出/关闭/Escape/外部点击模式。
- 浮层为单选列表，显示预设名称与一行本地预览文字；当前项标记选中。
- 选择后立即写入 `--font-reading` 并持久化。
- 偏好键 `readingFontFamily`（字符串 id，非法值回退 `system`）。
- 三端：Web `preferences.js`；macOS `UserDefaults` 键 `readingFontFamily`，经 `makeNativeScript` 注入；Windows `ReaderPreferences.FontFamily`，经 `BuildNativeScript` 注入、`SavePreferences` 保存。

## 11. 偏好模型变更汇总

| 键 | 类型 | 默认 | 状态 |
|---|---|---|---|
| `readingGutter` | number ∈ {32,64,120} | 64 | 新增 |
| `readingFontFamily` | string id | `system` | 新增 |
| `lineWidth` | string | — | 废弃，仅用于迁移 |
| `fontSize` / `theme` / `sidebarWidth` | — | — | 不变 |

三端注入结构统一为 `{ theme, fontSize, sidebarWidth, gutter, fontFamily }`。Web 侧 `loadPreferences` 负责旧值迁移与非法值兜底；原生侧只做范围校验，不做迁移（迁移只在 Web 层发生一次，随后写回新键）。

## 12. 验证设计

### 12.1 可自动化断言（进 CI）

- **R3 回归**：构造"章节正文只有一行"的测试文档，点击该目录项，断言 `aria-current="location"` 落在被点项；等待 500ms 后再次断言仍为该项。此项必须进 macOS 诊断工作流，因为它此前未被任何断言覆盖。
- **R1 宽度**：在 1280 / 1440 / 2560 三种视口下测量 `.markdown-body` 的 `clientWidth` 与左右内边距，断言留白恒为档位值、文本宽随视口增长、超过上限后不再增长。
- **R7 持久化**：切换字体后重启应用，断言注入的 `fontFamily` 与所选一致（macOS 读 `defaults`，Windows 读 `preferences.json`）。
- **偏好迁移**：预置旧 `lineWidth=compact` 且无 `readingGutter`，断言加载后 gutter 为 32。

### 12.2 人工验收

- R2/R4/R5 观感与三主题一致性。
- R6 排版在浅/深/米黄下的灰度与节奏。
- 字体预设在 macOS 与 Windows 上的实际回退效果。
- 搜索跳转在 `scroll-padding-top` 改为 96px 后仍完整可见。

### 12.3 验证手段限制

当前开发模型不支持图像输入，观感类结论只能由用户肉眼验收；自动化断言只覆盖可测量项。文档中不得把"未看图"的观感项写成已验证。

## 13. 风险与缓解

| 风险 | 缓解 |
|---|---|
| 放开宽度后超宽屏行过长，可读性反降 | `--reading-cap` 默认 1400px；宽松档位可回到接近旧观感 |
| `scroll-padding-top` 改动影响滚动定位 | 搜索为 `block:"center"`，影响有限；仍做回归确认 |
| `scrollend` 在旧 WebKit 不可用 | 400ms 兜底超时解锁 |
| 字体预设跨平台回退不一致 | UI 明示"使用系统已安装字体"；不承诺像素级一致 |
| 偏好键迁移导致用户设置丢失 | 旧键保留、只读迁移、非法值兜底；原生侧不因未知键崩溃 |
| 选中态去掉底色后可辨识度下降 | 保留蓝色文字 + 层级字重；必要时加深选中色对比度 |

## 14. 实施顺序

1. **R3 + R2 + R4 + R5**：缺陷修复与纯 CSS 改动，风险最低，先落地并补 CI 断言。
2. **R1 + 偏好迁移**：宽度模型与三端偏好键变更，需回归搜索与窄屏。
3. **R6**：排版微调，在宽度正常后再调，避免误判效果。
4. **R7**：字体切换，依赖偏好模型已稳定；默认值待插件信息到位后再定。

每步独立 PR，各自跑 `diagnose-app` 与 `build-windows`，合并后再进行下一步。
