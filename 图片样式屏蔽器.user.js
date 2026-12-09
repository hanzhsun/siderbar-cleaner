// ==UserScript==
// @name         图片样式屏蔽器
// @version      2.2
// @description  默认启用，隐藏所有图片元素；通过 Tampermonkey 面板开关切换，切换后自动刷新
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

    const storageKey = `use_image_style_blocker_${location.hostname}`;
    const enabled = GM_getValue(storageKey, true);

    GM_registerMenuCommand(
        enabled ? '✅ 已启用图片屏蔽 (点击禁用)' : '❌ 已禁用图片屏蔽 (点击启用)',
        () => {
            GM_setValue(storageKey, !enabled);
            location.reload();
        }
    );

    if (!enabled) return;

    const style = document.createElement('style');
    style.textContent = `
        img, [style*='height:'][style*='width:'] {
            display: none !important;
            visibility: hidden !important;
            opacity: 0 !important;
            z-index: -999 !important;
            width: 0 !important;
            height: 0 !important;
            pointer-events: none !important;
            position: absolute !important;
            left: -9999px !important;
            top: -9999px !important;
        }
    `;
    (document.head || document.documentElement).appendChild(style);
})();
