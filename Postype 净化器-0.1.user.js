// ==UserScript==
// @name         Postype 净化器
// @name:zh-CN   Postype 净化器
// @name:zh-TW   Postype 淨化器
// @name:ko      Postype 정화기
// @version      0.1
// @description  Hide Postype heated/promoted posts, featured theme collections, and leftover separators
// @description:zh-CN 屏蔽 Postype 加热帖子、精选主题合集，并清理多余分割线
// @description:zh-TW 屏蔽 Postype 加熱貼文、精選主題合集，並清理多餘分割線
// @description:ko    Postype 히트/프로모션·추천 컬렉션 숨기고 남는 구분선 정리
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

    const SCRIPT_VERSION = '0.1';
    const MARK_ATTR = 'data-pt-cleaner-hidden';
    const STYLE_ID = 'pt-cleaner-style';
    const SEPARATOR_SEL =
        '[role="separator"], [data-sentry-component="Separator"], .pt-Separator-root';

    const defaultSettings = {
        hideHeated: true,
        hideCollections: true,
    };

    const settings = {
        hideHeated: GM_getValue('hideHeated', defaultSettings.hideHeated),
        hideCollections: GM_getValue('hideCollections', defaultSettings.hideCollections),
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
        style.textContent = rules.join('\n');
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
            location.reload();
        });
        document.body.appendChild(panel);
    }

    function init() {
        injectStyle();
        clean(document);
        startObserver();
        // SPA route changes / delayed hydrate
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
