/* Copyright (c) 2026 Token Junction LLC. All rights reserved. */

/*
 * Odin's Eye page reader.
 * Reads the visible document and returns cleaned links.
 * Injected on demand into the active tab by the popup. Nothing runs before
 * the person clicks "Scan this page".
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./link-cleaner.js'));
  } else {
    root.OdinsEyeScanner = factory(root.OdinsEyeCleaner);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (cleaner) {
  'use strict';

  const SKIP_TAGS = /^(?:script|style|noscript|template|svg|canvas|iframe|object|embed|textarea|select|option|button)$/i;
  const SR_ONLY_TOKEN = /^(?:sr-only|visually-hidden|visuallyhidden|screen-reader-text|a11y-hidden|u-hidden-visually|hidden-visually)$/i;
  const BARE_URL_PATTERN = /https?:\/\/[^\s<>"'`]+/gi;

  const NOISE_TOKENS = new Set([
    'share', 'sharing', 'share-bar', 'share-buttons', 'share-tools', 'share-links',
    'social', 'socials', 'social-links', 'social-share', 'breadcrumb', 'breadcrumbs',
    'navbar', 'site-nav', 'main-nav', 'nav-menu', 'navigation', 'site-footer',
    'site-header', 'sidebar', 'cookie-banner', 'cookie-consent', 'related-links', 'related-posts'
  ]);

  function normalizeSpace(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function isSrOnly(el) {
    if (!el || typeof el.className !== 'string') return false;
    const parts = el.className.split(/\s+/);
    for (let i = 0; i < parts.length; i += 1) {
      if (SR_ONLY_TOKEN.test(parts[i])) return true;
    }
    return false;
  }

  function isHidden(el, doc) {
    let node = el;
    const win = doc && doc.defaultView;
    while (node && node.nodeType === 1) {
      if (node.hasAttribute('hidden')) return true;
      if (node.getAttribute('aria-hidden') === 'true') return true;
      if (node.hasAttribute('inert')) return true;
      const styleAttr = node.getAttribute('style') || '';
      if (/display\s*:\s*none/i.test(styleAttr)) return true;
      if (/visibility\s*:\s*(?:hidden|collapse)/i.test(styleAttr)) return true;
      if (win && typeof win.getComputedStyle === 'function') {
        try {
          const computed = win.getComputedStyle(node);
          if (computed && (computed.display === 'none' || computed.visibility === 'hidden' || computed.visibility === 'collapse' || computed.opacity === '0')) {
            return true;
          }
        } catch (error) { /* ignore style lookup errors */ }
      }
      if (node === doc.documentElement) break;
      node = node.parentElement;
    }
    return false;
  }

  function hasNoiseToken(el) {
    let node = el;
    let depth = 0;
    while (node && node.nodeType === 1 && depth < 8) {
      const names = [];
      if (typeof node.className === 'string') names.push.apply(names, node.className.split(/\s+/));
      const id = node.getAttribute ? node.getAttribute('id') : '';
      if (id) names.push(id);
      for (let i = 0; i < names.length; i += 1) {
        if (NOISE_TOKENS.has(names[i].toLowerCase())) return true;
      }
      if (node.tagName && /^(?:body|html)$/i.test(node.tagName)) break;
      node = node.parentElement;
      depth += 1;
    }
    return false;
  }

  function contextFor(el) {
    const closest = function (selector) { return el.closest ? el.closest(selector) : null; };
    const nav = !!closest('nav, [role="navigation"], menu');
    const headerEl = closest('header, [role="banner"]');
    const inHeader = !!headerEl && !(headerEl.closest && headerEl.closest('article, main, [role="main"], [role="article"]'));
    const inFooter = !!closest('footer, [role="contentinfo"]');
    const inAside = !!closest('aside, [role="complementary"]');
    const inArticle = !!closest('article, [role="article"]');
    const inChat = !!closest('[role="log"], [data-message-author-role], [data-test-id*="message"], [class*="message"], [class*="chat"], [class*="conversation"], [class*="response"]');
    const inMain = !!closest('main, [role="main"], article, [role="article"]');
    const inProse = !!closest('p, li, blockquote, dd, figcaption, td, th');
    return {
      inNav: nav,
      inHeader: inHeader,
      inFooter: inFooter,
      inAside: inAside,
      inNoise: hasNoiseToken(el),
      inArticle: inArticle,
      inMain: inMain,
      inChat: inChat,
      inProse: inProse
    };
  }

  function visibleText(el, doc) {
    if (!el) return '';
    const parts = [];
    function walk(node) {
      if (!node) return;
      if (node.nodeType === 3) {
        parts.push(node.nodeValue || '');
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName ? node.tagName.toLowerCase() : '';
      if (SKIP_TAGS.test(tag)) return;
      if (tag === 'br') {
        parts.push(' ');
        return;
      }
      if (node.hasAttribute('hidden') || node.getAttribute('aria-hidden') === 'true') return;
      if (isSrOnly(node)) return;
      const style = node.getAttribute('style') || '';
      if (/display\s*:\s*none/i.test(style) || /visibility\s*:\s*(?:hidden|collapse)/i.test(style)) return;
      if (tag === 'img') {
        const alt = node.getAttribute('alt');
        if (alt) parts.push(' ' + alt + ' ');
        return;
      }
      const children = node.childNodes;
      for (let i = 0; i < children.length; i += 1) walk(children[i]);
    }
    walk(el);
    return normalizeSpace(parts.join(''));
  }

  function headingInside(anchor, doc) {
    const headings = anchor.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]');
    for (let i = 0; i < headings.length; i += 1) {
      const node = headings[i];
      if (isHidden(node, doc)) continue;
      const text = visibleText(node, doc);
      if (text) return text;
    }
    return '';
  }

  function firstImageAlt(anchor) {
    const img = anchor.querySelector('img[alt]');
    if (!img) return '';
    const alt = normalizeSpace(img.getAttribute('alt') || '');
    if (!alt || /^(?:icon|image|img|logo|thumbnail|photo)$/i.test(alt)) return '';
    return alt;
  }

  function cardHeadingFor(anchor, doc, headingText, text) {
    if (headingText) return '';
    const normalized = normalizeSpace(text);
    const needsHelp = !normalized || (cleaner && (cleaner.isGenericText(normalized) || cleaner.looksLikeUrl(normalized)));
    if (!needsHelp) return '';
    const container = anchor.closest('li, [class*="card"], [class*="tile"], [class*="item"], [class*="result"], [role="listitem"]');
    if (!container) return '';
    const headings = container.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]');
    let found = '';
    let count = 0;
    for (let i = 0; i < headings.length; i += 1) {
      const node = headings[i];
      if (anchor.contains(node)) continue;
      if (isHidden(node, doc)) continue;
      const value = visibleText(node, doc);
      if (value) {
        found = value;
        count += 1;
      }
    }
    return count === 1 ? found : '';
  }

  function trimBareUrlToken(token) {
    let value = String(token || '').replace(/[.,;:!?]+$/, '');
    while (/[)\]}]$/.test(value)) {
      const last = value.slice(-1);
      const open = last === ')' ? '(' : last === ']' ? '[' : '{';
      const opens = value.split(open).length - 1;
      const closes = value.split(last).length - 1;
      if (closes > opens) value = value.slice(0, -1);
      else break;
    }
    return value.replace(/[.,;:!?]+$/, '');
  }

  function surroundingText(node, rawUrl, doc) {
    const parent = node.parentElement;
    if (!parent) return '';
    let block = parent;
    if (parent.closest) {
      block = parent.closest('li, dd, p, figcaption, td, th') || parent;
    }
    const full = visibleText(block, doc);
    const at = full.indexOf(rawUrl);
    if (at <= 0) return '';
    let before = full.slice(0, at);
    before = before.replace(/https?:\/\/[^\s<>"'`]+/gi, ' ');
    before = normalizeSpace(before);
    if (!before) return '';
    const hasStop = /[:：\-–—]\s*$/.test(before);
    const endedWithPrep = /\s+(?:at|here|from|on|via)$/i.test(before);
    before = before.replace(/[\s:：\-–—]+$/, '').replace(/\s+(?:at|here|from|on|via)$/i, '').trim();
    if (!before) return '';
    const tag = block.tagName ? block.tagName.toLowerCase() : '';
    const words = before.split(/\s+/).filter(Boolean).length;
    const isLabel = hasStop || (tag === 'li' && !endedWithPrep && words <= 7);
    if (!isLabel || before.length > 120) return '';
    return before;
  }

  function collectBareUrls(doc, startOrder) {
    const out = [];
    if (!doc.body || typeof doc.createTreeWalker !== 'function' || !doc.defaultView || !doc.defaultView.NodeFilter) return out;
    const NodeFilter = doc.defaultView.NodeFilter;
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, null);
    let node;
    let order = startOrder;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) continue;
      if (parent.closest && parent.closest('a, script, style, noscript, template, svg, canvas, code, pre, samp, kbd, textarea, select, option, button, [contenteditable="true"], [contenteditable=""]')) continue;
      if (isHidden(parent, doc)) continue;
      const value = node.nodeValue || '';
      const lower = value.toLowerCase();
      if (lower.indexOf('http://') === -1 && lower.indexOf('https://') === -1) continue;
      const context = contextFor(parent);
      if (context.inNav || context.inHeader || context.inFooter || context.inAside || context.inNoise) continue;
      BARE_URL_PATTERN.lastIndex = 0;
      let match;
      while ((match = BARE_URL_PATTERN.exec(value))) {
        const rawUrl = trimBareUrlToken(match[0]);
        if (!rawUrl || !/^https?:\/\/[^\s/]+/i.test(rawUrl)) continue;
        out.push({
          rawUrl: rawUrl,
          text: surroundingText(node, rawUrl, doc),
          heading: '',
          title: '',
          ariaLabel: '',
          imageAlt: '',
          cardTitle: '',
          context: Object.assign({}, context, { fromText: true }),
          order: order
        });
        order += 1;
      }
    }
    return out;
  }

  function collectCandidates(doc) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return [];
    const candidates = [];
    const anchors = doc.querySelectorAll('a[href]');
    for (let i = 0; i < anchors.length; i += 1) {
      const anchor = anchors[i];
      if (anchor.namespaceURI && anchor.namespaceURI !== 'http://www.w3.org/1999/xhtml') continue;
      if (anchor.closest && anchor.closest('template, noscript, script, style, textarea, option, select')) continue;
      if (isHidden(anchor, doc)) continue;
      const context = contextFor(anchor);
      const heading = headingInside(anchor, doc);
      const text = visibleText(anchor, doc);
      candidates.push({
        rawUrl: anchor.getAttribute('href') || '',
        text: text,
        heading: heading,
        title: anchor.getAttribute('title') || '',
        ariaLabel: anchor.getAttribute('aria-label') || '',
        imageAlt: firstImageAlt(anchor),
        cardTitle: cardHeadingFor(anchor, doc, heading, text),
        context: context,
        order: candidates.length
      });
    }
    const bare = collectBareUrls(doc, candidates.length);
    return candidates.concat(bare);
  }

  function docUrl(doc, pageUrl) {
    if (typeof pageUrl === 'string' && pageUrl) return pageUrl;
    if (pageUrl && typeof pageUrl.href === 'string') return pageUrl.href;
    if (doc && doc.location && doc.location.href) return doc.location.href;
    if (doc && doc.baseURI) return doc.baseURI;
    return '';
  }

  function scanDocument(doc, pageUrl) {
    if (!cleaner || typeof cleaner.extractLinks !== 'function') {
      return { found: 0, kept: 0, links: [] };
    }
    const url = docUrl(doc, pageUrl);
    const candidates = collectCandidates(doc);
    const cleaned = cleaner.extractLinks(candidates, { pageUrl: url });
    const links = Array.isArray(cleaned && cleaned.links) ? cleaned.links : [];
    const found = Number.isFinite(cleaned && cleaned.found) ? cleaned.found : candidates.length;
    return { found: found, kept: links.length, links: links };
  }

  function scan() {
    return scanDocument(document, typeof location !== 'undefined' ? location.href : '');
  }

  return {
    scan: scan,
    scanDocument: scanDocument,
    collectCandidates: collectCandidates,
    visibleText: visibleText,
    contextFor: contextFor,
    isHidden: isHidden
  };
});
