# X/Twitter Sidebar Pin · v1.5 实现说明

配合主脚本 4.0 使用。设置独立存储；菜单：Tampermonkey → **侧栏固定设置**。

若 4.0 里也开了「隐藏右侧栏」，建议关掉，改由本脚本负责，避免样式互相覆盖。

设置项顺序：**隐藏主页 → 隐藏关注 → 隐藏发帖 → 隐藏通话 → 隐藏右侧栏（含主栏宽度）→ 整体位置滑条（当前取向，横竖屏分记）→ 钉选书签**。保存后写 `GM_setValue` 并刷新页面。

---

## 0. 布局探测（1.4）

2026-11 起 X 向新版 x-web 滚动：时间线 / 侧栏常见 **0 个** `data-testid`，也没有 `header[role="banner"]`。

| | 旧布局 | 新 x-web |
| --- | --- | --- |
| 左栏 | `header[role="banner"]` | sticky 左轨（class 含 `--x-sidebar-expanded`，或 `#sidebar-compose-post` 所在 `.sticky`） |
| 主栏 | `div[data-testid="primaryColumn"]` | `<main>`（`--x-main-column-width`） |
| 右栏 | `div[data-testid="sidebarColumn"]` | `div:has(> main):has(> aside) > aside` |

脚本对左栏打 `data-x-pin-left="1"`，新旧选择器并存；有 `div:has(> main):has(> aside)` 时按新布局控宽（主要写 `--x-main-column-width`，少做额外 `margin`）。

---

## 1. 隐藏主页

- **做法**：注入 CSS，对左侧栏内主页入口设 `display: none`。
- **选择器**：旧 `a[data-testid="AppTabBar_Home_Link"]`；新/旧共用 `a[href="/home"]`、多语言 `aria-label`、以及 `a:has([data-icon="icon-home"])`。
- **保留 X 标**：品牌链常也是 `href="/home"`（`aria-label="X"` / `icon-logo-x`），以及钉选书签克隆；Hide Home 用 `:not(...)` 排除它们。

## 2. 隐藏关注

- **做法**：CSS + DOM 双通道。
- **CSS**：按 `aria-label`（Follow / 关注 / 關注 / フォロー）隐藏。
- **DOM**：`MutationObserver` 触发时扫描侧栏 `a` / `button`，用文案精确匹配上述标签（避免误伤 Profile / Home）；命中后给整行加 `display: none`，并标记 `data-x-pin-hide-follow` 供 CSS 兜底。

## 3. 隐藏发帖

- **做法**：CSS 隐藏侧栏发帖按钮。
- **选择器**：`a[data-testid="SideNav_NewTweet_Button"]`、`#sidebar-compose-post`、`href` 含 `/compose/post` / `/compose/tweet`，以及 `icon-compose`。

## 4. 隐藏通话

- **做法**：CSS + DOM。按 `aria-label`（Call / Calls / 通话 / 通話 / コール）、`href`（`/i/calls`、`call.x.com`）以及电话图标 SVG path 前缀匹配侧栏入口并隐藏。

## 5. 隐藏右侧栏 + 主栏居中 / 防重叠

相对 Clean menu 旧实现，本脚本用更稳定的列选择器，并兼容新 x-web。

