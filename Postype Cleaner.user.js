// ==UserScript==
// @name         Postype 净化器
// @name:zh-CN   Postype 净化器
// @name:zh-TW   Postype 淨化器
// @name:ko      Postype 정화기
// @version      0.2
// @description  Hide Postype heated posts, collections, leftover separators, and permanent sidebar rail
// @description:zh-CN 屏蔽加热帖/精选合集/多余分割线；隐藏常驻侧栏
// @description:zh-TW 屏蔽加熱貼/精選合集/多餘分割線；隱藏常駐側欄
// @description:ko    히트·컬렉션·구분선 숨김; 상시 사이드바 레일 숨김
// @license      MIT
// @author       hanzhsun
// @match        https://www.postype.com/*
// @match        https://postype.com/*
// @icon         https://www.postype.com/favicon.ico
// @grant        GM_registerMenuCommand
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addStyle
// @namespace    https://github.com/siderbar-cleaner/postype-cleaner
// ==/UserScript==

(function () {
    'use strict';

    const SCRIPT_VERSION = '0.2';
    const MARK_ATTR = 'data-pt-cleaner-hidden';
    const STYLE_ID = 'pt-cleaner-style';
    const BODY_RAIL_CLASS = 'pt-cleaner-rail-hidden';
    const SEPARATOR_SEL =
        '[role="separator"], [data-sentry-component="Separator"], .pt-Separator-root';
    // Use ONLY #id in compound CSS — commas inside selectors split rules.
    // Postype sm breakpoint is 744px (below that layout is already single-column).
    const SIDEBAR_NAV_ID = 'sidebar-navigation';
    const SIDEBAR_TOGGLE_SEL = 'button[aria-controls="sidebar-navigation"]';

    const defaultSettings = {
        hideHeated: true,
        hideCollections: true,
        hideSidebarRail: true,
    };

    const settings = {
        hideHeated: GM_getValue('hideHeated', defaultSettings.hideHeated),
        hideCollections: GM_getValue('hideCollections', defaultSettings.hideCollections),
        hideSidebarRail: GM_getValue('hideSidebarRail', defaultSettings.hideSidebarRail),
    };

    // Chip / heading labels across zh / ko / en UIs
    const HEATED_LABEL_RE = /^(加热|加熱|히트|부스팅|Boost|Promoted)$/i;
    const COLLECTION_TITLE_RE = /精选主题合集|精選主題合集|추천\s*테마\s*컬렉션|추천\s*컬렉션|Featured\s*(Theme\s*)?Collection/i;

    function injectStyle() {
        let style = document.getElementById(STYLE_ID);
        if (!style) {
            style = document.createElement('style');
            style.id = STYLE_ID;
            document.documentElement.appendChild(style);
        }

        const rules = [];
        if (settings.hideHeated) {
            // Promotion landing links inside feed cards
            rules.push(
                `article[data-sentry-component="FeedPostItem"]:has(a[href*="/promotion/"]),` +
                `article[data-sentry-component="FeedPostItem"][${MARK_ATTR}="heated"]` +
                `{display:none!important;}`
            );
        }
        if (settings.hideCollections) {
            rules.push(
                `[${MARK_ATTR}="collection"]{display:none!important;}`
            );
        }
        // Leftover dividers next to blocked blocks + consecutive dividers
        rules.push(
            `[${MARK_ATTR}="separator"]{display:none!important;}`,
            // CSS-adjacent fallbacks for promotion cards hidden without JS mark yet
            `article[data-sentry-component="FeedPostItem"]:has(a[href*="/promotion/"]) + ${SEPARATOR_SEL},` +
            `${SEPARATOR_SEL}:has(+ article[data-sentry-component="FeedPostItem"]:has(a[href*="/promotion/"])),` +
            `[${MARK_ATTR}="heated"] + ${SEPARATOR_SEL},` +
            `${SEPARATOR_SEL}:has(+ [${MARK_ATTR}="heated"]),` +
            `[${MARK_ATTR}="collection"] + ${SEPARATOR_SEL},` +
            `${SEPARATOR_SEL}:has(+ [${MARK_ATTR}="collection"])` +
            `{display:none!important;}`
        );
        if (settings.hideSidebarRail) {
            // CSS backup; JS also sets display on the element (WebView-safer).
            // Single-column grid is required: hiding the nav without it leaves
            // "72px 1fr" and parks #main in the 72px track.
            rules.push(
                `body.${BODY_RAIL_CLASS} #${SIDEBAR_NAV_ID},` +
                `body.${BODY_RAIL_CLASS} #${SIDEBAR_NAV_ID} *{` +
                `visibility:hidden!important;pointer-events:none!important;}` ,
                `body.${BODY_RAIL_CLASS} #${SIDEBAR_NAV_ID}{` +
                `display:none!important;width:0!important;min-width:0!important;max-width:0!important;` +
                `border:none!important;overflow:hidden!important;padding:0!important;margin:0!important;` +
                `opacity:0!important;}` ,
                `body.${BODY_RAIL_CLASS} #main{` +
                `width:100%!important;max-width:100%!important;min-width:0!important;}`
            );
        }
        style.textContent = rules.join('\n');
    }

    function getSidebarNav() {
        return document.getElementById(SIDEBAR_NAV_ID);
    }

    function getSidebarContainer() {
        return getSidebarNav()?.parentElement || null;
    }

    function hideSidebarNav(nav) {
        if (!nav) return;
        nav.style.setProperty('display', 'none', 'important');
        nav.style.setProperty('visibility', 'hidden', 'important');
        nav.style.setProperty('opacity', '0', 'important');
        nav.style.setProperty('width', '0', 'important');
        nav.style.setProperty('min-width', '0', 'important');
        nav.style.setProperty('max-width', '0', 'important');
        nav.style.setProperty('overflow', 'hidden', 'important');
        nav.style.setProperty('pointer-events', 'none', 'important');
        nav.setAttribute('aria-hidden', 'true');
    }

    function showSidebarNav(nav) {
        if (!nav) return;
        ['display', 'visibility', 'opacity', 'width', 'min-width', 'max-width', 'overflow', 'pointer-events']
            .forEach((p) => nav.style.removeProperty(p));
        nav.removeAttribute('aria-hidden');
    }

    function applyCollapsedGrid(container) {
        if (!container) return;
        // !important so React/Tailwind media utilities cannot win back "72px 1fr"
        container.style.setProperty('grid-template-columns', '1fr', 'important');
        container.style.setProperty('--SideNavigation-Width', '0px', 'important');
        container.style.setProperty('--SideNavigation-RailWidth', '0px', 'important');
    }

    function clearCollapsedGrid(container) {
        if (!container) return;
        container.style.removeProperty('grid-template-columns');
        container.style.removeProperty('--SideNavigation-Width');
        container.style.removeProperty('--SideNavigation-RailWidth');
    }

    // Start hidden; only show after hamburger opens (aria-expanded=true).
    let sidebarAllowed = false;
    let ignoreToggleClick = false;

    function syncSidebarLayout() {
        const nav = getSidebarNav();
        const container = getSidebarContainer();
        const toggle = document.querySelector(SIDEBAR_TOGGLE_SEL);
        const expanded = toggle?.getAttribute('aria-expanded') === 'true';

        if (!settings.hideSidebarRail) {
            sidebarAllowed = true;
            document.body.classList.remove(BODY_RAIL_CLASS);
            showSidebarNav(nav);
            clearCollapsedGrid(container);
            return;
        }

        // Show only when Postype menu is expanded AND we've allowed it (user opened).
        // Otherwise hard-hide: JS display:none + single-column grid together.
        if (expanded && sidebarAllowed) {
            document.body.classList.remove(BODY_RAIL_CLASS);
            showSidebarNav(nav);
            clearCollapsedGrid(container);
        } else {
            document.body.classList.add(BODY_RAIL_CLASS);
            hideSidebarNav(nav);
            applyCollapsedGrid(container);
        }
    }

    function isHeatedChip(el) {
        if (!el || el.nodeType !== 1) return false;
        if (!el.classList.contains('pt-Chip-label')) return false;
        return HEATED_LABEL_RE.test((el.textContent || '').trim());
    }

    function findFeedPost(el) {
        return el.closest?.('article[data-sentry-component="FeedPostItem"]') || null;
    }

    function markHeatedPosts(root = document) {
        if (!settings.hideHeated) return;

        root.querySelectorAll?.('.pt-Chip-label').forEach((label) => {
            if (!isHeatedChip(label)) return;
            const post = findFeedPost(label);
            if (post) post.setAttribute(MARK_ATTR, 'heated');
        });

        root.querySelectorAll?.('a[href*="/promotion/"]').forEach((link) => {
            const post = findFeedPost(link);
            if (post) post.setAttribute(MARK_ATTR, 'heated');
        });
    }

    function findCollectionSection(seed) {
        // Prefer a parent that wraps both the title row and the swiper carousel
        let node = seed;
        for (let i = 0; i < 8 && node && node !== document.body; i++) {
            const parent = node.parentElement;
            if (!parent) break;
            const hasSwiper = !!parent.querySelector(':scope > .pt-Box-root .swiper, :scope > .pt-Box-root.swiper, :scope .swiper');
            const hasTitle =
                COLLECTION_TITLE_RE.test(parent.textContent || '') ||
                !!parent.querySelector('a[href*="/collections/"][href*="SEARCH_COLLECTION"], a[href*="from=SEARCH_COLLECTION"]');
            if (hasSwiper && hasTitle && parent !== document.body) {
                return parent;
            }
            node = parent;
        }
        return seed.closest?.('.pt-Box-root') || seed;
    }

    function markCollections(root = document) {
        if (!settings.hideCollections) return;

        const seeds = new Set();

        root.querySelectorAll?.('h3').forEach((h3) => {
            if (COLLECTION_TITLE_RE.test((h3.textContent || '').trim())) {
                seeds.add(h3);
            }
        });

        root.querySelectorAll?.(
            'a[href*="/collections/"][href*="SEARCH_COLLECTION"], a[href*="from=SEARCH_COLLECTION"]'
        ).forEach((a) => seeds.add(a));

        seeds.forEach((seed) => {
            const section = findCollectionSection(seed);
            if (section && section !== document.body && section !== document.documentElement) {
                section.setAttribute(MARK_ATTR, 'collection');
            }
        });
    }

    function isSeparator(el) {
        return !!(
            el &&
            el.nodeType === 1 &&
            (el.getAttribute('role') === 'separator' ||
                el.getAttribute('data-sentry-component') === 'Separator' ||
                el.classList?.contains('pt-Separator-root'))
        );
    }

    function isOurHiddenBlock(el) {
        if (!el || el.nodeType !== 1) return false;
        const mark = el.getAttribute(MARK_ATTR);
        if (mark === 'heated' || mark === 'collection') return true;
        if (
            settings.hideHeated &&
            el.matches?.(
                'article[data-sentry-component="FeedPostItem"]:has(a[href*="/promotion/"])'
            )
        ) {
            return true;
        }
        // Wrapper whose only meaningful child is a hidden block
        const kids = [...el.children].filter((c) => !isSeparator(c));
        return kids.length > 0 && kids.every((c) => isOurHiddenBlock(c));
    }

    function prevElementSibling(el) {
        let n = el?.previousElementSibling;
        while (n) {
            if (n.getAttribute(MARK_ATTR) !== 'separator') return n;
            n = n.previousElementSibling;
        }
        return null;
    }

    function nextElementSibling(el) {
        let n = el?.nextElementSibling;
        while (n) {
            if (n.getAttribute(MARK_ATTR) !== 'separator') return n;
            n = n.nextElementSibling;
        }
        return null;
    }

    function markOrphanSeparators(root = document) {
        if (!settings.hideHeated && !settings.hideCollections) return;

        const scope = root.querySelectorAll ? root : document;
        scope.querySelectorAll?.(`[${MARK_ATTR}="separator"]`).forEach((el) => {
            el.removeAttribute(MARK_ATTR);
        });

        const separators = scope.querySelectorAll?.(SEPARATOR_SEL) || [];
        separators.forEach((sep) => {
            const prev = prevElementSibling(sep);
            const next = nextElementSibling(sep);
            if (isOurHiddenBlock(prev) || isOurHiddenBlock(next)) {
                sep.setAttribute(MARK_ATTR, 'separator');
                return;
            }
            // Collapse double dividers left after neighbors were removed
            if (isSeparator(sep.previousElementSibling)) {
                sep.setAttribute(MARK_ATTR, 'separator');
            }
        });
    }

    function clean(root = document) {
        markHeatedPosts(root);
        markCollections(root);
        markOrphanSeparators(root);
        syncSidebarLayout();
    }

    function scanSubtree(node) {
        if (!node || node.nodeType !== 1) return;
        clean(node);
        if (node.matches?.('article[data-sentry-component="FeedPostItem"], .pt-Chip-label, h3, a[href*="/promotion/"], a[href*="/collections/"]')) {
            clean(node.parentElement || document);
        }
    }

    let scheduled = false;
    function scheduleClean() {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => {
            scheduled = false;
            clean(document);
        });
    }

    function startObserver() {
        const observer = new MutationObserver((mutations) => {
            for (const m of mutations) {
                if (m.type === 'childList') {
                    m.addedNodes.forEach(scanSubtree);
                } else if (m.type === 'characterData' || m.type === 'attributes') {
                    scanSubtree(m.target.parentElement || m.target);
                }
            }
            scheduleClean();
        });
        observer.observe(document.documentElement, {
            childList: true,
            subtree: true,
            characterData: true,
        });
    }

    function openSettings() {
        const existing = document.getElementById('pt-cleaner-panel');
        if (existing) {
            existing.remove();
            return;
        }

        const panel = document.createElement('div');
        panel.id = 'pt-cleaner-panel';
        panel.innerHTML = `
            <div style="position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.35);" data-close></div>
            <div style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:2147483647;background:#fff;color:#111;padding:20px 22px;border-radius:12px;min-width:280px;box-shadow:0 12px 40px rgba(0,0,0,.25);font:14px/1.5 system-ui,sans-serif;">
                <div style="font-weight:700;font-size:16px;margin-bottom:12px;">Postype 净化器 v${SCRIPT_VERSION}</div>
                <label style="display:flex;gap:8px;align-items:center;margin:8px 0;cursor:pointer;">
                    <input type="checkbox" id="pt-hide-heated" ${settings.hideHeated ? 'checked' : ''}/>
                    屏蔽加热帖子
                </label>
                <label style="display:flex;gap:8px;align-items:center;margin:8px 0;cursor:pointer;">
                    <input type="checkbox" id="pt-hide-collections" ${settings.hideCollections ? 'checked' : ''}/>
                    屏蔽精选主题合集
                </label>
                <label style="display:flex;gap:8px;align-items:center;margin:8px 0;cursor:pointer;">
                    <input type="checkbox" id="pt-hide-sidebar" ${settings.hideSidebarRail ? 'checked' : ''}/>
                    隐藏常驻侧边栏
                </label>
                <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;">
                    <button type="button" data-close style="padding:6px 12px;border-radius:8px;border:1px solid #ddd;background:#f7f7f7;cursor:pointer;">取消</button>
                    <button type="button" id="pt-save" style="padding:6px 12px;border-radius:8px;border:0;background:#111;color:#fff;cursor:pointer;">保存并刷新</button>
                </div>
            </div>
        `;
        panel.querySelectorAll('[data-close]').forEach((el) => {
            el.addEventListener('click', () => panel.remove());
        });
        panel.querySelector('#pt-save').addEventListener('click', () => {
            GM_setValue('hideHeated', panel.querySelector('#pt-hide-heated').checked);
            GM_setValue('hideCollections', panel.querySelector('#pt-hide-collections').checked);
            GM_setValue('hideSidebarRail', panel.querySelector('#pt-hide-sidebar').checked);
            location.reload();
        });
        document.body.appendChild(panel);
    }

    let collapseAttempts = 0;
    function collapseSidebarIfNeeded() {
        if (!settings.hideSidebarRail) return;
        const toggle = document.querySelector(SIDEBAR_TOGGLE_SEL);
        syncSidebarLayout();
        if (!toggle) return;

        // Align Postype state with hidden UI so the button reads “打开侧边栏”
        if (toggle.getAttribute('aria-expanded') === 'true' && collapseAttempts < 10) {
            collapseAttempts += 1;
            ignoreToggleClick = true;
            toggle.click();
            setTimeout(() => {
                ignoreToggleClick = false;
                collapseSidebarIfNeeded();
            }, 120);
        }
    }

    function watchSidebarToggle() {
        if (!settings.hideSidebarRail) return;

        const afterUserToggle = () => {
            if (ignoreToggleClick) {
                syncSidebarLayout();
                return;
            }
            const toggle = document.querySelector(SIDEBAR_TOGGLE_SEL);
            const expanded = toggle?.getAttribute('aria-expanded') === 'true';
            // User opened → allow show; user closed → keep hard-hidden
            sidebarAllowed = !!expanded;
            syncSidebarLayout();
            setTimeout(syncSidebarLayout, 50);
            setTimeout(syncSidebarLayout, 200);
            setTimeout(syncSidebarLayout, 400);
        };

        const bind = (btn) => {
            if (!btn || btn.dataset.ptCleanerBound) return;
            btn.dataset.ptCleanerBound = '1';
            btn.addEventListener('click', () => {
                // aria-expanded flips after React handles the click
                setTimeout(afterUserToggle, 0);
            });
            new MutationObserver(() => {
                if (ignoreToggleClick) {
                    syncSidebarLayout();
                    return;
                }
                afterUserToggle();
            }).observe(btn, {
                attributes: true,
                attributeFilter: ['aria-expanded'],
            });
        };

        bind(document.querySelector(SIDEBAR_TOGGLE_SEL));

        const obs = new MutationObserver(() => {
            bind(document.querySelector(SIDEBAR_TOGGLE_SEL));
            if (!document.body.classList.contains(BODY_RAIL_CLASS)) return;
            const nav = getSidebarNav();
            const container = getSidebarContainer();
            if (nav && getComputedStyle(nav).display !== 'none') {
                hideSidebarNav(nav);
            }
            if (container && getComputedStyle(container).gridTemplateColumns.includes(' ')) {
                applyCollapsedGrid(container);
            }
        });
        obs.observe(document.documentElement, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['style', 'class'],
        });
    }

    function init() {
        injectStyle();
        sidebarAllowed = false;
        clean(document);
        watchSidebarToggle();
        // Hard-hide immediately, then sync Postype collapsed state (sm ≥ 744px)
        collapseSidebarIfNeeded();
        setTimeout(collapseSidebarIfNeeded, 300);
        setTimeout(collapseSidebarIfNeeded, 1000);
        setTimeout(syncSidebarLayout, 1500);
        startObserver();
        setInterval(() => clean(document), 2000);
        try {
            GM_registerMenuCommand('Postype 净化器：设置', openSettings);
        } catch (_) { /* stay / userscripts without menu */ }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
