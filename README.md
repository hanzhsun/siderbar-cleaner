# siderbar-cleaner

本仓库收集/维护若干站点净化向油猴脚本。

---

## X/Twitter Clean menu and sidebar（主脚本 · 4.0）

清理 X/Twitter 侧栏与菜单（多语言），可隐藏 Grok、Premium、书签、右侧栏等，并自定义帖文区域宽度。

- 脚本：`X-Twitter Clean menu and sidebar (Supports multiple language)-4.0.user.js`
- 版本：**4.0**（上游已适配 2026-11 新版 x-web：`main` + `aside` 栅格与 `--x-main-column-width`）

---

## X/Twitter Sidebar Pin（增强脚本 · 1.5）

与 4.0 配合使用，提供：

- 隐藏主页 / 隐藏关注 / 隐藏发帖 / 隐藏通话 / 隐藏右侧栏 / 钉选书签
- 隐藏右侧栏时：左侧栏保持原靠边；主栏尽量居中，左边界不超过侧栏
- 整体位置滑条：左右平移「左侧栏 + 主栏」（`margin-left`，不破坏侧栏 sticky）
- **横竖屏分记位置**：位置滑条（`layoutOffset`）按竖屏 / 横屏分别持久化；主栏宽度仍是单一值；旋转后自动切换位置
- 设置面板在页面缩放后可滚动；并对 Clean menu 的 `#settingsPanel` 做视口适配补丁（不改 Clean menu 脚本）
- iPad / 捏合缩放：按可见视口（`visualViewport`）计算宽度与位置
- **1.4**：兼容新版 x-web（无 `data-testid` / 无 `header[role=banner]`，改为 `main`/`aside` + 左侧 sticky 栏），并保留旧布局回退；Hide Home 不误伤整栏与顶部 X 标；钉选书签按带 X 标的左栏插入
- 脚本：`X-Twitter Sidebar Pin.user.js`
- 版本：**1.5**
- 菜单：Tampermonkey → **侧栏固定设置**

详细实现说明见 [docs/X-Twitter-Sidebar-Pin.md](docs/X-Twitter-Sidebar-Pin.md)。

---

## 更好的 X（BetterX · Stay 4.4.1.1）

X 帖子记录与管理、黄推 / 广告过滤、界面简化与宽屏、一键下载图片 / 视频 / GIF 等。本仓库保存上游 **4.4.1** 原版，以及一份 **最小改动** 的 iPad Stay 版。

- 原版：`更好的 X（BetterX）-4.4.1.user.js`（未改动）
- Stay 版：`更好的 X（BetterX）-4.4.1-stay.user.js`（**4.4.1.1**，仅文件头适配）
- 广告补丁：`betterx-block-patch.user.js`（**0.2**，Stay 上补回接口级广告过滤 + 宽 CSS / 轻量 scoped DOM；避免与 utags 互相卡顿）
- 菜单：脚本管理器 → **BetterX：显示 / 隐藏应用徽标**；面板快捷键 `Alt+X`

### 出处


