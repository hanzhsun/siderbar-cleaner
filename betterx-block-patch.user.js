// ==UserScript==
// @name         BetterX Block Patch
// @name:zh-CN   BetterX 广告屏蔽补丁
// @namespace    https://github.com/hanzhsun/siderbar-cleaner
// @version      0.2
// @description  Stay / no-unsafeWindow fallback: page-fetch ad strip + CSS ad hide + light scoped DOM fallback (no heavy document observer).
// @description:zh-CN  给 BetterX Stay 版补回广告接口过滤；宽 CSS 隐藏火箭/twclid；轻量 scoped DOM 兜底，避免与 utags 互相卡顿。
// @author       hanzhsun
// @match        https://x.com/*
// @match        https://m.x.com/*
// @match        https://twitter.com/*
// @run-at       document-start
// @noframes
// @license      MIT
// ==/UserScript==

;(() => {
  'use strict'

  const STYLE_ID = 'betterx-block-patch-style'
  const HIDDEN = 'BetterX-ad-hidden'
  const COLLAPSED = 'BetterX-ad-collapsed'
  const CHECKED_ATTR = 'data-bx-ad-checked'
  const STANDALONE_ATTR = 'data-betterx-block-patch'
  const ROW_SEL = 'li[data-index]'
  const AD_MARK_SEL =
    'svg[data-icon="icon-rocket"], [data-icon="icon-rocket"], a[href*="twclid="], [data-ad-disclosure], [class*="data-ad-disclosure"]'
  const UTAGS_SKIP_SEL =
    '.utags_ul, #utags_absolute_ul_container, [data-utags_primary_key], [class*="utags"]'

  function betterXPresent() {
    return !!(document.getElementById('BetterX-root') || document.getElementById('BetterX-badge'))
  }

  function adsWanted() {
    if (betterXPresent()) {
      return (
        document.documentElement.classList.contains('BetterX-hide-ads') ||
        document.documentElement.getAttribute('data-betterx-hide-ads') === '1'
      )
    }
    return true
  }

  function syncStandaloneFlag() {
    const root = document.documentElement
    if (!root) return
    if (betterXPresent()) {
      root.removeAttribute(STANDALONE_ATTR)
      return
    }
    root.setAttribute(STANDALONE_ATTR, 'on')
  }

  function injectPageFetchHooks() {
    if (document.documentElement.getAttribute('data-betterx-block-patch-hooks') === '1') return
    const source =
      '(' +
      function () {
        if (window.__BetterXBlockPatchHooksInstalled) return
        window.__BetterXBlockPatchHooksInstalled = true
        const AD_RE = /\/(?:graphql|2\/timeline|i\/api\/)/i

        function isPromoted(content) {
          return !!(content && (content.promotedMetadata || content.promoted_metadata))
        }

        function stripItems(items) {
          if (!Array.isArray(items)) return items
          const kept = items.filter(
            (item) =>
              !isPromoted(item?.item?.itemContent) &&
              !isPromoted(item?.item?.content) &&
              !isPromoted(item?.itemContent) &&
              !isPromoted(item?.content)
          )
          return kept.length === items.length ? items : kept
        }

        function stripPayload(payload) {
          let changed = false
          const keepEntry = (entry) => {
            const content = entry && entry.content
            if (
              isPromoted(content && content.itemContent) ||
              isPromoted(content && content.content)
            ) {
              changed = true
              return false
            }
            if (content && Array.isArray(content.items)) {
              const items = stripItems(content.items)
              if (items !== content.items) {
                content.items = items
                changed = true
              }
              return items.length > 0 || !!(entry.entryId || entry.entry_id)
            }
            return true
          }
          const visit = (node) => {
            if (!node || typeof node !== 'object') return
            if (Array.isArray(node)) {
              node.forEach(visit)
              return
            }
            if (Array.isArray(node.instructions)) {
              const kept = []
              for (const instruction of node.instructions) {
                if (!instruction || typeof instruction !== 'object') {
                  kept.push(instruction)
                  continue
                }
                if (Array.isArray(instruction.entries)) {
                  const entries = instruction.entries.filter(keepEntry)
                  if (entries.length !== instruction.entries.length) {
                    instruction.entries = entries
                  }
                }
                if (Array.isArray(instruction.moduleItems)) {
                  const moduleItems = stripItems(instruction.moduleItems)
                  if (moduleItems !== instruction.moduleItems) {
                    instruction.moduleItems = moduleItems
                    changed = true
                  }
                }
                if (!instruction.entry || keepEntry(instruction.entry)) kept.push(instruction)
              }
              if (kept.length !== node.instructions.length) node.instructions = kept
            }
            Object.keys(node).forEach((key) => {
              if (key !== 'instructions') visit(node[key])
            })
          }
          visit(payload)
          return changed
        }

        function hideAdsEnabled() {
          if (document.getElementById('BetterX-root') || document.getElementById('BetterX-badge')) {
            return (
              document.documentElement.classList.contains('BetterX-hide-ads') ||
              document.documentElement.getAttribute('data-betterx-hide-ads') === '1'
            )
          }
          return true
        }

        async function maybeStrip(response, reqUrl) {
          try {
            if (!hideAdsEnabled() || !response || !response.ok || !response.body) return response
            const url = response.url || reqUrl || ''
            if (!AD_RE.test(url)) return response
            const ct = response.headers && response.headers.get && response.headers.get('content-type')
            if (ct && !/json/i.test(ct)) return response
            const text = await response.clone().text()
            if (!/"(?:promoted_metadata|promotedMetadata)"\s*:/.test(text)) return response
            const payload = JSON.parse(text)
            if (!stripPayload(payload)) return response
            const headers = new Headers(response.headers)
            headers.delete('content-length')
            headers.delete('content-encoding')
            const filtered = new Response(JSON.stringify(payload), {
              status: response.status,
              statusText: response.statusText,
              headers,
            })
            try {
              Object.defineProperty(filtered, 'url', { value: response.url || url })
            } catch (e) {}
            return filtered
          } catch (e) {
            return response
          }
        }

        const origFetch = window.fetch
        if (origFetch && !origFetch.__BetterXBlockPatchHooked) {
          const hooked = function () {
            const args = arguments
            const reqUrl =
              typeof args[0] === 'string'
                ? args[0]
                : args[0] && typeof args[0].url === 'string'
                  ? args[0].url
                  : ''
            const p = origFetch.apply(this, args)
            if (!hideAdsEnabled()) return p
            return p.then((res) => maybeStrip(res, reqUrl))
          }
          hooked.__BetterXBlockPatchHooked = true
          window.fetch = hooked
        }
      } +
      ')();'

    try {
      const el = document.createElement('script')
      el.textContent = source
      ;(document.documentElement || document.head).appendChild(el)
      el.remove()
      document.documentElement.setAttribute('data-betterx-block-patch-hooks', '1')
    } catch (e) {
      console.warn('[BetterX Block Patch] page hooks failed:', e)
    }
  }

  function cssGate() {
    return `:is(html.BetterX-hide-ads, html[${STANDALONE_ATTR}="on"])`
  }

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return
    const gate = cssGate()
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = `
.${HIDDEN} { display: none !important; }
.${COLLAPSED} {
  height: 1px !important;
  min-height: 0 !important;
  max-height: 1px !important;
  overflow: hidden !important;
  visibility: hidden !important;
  pointer-events: none !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
}
${gate} article:has(svg[data-icon="icon-rocket"]),
${gate} article:has([data-icon="icon-rocket"]),
${gate} article:has(a[href*="twclid="]),
${gate} article:has([class*="data-ad-disclosure"]),
${gate} article:has([data-ad-disclosure]),
${gate} ${ROW_SEL}:has(article svg[data-icon="icon-rocket"]),
${gate} ${ROW_SEL}:has(article [data-icon="icon-rocket"]),
${gate} ${ROW_SEL}:has(article a[href*="twclid="]),
${gate} ${ROW_SEL}:has(article [class*="data-ad-disclosure"]),
${gate} ${ROW_SEL}:has(article [data-ad-disclosure]) {
  height: 1px !important;
  min-height: 0 !important;
  max-height: 1px !important;
  overflow: hidden !important;
  visibility: hidden !important;
  pointer-events: none !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
}
`
    ;(document.head || document.documentElement).appendChild(style)
  }

  function ensureStyle() {
    syncStandaloneFlag()
    injectStyle()
  }

  function isUtagsNoise(node) {
    if (!(node instanceof Element)) return false
    return !!(node.closest && node.closest(UTAGS_SKIP_SEL))
  }

  function findTimelineRoot() {
    return (
      document.querySelector('[data-testid="primaryColumn"]') ||
      document.querySelector('main[role="main"]') ||
      document.querySelector('main')
    )
  }

  function hideNode(node) {
    if (!(node instanceof HTMLElement)) return
    const article = node.matches('article') ? node : node.querySelector?.('article')
    const row = (article || node).closest?.(ROW_SEL)
    const target = row || article || node
    if (!target || !target.classList) return
    if (row) {
      target.classList.remove(HIDDEN)
      target.classList.add(COLLAPSED)
    } else {
      target.classList.remove(COLLAPSED)
      target.classList.add(HIDDEN)
    }
  }

  function articleLooksPromoted(article) {
    if (!(article instanceof HTMLElement)) return false
    return !!article.querySelector(AD_MARK_SEL)
  }

  function processNewArticles(scope) {
    if (!adsWanted()) return
    const root = scope && scope.querySelectorAll ? scope : findTimelineRoot()
    if (!root) return
    const articles = root.querySelectorAll
      ? root.querySelectorAll(`article:not([${CHECKED_ATTR}])`)
      : []
    articles.forEach((article) => {
      if (isUtagsNoise(article)) return
      article.setAttribute(CHECKED_ATTR, '1')
      if (articleLooksPromoted(article)) hideNode(article)
    })
  }

  let fallbackTimer = 0
  let rafPending = false

  function scheduleFallback(scope) {
    if (fallbackTimer) return
    fallbackTimer = window.setTimeout(() => {
      fallbackTimer = 0
      if (rafPending) return
      rafPending = true
      requestAnimationFrame(() => {
        rafPending = false
        processNewArticles(scope)
      })
    }, 220)
  }

  function clearHiddenMarks() {
    document.querySelectorAll(`.${HIDDEN}, .${COLLAPSED}`).forEach((el) => {
      el.classList.remove(HIDDEN, COLLAPSED)
    })
  }

  function startScopedObserver() {
    let observed = null
    let observer = null

    const attach = () => {
      const root = findTimelineRoot()
      if (!root || root === observed) return
      if (observer) observer.disconnect()
      observed = root
      observer = new MutationObserver((mutations) => {
        if (!adsWanted()) {
          clearHiddenMarks()
          return
        }
        let dirty = false
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (!(node instanceof HTMLElement)) continue
            if (isUtagsNoise(node)) continue
            dirty = true
            break
          }
          if (dirty) break
        }
        if (dirty) scheduleFallback(root)
      })
      observer.observe(root, { childList: true, subtree: true })
      scheduleFallback(root)
    }

    attach()
    const reattach = window.setInterval(() => {
      if (!document.body) return
      attach()
    }, 1500)
    window.addEventListener(
      'beforeunload',
      () => {
        clearInterval(reattach)
        if (observer) observer.disconnect()
      },
      { once: true }
    )
  }

  function watchAdsToggle() {
    const attrObserver = new MutationObserver(() => {
      ensureStyle()
      if (!adsWanted()) clearHiddenMarks()
      else scheduleFallback(findTimelineRoot())
    })
    attrObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-betterx-hide-ads'],
    })

    // BetterX badge/root may appear after this script; retry standalone flag briefly.
    let tries = 0
    const bootPoll = window.setInterval(() => {
      tries += 1
      ensureStyle()
      if (betterXPresent() || tries > 40) clearInterval(bootPoll)
    }, 250)
  }

  injectPageFetchHooks()
  ensureStyle()

  function boot() {
    ensureStyle()
    startScopedObserver()
    watchAdsToggle()
    scheduleFallback(findTimelineRoot())
  }

  if (document.body) boot()
  else {
    const ready = setInterval(() => {
      injectPageFetchHooks()
      ensureStyle()
      if (!document.body) return
      clearInterval(ready)
      boot()
    }, 30)
  }
})()
