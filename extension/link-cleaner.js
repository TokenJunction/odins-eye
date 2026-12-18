/* Copyright (c) 2026 Token Junction LLC. All rights reserved. */

/*
 * Odin's Eye link cleaner.
 * Pure functions only: no DOM, no network, no browser APIs.
 * Runs in the extension page, the content script and the Node tests.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.OdinsEyeCleaner = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TRACKING_PARAMS = new Set([
    'fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'ttclid', 'twclid',
    'yclid', 'igshid', 'igsh', 'li_fat_id', 'mc_cid', 'mc_eid', 'mkt_tok',
    '_hsenc', '_hsmi', 'hsctatracking', 'vero_id', 'vero_conv', 's_kwcid',
    'rb_clickid', 'wickedid', 'ref_src', 'ref_url', 'spm', 'scm', 'sc_cid',
    'trk', 'trkcampaign', 'trk_contact', 'trk_msg', 'trk_module', 'trk_sid',
    'si', 'ved', 'usg', 'sa', 'ei', 'gad_source', 'gad_campaignid', 'gclsrc',
    'srsltid', 's_cid', 'icid', 'cmpid', 'ncid', 'cvid', 'form',
    '_branch_match_id', '_branch_referrer', 'irclickid', '_ga', '_gl', '_gac',
    '_gcl_au', 'vgo_ee', 'ref', 'referrer', 'aff_id', 'affiliate_id'
  ]);

  const TRACKING_PREFIXES = ['utm_', 'pk_', 'mtm_', 'hsa_', 'oly_', 'vero_'];

  const ASSET_PATH_EXTENSION =
    /\.(?:png|jpe?g|gif|webp|svg|ico|bmp|avif|tiff?|mp3|wav|ogg|m4a|flac|mp4|webm|mov|avi|mkv|css|js|mjs|cjs|map|woff2?|ttf|eot|otf)$/i;

  const DOCUMENT_EXTENSION = /\.(?:pdf|docx?|xlsx?|pptx?|csv|md|txt|rtf|odt|ods|odp)$/i;
  const URL_NOISE_PATH = /(?:^|\/)(?:tag|tags|category|categories|author|authors|archive|archives|page|search)(?:\/|$)/i;

  const JUNK_PATH_PATTERNS = [
    /(?:^|\/)(?:login|log-in|log_in|signin|sign-in|sign_in|logout|log-out|signout|sign-out|forgot-password|reset-password)(?:\/|\.(?:html?|php)|$)/i,
    /(?:^|\/)(?:wp-login\.php|wp-admin)(?:\/|$)/i,
    /(?:^|\/)(?:privacy|privacy-policy|privacy-notice|privacy-statement|cookie-policy|cookie-settings|cookie-notice|cookies|terms|terms-of-service|terms-of-use|terms-and-conditions|tos|legal|legal-notice|imprint)(?:\/|\.(?:html?|php)|$)/i,
    /(?:^|\/)(?:share|share-article|sharearticle|sharer|sharing)(?:\/|\.(?:html?|php)|$)/i,
    /(?:^|\/)(?:account|accounts|user|users)\/(?:login|signin|sign-in|sign_in|logout|signout|sign-out)(?:\/|$)/i,
    /(?:^|\/)cdn-cgi\/(?:l\/email-protection|challenge-platform)/i
  ];

  const SHARE_ENDPOINTS = [
    { host: /(?:^|\.)facebook\.com$/, path: /^\/sharer/i },
    { host: /(?:^|\.)twitter\.com$/, path: /^\/intent\//i },
    { host: /(?:^|\.)x\.com$/, path: /^\/intent\//i },
    { host: /(?:^|\.)linkedin\.com$/, path: /^\/(?:shareArticle|sharing)/i },
    { host: /(?:^|\.)pinterest\.com$/, path: /^\/pin\/create/i },
    { host: /(?:^|\.)reddit\.com$/, path: /^\/submit/i },
    { host: /^(?:api\.)?whatsapp\.com$/, path: /^\/send/i },
    { host: /(?:^|\.)wa\.me$/, path: /^\//i },
    { host: /(?:^|\.)t\.me$/, path: /^\/share/i },
    { host: /(?:^|\.)telegram\.me$/, path: /^\/share/i },
    { host: /(?:^|\.)getpocket\.com$/, path: /^\/save/i },
    { host: /(?:^|\.)buffer\.com$/, path: /^\/add/i },
    { host: /(?:^|\.)news\.ycombinator\.com$/, path: /^\/submitlink/i },
    { host: /(?:^|\.)tumblr\.com$/, path: /^\/share/i },
    { host: /(?:^|\.)vk\.com$/, path: /^\/share/i }
  ];

  const GENERIC_TEXTS = new Set([
    'read more', 'learn more', 'view more', 'see more', 'more', 'click here', 'click',
    'here', 'link', 'this link', 'continue reading', 'read', 'view', 'open', 'details',
    'view details', 'see details', 'open link', 'go'
  ]);

  const JUNK_TEXTS = new Set([
    'login', 'log in', 'sign in', 'signin', 'sign up', 'signup', 'log out', 'logout',
    'sign out', 'signout', 'my account', 'your account', 'account', 'create account',
    'create an account', 'register', 'join now',
    'privacy', 'privacy policy', 'privacy notice', 'privacy statement',
    'terms', 'terms of use', 'terms of service', 'terms and conditions', 'terms & conditions',
    'cookie policy', 'cookie settings', 'cookie preferences', 'manage cookies', 'cookies',
    'legal', 'imprint',
    'menu', 'open menu', 'close menu', 'navigation', 'toggle navigation',
    'skip to content', 'skip to main content', 'skip to navigation', 'back to top',
    'search', 'close', 'home'
  ]);

  const JUNK_TEXT_PATTERNS = [
    /^share(?:\s+(?:this|this article|this page|article|page|post|link))?$/,
    /^share (?:on|via) \S+/,
    /^follow us(?: on \S+)?$/,
    /^tweet$/,
    /^pin it$/,
    /^post (?:on|to) \S+/
  ];

  function normalizeText(text) {
    return String(text == null ? '' : text)
      .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function cleanTitle(text) {
    let value = normalizeText(text);
    value = value.replace(/^[\s|·•›»«→←]+/, '').replace(/[\s|·•›»«→←]+$/, '');
    return normalizeText(value);
  }

  function compareText(text) {
    return normalizeText(text).toLowerCase().replace(/^[^a-z0-9]+/, '').replace(/[^a-z0-9]+$/, '');
  }

  function isGenericText(text) {
    const key = compareText(text);
    return !!key && GENERIC_TEXTS.has(key);
  }

  function isJunkText(text) {
    const key = compareText(text);
    if (!key) return false;
    if (JUNK_TEXTS.has(key)) return true;
    return JUNK_TEXT_PATTERNS.some(function (pattern) { return pattern.test(key); });
  }

  function looksLikeUrl(text) {
    return /^(?:https?:\/\/|www\.)\S+$/i.test(normalizeText(text));
  }

  function isTrackingParam(name) {
    const key = String(name || '').toLowerCase();
    if (!key) return false;
    if (TRACKING_PARAMS.has(key)) return true;
    return TRACKING_PREFIXES.some(function (prefix) { return key.indexOf(prefix) === 0; });
  }

  function cleanUrl(rawUrl, baseUrl) {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    let parsed;
    try {
      parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    } catch (error) {
      return null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    if (parsed.username || parsed.password) return null;
    let host = parsed.hostname.toLowerCase();
    if (host.indexOf('www.') === 0) host = host.slice(4);
    if (!host) return null;
    const hostPort = parsed.port ? host + ':' + parsed.port : host;
    let pathname = parsed.pathname || '/';
    if (pathname.length > 1) {
      pathname = pathname.replace(/\/+$/, '');
      if (!pathname) pathname = '/';
    }
    const pairs = [];
    parsed.searchParams.forEach(function (value, key) {
      if (isTrackingParam(key)) return;
      pairs.push([key, value]);
    });
    pairs.sort(function (a, b) {
      if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
      if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
      return 0;
    });
    let query = '';
    if (pairs.length) {
      const params = new URLSearchParams();
      pairs.forEach(function (pair) { params.append(pair[0], pair[1]); });
      query = '?' + params.toString();
    }
    return parsed.protocol + '//' + hostPort + pathname + query;
  }

  function parseMailto(rawUrl) {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!/^mailto:/i.test(trimmed)) return null;
    const rest = trimmed.slice(7);
    const qIndex = rest.indexOf('?');
    const addressPart = qIndex === -1 ? rest : rest.slice(0, qIndex);
    let address = (addressPart.split(',')[0] || '').trim();
    try { address = decodeURIComponent(address); } catch (error) { /* keep as written */ }
    if (!address || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return null;
    let params;
    try {
      params = new URLSearchParams(qIndex === -1 ? '' : rest.slice(qIndex + 1));
    } catch (error) {
      params = new URLSearchParams();
    }
    return { address: address, params: params };
  }

  function cleanMailto(rawUrl) {
    const parsed = parseMailto(rawUrl);
    if (!parsed) return null;
    const pairs = [];
    parsed.params.forEach(function (value, key) {
      if (isTrackingParam(key)) return;
      pairs.push([key, value]);
    });
    pairs.sort(function (a, b) {
      if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
      if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
      return 0;
    });
    const query = pairs.map(function (pair) {
      return encodeURIComponent(pair[0]) + '=' + encodeURIComponent(pair[1]);
    }).join('&');
    return 'mailto:' + parsed.address + (query ? '?' + query : '');
  }

  function isUsefulMailto(rawUrl, anchorText) {
    const parsed = parseMailto(rawUrl);
    if (!parsed) return false;
    const subject = parsed.params.get('subject');
    const body = parsed.params.get('body');
    if ((subject && subject.trim()) || (body && body.trim())) return true;
    const key = compareText(anchorText);
    if (!key || isJunkText(key) || isGenericText(key) || looksLikeUrl(anchorText)) return false;
    if (/^[^\s@]+@[^\s@]+$/.test(key)) return false;
    return key.split(/\s+/).filter(Boolean).length >= 3;
  }

  function isJunkUrl(url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch (error) {
      return true;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    let host = parsed.hostname.toLowerCase();
    if (host.indexOf('www.') === 0) host = host.slice(4);
    const pathname = parsed.pathname || '/';
    if (/^(?:login|signin)\./.test(host)) return true;
    if (host === 'accounts.google.com') return true;
    for (let i = 0; i < JUNK_PATH_PATTERNS.length; i += 1) {
      if (JUNK_PATH_PATTERNS[i].test(pathname)) return true;
    }
    for (let i = 0; i < SHARE_ENDPOINTS.length; i += 1) {
      const rule = SHARE_ENDPOINTS[i];
      if (rule.host.test(host) && rule.path.test(pathname)) return true;
    }
    return ASSET_PATH_EXTENSION.test(pathname);
  }

  function isSamePage(url, pageUrl) {
    if (!pageUrl) return false;
    const a = cleanUrl(url);
    const b = cleanUrl(pageUrl);
    return !!a && !!b && a === b;
  }

  function siteFromUrl(url) {
    if (typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (/^mailto:/i.test(trimmed)) {
      const parsed = parseMailto(trimmed);
      return parsed ? parsed.address.split('@').pop().toLowerCase() : '';
    }
    try {
      let host = new URL(trimmed).hostname.toLowerCase();
      if (host.indexOf('www.') === 0) host = host.slice(4);
      return host;
    } catch (error) {
      return '';
    }
  }

  function titleFromUrl(url) {
    if (typeof url !== 'string') return '';
    const trimmed = url.trim();
    const mail = parseMailto(trimmed);
    if (mail) return mail.address;
    try {
      const parsed = new URL(trimmed);
      const segments = (parsed.pathname || '').split('/').filter(Boolean);
      let last = segments.length ? segments[segments.length - 1] : '';
      last = last.replace(/\.(?:html?|php|aspx?|jsp|pdf|docx?|xlsx?|pptx?|csv|md|txt|rtf|odt|ods|odp)$/i, '');
      try { last = decodeURIComponent(last); } catch (error) { /* keep as written */ }
      last = last.replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!last || /^(?:index|default|home)$/i.test(last)) {
        let host = parsed.hostname.toLowerCase();
        if (host.indexOf('www.') === 0) host = host.slice(4);
        return host;
      }
      return last.charAt(0).toUpperCase() + last.slice(1);
    } catch (error) {
      return '';
    }
  }

  function wordCount(text) {
    const value = cleanTitle(text);
    return value ? value.split(/\s+/).filter(Boolean).length : 0;
  }

  function titleQuality(title, source) {
    const value = cleanTitle(title);
    if (!value) return -100;
    let score = 0;
    if (looksLikeUrl(value)) score -= 12;
    else if (isJunkText(value)) score -= 10;
    else if (isGenericText(value)) score -= 8;
    score += Math.min(wordCount(value), 6) * 2;
    if (source === 'heading') score += 3;
    else if (source === 'text' || source === 'title' || source === 'aria' || source === 'alt') score += 2;
    else if (source === 'card') score += 1;
    else if (source === 'url') score -= 3;
    return score;
  }

  function isNoiseContext(context) {
    const ctx = context || {};
    return !!(ctx.hidden || ctx.inNav || ctx.inHeader || ctx.inFooter || ctx.inAside || ctx.inNoise);
  }

  function mergeContext(a, b) {
    const left = a || {};
    const right = b || {};
    return {
      inNav: !!(left.inNav || right.inNav),
      inHeader: !!(left.inHeader || right.inHeader),
      inFooter: !!(left.inFooter || right.inFooter),
      inAside: !!(left.inAside || right.inAside),
      inNoise: !!(left.inNoise || right.inNoise),
      inArticle: !!(left.inArticle || right.inArticle),
      inMain: !!(left.inMain || right.inMain),
      inChat: !!(left.inChat || right.inChat),
      inProse: !!(left.inProse || right.inProse),
      fromText: !!(left.fromText || right.fromText)
    };
  }

  function scoreLink(entry) {
    const url = entry.url || '';
    const text = entry.text || '';
    const ctx = entry.context || {};
    const source = entry.titleSource || '';
    const occurrences = entry.occurrences || 1;
    let score = 0;
    if (ctx.inArticle) score += 24;
    if (ctx.inMain) score += 10;
    if (ctx.inProse) score += 14;
    if (ctx.inChat) score += 14;
    if (ctx.fromText) score += 4;
    const words = wordCount(text);
    if (words >= 4) score += 14;
    else if (words >= 2) score += 9;
    else if (words === 1) score += 2;
    if (text && isGenericText(text)) score -= 18;
    if (text && looksLikeUrl(text)) score -= 8;
    if (source === 'heading' || source === 'card') score += 8;
    else if (source === 'title' || source === 'aria') score += 4;
    let pathname = '';
    try { pathname = new URL(url).pathname || ''; } catch (error) { pathname = ''; }
    if (DOCUMENT_EXTENSION.test(pathname)) score += 5;
    if (URL_NOISE_PATH.test(pathname)) score -= 8;
    if (/^mailto:/i.test(url)) score -= 12;
    score += Math.min(Math.max(occurrences - 1, 0), 3) * 4;
    return score;
  }

  function pickTitle(candidate, url) {
    const text = cleanTitle(candidate.text || '');
    const heading = cleanTitle(candidate.heading || '');
    const attrTitle = cleanTitle(candidate.title || '');
    const aria = cleanTitle(candidate.ariaLabel || '');
    const alt = cleanTitle(candidate.imageAlt || '');
    const card = cleanTitle(candidate.cardTitle || '');
    if (heading) return { title: heading, source: 'heading' };
    if (text && !isGenericText(text) && !looksLikeUrl(text)) return { title: text, source: 'text' };
    if (attrTitle) return { title: attrTitle, source: 'title' };
    if (aria && !isGenericText(aria) && !looksLikeUrl(aria)) return { title: aria, source: 'aria' };
    if (alt) return { title: alt, source: 'alt' };
    if (card) return { title: card, source: 'card' };
    if (text && !looksLikeUrl(text)) return { title: text, source: 'text' };
    const derived = titleFromUrl(url);
    return { title: derived || siteFromUrl(url) || url, source: 'url' };
  }

  function extractLinks(candidates, options) {
    const list = Array.isArray(candidates) ? candidates : [];
    const opts = options || {};
    const pageUrl = typeof opts.pageUrl === 'string' ? opts.pageUrl : '';
    const found = list.length;
    if (found === 0) return { found: 0, kept: 0, links: [] };

    const byUrl = new Map();
    let fallbackOrder = 0;

    for (let i = 0; i < list.length; i += 1) {
      const candidate = list[i];
      if (!candidate || typeof candidate !== 'object') continue;
      const order = Number.isFinite(candidate.order) ? candidate.order : fallbackOrder;
      fallbackOrder += 1;
      const context = candidate.context || {};
      if (isNoiseContext(context)) continue;

      const rawUrl = typeof candidate.rawUrl === 'string' ? candidate.rawUrl.trim() : '';
      if (!rawUrl) continue;

      const text = cleanTitle(candidate.text || '');
      if (isJunkText(text)) continue;

      let url = '';
      let mailto = false;
      if (/^mailto:/i.test(rawUrl)) {
        if (!isUsefulMailto(rawUrl, text)) continue;
        url = cleanMailto(rawUrl);
        if (!url) continue;
        mailto = true;
      } else {
        url = cleanUrl(rawUrl, pageUrl || undefined);
        if (!url) continue;
        if (isJunkUrl(url)) continue;
        if (isSamePage(url, pageUrl)) continue;
      }

      const picked = pickTitle(candidate, url);
      let title = picked.title;
      if (!title) title = mailto ? titleFromUrl(url) : siteFromUrl(url) || url;
      const site = siteFromUrl(url) || '';

      const existing = byUrl.get(url);
      if (existing) {
        existing.occurrences += 1;
        if (titleQuality(title, picked.source) > titleQuality(existing.title, existing.titleSource)) {
          existing.title = title;
          existing.titleSource = picked.source;
        }
        existing.context = mergeContext(existing.context, context);
        if (order < existing.order) existing.order = order;
        if (wordCount(text) > wordCount(existing.text)) existing.text = text;
        existing.score = scoreLink({
          url: url,
          text: existing.text,
          title: existing.title,
          titleSource: existing.titleSource,
          context: existing.context,
          occurrences: existing.occurrences
        });
      } else {
        const entry = {
          url: url,
          title: title,
          titleSource: picked.source,
          site: site,
          text: text,
          context: context,
          occurrences: 1,
          order: order,
          score: 0
        };
        entry.score = scoreLink(entry);
        byUrl.set(url, entry);
      }
    }

    const links = Array.from(byUrl.values())
      .sort(function (a, b) { return b.score - a.score || a.order - b.order; })
      .map(function (entry) { return { title: entry.title, url: entry.url, site: entry.site }; });

    return { found: found, kept: links.length, links: links };
  }

  function toUrlList(links) {
    return (Array.isArray(links) ? links : []).filter(Boolean)
      .map(function (link) { return String(link.url || ''); })
      .filter(Boolean)
      .join('\n');
  }

  function escapeMarkdownTitle(title) {
    return String(title == null ? '' : title).replace(/([\\\[\]])/g, '\\$1');
  }

  function toMarkdown(links) {
    return (Array.isArray(links) ? links : []).filter(Boolean).map(function (link) {
      const url = String(link.url || '').replace(/\(/g, '%28').replace(/\)/g, '%29');
      return '- [' + escapeMarkdownTitle(link.title) + '](' + url + ')';
    }).join('\n');
  }

  function csvCell(value) {
    const text = String(value == null ? '' : value);
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function toCsv(links) {
    const rows = [['Title', 'URL', 'Site']];
    (Array.isArray(links) ? links : []).forEach(function (link) {
      if (!link) return;
      rows.push([link.title, link.url, link.site]);
    });
    return rows.map(function (row) { return row.map(csvCell).join(','); }).join('\r\n') + '\r\n';
  }

  function toJson(links) {
    const rows = (Array.isArray(links) ? links : []).filter(Boolean).map(function (link) {
      return {
        title: String(link.title || ''),
        url: String(link.url || ''),
        site: String(link.site || '')
      };
    });
    return JSON.stringify(rows, null, 2) + '\n';
  }

  function blockedPageReason(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') {
      return "Odin's Eye cannot read this tab. Open a normal web page and try again.";
    }
    let url;
    try {
      url = new URL(rawUrl);
    } catch (error) {
      return "Odin's Eye cannot read this address. Open a normal web page and try again.";
    }
    const protocol = url.protocol.toLowerCase();
    const host = url.hostname.toLowerCase();
    const path = url.pathname.toLowerCase();
    if (host === 'chromewebstore.google.com' || (host === 'chrome.google.com' && path.indexOf('/webstore') === 0)) {
      return "Odin's Eye cannot read Chrome Web Store pages. Chrome blocks extensions from reading the store.";
    }
    if (host === 'microsoftedge.microsoft.com' && path.indexOf('/addons') === 0) {
      return "Odin's Eye cannot read Edge Add-ons pages. Edge blocks extensions from reading its add-on store.";
    }
    if (host === 'addons.mozilla.org') {
      return "Odin's Eye cannot read Firefox Add-ons pages. Firefox blocks extensions from reading its add-on store.";
    }
    if (protocol === 'file:') {
      return "Odin's Eye cannot read this local file yet. Open the extension details page and turn on \"Allow access to file URLs\", then try again.";
    }
    if (protocol !== 'http:' && protocol !== 'https:') {
      const internal = ['chrome:', 'edge:', 'brave:', 'opera:', 'vivaldi:', 'about:', 'chrome-extension:', 'moz-extension:', 'edge-extension:', 'devtools:', 'view-source:', 'chrome-search:', 'chrome-native:'];
      if (internal.indexOf(protocol) !== -1) {
        return "Odin's Eye cannot read browser pages like chrome://extensions or edge://extensions. Browsers block extensions on these pages.";
      }
      return "Odin's Eye can only read web pages that start with http:// or https://.";
    }
    return '';
  }

  return {
    TRACKING_PARAMS: TRACKING_PARAMS,
    isTrackingParam: isTrackingParam,
    normalizeText: normalizeText,
    cleanTitle: cleanTitle,
    isGenericText: isGenericText,
    isJunkText: isJunkText,
    looksLikeUrl: looksLikeUrl,
    cleanUrl: cleanUrl,
    cleanMailto: cleanMailto,
    isUsefulMailto: isUsefulMailto,
    isJunkUrl: isJunkUrl,
    isSamePage: isSamePage,
    siteFromUrl: siteFromUrl,
    titleFromUrl: titleFromUrl,
    scoreLink: scoreLink,
    extractLinks: extractLinks,
    toUrlList: toUrlList,
    toMarkdown: toMarkdown,
    toCsv: toCsv,
    toJson: toJson,
    blockedPageReason: blockedPageReason
  };
});
