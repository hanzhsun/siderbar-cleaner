// ==UserScript==
// @name         X/Twitter Sidebar Pin
// @name:zh-CN   X/Twitter 侧栏固定增强
// @name:zh-TW   X/Twitter 側欄固定增強
// @name:ja      X/Twitter サイドバー固定
// @version      1.5
// @description  Hide Home / Follow / Post & Articles / Call / Right column; pin Bookmarks; shift left+main; remember portrait/landscape position. Supports new x-web main/aside layout.
// @description:zh-CN 隐藏主页、关注、发帖、通话、右侧栏；钉选书签；整体左右移位；横竖屏分别记住位置滑条。兼容新版 x-web main/aside 布局。
// @description:zh-TW 隱藏主頁、關注、發帖、通話、右側欄；釘選書籤；整體左右移位；橫豎屏分別記住位置滑條。兼容新版 x-web main/aside 佈局。
// @description:ja    ホーム等を非表示；位置調整；縦横で位置スライダーを別記憶。新x-webのmain/asideレイアウト対応。
// @license      MIT
// @author       hanzhsun
// @match        https://x.com/*
// @match        https://twitter.com/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=twitter.com
// @grant        GM_registerMenuCommand
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addStyle
// @namespace    https://github.com/siderbar-cleaner/x-twitter-sidebar-pin
// @downloadURL  file:///D:/GitHub/siderbar-cleaner/X-Twitter%20Sidebar%20Pin.user.js
// @updateURL    file:///D:/GitHub/siderbar-cleaner/X-Twitter%20Sidebar%20Pin.user.js
// ==/UserScript==