- **隐藏右侧栏**：新布局 `div:has(> main):has(> aside) > aside` + 折叠 `grid-template-columns`；旧布局 `div[data-testid="sidebarColumn"]`。均 `display: none` 并清零宽高 / flex。
- **左侧栏不动**：不对左栏做 `transform`（曾因此导致侧栏图标叠到时间线中间）；整体平移只用 `margin-left`。
- **主栏定位**：把宽度和左边距写到 `html` 的 CSS 变量（`--x-pin-col-w` / `--x-pin-col-ml`），由 `html.x-pin-layout` 套到 `primaryColumn` 或 `main`；新布局同时写 `--x-main-column-width`。
  1. 用 `visualViewport` 与 `clientWidth` 取更窄的可见宽度，并读 `offsetLeft`（iPad 捏合缩放、平移）。
  2. 量左侧栏右边界 `getBoundingClientRect().right`。
  3. 理想位置：主栏在可见视口水平居中。
  4. **夹紧**：主栏左缘 ≥ 侧栏右缘 + 12px，避免缩放后与侧栏重合；空间不够时缩小主栏宽度（下限约 280px）。
  5. 宽度优先取设置里的「主栏宽度」（`cssWidth`，默认 680），再受上述可用空间限制。
  6. **旧布局**：用「当前 left − 当前 margin」反推自然位置。**新布局**：外层 `justify-center` 栅格已摆位，主要改列宽变量，避免双重位移。
  7. 切页后立刻重算，主栏节点一换就同步校正；约 280ms 后再算一次兜底。钉选书签用站内点击进入 `/i/history`。
- **时间线铺满**：旧布局内层常有 `max-width: 600px`；新布局靠 `--x-timeline-max-width` / `main` 宽。对仍卡在 480–720px 的节点补 `data-x-pin-stretch`。
- **聊天页例外**：路径为 `/i/chat`、`/messages` 时加 `html.x-pin-chat-page`，跳过隐藏右侧栏与主栏改布局。
- **重算时机**：`resize`、`orientationchange`（并切换横竖屏位置记忆）、`visualViewport` 的 resize/scroll、SPA 路由（劫持 `history.pushState` / `replaceState` + `popstate`）、以及 body 的 `MutationObserver`。

## 6. 整体位置滑条

- **做法**：用 CSS 变量 `--x-pin-shift` + `margin-left` 同步平移左侧 `header` 与主栏（避免 `transform` 破坏 sticky）。范围约 -400～+400px；拖动可即时预览。
- **横竖屏分记**：`layoutOffsetPortrait` / `layoutOffsetLandscape`；滑条编辑的是**当前取向**的值。主栏宽度仍是单一 `cssWidth`。保存时仍写 legacy `layoutOffset`（= 当前取向）以兼容。

## 7. 钉选书签

开启后把书签入口固定到 X 标正下方（跳转 `/i/history`）。

- **左栏定位**：优先带 X 标的 sticky 轨。
- **插入位置**：新版 X 标在 `nav` **外面**；往 `brand.after` 插入会被 React 重渲染清掉。改为 **克隆 nav 里的探索/主页项**，`insertBefore` 成 `nav` 第一项（主页若被 Hide Home 藏起，视觉上就是 X → 书签 → 探索）。
- **文案**：显示为「历史 / History」（与 X 侧栏命名一致）；克隆探索项时会改掉可见文字，避免仍显示「探索」。
- **图标**：改所有 SVG 的 `path` + `data-icon`（`icon-bookmark` / `icon-bookmark-fill`）。
- **跳转**：`href` 故意不用 `/i/history`；点击时 `preventDefault`，优先点原生链，否则 `pushState` + 兜底点击。
- **原生入口**：侧栏若已有原生 History/Bookmarks 则隐藏，避免重复。
- **防抖**：`bookmarksInserting` 避免 Observer 循环重插。

## 8. 设置面板与多语言

- 自建浮层 `#xSidebarPinSettingsPanel`，通过 `GM_registerMenuCommand` 打开；按可视视口限制高度，中间区域可滚动。
- 运行时补丁 Clean menu 的 `#settingsPanel`（中间可滚、底部保存按钮常显），不改 Clean menu 脚本本身。
- 文案按 `navigator.language` 选 en / zh-CN / zh-TW / ja。
- 「主栏宽度」仅在开启「隐藏右侧栏」时可编辑（单一值，不按横竖屏分记）。
- 旧键 `layoutOffset` 在升级时种子到 `layoutOffsetPortrait` / `layoutOffsetLandscape`；保存时继续更新 legacy `layoutOffset` 为当前取向值。
