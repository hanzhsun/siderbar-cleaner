// ==UserScript==
// @name         图片样式屏蔽器
// @version      2.3
// @description  隐藏并移除图片节点（利于 EPUB 导出无占位）；菜单开关，切换后自动刷新
// @author       Gemini
// @match        *://*/*
// @grant        GM_registerMenuCommand
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-start
// @namespace    https://greasyfork.org/users/452911
// ==/UserScript==

(function() {
    'use strict';

    var storageKey = 'use_image_style_blocker_' + location.hostname;
    var enabled = GM_getValue(storageKey, true);
    var MEDIA_SEL = 'img, picture, video, image, canvas';
    var PLACEHOLDER_SEL = "[style*='height:'][style*='width:']";

    function toggleBlock() {
        GM_setValue(storageKey, !enabled);
        location.reload();
    }

    // 与「屏蔽所有网站的图片和图标」相同的注册方式（EinkBro gm_shim 要求 @grant 且回调进 bridge）
    if (typeof GM_registerMenuCommand === 'function') {
        GM_registerMenuCommand(
            enabled ? '🚫 已屏蔽图片 (点击关闭)' : '🖼️ 已显示图片 (点击开启)',
            toggleBlock
        );
    }

    if (!enabled) return;

    var style = document.createElement('style');
    style.textContent =
        MEDIA_SEL + ', ' + PLACEHOLDER_SEL + ' {' +
        'display: none !important;' +
        'visibility: hidden !important;' +
        'opacity: 0 !important;' +
        'width: 0 !important;' +
        'height: 0 !important;' +
        'max-width: 0 !important;' +
        'max-height: 0 !important;' +
        'pointer-events: none !important;' +
        '}';
    (document.head || document.documentElement).appendChild(style);

    // CSS 隐藏对 EPUB 无效：导出仍会解析 DOM 里的 img。直接删掉媒体节点。
    function purgeMedia(root) {
        var scope = root && root.querySelectorAll ? root : document;
        var list = scope.querySelectorAll(MEDIA_SEL);
        for (var i = 0; i < list.length; i++) {
            var el = list[i];
            var figure = el.closest ? el.closest('figure') : null;
            el.parentNode && el.parentNode.removeChild(el);
            if (figure && !figure.querySelector(MEDIA_SEL) && !figure.querySelector('figcaption')) {
                figure.parentNode && figure.parentNode.removeChild(figure);
            }
        }
    }

    purgeMedia(document);
    document.addEventListener('DOMContentLoaded', function() {
        purgeMedia(document);
    });

    var observer = new MutationObserver(function(mutations) {
        for (var i = 0; i < mutations.length; i++) {
            var nodes = mutations[i].addedNodes;
            for (var j = 0; j < nodes.length; j++) {
                var node = nodes[j];
                if (node.nodeType !== 1) continue;
                if (node.matches && node.matches(MEDIA_SEL)) {
                    node.parentNode && node.parentNode.removeChild(node);
                    continue;
                }
                if (node.querySelectorAll) purgeMedia(node);
            }
        }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
})();