| 项           | 链接                                                                             |
| ----------- | ------------------------------------------------------------------------------ |
| 作者          | 流萤可爱捏                                                                          |
| Greasy Fork | [https://greasyfork.org/scripts/588748](https://greasyfork.org/scripts/588748) |


### Stay 版修改（相对 4.4.1 最小）

在 iPad Safari + Stay 上，原版**完全不注入**。原因是 Stay 遇到 `@grant unsafeWindow` 会跳过整个脚本。

Stay 版 **只改文件头**：

- 删除 `// @grant        unsafeWindow`
- 删除 `@downloadURL` / `@updateURL`
- 删除多语言 `@name:*`，`@name` 改为 **更好的 X（BetterX）Stay 版**
- 版本号 `4.4.1.1` 便于区分安装

**不再**在 Stay 主脚本里塞页面 fetch 钩子 / 性能实验。iPad 广告接口过滤请另装补丁。

### BetterX Block Patch（0.2）

脚本：`betterx-block-patch.user.js`

- 页面上下文注入 `fetch` 钩子，剥离 `promotedMetadata` 时间线条目（补 Stay 无 `unsafeWindow`）
- **CSS 为主**：`article` / `li[data-index]` 上识别火箭标 / `twclid` / ad-disclosure 并折叠（含 `svg[data-icon]`）
- **轻量 scoped 兜底**：只观察 `main` / `primaryColumn`，对新 `article` 打标；跳过 utags 容器；**不再**全页 MutationObserver + 全局 `:has` 扫库
- 若已装 BetterX：跟随 `html.BetterX-hide-ads`；单独安装时用 `data-betterx-block-patch="on"` 默认开启

安装顺序建议：BetterX Stay → Block Patch。

### 功能影响（Stay 主脚本）

没有 `unsafeWindow` 时，主脚本在隔离世界，默认钩不到页面网络：

- 部分视频 / GIF 拿不到真实下载地址
- 部分年龄限制视频无法在页面内直接显示
- 无法从接口响应识别关注关系

帖子记录、面板、布局、图片下载、DOM 侧内容净化仍可用；**接口级广告过滤靠 Block Patch**。

---

## 微博净化器·内容屏蔽助手（主脚本 · 7.3）

微博网页端内容屏蔽（信息流 / 正文 / 导航 / 侧边栏模块 / 评论等）。本仓库保持上游 **7.3**，不在此脚本里加整栏布局。

### 出处


| 项         | 链接                                                                                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 作者        | MRBANK                                                                                                                                                                   |
| ScriptCat | [https://scriptcat.org/zh-CN/script-show-page/5964](https://scriptcat.org/zh-CN/script-show-page/5964)                                                                   |
| GitHub 源码 | [https://github.com/hangzai1667/my-tampermonkey-scripts/blob/main/weibo.user.js](https://github.com/hangzai1667/my-tampermonkey-scripts/blob/main/weibo.user.js)         |
| 更新地址      | [https://cdn.jsdelivr.net/gh/hangzai1667/my-tampermonkey-scripts@main/weibo.user.js](https://cdn.jsdelivr.net/gh/hangzai1667/my-tampermonkey-scripts@main/weibo.user.js) |
| 吾爱破解讨论帖   | [https://www.52pojie.cn/thread-2091758-1-1.html](https://www.52pojie.cn/thread-2091758-1-1.html)                                                                         |


请优先从 ScriptCat / GitHub 对照上游；吾爱帖中的代码可能被论坛自动把 `@version` 转成用户主页链接，不能直接当 userscript 头使用。

---

## 微博藏藏藏（增强脚本 · 1.1）

相对 7.3 新增、并从净化器中拆出的能力：

- 隐藏右侧栏 / 隐藏翻译 / 隐藏赞赏
- 左侧栏贴浏览器左边缘（与 X 相同），不对左栏做平移
- **左侧栏宽度滑条**：设置里可拖动调整；**横竖屏分别记住**
- 按当前微博 DOM 隐藏右侧整列：`main > [class*="_side_"]`（以及 `.wbpro-side` 所在列），不再依赖已失效的 `Main_side` / `Main_full` / `Frame_main`
- 主栏（`main > [class*="_full_"]`）按剩余空间拉宽铺满
- 宽屏下不再沿用微博默认「整块居中」留下的超大空白

**布局参数**

- 默认：竖屏左栏 **88px**、横屏 **150px**（可在设置滑条改，范围约 64–180）
- 桌面（宽度 ≥ 1100）：右边距约 **80px**，左栏与主栏间距约 **12px**
- 右边距按 `viewport - 内容宽` 保留，避免 flex `stretch` 把右侧空白挤掉
- iPad 横屏 / 小笔电（900–1100）：右边距约 48px
- iPad 竖屏（700–900）：右边距约 32px
- 更窄屏幕（低于 700）：左栏收起为 0，进一步收紧右边距
- 使用 `clientWidth` 计算宽度，并监听 `resize`、`orientationchange`、微博 SPA 切页
- 脚本：`微博藏藏藏.user.js`
- 版本：**1.1**
- 作者：hanzhsun
- 菜单：Tampermonkey → **设置**

净化器里的「侧边栏」页仍负责按模块开关（热搜 / 感兴趣的人等）。整栏隐藏请用本脚本，避免两套布局互相覆盖。

---

## Postype 净化器（0.2）

屏蔽 Postype 信息流里的加热帖与精选主题合集，清理多余分割线，并隐藏常驻侧栏。

- 加热帖：含「加热」chip，或链接指向 `/promotion/`
- 精选主题合集：标题含「精选主题合集」，或「查看全部」指向 `collections?...SEARCH_COLLECTION`
- 分割线：紧挨被屏蔽块的 `Separator`，以及连续重复的分割线
- 常驻侧栏：折叠时用 JS `display:none !important` + 单列 grid 同时生效（避免绝对定位图标轨叠在主栏上）。Postype 的 `sm` 断点是 **744px**
- 菜单：脚本管理器 → **Postype 净化器：设置**
- 脚本：`Postype Cleaner.user.js`
- 版本：**0.2**
- 作者：hanzhsun

---

## Pager（改良脚本 · 1.0）

### 出处


| 项           | 链接                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Greasy Fork | [https://greasyfork.org/scripts/499063](https://greasyfork.org/zh-CN/scripts/499063-%E7%82%B9%E5%87%BB%E5%85%A8%E5%B1%8F%E7%BF%BB%E9%A1%B5%E4%B8%A8%E8%87%AA%E5%AE%9A%E4%B9%89%E7%BF%BB%E9%A1%B5%E5%8C%BA%E5%9F%9F%E4%B8%A8%E7%82%B9%E5%87%BB%E7%BF%BB%E9%A1%B5%E4%B8%A8%E6%82%AC%E6%B5%AE%E7%AA%97%E8%AE%BE%E7%BD%AE%E4%B8%A8%E7%94%B5%E7%BA%B8%E4%B9%A6%E5%A2%A8%E6%B0%B4%E5%B1%8F) |


---

## 图片样式屏蔽器（2.3）

- 脚本：`图片样式屏蔽器.user.js`
- 版本：**2.3**
- **默认启用**（新站点首次打开即屏蔽）
- 菜单：与图标屏蔽脚本相同注册方式 → **🚫 已屏蔽图片 (点击关闭)** / **🖼️ 已显示图片 (点击开启)**
- **EPUB**：不只 CSS 隐藏，还会从 DOM **删除** `img` / `picture` / `video` 等，避免导出后仍留图像占位

### 屏蔽范围

- 所有 `img`（以及 `picture` / `video` / `canvas` 等，直接移除）
- 同时带 `height:` / `width:` inline style 的元素（常见图片占位容器，CSS 隐藏）

### 相对上游的改动

相对 Greasy Fork 原版：去掉 A+B 快捷键；默认改为启用；菜单写法对齐「屏蔽所有网站的图片和图标」（`typeof` 判断 + 具名回调）；开启时从 DOM 移除媒体节点，方便 EinkBro 导出 EPUB 时不带图。

### 出处


| 项           | 链接                                                                                                                                                   |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Greasy Fork | [https://greasyfork.org/scripts/487681](https://greasyfork.org/zh-CN/scripts/487681-%E5%9B%BE%E7%89%87%E6%A0%B7%E5%BC%8F%E5%B1%8F%E8%94%BD%E5%99%A8) |