(function () {
    'use strict';

    const SCRIPT_VERSION = '1.5';
    const PANEL_ID = 'xSidebarPinSettingsPanel';
    const CLEAN_MENU_PANEL_ID = 'settingsPanel';
    const BOOKMARKS_LINK_ID = 'x-clean-bookmarks-link';
    const BOOKMARKS_HREF = '/i/history';
    const CALL_ICON_PATH_PREFIX = 'M3 6.42383C3.00022 4.533 4.533 3.00022 6.42383 3';
    const CALL_ARIA_RE = /^(Call|Calls|通话|通話|コール)\b/i;
    const LAYOUT_OFFSET_MIN = -400;
    const LAYOUT_OFFSET_MAX = 400;
    const CSS_WIDTH_MIN = 400;
    const CSS_WIDTH_MAX = 1200;
    const LEFT_NAV_MARK = 'data-x-pin-left';
    // 必须用 :is() 包起来再写后代选择器；逗号列表只会把后代接到最后一项，
    // 否则会变成 `header[role=banner] { display:none }` 把整栏藏掉。
    const LEFT_NAV_SCOPE = `:is(header[role="banner"], [${LEFT_NAV_MARK}="1"], nav:has(> a[href="/home"]))`;
    // 品牌 X 标（以及钉选书签克隆）常带 href="/home"，Hide Home 时要排除
    const NOT_BRAND_OR_PIN =
        `:not([aria-label="X"]):not([data-x-pin-bookmarks="1"]):not(#${BOOKMARKS_LINK_ID}):not(:has([data-icon="icon-logo-x"]))`;

    function isElementShown(el) {
        if (!el || !el.isConnected) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    // 新 x-web：main + aside 栅格，无 data-testid / header[role=banner]
    function isNewColumnLayout() {
        return !!document.querySelector('div:has(> main):has(> aside)');
    }

    function hasBrandLogo(root) {
        if (!root || !root.querySelector) return false;
        return !!(
            root.querySelector('a[aria-label="X"]') ||
            root.querySelector('[data-icon="icon-logo-x"]') ||
            root.querySelector('a:has([data-icon="icon-logo-x"])')
        );
    }

    function findLeftNav() {
        const header = document.querySelector('header[role="banner"]');
        if (header && isElementShown(header)) return header;

        // 必须优先找「带 X 标」的那根左栏。发帖按钮所在的 .sticky 可能不含 logo，
        // 先命中它会导致 findBrandXLink 失败、钉选书签直接 return。
        const stickies = [...document.querySelectorAll('div.sticky')].filter(isElementShown);
        const byLogo = stickies.find(hasBrandLogo);
        if (byLogo) return byLogo;

        const byExpanded = stickies.find((el) =>
            (el.className || '').toString().includes('--x-sidebar-expanded')
        );
        if (byExpanded) return byExpanded;

        const compose = document.getElementById('sidebar-compose-post');
        if (compose) {
            let node = compose.parentElement;
            for (let i = 0; node && i < 8; i += 1) {
                if (hasBrandLogo(node) && isElementShown(node)) return node;
                node = node.parentElement;
            }
        }

        const home =
            document.querySelector('nav > a[href="/home"]') ||
            document.querySelector('nav a[href="/home"]');
        if (home) {
            return (
                home.closest('.sticky') ||
                home.closest('header') ||
                home.closest('nav')?.parentElement ||
                null
            );
        }

        const brand =
            document.querySelector('a[aria-label="X"]') ||
            document.querySelector('a:has([data-icon="icon-logo-x"])');
        if (brand) {
            return brand.closest('.sticky') || brand.closest('header') || brand.parentElement;
        }
        return null;
    }

    function markLeftNav(left) {
        document.querySelectorAll('[' + LEFT_NAV_MARK + '="1"]').forEach((el) => {
            if (el !== left) el.removeAttribute(LEFT_NAV_MARK);
        });
        if (left) left.setAttribute(LEFT_NAV_MARK, '1');
        return left;
    }

    function findPrimaryColumn() {
        const byTest = document.querySelector('div[data-testid="primaryColumn"]');
        if (byTest && isElementShown(byTest)) return byTest;
        const main = document.querySelector('main[role="main"], main');
        if (main && isElementShown(main)) return main;
        return null;
    }

    const defaultSettings = {
        hideHome: true,
        hideFollow: true,
        hidePostButton: true,
        hideCall: true,
        pinBookmarksBelowX: true,
        hideRightColumn: true,
        cssWidth: 680,
        layoutOffset: 0,
    };

    function clampLayoutOffset(value) {
        const n = Number(value);
        if (!Number.isFinite(n)) return defaultSettings.layoutOffset;
        return Math.max(LAYOUT_OFFSET_MIN, Math.min(LAYOUT_OFFSET_MAX, Math.round(n)));
    }

    function clampCssWidth(value) {
        const n = Number(value);
        if (!Number.isFinite(n)) return defaultSettings.cssWidth;
        return Math.max(CSS_WIDTH_MIN, Math.min(CSS_WIDTH_MAX, Math.round(n)));
    }

    function isLandscape() {
        try {
            return window.matchMedia('(orientation: landscape)').matches;
        } catch (e) {
            const { width } = getViewportMetricsSafe();
            return width >= (window.innerHeight || 0);
        }
    }

    function getViewportMetricsSafe() {
        const layoutW = Math.floor(document.documentElement.clientWidth || window.innerWidth || 0);
        const vv = window.visualViewport;
        if (!vv || !(vv.width > 0)) return { width: layoutW, left: 0 };
        const visualW = Math.floor(vv.width);
        return {
            width: layoutW > 0 ? Math.min(layoutW, visualW) : visualW,
            left: Math.round(vv.offsetLeft || 0),
        };
    }

    const legacyLayoutOffset = clampLayoutOffset(GM_getValue('layoutOffset', defaultSettings.layoutOffset));

    const settings = {
        hideHome: GM_getValue('hideHome', defaultSettings.hideHome),
        hideFollow: GM_getValue('hideFollow', defaultSettings.hideFollow),
        hidePostButton: GM_getValue('hidePostButton', defaultSettings.hidePostButton),
        hideCall: GM_getValue('hideCall', defaultSettings.hideCall),
        pinBookmarksBelowX: GM_getValue(
            'pinBookmarksBelowX',
            GM_getValue('bookmarksUnderMore', defaultSettings.pinBookmarksBelowX)
        ),
        hideRightColumn: GM_getValue(
            'hideRightColumn',
            GM_getValue('fixZoomLayout', defaultSettings.hideRightColumn)
        ),
        cssWidth: clampCssWidth(GM_getValue('cssWidth', defaultSettings.cssWidth)),
        layoutOffsetPortrait: clampLayoutOffset(GM_getValue('layoutOffsetPortrait', legacyLayoutOffset)),
        layoutOffsetLandscape: clampLayoutOffset(GM_getValue('layoutOffsetLandscape', legacyLayoutOffset)),
        layoutOffset: legacyLayoutOffset,
    };

    function preferredLayoutOffset() {
        return isLandscape() ? settings.layoutOffsetLandscape : settings.layoutOffsetPortrait;
    }

    function syncActiveOrientationPrefs() {
        settings.layoutOffset = preferredLayoutOffset();
    }

    syncActiveOrientationPrefs();

    const BOOKMARK_ICON_OUTLINE =
        'M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z';
    const BOOKMARK_ICON_FILLED =
        'M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5z';
    const BOOKMARK_PATH_PREFIX = 'M4 4.5C4 3.12 5.119 2 6.5 2h11';
    const BOOKMARK_ARIA_RE = /^(Bookmarks|History|书签|書籤|历史|歷史|ブックマーク|履歴)\b/i;

    const languages = {
        en: {
            title: 'Sidebar Pin',
            hideHome: 'Hide Home',
            hideFollow: 'Hide Follow',
            hidePostButton: 'Hide Post & Articles',
            hideCall: 'Hide Call',
            hideRightColumn: 'Hide Right Column',
            pinBookmarksBelowX: 'Pin Bookmarks',
            cssWidth: 'Primary column width',
            layoutOffset: 'Left + main position',
            layoutOffsetHint: '← Left · Right → · remembered per orientation',
            bookmarks: 'History',
            settings: 'Sidebar Pin Settings',
            saveRefresh: 'Save & refresh',
            close: 'Close',
        },
        'zh-TW': {
            title: '側欄固定',
            hideHome: '隱藏主頁',
            hideFollow: '隱藏關注',
            hidePostButton: '隱藏發帖 / 文章',
            hideCall: '隱藏通話',
            hideRightColumn: '隱藏右側欄',
            pinBookmarksBelowX: '釘選書籤',
            cssWidth: '主欄寬度',
            layoutOffset: '左側欄 + 主欄位置',
            layoutOffsetHint: '← 左移 · 右移 → · 橫豎屏分別記住',
            bookmarks: '歷史',
            settings: '側欄固定設定',
            saveRefresh: '保存並刷新',
            close: '關閉',
        },
        'zh-CN': {
            title: '侧栏固定',
            hideHome: '隐藏主页',
            hideFollow: '隐藏关注',
            hidePostButton: '隐藏发帖 / 文章',
            hideCall: '隐藏通话',
            hideRightColumn: '隐藏右侧栏',
            pinBookmarksBelowX: '钉选书签',
            cssWidth: '主栏宽度',
            layoutOffset: '左侧栏 + 主栏位置',
            layoutOffsetHint: '← 左移 · 右移 → · 横竖屏分别记住',
            bookmarks: '历史',
            settings: '侧栏固定设置',
            saveRefresh: '保存并刷新',
            close: '关闭',
        },
        ja: {
            title: 'サイドバー固定',
            hideHome: 'ホームを非表示',
            hideFollow: 'フォローを非表示',
            hidePostButton: '投稿 / 記事を非表示',
            hideCall: '通話を非表示',
            hideRightColumn: '右カラムを非表示',
            pinBookmarksBelowX: 'ブックマークを固定',
            cssWidth: 'メイン欄の幅',
            layoutOffset: '左+メインの位置',
            layoutOffsetHint: '← 左 · 右 → · 向き別に記憶',
            bookmarks: '履歴',
            settings: 'サイドバー固定設定',
            saveRefresh: '保存して更新',
            close: '閉じる',
        },
    };
    // 克隆探索等导航项时，可见文案可能仍写着「探索」，需一并替换
    const NAV_LABEL_REPLACE_RE =
        /^(Explore|探索|搜尋|話題を検索|Home|主页|主頁|ホーム|Notifications|通知|Messages|私信|訊息|メッセージ|Bookmarks|History|书签|書籤|历史|歷史|ブックマーク|履歴)$/i;

    // 跟 X 侧栏语言对齐（浏览器语言常是 en，但 X 界面是中文）
    function resolveLanguagePack() {
        const probe =
            document.querySelector('nav a[href="/explore"]') ||
            document.querySelector('nav a[href="/home"]') ||
            document.querySelector('nav a[href="/notifications"]') ||
            document.querySelector('[' + LEFT_NAV_MARK + '="1"] a[href="/explore"]');
        const sample = probe
            ? ((probe.getAttribute('aria-label') || '') + ' ' + (probe.textContent || '')).trim()
            : '';
        if (/探索|主页|通知|私信|关注/.test(sample)) return languages['zh-CN'];
        if (/搜尋|主頁|訊息|關注|話題/.test(sample)) return languages['zh-TW'];
        if (/ホーム|メッセージ|話題を検索|通知/.test(sample) && !/Explore|Home/i.test(sample)) {
            return languages.ja;
        }
        if (/Explore|Notifications|Messages|Home/i.test(sample) && !/[\u4e00-\u9fff]/.test(sample)) {
            return languages.en;
        }

        const lang = String(navigator.language || navigator.userLanguage || 'en').toLowerCase();
        if (lang.startsWith('zh-tw') || lang.startsWith('zh-hk') || lang.startsWith('zh-hant')) {
            return languages['zh-TW'];
        }
        if (lang.startsWith('zh')) return languages['zh-CN'];
        if (lang.startsWith('ja')) return languages.ja;
        return languages[navigator.language || navigator.userLanguage] || languages.en;
    }

    // Settings menu stays English; pinned History label follows X sidebar language
    const menuLanguage = languages.en;
    let currentLanguage = menuLanguage;

    function createSettingsPanel() {
        if (document.getElementById(PANEL_ID)) return;

        const panel = document.createElement('div');
        panel.id = PANEL_ID;
        panel.innerHTML = `
            <div class="xpin-panel-content">
                <div class="xpin-header">
                    <div class="xpin-header-title">
                        <h2>${menuLanguage.title}</h2>
                        <span class="xpin-version">v${SCRIPT_VERSION}</span>
                    </div>
                </div>
                <div class="xpin-scroll">
                    <div class="xpin-section">
                        <label class="xpin-toggle">
                            <input type="checkbox" id="xpinHideHome" ${settings.hideHome ? 'checked' : ''}>
                            <span class="xpin-slider"></span>
                            <span class="xpin-label">${menuLanguage.hideHome}</span>
                        </label>
                        <label class="xpin-toggle">
                            <input type="checkbox" id="xpinHideFollow" ${settings.hideFollow ? 'checked' : ''}>
                            <span class="xpin-slider"></span>
                            <span class="xpin-label">${menuLanguage.hideFollow}</span>
                        </label>
                        <label class="xpin-toggle">
                            <input type="checkbox" id="xpinHidePost" ${settings.hidePostButton ? 'checked' : ''}>
                            <span class="xpin-slider"></span>
                            <span class="xpin-label">${menuLanguage.hidePostButton}</span>
                        </label>
                        <label class="xpin-toggle">
                            <input type="checkbox" id="xpinHideCall" ${settings.hideCall ? 'checked' : ''}>
                            <span class="xpin-slider"></span>
                            <span class="xpin-label">${menuLanguage.hideCall}</span>
                        </label>
                        <label class="xpin-toggle">
                            <input type="checkbox" id="xpinHideRight" ${settings.hideRightColumn ? 'checked' : ''}>
                            <span class="xpin-slider"></span>
                            <span class="xpin-label">${menuLanguage.hideRightColumn}</span>
                        </label>
                        <div class="xpin-width-row">
                            <span class="xpin-label">${menuLanguage.cssWidth}</span>
                            <div class="xpin-width-wrap">
                                <input type="number" id="xpinCssWidth" class="xpin-width-input" value="${settings.cssWidth}" min="${CSS_WIDTH_MIN}" max="${CSS_WIDTH_MAX}">
                                <span class="xpin-width-unit">px</span>
                            </div>
                        </div>
                        <div class="xpin-offset-block">
                            <div class="xpin-offset-head">
                                <span class="xpin-label">${menuLanguage.layoutOffset}（<span id="xpinLayoutOrient">${isLandscape() ? 'Landscape' : 'Portrait'}</span>）</span>
                                <span class="xpin-offset-value" id="xpinLayoutOffsetValue">${preferredLayoutOffset()}px</span>
                            </div>
                            <input type="range" id="xpinLayoutOffset" class="xpin-range"
                                min="${LAYOUT_OFFSET_MIN}" max="${LAYOUT_OFFSET_MAX}" step="5"
                                value="${preferredLayoutOffset()}">
                            <div class="xpin-offset-hint">${menuLanguage.layoutOffsetHint}</div>
                        </div>
                        <label class="xpin-toggle">
                            <input type="checkbox" id="xpinPinBookmarks" ${settings.pinBookmarksBelowX ? 'checked' : ''}>
                            <span class="xpin-slider"></span>
                            <span class="xpin-label">${menuLanguage.pinBookmarksBelowX}</span>
                        </label>
                    </div>
                </div>
                <div class="xpin-buttons">
                    <button id="xpinSave" class="xpin-btn xpin-btn-primary">${menuLanguage.saveRefresh}</button>
                    <button id="xpinClose" class="xpin-btn xpin-btn-secondary">${menuLanguage.close}</button>
                </div>
            </div>
        `;
        document.body.appendChild(panel);

        const hideRightCheckbox = document.getElementById('xpinHideRight');
        const cssWidthInput = document.getElementById('xpinCssWidth');
        const layoutOffsetInput = document.getElementById('xpinLayoutOffset');
        const layoutOffsetValue = document.getElementById('xpinLayoutOffsetValue');
        const layoutOrientLabel = document.getElementById('xpinLayoutOrient');
        const syncWidthState = () => {
            const on = hideRightCheckbox.checked;
            cssWidthInput.disabled = !on;
            cssWidthInput.closest('.xpin-width-row').classList.toggle('xpin-disabled', !on);
        };
        hideRightCheckbox.addEventListener('change', syncWidthState);
        syncWidthState();

        const syncLayoutOffsetUi = (value) => {
            const offset = clampLayoutOffset(value);
            layoutOffsetInput.value = String(offset);
            layoutOffsetValue.textContent = offset + 'px';
            if (layoutOrientLabel) {
                layoutOrientLabel.textContent = isLandscape() ? 'Landscape' : 'Portrait';
            }
            if (isLandscape()) settings.layoutOffsetLandscape = offset;
            else settings.layoutOffsetPortrait = offset;
            syncActiveOrientationPrefs();
            applyLayoutShift();
            applyResponsivePrimaryLayout(true);
        };
        layoutOffsetInput.addEventListener('input', () => {
            syncLayoutOffsetUi(layoutOffsetInput.value);
        });

        document.getElementById('xpinSave').addEventListener('click', () => {
            settings.hideHome = document.getElementById('xpinHideHome').checked;
            settings.hideFollow = document.getElementById('xpinHideFollow').checked;
            settings.hidePostButton = document.getElementById('xpinHidePost').checked;
            settings.hideCall = document.getElementById('xpinHideCall').checked;
            settings.pinBookmarksBelowX = document.getElementById('xpinPinBookmarks').checked;
            settings.hideRightColumn = document.getElementById('xpinHideRight').checked;
            settings.cssWidth = clampCssWidth(cssWidthInput.value);
            const offset = clampLayoutOffset(layoutOffsetInput.value);
            if (isLandscape()) settings.layoutOffsetLandscape = offset;
            else settings.layoutOffsetPortrait = offset;
            syncActiveOrientationPrefs();

            GM_setValue('hideHome', settings.hideHome);
            GM_setValue('hideFollow', settings.hideFollow);
            GM_setValue('hidePostButton', settings.hidePostButton);
            GM_setValue('hideCall', settings.hideCall);
            GM_setValue('pinBookmarksBelowX', settings.pinBookmarksBelowX);
            GM_setValue('hideRightColumn', settings.hideRightColumn);
            GM_setValue('cssWidth', settings.cssWidth);
            GM_setValue('layoutOffsetPortrait', settings.layoutOffsetPortrait);
            GM_setValue('layoutOffsetLandscape', settings.layoutOffsetLandscape);
            GM_setValue('layoutOffset', settings.layoutOffset);
            location.reload();
        });
        document.getElementById('xpinClose').addEventListener('click', () => {
            panel.style.display = 'none';
        });
    }

    function isOverlayPanelVisible(el) {
        if (!el || !el.isConnected) return false;
        if (el.style.display === 'none') return false;
        if (el.style.display && el.style.display !== '') return true;
        try {
            return getComputedStyle(el).display !== 'none';
        } catch (e) {
            return false;
        }
    }

    function syncOrientationControls() {
        const panel = document.getElementById(PANEL_ID);
        if (!panel) return;
        const cssWidthInput = document.getElementById('xpinCssWidth');
        const layoutOffsetInput = document.getElementById('xpinLayoutOffset');
        const layoutOffsetValue = document.getElementById('xpinLayoutOffsetValue');
        const layoutOrientLabel = document.getElementById('xpinLayoutOrient');
        if (cssWidthInput) cssWidthInput.value = String(settings.cssWidth);
        const offset = preferredLayoutOffset();
        if (layoutOffsetInput) layoutOffsetInput.value = String(offset);
        if (layoutOffsetValue) layoutOffsetValue.textContent = offset + 'px';
        if (layoutOrientLabel) layoutOrientLabel.textContent = isLandscape() ? 'Landscape' : 'Portrait';
    }

    function openSettingsPanel() {
        const panel = document.getElementById(PANEL_ID);
        if (!panel) return;
        syncOrientationControls();
        panel.style.display = 'flex';
        requestAnimationFrame(() => fitOverlayPanelToViewport(panel, 440));
    }

    function fitOverlayPanelToViewport(panel, preferredWidth) {
        const el = panel;
        if (!el || !isOverlayPanelVisible(el)) {
            if (el) el.removeAttribute('data-x-pin-open');
            return;
        }
        const vv = window.visualViewport;
        const viewH = Math.floor((vv && vv.height > 0 ? vv.height : window.innerHeight) || 0);
        const viewW = Math.floor((vv && vv.width > 0 ? vv.width : window.innerWidth) || 0);
        const maxH = Math.max(220, viewH - 24);
        const maxW = Math.max(280, viewW - 24);
        const widthCap = preferredWidth || (el.id === CLEAN_MENU_PANEL_ID ? 800 : 440);

        if (el.style.display === 'block') el.style.display = 'flex';
        el.style.flexDirection = 'column';
        el.style.boxSizing = 'border-box';
        el.style.overflow = 'hidden';
        el.style.maxHeight = maxH + 'px';
        el.style.height = 'auto';
        el.style.width = Math.min(widthCap, maxW) + 'px';
        el.style.maxWidth = maxW + 'px';
        el.setAttribute('data-x-pin-open', '1');

        if (vv) {
            const top = Math.round((vv.offsetTop || 0) + viewH / 2);
            const left = Math.round((vv.offsetLeft || 0) + viewW / 2);
            el.style.top = top + 'px';
            el.style.left = left + 'px';
            el.style.transform = 'translate(-50%, -50%)';
        } else {
            el.style.top = '50%';
            el.style.left = '50%';
            el.style.transform = 'translate(-50%, -50%)';
        }
    }

    function fitSettingsPanelToViewport(panel) {
        if (panel) {
            fitOverlayPanelToViewport(panel, panel.id === CLEAN_MENU_PANEL_ID ? 800 : 440);
            return;
        }
        const own = document.getElementById(PANEL_ID);
        if (own) fitOverlayPanelToViewport(own, 440);
        const clean = document.getElementById(CLEAN_MENU_PANEL_ID);
        if (clean) fitOverlayPanelToViewport(clean, 800);
    }

    function ensureCleanMenuPanelScrollable(panel) {
        if (!panel || panel.getAttribute('data-x-pin-scroll-fix') === '1') return;
        const content = panel.querySelector('#settingsPanelContent') || panel;
        const header = content.querySelector('.settings-header');
        const buttons = content.querySelector('.buttons-container');
        if (!header || !buttons || !buttons.parentElement) {
            content.style.overflowY = 'auto';
            content.style.minHeight = '0';
            content.style.maxHeight = '100%';
            panel.setAttribute('data-x-pin-scroll-fix', '1');
            return;
        }
        if (content.querySelector('[data-x-pin-clean-scroll="1"]')) {
            panel.setAttribute('data-x-pin-scroll-fix', '1');
            return;
        }
        const scroll = document.createElement('div');
        scroll.className = 'x-pin-clean-scroll';
        scroll.setAttribute('data-x-pin-clean-scroll', '1');
        let node = header.nextSibling;
        while (node && node !== buttons) {
            const next = node.nextSibling;
            scroll.appendChild(node);
            node = next;
        }
        header.after(scroll);
        panel.setAttribute('data-x-pin-scroll-fix', '1');
    }

    function patchCleanMenuSettingsPanel() {
        const panel = document.getElementById(CLEAN_MENU_PANEL_ID);
        if (!panel) return;
        ensureCleanMenuPanelScrollable(panel);
        if (isOverlayPanelVisible(panel)) fitOverlayPanelToViewport(panel, 800);
        else panel.removeAttribute('data-x-pin-open');
    }

    function watchCleanMenuSettingsPanel() {
        const bind = (panel) => {
            if (!panel || panel.getAttribute('data-x-pin-watch') === '1') return;
            panel.setAttribute('data-x-pin-watch', '1');
            ensureCleanMenuPanelScrollable(panel);
            patchCleanMenuSettingsPanel();
            const mo = new MutationObserver(() => {
                ensureCleanMenuPanelScrollable(panel);
                if (isOverlayPanelVisible(panel)) {
                    requestAnimationFrame(() => fitOverlayPanelToViewport(panel, 800));
                } else {
                    panel.removeAttribute('data-x-pin-open');
                }
            });
            mo.observe(panel, { attributes: true, attributeFilter: ['style', 'class'] });
        };

        const existing = document.getElementById(CLEAN_MENU_PANEL_ID);
        if (existing) {
            bind(existing);
            return;
        }

        const rootMo = new MutationObserver(() => {
            const panel = document.getElementById(CLEAN_MENU_PANEL_ID);
            if (!panel) return;
            bind(panel);
            rootMo.disconnect();
        });
        const start = () => rootMo.observe(document.body, { childList: true, subtree: true });
        if (document.body) start();
        else document.addEventListener('DOMContentLoaded', start, { once: true });
    }

    GM_addStyle(`
        #${PANEL_ID} {
            width: min(92vw, 440px);
            max-width: calc(100vw - 24px);
            max-height: min(90vh, calc(100dvh - 24px), calc(100svh - 24px));
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: #fff;
            z-index: 10001;
            display: none;
            flex-direction: column;
            box-sizing: border-box;
            box-shadow: 0 8px 30px rgba(0,0,0,0.12);
            border-radius: 16px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            overflow: hidden;
        }
        #${PANEL_ID} .xpin-panel-content {
            display: flex;
            flex-direction: column;
            flex: 1 1 auto;
            min-height: 0;
            max-height: inherit;
            overflow: hidden;
        }
        #${PANEL_ID} .xpin-header {
            display: flex;
            justify-content: center;
            padding: 16px 20px;
            border-bottom: 1px solid rgba(0,0,0,0.08);
            flex-shrink: 0;
        }
        #${PANEL_ID} .xpin-header-title {
            display: flex;
            align-items: baseline;
            gap: 8px;
        }
        #${PANEL_ID} h2 {
            margin: 0;
            font-size: 18px;
            font-weight: 700;
            color: #0f1419;
        }
        #${PANEL_ID} .xpin-version {
            font-size: 13px;
            color: #536471;
        }
        #${PANEL_ID} .xpin-scroll {
            flex: 1 1 auto;
            min-height: 0;
            overflow-x: hidden;
            overflow-y: auto;
            overscroll-behavior: contain;
            padding: 8px 20px 4px;
            -webkit-overflow-scrolling: touch;
            scrollbar-gutter: stable;
        }
        #${PANEL_ID} .xpin-toggle {
            display: flex;
            align-items: center;
            margin: 12px 0;
            cursor: pointer;
        }
        #${PANEL_ID} .xpin-toggle input {
            opacity: 0;
            width: 0;
            height: 0;
        }
        #${PANEL_ID} .xpin-slider {
            position: relative;
            width: 42px;
            height: 24px;
            background: #cfd9de;
            border-radius: 24px;
            margin-right: 12px;
            flex-shrink: 0;
            transition: .3s;
        }
        #${PANEL_ID} .xpin-slider:before {
            content: "";
            position: absolute;
            height: 18px;
            width: 18px;
            left: 3px;
            bottom: 3px;
            background: #fff;
            border-radius: 50%;
            transition: .3s;
        }
        #${PANEL_ID} input:checked + .xpin-slider { background: #1d9bf0; }
        #${PANEL_ID} input:checked + .xpin-slider:before { transform: translateX(18px); }
        #${PANEL_ID} .xpin-label {
            font-size: 16px;
            color: #0f1419;
        }
        #${PANEL_ID} .xpin-width-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            margin: 16px 0 8px;
        }
        #${PANEL_ID} .xpin-width-row.xpin-disabled {
            opacity: 0.45;
            pointer-events: none;
        }
        #${PANEL_ID} .xpin-width-wrap {
            position: relative;
            display: flex;
            align-items: center;
        }
        #${PANEL_ID} .xpin-width-input {
            width: 90px;
            padding: 8px 30px 8px 12px;
            border: 1px solid #cfd9de;
            border-radius: 9999px;
            font-size: 14px;
            text-align: center;
        }
        #${PANEL_ID} .xpin-width-unit {
            position: absolute;
            right: 12px;
            font-size: 14px;
            color: #536471;
            pointer-events: none;
        }
        #${PANEL_ID} .xpin-offset-block {
            margin: 8px 0 16px;
            padding: 12px 0 4px;
        }
        #${PANEL_ID} .xpin-offset-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            margin-bottom: 10px;
        }
        #${PANEL_ID} .xpin-offset-value {
            font-size: 14px;
            font-variant-numeric: tabular-nums;
            color: #536471;
            flex-shrink: 0;
        }
        #${PANEL_ID} .xpin-range {
            width: 100%;
            margin: 0;
            accent-color: #1d9bf0;
            cursor: pointer;
        }
        #${PANEL_ID} .xpin-offset-hint {
            margin-top: 6px;
            font-size: 12px;
            color: #536471;
            text-align: center;
        }
        #${PANEL_ID} .xpin-buttons {
            display: flex;
            justify-content: center;
            gap: 12px;
            padding: 16px 20px;
            border-top: 1px solid rgba(0,0,0,0.08);
            flex-shrink: 0;
            background: #fff;
        }
        #${PANEL_ID} .xpin-btn {
            min-width: 112px;
            padding: 12px 28px;
            font-size: 15px;
            font-weight: 600;
            border: none;
            border-radius: 9999px;
            cursor: pointer;
        }
        #${PANEL_ID} .xpin-btn-primary { color: #fff; background: #1d9bf0; }
        #${PANEL_ID} .xpin-btn-secondary { color: #0f1419; background: #e6e7e7; }

        /* 用 margin 移位，避免 transform 破坏侧栏 sticky/fixed */
        html.x-pin-shift header[role="banner"],
        html.x-pin-shift [${LEFT_NAV_MARK}="1"] {
            margin-left: var(--x-pin-shift, 0px) !important;
        }
        html.x-pin-shift:not(.x-pin-layout):not(.x-pin-chat-page) div[data-testid="primaryColumn"],
        html.x-pin-shift:not(.x-pin-layout):not(.x-pin-chat-page) main {
            margin-left: var(--x-pin-shift, 0px) !important;
        }

        /* Clean menu settings panel: keep Save reachable under page zoom */
        #${CLEAN_MENU_PANEL_ID} {
            max-width: min(800px, calc(100vw - 24px)) !important;
            max-height: min(90vh, calc(100dvh - 24px), calc(100svh - 24px)) !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            flex-direction: column !important;
        }
        #${CLEAN_MENU_PANEL_ID}[data-x-pin-open="1"] {
            display: flex !important;
        }
        #${CLEAN_MENU_PANEL_ID} #settingsPanelContent {
            display: flex !important;
            flex-direction: column !important;
            flex: 1 1 auto !important;
            min-height: 0 !important;
            max-height: 100% !important;
            width: 100% !important;
            overflow: hidden !important;
            box-sizing: border-box !important;
        }
        #${CLEAN_MENU_PANEL_ID} .settings-header,
        #${CLEAN_MENU_PANEL_ID} .buttons-container {
            flex-shrink: 0 !important;
            background: #fff !important;
        }
        #${CLEAN_MENU_PANEL_ID} .x-pin-clean-scroll,
        #${CLEAN_MENU_PANEL_ID} [data-x-pin-clean-scroll="1"] {
            flex: 1 1 auto !important;
            min-height: 0 !important;
            overflow-x: hidden !important;
            overflow-y: auto !important;
            overscroll-behavior: contain !important;
            -webkit-overflow-scrolling: touch;
            scrollbar-gutter: stable;
        }
    `);

    createSettingsPanel();
    watchCleanMenuSettingsPanel();
    console.info('[x-sidebar-pin] v' + SCRIPT_VERSION);

    GM_registerMenuCommand(menuLanguage.settings, openSettingsPanel);

    function findBrandXLink(left) {
        if (!left) return null;
        const byLabel = left.querySelector('a[aria-label="X"]');
        if (byLabel && byLabel.id !== BOOKMARKS_LINK_ID) return byLabel;

        const byIcon = left.querySelector('a:has([data-icon="icon-logo-x"])');
        if (byIcon && byIcon.id !== BOOKMARKS_LINK_ID) return byIcon;

        // 新版品牌链常为 "/"；旧版常为 /home 但没有 AppTabBar_Home_Link
        return (
            [...left.querySelectorAll('a[href="/"], a[href="/home"], a[href^="https://x.com/home"], a[href^="https://twitter.com/home"]')].find(
                (a) => {
                    if (a.id === BOOKMARKS_LINK_ID) return false;
                    if (a.getAttribute('data-testid') === 'AppTabBar_Home_Link') return false;
                    return !/AppTabBar_/.test(a.getAttribute('data-testid') || '');
                }
            ) || null
        );
    }

    function setBookmarkIcon(link, filled) {
        const icon = filled ? 'icon-bookmark-fill' : 'icon-bookmark';
        const d = filled ? BOOKMARK_ICON_FILLED : BOOKMARK_ICON_OUTLINE;
        // 新版导航项常有 outline/fill 两套 svg，并且按 data-icon 绘制
        link.querySelectorAll('svg').forEach((svg) => {
            svg.setAttribute('data-icon', icon);
            const path = svg.querySelector('path');
            if (path && path.getAttribute('d') !== d) path.setAttribute('d', d);
        });
    }

    function isBookmarksPath(pathname) {
        const path = pathname || '';
        return path.startsWith(BOOKMARKS_HREF) || path.startsWith('/i/bookmarks');
    }

    function updateBookmarksActiveState(link) {
        const isActive = isBookmarksPath(location.pathname);
        setBookmarkIcon(link, isActive);
        if (isActive) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }

    function bindBookmarksNavigation(link) {
        if (link.getAttribute('data-x-pin-bookmarks-nav') === '1') return;
        link.setAttribute('data-x-pin-bookmarks-nav', '1');

        const go = (newTab) => {
            if (newTab) {
                window.open(BOOKMARKS_HREF, '_blank', 'noopener,noreferrer');
                return;
            }
            if (!isBookmarksPath(location.pathname)) navigateInApp(BOOKMARKS_HREF);
        };

        link.addEventListener(
            'click',
            (e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.stopPropagation();
                go(!!(e.metaKey || e.ctrlKey || e.shiftKey));
            },
            true
        );
        link.addEventListener(
            'auxclick',
            (e) => {
                if (e.button !== 1) return;
                e.preventDefault();
                e.stopPropagation();
                go(true);
            },
            true
        );
    }

    function navigateInApp(path) {
        if (isBookmarksPath(location.pathname) && (path === BOOKMARKS_HREF || path === '/i/bookmarks')) {
            return;
        }

        // 优先点原生入口（含被我们 display:none 的 History），SPA 路由最稳
        const native = document.querySelector(
            'a[href*="/i/history"]:not(#' + BOOKMARKS_LINK_ID + '):not([data-x-pin-bookmarks="1"]), a[href*="/i/bookmarks"]:not(#' + BOOKMARKS_LINK_ID + '):not([data-x-pin-bookmarks="1"])'
        );
        if (native) {
            native.click();
            return;
        }

        try {
            const url = new URL(path, location.origin);
            window.history.pushState({}, '', url.pathname + url.search + url.hash);
            window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
        } catch (_) {
            /* ignore */
        }

        const a = document.createElement('a');
        a.href = path;
        a.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none;';
        (findLeftNav() || document.body).appendChild(a);
        a.click();
        a.remove();
    }

    function applyBookmarksBrandContent(link, styleHref) {
        const label = resolveLanguagePack().bookmarks;
        link.id = BOOKMARKS_LINK_ID;
        // href 故意不用 /i/history，避免 X 按路径套侧栏布局样式
        link.setAttribute('href', styleHref || '/home');
        link.setAttribute('aria-label', label);
        link.setAttribute('role', 'link');
        link.setAttribute('data-x-pin-bookmarks', '1');
        link.removeAttribute('data-testid');
        link.removeAttribute('aria-current');
        link.querySelectorAll('span').forEach((span) => {
            if (span.childElementCount !== 0) return;
            const text = (span.textContent || '').trim();
            if (!text) return;
            if (NAV_LABEL_REPLACE_RE.test(text)) span.textContent = label;
        });
        bindBookmarksNavigation(link);
        updateBookmarksActiveState(link);
    }

    function findSidebarNav(left) {
        const root = left || document;
        const direct = [...root.querySelectorAll('nav')].find((nav) =>
            nav.querySelector(
                ':scope > a[href="/home"], :scope > a[href="/explore"], :scope > a[href="/notifications"], :scope > a[href="/i/chat"]'
            )
        );
        if (direct) return direct;

        const link = document.querySelector(
            'nav > a[href="/home"], nav > a[href="/explore"], nav > a[href="/notifications"]'
        );
        return link ? link.parentElement : null;
    }

    function findNavItemTemplate(nav, brand) {
        if (nav) {
            return (
                nav.querySelector(':scope > a[href="/explore"]') ||
                nav.querySelector(':scope > a[href="/home"]') ||
                nav.querySelector(':scope > a[href="/notifications"]') ||
                [...nav.children].find((el) => el.tagName === 'A' && el.id !== BOOKMARKS_LINK_ID) ||
                null
            );
        }
        return brand;
    }

    function placePinnedBookmarksLink(link, nav, brand) {
        if (nav) {
            const firstReal = [...nav.children].find(
                (el) => el.tagName === 'A' && el.id !== BOOKMARKS_LINK_ID
            );
            if (firstReal) {
                if (link.nextElementSibling !== firstReal || link.parentElement !== nav) {
                    nav.insertBefore(link, firstReal);
                }
            } else if (link.parentElement !== nav) {
                nav.appendChild(link);
            }
            return;
        }
        if (brand && link.parentElement !== brand.parentElement) {
            brand.after(link);
        } else if (brand && brand.nextElementSibling !== link) {
            brand.after(link);
        }
    }

    function isPinnedBookmarksEl(el) {
        return !!(
            el &&
            (el.id === BOOKMARKS_LINK_ID ||
                el.getAttribute('data-x-pin-bookmarks') === '1' ||
                el.closest('#' + BOOKMARKS_LINK_ID) ||
                el.closest('[data-x-pin-bookmarks="1"]'))
        );
    }

    function isBookmarkIconPath(d) {
        return (
            !!d &&
            (d === BOOKMARK_ICON_OUTLINE ||
                d === BOOKMARK_ICON_FILLED ||
                d.startsWith(BOOKMARK_PATH_PREFIX))
        );
    }

    function isInsideOverlayMenu(el) {
        return !!(
            el &&
            el.closest('[role="menu"], [role="listbox"], [role="dialog"], [data-testid="Dropdown"], [data-testid="HoverCard"]')
        );
    }

    function collectNativeBookmarkEls(header) {
        const found = new Set();
        const add = (el) => {
            if (!el || isPinnedBookmarksEl(el) || isInsideOverlayMenu(el)) return;
            const row =
                el.closest('a, button, [role="link"], [role="button"], [role="tab"]') || el;
            if (isPinnedBookmarksEl(row)) return;
            found.add(row);
        };

        // 只扫主导航，避免把 More 菜单里藏着的 History 误判成「已显示」
        const scope = header.querySelector('nav') || header;
        scope.querySelectorAll(
            'a[href="/i/history"], a[href^="/i/history?"], a[href="/i/bookmarks"], a[href^="/i/bookmarks?"], a[href^="/i/bookmarks/"], [data-testid="AppTabBar_Bookmarks_Link"], [data-testid="AppTabBar_History_Link"], a:has([data-icon="icon-bookmark"]), a:has([data-icon="icon-bookmark-fill"]), a:has([data-icon="icon-history"])'
        ).forEach(add);

        scope.querySelectorAll('a[aria-label], button[aria-label], [role="link"][aria-label]').forEach((el) => {
            if (BOOKMARK_ARIA_RE.test((el.getAttribute('aria-label') || '').trim())) add(el);
        });

        scope.querySelectorAll('svg path').forEach((path) => {
            if (!isBookmarkIconPath(path.getAttribute('d'))) return;
            add(path);
        });

        return found;
    }

    function hideNativeSidebarBookmarks(left) {
        collectNativeBookmarkEls(left).forEach((el) => {
            el.style.setProperty('display', 'none', 'important');
            el.setAttribute('data-x-pin-hide-native-bookmarks', '1');
        });
    }

    function removeInjectedBookmarks(root) {
        const scope = root || document;
        scope.querySelectorAll('#' + BOOKMARKS_LINK_ID + ', [data-x-pin-bookmarks="1"], [data-x-clean-bookmarks-row="1"]').forEach(
            (el) => el.remove()
        );
    }

    let bookmarksInserting = false;

    function ensurePinnedBookmarks() {
        if (bookmarksInserting) return;

        if (!settings.pinBookmarksBelowX) {
            removeInjectedBookmarks();
            document.querySelectorAll('[data-x-pin-hide-native-bookmarks="1"]').forEach((el) => {
                el.style.removeProperty('display');
                el.removeAttribute('data-x-pin-hide-native-bookmarks');
            });
            return;
        }

        let left = markLeftNav(findLeftNav());
        let brand = findBrandXLink(left);

        if (!brand || !brand.parentElement) {
            const fallbackBrand =
                document.querySelector('a[aria-label="X"]:not(#' + BOOKMARKS_LINK_ID + ')') ||
                document.querySelector(
                    'a:has([data-icon="icon-logo-x"]):not(#' + BOOKMARKS_LINK_ID + ')'
                );
            if (fallbackBrand && fallbackBrand.parentElement) {
                brand = fallbackBrand;
                left = markLeftNav(
                    brand.closest('.sticky') ||
                        brand.closest('header[role="banner"]') ||
                        brand.parentElement
                );
            }
        }

        const nav = findSidebarNav(left);
        const template = findNavItemTemplate(nav, brand);
        if (!template || !template.parentElement) return;

        // 插进 nav 作为第一项（X 标在 nav 外；brand.after 会被 React 清掉）
        hideNativeSidebarBookmarks(left);

        const styleHref = (brand && brand.getAttribute('href')) || '/home';
        const existing = document.getElementById(BOOKMARKS_LINK_ID);

        if (existing && existing.isConnected) {
            applyBookmarksBrandContent(existing, styleHref);
            placePinnedBookmarksLink(existing, nav, brand);
            return;
        }

        bookmarksInserting = true;
        try {
            removeInjectedBookmarks(left);
            const link = template.cloneNode(true);
            applyBookmarksBrandContent(link, styleHref);
            placePinnedBookmarksLink(link, nav, brand);
        } finally {
            bookmarksInserting = false;
        }
    }

    function hideSidebarFollow() {
        if (!settings.hideFollow) return;
        const left = markLeftNav(findLeftNav());
        if (!left) return;

        const isFollowLabel = (text) => /^(Follow|关注|關注|フォロー)$/i.test(String(text || '').trim());

        left.querySelectorAll('a, button, div[role="link"], div[role="button"]').forEach((el) => {
            if (el.id === BOOKMARKS_LINK_ID || el.closest('#' + BOOKMARKS_LINK_ID)) return;
            const testid = el.getAttribute('data-testid') || '';
            if (testid === 'AppTabBar_Profile_Link' || testid === 'AppTabBar_Home_Link') return;

            const labels = [];
            const aria = (el.getAttribute('aria-label') || '').trim();
            if (aria) labels.push(aria);
            el.querySelectorAll('span').forEach((span) => {
                if (span.childElementCount === 0) {
                    const t = (span.textContent || '').trim();
                    if (t) labels.push(t);
                }
            });
            if (!labels.some(isFollowLabel)) return;

            const row = el.closest('a') || el;
            row.style.setProperty('display', 'none', 'important');
            row.setAttribute('data-x-pin-hide-follow', '1');
        });
    }

    const POST_OR_ARTICLE_LABEL_RE =
        /^(Post|Posts|Tweet|Tweets|发帖|發帖|發佈|发布|投稿|Articles?|文章|寫文章|写文章|記事)$/i;
    const POST_OR_ARTICLE_ICON_RE = /icon-(compose|post|tweet|article|articles|text-article|newspaper)/i;

    function hideSidebarPostAndArticles() {
        if (!settings.hidePostButton) return;
        const left = markLeftNav(findLeftNav());
        if (!left) return;

        const hideRow = (el) => {
            if (!el || isPinnedBookmarksEl(el) || isInsideOverlayMenu(el)) return;
            const row =
                el.closest('a, button, [role="link"], [role="button"], [role="tab"]') ||
                el.closest('nav > *, [role="navigation"] > *') ||
                el;
            if (!row || isPinnedBookmarksEl(row)) return;
            row.style.setProperty('display', 'none', 'important');
            row.setAttribute('data-x-pin-hide-post', '1');
        };

        left.querySelectorAll(
            'a[href], button, [role="link"], [role="button"], [role="tab"], [data-icon], [data-testid="SideNav_NewTweet_Button"]'
        ).forEach((el) => {
            if (el.id === BOOKMARKS_LINK_ID || el.closest('#' + BOOKMARKS_LINK_ID)) return;

            const href = el.getAttribute('href') || '';
            if (/\/compose\/(post|tweet|article|articles)\b/i.test(href)) {
                hideRow(el);
                return;
            }

            const testid = el.getAttribute('data-testid') || '';
            if (testid === 'SideNav_NewTweet_Button') {
                hideRow(el);
                return;
            }

            const icon =
                el.getAttribute('data-icon') ||
                (el.querySelector && el.querySelector('[data-icon]')?.getAttribute('data-icon')) ||
                '';
            if (POST_OR_ARTICLE_ICON_RE.test(icon)) {
                hideRow(el);
                return;
            }

            const labels = [];
            const aria = (el.getAttribute('aria-label') || '').trim();
            if (aria) labels.push(aria.split(/\s*\d/)[0].trim());
            el.querySelectorAll('span').forEach((span) => {
                if (span.childElementCount !== 0) return;
                const t = (span.textContent || '').trim();
                if (t) labels.push(t);
            });
            if (labels.some((t) => POST_OR_ARTICLE_LABEL_RE.test(t))) hideRow(el);
        });
    }

    function hideSidebarCallRow(el) {
        if (!el || isInsideOverlayMenu(el)) return;
        const row =
            el.closest('a, button, [role="link"], [role="button"], [role="tab"]') ||
            el.closest('nav > *, [role="navigation"] > *') ||
            el;
        if (!row || isPinnedBookmarksEl(row)) return;
        row.style.setProperty('display', 'none', 'important');
        row.setAttribute('data-x-pin-hide-call', '1');
    }

    function hideSidebarCall() {
        if (!settings.hideCall) return;
        const left = markLeftNav(findLeftNav());
        if (!left) return;

        left.querySelectorAll(
            'a[href*="/i/calls"], a[href*="call.x.com"], a[aria-label], button[aria-label], [role="link"][aria-label], [role="button"][aria-label], [role="tab"][aria-label]'
        ).forEach((el) => {
            const href = el.getAttribute('href') || '';
            const aria = (el.getAttribute('aria-label') || '').trim();
            if (
                /\/i\/calls/i.test(href) ||
                /call\.x\.com/i.test(href) ||
                CALL_ARIA_RE.test(aria)
            ) {
                hideSidebarCallRow(el);
            }
        });

        left.querySelectorAll('svg path').forEach((path) => {
            const d = path.getAttribute('d') || '';
            if (!d.startsWith(CALL_ICON_PATH_PREFIX)) return;
            hideSidebarCallRow(path);
        });
    }

    function getViewportMetrics() {
        return getViewportMetricsSafe();
    }

    function getLeftNavRight() {
        const left = markLeftNav(findLeftNav());
        if (!left) return 88;
        const nav = left.querySelector('nav') || left;
        // margin-left 移位会计入 getBoundingClientRect，布局计算时去掉整体偏移
        const shift = preferredLayoutOffset() || 0;
        const right = Math.round(nav.getBoundingClientRect().right) - shift;
        if (right >= 40 && right <= 420) return right;
        const width = Math.round(left.getBoundingClientRect().width);
        return width >= 40 && width <= 420 ? width : 88;
    }

    function clearPrimaryLayoutInline() {
        const root = document.documentElement;
        root.classList.remove('x-pin-layout');
        root.style.removeProperty('--x-pin-col-w');
        root.style.removeProperty('--x-pin-col-ml');
        document.querySelectorAll('[data-x-pin-layout="1"]').forEach((el) => {
            ['width', 'max-width', 'min-width', 'flex', 'flex-basis', 'margin-left', 'margin-right'].forEach((p) => {
                el.style.removeProperty(p);
            });
            el.removeAttribute('data-x-pin-layout');
        });
    }

    function isChatPage() {
        const path = location.pathname;
        return (
            path === '/i/chat' ||
            path.startsWith('/i/chat/') ||
            path === '/messages' ||
            path.startsWith('/messages/')
        );
    }

    function applyLayoutShift() {
        const root = document.documentElement;
        syncActiveOrientationPrefs();
        const shift = clampLayoutOffset(settings.layoutOffset);
        settings.layoutOffset = shift;
        if (!shift || isChatPage()) {
            root.classList.remove('x-pin-shift');
            root.style.removeProperty('--x-pin-shift');
            return;
        }
        root.style.setProperty('--x-pin-shift', shift + 'px');
        root.classList.add('x-pin-shift');
    }

    let lastLayout = { w: NaN, ml: NaN };
    let lastPrimaryEl = null;

    function scheduleSettledLayout() {
        requestAnimationFrame(() => applyResponsivePrimaryLayout(true));
        clearTimeout(scheduleSettledLayout._t);
        scheduleSettledLayout._t = setTimeout(() => {
            requestAnimationFrame(() => applyResponsivePrimaryLayout(true));
        }, 280);
    }

    function applyLayoutIfPrimaryChanged() {
        const primary = findPrimaryColumn();
        if (!primary || primary === lastPrimaryEl) return;
        lastPrimaryEl = primary;
        applyResponsivePrimaryLayout(true);
    }

    function applyResponsivePrimaryLayout(force) {
        markLeftNav(findLeftNav());

        if (!settings.hideRightColumn || isChatPage()) {
            lastLayout = { w: NaN, ml: NaN };
            lastPrimaryEl = null;
            clearPrimaryLayoutInline();
            document.documentElement.classList.toggle('x-pin-chat-page', isChatPage());
            return;
        }

        document.documentElement.classList.remove('x-pin-chat-page');

        const primary = findPrimaryColumn();
        if (!primary) return;
        if (primary.getBoundingClientRect().width < 40) {
            if ((applyResponsivePrimaryLayout._retry || 0) < 8) {
                applyResponsivePrimaryLayout._retry = (applyResponsivePrimaryLayout._retry || 0) + 1;
                requestAnimationFrame(() => applyResponsivePrimaryLayout(true));
            }
            return;
        }
        applyResponsivePrimaryLayout._retry = 0;
        lastPrimaryEl = primary;

        // 侧栏不动；主栏视口居中，左边界不压过侧栏（含 iPad 缩放）
        syncActiveOrientationPrefs();
        const { width: viewport, left: visLeft } = getViewportMetrics();
        const sideGap = 12;
        const minLeft = Math.max(getLeftNavRight() + sideGap, visLeft + sideGap);
        const visibleRight = visLeft + viewport;
        const maxWidth = Math.max(280, visibleRight - minLeft - sideGap);
        let target = Math.min(settings.cssWidth || 680, maxWidth);
        let left = Math.round(visLeft + (viewport - target) / 2);
        if (left < minLeft) left = minLeft;
        if (left + target > visibleRight - sideGap) {
            target = Math.max(280, visibleRight - sideGap - left);
        }

        // 新 x-web 外层 grid 已把主栏摆在左栏右侧；主要靠 --x-main-column-width 控宽，
        // 额外 margin 只用于整体偏移 / 微调，避免和 justify-center 叠成双重位移。
        let marginLeft = 0;
        if (!isNewColumnLayout()) {
            const currentLeft = primary.getBoundingClientRect().left;
            const currentMl = parseFloat(getComputedStyle(primary).marginLeft) || 0;
            marginLeft = Math.round(left - (currentLeft - currentMl));
        }

        if (!force && Math.abs(target - lastLayout.w) < 1 && Math.abs(marginLeft - lastLayout.ml) < 1) {
            stretchPrimaryInnerRail(primary, target);
            return;
        }

        lastLayout = { w: target, ml: marginLeft };
        const root = document.documentElement;
        root.style.setProperty('--x-pin-col-w', target + 'px');
        root.style.setProperty('--x-pin-col-ml', marginLeft + 'px');
        root.classList.add('x-pin-layout');
        if (primary.hasAttribute('data-x-pin-layout')) {
            ['width', 'max-width', 'min-width', 'flex', 'flex-basis', 'margin-left', 'margin-right'].forEach((p) => {
                primary.style.removeProperty(p);
            });
            primary.removeAttribute('data-x-pin-layout');
        }
        stretchPrimaryInnerRail(primary, target);
    }

    function stretchPrimaryInnerRail(primary, colW) {
        const nodes = primary.querySelectorAll(
            ':scope > div, :scope > div > div, :scope > div > div > div, section, [data-testid="cellInnerDiv"], article'
        );
        nodes.forEach((el) => {
            const mw = parseFloat(getComputedStyle(el).maxWidth);
            if (!Number.isFinite(mw) || mw < 480 || mw > 720) return;
            if (mw >= colW - 2) return;
            el.style.setProperty('max-width', '100%', 'important');
            el.style.setProperty('width', '100%', 'important');
            el.setAttribute('data-x-pin-stretch', '1');
        });
    }

    const cssParts = [];
    if (settings.hideHome) {
        cssParts.push(`
            ${LEFT_NAV_SCOPE} a[data-testid="AppTabBar_Home_Link"]${NOT_BRAND_OR_PIN},
            ${LEFT_NAV_SCOPE} a[href="/home"]${NOT_BRAND_OR_PIN},
            ${LEFT_NAV_SCOPE} a[aria-label="Home"]${NOT_BRAND_OR_PIN},
            ${LEFT_NAV_SCOPE} a[aria-label="主页"]${NOT_BRAND_OR_PIN},
            ${LEFT_NAV_SCOPE} a[aria-label="首頁"]${NOT_BRAND_OR_PIN},
            ${LEFT_NAV_SCOPE} a[aria-label="ホーム"]${NOT_BRAND_OR_PIN},
            ${LEFT_NAV_SCOPE} a:has([data-icon="icon-home"])${NOT_BRAND_OR_PIN} {
                display: none !important;
            }
        `);
    }
    if (settings.hidePostButton) {
        cssParts.push(`
            a[data-testid="SideNav_NewTweet_Button"],
            #sidebar-compose-post,
            ${LEFT_NAV_SCOPE} a[href="/compose/post"],
            ${LEFT_NAV_SCOPE} a[href*="/compose/tweet"],
            ${LEFT_NAV_SCOPE} a:has([data-icon="icon-compose"]),
            ${LEFT_NAV_SCOPE} button:has([data-icon="icon-compose"]),
            /* Articles long-form entry (often still visible after hiding Post) */
            ${LEFT_NAV_SCOPE} a[href="/compose/articles"],
            ${LEFT_NAV_SCOPE} a[href^="/compose/articles?"],
            ${LEFT_NAV_SCOPE} a[href="/compose/article"],
            ${LEFT_NAV_SCOPE} a[href^="/compose/article?"],
            nav a[href="/compose/articles"],
            nav a[href^="/compose/articles?"],
            nav a[href="/compose/article"],
            nav a[href^="/compose/article?"],
            header[role="banner"] a[href*="/compose/article"],
            a[href="/compose/articles"],
            a[href^="/compose/articles?"],
            ${LEFT_NAV_SCOPE} a[aria-label="Articles"],
            ${LEFT_NAV_SCOPE} a[aria-label="文章"],
            ${LEFT_NAV_SCOPE} a[aria-label="寫文章"],
            ${LEFT_NAV_SCOPE} a[aria-label="記事"],
            nav a[aria-label="Articles"],
            nav a[aria-label="文章"],
            nav a[aria-label="寫文章"],
            nav a[aria-label="記事"],
            ${LEFT_NAV_SCOPE} a:has([data-icon="icon-article"]),
            ${LEFT_NAV_SCOPE} a:has([data-icon="icon-articles"]),
            ${LEFT_NAV_SCOPE} a:has([data-icon="icon-text-article"]),
            nav a:has([data-icon="icon-article"]),
            nav a:has([data-icon="icon-articles"]),
            nav a:has([data-icon="icon-text-article"]),
            ${LEFT_NAV_SCOPE} [data-x-pin-hide-post="1"],
            nav [data-x-pin-hide-post="1"] {
                display: none !important;
            }
        `);
    }
    if (settings.hideFollow) {
        cssParts.push(`
            ${LEFT_NAV_SCOPE} a[aria-label="Follow"],
            ${LEFT_NAV_SCOPE} a[aria-label="关注"],
            ${LEFT_NAV_SCOPE} a[aria-label="關注"],
            ${LEFT_NAV_SCOPE} a[aria-label="フォロー"],
            ${LEFT_NAV_SCOPE} [data-x-pin-hide-follow="1"] {
                display: none !important;
            }
        `);
    }
    if (settings.hideCall) {
        cssParts.push(`
            ${LEFT_NAV_SCOPE} a[href*="/i/calls"],
            ${LEFT_NAV_SCOPE} a[href*="call.x.com"],
            ${LEFT_NAV_SCOPE} a[aria-label="Call"],
            ${LEFT_NAV_SCOPE} a[aria-label="Calls"],
            ${LEFT_NAV_SCOPE} a[aria-label^="Call "],
            ${LEFT_NAV_SCOPE} a[aria-label^="Calls "],
            ${LEFT_NAV_SCOPE} a[aria-label="通话"],
            ${LEFT_NAV_SCOPE} a[aria-label="通話"],
            ${LEFT_NAV_SCOPE} a[aria-label="コール"],
            ${LEFT_NAV_SCOPE} a[aria-label^="通话"],
            ${LEFT_NAV_SCOPE} a[aria-label^="通話"],
            ${LEFT_NAV_SCOPE} a[aria-label^="コール"],
            ${LEFT_NAV_SCOPE} [data-x-pin-hide-call="1"] {
                display: none !important;
            }
        `);
    }
    if (settings.hideRightColumn) {
        cssParts.push(`
            ${LEFT_NAV_SCOPE} { z-index: 3 !important; }

            /* 新 x-web：main 与 aside 同级栅格 */
            html:not(.x-pin-chat-page) div:has(> main):has(> aside) > aside {
                display: none !important;
                width: 0 !important;
                min-width: 0 !important;
                max-width: 0 !important;
                flex: 0 0 0 !important;
                padding: 0 !important;
                margin: 0 !important;
                border: none !important;
                overflow: hidden !important;
            }
            html:not(.x-pin-chat-page) div:has(> main):has(> aside) {
                grid-template-columns: minmax(0, 1fr) !important;
            }

            /* 旧布局：testid 右栏 */
            html:not(.x-pin-chat-page) div[data-testid="sidebarColumn"] {
                display: none !important;
                width: 0 !important;
                min-width: 0 !important;
                max-width: 0 !important;
                flex: 0 0 0 !important;
                padding: 0 !important;
                margin: 0 !important;
                border: none !important;
                overflow: hidden !important;
            }

            html:not(.x-pin-chat-page) main[role="main"] > div,
            html:not(.x-pin-chat-page) main > div {
                justify-content: flex-start !important;
            }

            html:not(.x-pin-chat-page) div[data-testid="primaryColumn"],
            html:not(.x-pin-chat-page) main {
                min-width: 0 !important;
            }

            html.x-pin-layout:not(.x-pin-chat-page) div:has(> main):has(> aside) {
                --x-main-column-width: var(--x-pin-col-w, 680px) !important;
            }

            html.x-pin-layout:not(.x-pin-chat-page) div[data-testid="primaryColumn"],
            html.x-pin-layout:not(.x-pin-chat-page) main {
                --x-timeline-max-width: var(--x-pin-col-w, 680px) !important;
                width: var(--x-pin-col-w, 680px) !important;
                max-width: var(--x-pin-col-w, 680px) !important;
                min-width: 0 !important;
                flex: 0 0 var(--x-pin-col-w, 680px) !important;
                flex-basis: var(--x-pin-col-w, 680px) !important;
                margin-left: calc(var(--x-pin-col-ml, 0px) + var(--x-pin-shift, 0px)) !important;
                margin-right: 0 !important;
            }

            html.x-pin-layout:not(.x-pin-chat-page) div[data-testid="primaryColumn"] > div,
            html.x-pin-layout:not(.x-pin-chat-page) div[data-testid="primaryColumn"] > div > div,
            html.x-pin-layout:not(.x-pin-chat-page) div[data-testid="primaryColumn"] section,
            html.x-pin-layout:not(.x-pin-chat-page) div[data-testid="primaryColumn"] [data-testid="cellInnerDiv"],
            html.x-pin-layout:not(.x-pin-chat-page) div[data-testid="primaryColumn"] article,
            html.x-pin-layout:not(.x-pin-chat-page) div[data-testid="primaryColumn"] .r-1ye8kvj,
            html.x-pin-layout:not(.x-pin-chat-page) div[data-testid="primaryColumn"] [data-x-pin-stretch="1"],
            html.x-pin-layout:not(.x-pin-chat-page) main > div,
            html.x-pin-layout:not(.x-pin-chat-page) main article,
            html.x-pin-layout:not(.x-pin-chat-page) main [data-x-pin-stretch="1"] {
                max-width: 100% !important;
                width: 100% !important;
                min-width: 0 !important;
                box-sizing: border-box !important;
                align-self: stretch !important;
            }
        `);
    }
    if (cssParts.length) GM_addStyle(cssParts.join('\n'));

    function tick() {
        markLeftNav(findLeftNav());
        ensurePinnedBookmarks();
        hideSidebarFollow();
        hideSidebarCall();
        hideSidebarPostAndArticles();
        applyLayoutShift();
        applyResponsivePrimaryLayout();
        fitSettingsPanelToViewport();
    }

    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;
    history.pushState = function () {
        const result = originalPushState.apply(this, arguments);
        scheduleSettledLayout();
        setTimeout(tick, 50);
        return result;
    };
    history.replaceState = function () {
        const result = originalReplaceState.apply(this, arguments);
        scheduleSettledLayout();
        setTimeout(tick, 50);
        return result;
    };
    window.addEventListener('popstate', () => {
        scheduleSettledLayout();
        setTimeout(tick, 50);
    });

    let resizeTimer = null;
    const onResize = () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(tick, 100);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => {
        setTimeout(() => {
            syncActiveOrientationPrefs();
            syncOrientationControls();
            tick();
        }, 300);
    });
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', onResize);
        window.visualViewport.addEventListener('scroll', () => {
            clearTimeout(onResize._layoutOnly);
            onResize._layoutOnly = setTimeout(() => {
                applyLayoutShift();
                applyResponsivePrimaryLayout();
                fitSettingsPanelToViewport();
            }, 100);
        });
    }

    const navObserver = new MutationObserver(() => {
        if (bookmarksInserting) return;
        applyLayoutIfPrimaryChanged();
        clearTimeout(navObserver._timer);
        navObserver._timer = setTimeout(() => {
            if (!bookmarksInserting) tick();
        }, 150);
    });
    const startObserver = () => navObserver.observe(document.body, { childList: true, subtree: true });
    if (document.body) startObserver();
    else document.addEventListener('DOMContentLoaded', startObserver, { once: true });

    tick();
})();
