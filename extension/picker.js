/* Copyright (c) 2026 Token Junction LLC. All rights reserved. */

/*
 * Odin's Eye picker.
 * Injected into a page only after the person clicks "Pick links on this page".
 * A left click selects one link or element, never follows it, outlines it with
 * a short gold wand tap, and adds a plain text card to the calm on-page feed.
 * Escape or a right click stops picking. Nothing is stored or sent anywhere.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./link-cleaner.js'));
  } else {
    root.OdinsEyePicker = factory(root.OdinsEyeCleaner);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (cleaner) {
  'use strict';

  const HOST_ID = 'odins-eye-collector';
  const MAX_TITLE = 160;
  let current = null;

  function norm(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function clip(text, limit) {
    const value = norm(text);
    if (value.length <= limit) return value;
    return value.slice(0, limit - 1).replace(/\s+$/, '') + '…';
  }

  function textOf(el) {
    if (!el) return '';
    let text = '';
    try {
      text = typeof el.innerText === 'string' ? el.innerText : '';
    } catch (error) { text = ''; }
    if (!text) text = el.textContent || '';
    return norm(text);
  }

  function titleFromUrl(url) {
    if (cleaner && typeof cleaner.titleFromUrl === 'function') {
      return cleaner.titleFromUrl(url) || '';
    }
    return '';
  }

  function siteFromUrl(url) {
    if (cleaner && typeof cleaner.siteFromUrl === 'function') {
      return cleaner.siteFromUrl(url) || '';
    }
    try { return new URL(url).hostname.replace(/^www\./i, ''); } catch (error) { return ''; }
  }

  function safeUrl(rawHref, pageUrl) {
    const raw = String(rawHref || '').trim();
    if (!raw) return '';
    if (/^mailto:/i.test(raw)) {
      if (cleaner && typeof cleaner.cleanMailto === 'function') {
        const mail = cleaner.cleanMailto(raw);
        if (mail) return mail;
      }
      return /^mailto:[^\s@?]+@[^\s@?]+\.[^\s@?]+/i.test(raw) ? raw : '';
    }
    if (cleaner && typeof cleaner.cleanUrl === 'function') {
      return cleaner.cleanUrl(raw, pageUrl) || '';
    }
    try {
      const parsed = new URL(raw, pageUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      return parsed.href;
    } catch (error) {
      return '';
    }
  }

  function pickTitle(el, anchor, url) {
    if (anchor) {
      const heading = anchor.querySelector('h1, h2, h3, h4, h5, h6, strong, b, [role="heading"]');
      if (heading) {
        const headingText = textOf(heading);
        if (headingText && !(cleaner && cleaner.looksLikeUrl && cleaner.looksLikeUrl(headingText))) {
          return clip(headingText, MAX_TITLE);
        }
      }
      const rawText = textOf(anchor);
      const text = norm(rawText
        .replace(/https?:\/\/\S+/gi, ' ')
        .replace(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\/\S*/gi, ' '));
      if (text && !(cleaner && cleaner.isGenericText && cleaner.isGenericText(text))) return clip(text, MAX_TITLE);
      const aria = norm(anchor.getAttribute('aria-label'));
      if (aria) return clip(aria, MAX_TITLE);
      const title = norm(anchor.getAttribute('title'));
      if (title) return clip(title, MAX_TITLE);
      const img = anchor.querySelector('img[alt], [aria-label]');
      if (img) {
        const alt = norm(img.getAttribute('alt') || img.getAttribute('aria-label'));
        if (alt) return clip(alt, MAX_TITLE);
      }
      if (text) return clip(text, MAX_TITLE);
      const fromUrl = titleFromUrl(url);
      if (fromUrl) return clip(fromUrl, MAX_TITLE);
      return clip(siteFromUrl(url) || url, MAX_TITLE) || 'Link';
    }
    const text = textOf(el);
    if (text) return clip(text, MAX_TITLE);
    const aria = norm(el.getAttribute('aria-label') || el.getAttribute('title'));
    if (aria) return clip(aria, MAX_TITLE);
    const img = el.querySelector && el.querySelector('img[alt]');
    if (img) {
      const alt = norm(img.getAttribute('alt'));
      if (alt) return clip(alt, MAX_TITLE);
    }
    const tag = el.tagName ? el.tagName.toLowerCase() : 'element';
    return 'Page part (' + tag + ')';
  }

  function buildCapture(element, pageUrl) {
    const anchor = element && element.closest ? element.closest('a[href]') : null;
    const target = anchor || element;
    const rawHref = anchor ? anchor.getAttribute('href') || '' : '';
    const url = safeUrl(rawHref, pageUrl);
    const title = pickTitle(target, anchor, url);
    const site = url ? siteFromUrl(url) : '';
    return {
      id: '',
      kind: url ? 'link' : 'element',
      title: title,
      url: url,
      site: site,
      target: target
    };
  }

  function createPicker() {
    const state = {
      host: null,
      shadow: null,
      els: {},
      items: [],
      nextId: 1,
      picking: true,
      selected: null,
      tappedTimer: 0,
      copyTimers: new Map(),
      reduced: false
    };
    try {
      state.reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (error) { state.reduced = false; }

    function insidePanel(event) {
      if (!state.host) return false;
      const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
      if (path.indexOf(state.host) !== -1) return true;
      return event.target === state.host || (state.host.contains && state.host.contains(event.target));
    }

    function elementFromEvent(event) {
      const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
      for (let i = 0; i < path.length; i += 1) {
        const node = path[i];
        if (!node || node === state.host) continue;
        if (node.nodeType === 1 && state.host && !state.host.contains(node)) return node;
      }
      const target = event.target;
      if (target && target.nodeType === 1) return target;
      if (target && target.parentElement) return target.parentElement;
      return null;
    }

    function setStatus(text) {
      if (state.els.status) state.els.status.textContent = text;
    }

    function setHelp(text) {
      if (state.els.help) state.els.help.textContent = text;
    }

    function setModeUi() {
      if (state.els.toggle) {
        state.els.toggle.textContent = state.picking ? 'Stop picking' : 'Pick more';
        state.els.toggle.setAttribute('aria-pressed', state.picking ? 'true' : 'false');
      }
      if (state.els.help) {
        state.els.help.textContent = state.picking
          ? 'Click a link or any part of the page. It lands here as a card. Press Esc or right click to stop. Pick mode is on.'
          : 'Picking is off. Your cards stay here. Click Pick more to keep picking.';
      }
      if (state.els.panel) {
        state.els.panel.dataset.picking = state.picking ? 'on' : 'off';
      }
      if (!state.picking) hideHover();
    }

    function summaryText() {
      const total = state.items.length;
      if (!total) return 'No cards yet';
      let kept = 0;
      let dropped = 0;
      for (let i = 0; i < state.items.length; i += 1) {
        if (state.items[i].state === 'kept') kept += 1;
        else if (state.items[i].state === 'dropped') dropped += 1;
      }
      return total + (total === 1 ? ' card' : ' cards') + ' · ' + kept + ' kept · ' + dropped + ' dropped';
    }

    function updateSummary() {
      if (state.els.summary) state.els.summary.textContent = summaryText();
    }

    function placeBox(box, rect, pad) {
      const gap = pad || 0;
      box.style.left = Math.max(0, rect.left - gap) + 'px';
      box.style.top = Math.max(0, rect.top - gap) + 'px';
      box.style.width = Math.max(0, rect.width + gap * 2) + 'px';
      box.style.height = Math.max(0, rect.height + gap * 2) + 'px';
    }

    function hideHover() {
      if (state.els.hover) {
        state.els.hover.classList.remove('is-on');
        delete state.els.hover.dataset.oeHover;
      }
    }

    function updateMark() {
      const mark = state.els.mark;
      if (!mark) return;
      const target = state.selected;
      if (!target || !target.isConnected) {
        mark.classList.remove('is-on');
        mark.removeAttribute('data-oe-mark');
        return;
      }
      const rect = target.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        mark.classList.remove('is-on');
        mark.removeAttribute('data-oe-mark');
        return;
      }
      placeBox(mark, rect, 5);
      mark.classList.add('is-on');
      mark.setAttribute('data-oe-mark', 'on');
    }

    function tapMark() {
      const mark = state.els.mark;
      if (!mark) return;
      mark.classList.remove('is-tapped');
      void mark.offsetWidth;
      if (!state.reduced) mark.classList.add('is-tapped');
      if (state.tappedTimer) clearTimeout(state.tappedTimer);
      state.tappedTimer = setTimeout(function () {
        if (mark) mark.classList.remove('is-tapped');
        state.tappedTimer = 0;
      }, 820);
    }

    function updateHover(event) {
      if (!state.picking || insidePanel(event)) {
        hideHover();
        return;
      }
      const element = elementFromEvent(event);
      if (!element || element === document.documentElement || element === document.body) {
        hideHover();
        return;
      }
      const anchor = element.closest ? element.closest('a[href]') : null;
      const target = anchor || element;
      const rect = target.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        hideHover();
        return;
      }
      const hover = state.els.hover;
      if (!hover) return;
      placeBox(hover, rect, 5);
      hover.classList.add('is-on');
      hover.setAttribute('data-oe-hover', 'on');
    }

    function applyState(item) {
      const card = state.shadow && state.shadow.querySelector('[data-oe-id="' + item.id + '"]');
      if (!card) return;
      card.dataset.oeState = item.state;
      card.classList.toggle('is-kept', item.state === 'kept');
      card.classList.toggle('is-dropped', item.state === 'dropped');
      const label = card.querySelector('[data-oe-state-label]');
      if (label) label.textContent = item.state === 'kept' ? 'Kept' : item.state === 'dropped' ? 'Dropped' : 'New';
      updateSummary();
    }

    function setItemState(item, next) {
      if (!item) return;
      item.state = next;
      applyState(item);
      setStatus(next === 'kept' ? 'Kept. It stays in your feed.' : 'Dropped. It is set aside.');
    }

    async function copyText(text) {
      if (!text) return false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (error) { /* try the old copy path below */ }
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.top = '-1000px';
        area.style.opacity = '0';
        document.body.appendChild(area);
        if (typeof area.select === 'function') area.select();
        const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
        area.remove();
        return !!ok;
      } catch (error) {
        return false;
      }
    }

    async function copyItem(item) {
      if (!item) return;
      const payload = item.url || item.title;
      const ok = await copyText(payload);
      const card = state.shadow && state.shadow.querySelector('[data-oe-id="' + item.id + '"]');
      const button = card ? card.querySelector('[data-oe-copy]') : null;
      if (!ok) {
        setStatus('Could not copy. Select the text and copy it by hand.');
        if (button) button.textContent = 'Copy';
        return;
      }
      setStatus(item.url ? 'Copied. The link is ready to paste.' : 'Copied. The text is ready to paste.');
      if (button) {
        button.textContent = 'Copied';
        button.classList.add('is-copied');
        if (state.copyTimers.has(item.id)) clearTimeout(state.copyTimers.get(item.id));
        state.copyTimers.set(item.id, setTimeout(function () {
          button.textContent = 'Copy';
          button.classList.remove('is-copied');
          state.copyTimers.delete(item.id);
        }, 1800));
      }
    }

    function startDrag(card, event) {
      if (event.target && event.target.closest && event.target.closest('button')) return;
      if (event.button !== undefined && event.button !== 0) return;
      const item = state.items.find(function (row) { return row.id === card.dataset.oeId; });
      if (!item) return;
      const startX = event.clientX;
      const startY = event.clientY;
      let dx = 0;
      let drag = false;
      let pointerId = event.pointerId;
      card.classList.add('is-dragging');
      try { if (pointerId !== undefined && card.setPointerCapture) card.setPointerCapture(pointerId); } catch (error) { /* ignore */ }

      function onMove(moveEvent) {
        if (pointerId !== undefined && moveEvent.pointerId !== pointerId) return;
        dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        if (!drag && Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy)) drag = true;
        if (!drag) return;
        if (moveEvent.cancelable) moveEvent.preventDefault();
        const limit = 110;
        const shift = Math.max(-limit, Math.min(limit, dx));
        card.style.transform = 'translateX(' + shift + 'px) rotate(' + (shift / 34) + 'deg)';
        card.dataset.oeDrag = dx > 70 ? 'keep' : dx < -70 ? 'drop' : 'none';
      }

      function onUp(upEvent) {
        if (pointerId !== undefined && upEvent.pointerId !== pointerId) return;
        card.removeEventListener('pointermove', onMove);
        card.removeEventListener('pointerup', onUp);
        card.removeEventListener('pointercancel', onUp);
        card.classList.remove('is-dragging');
        card.style.transform = '';
        delete card.dataset.oeDrag;
        if (!drag) return;
        if (upEvent.cancelable) upEvent.preventDefault();
        if (dx > 70) setItemState(item, 'kept');
        else if (dx < -70) setItemState(item, 'dropped');
      }

      card.addEventListener('pointermove', onMove);
      card.addEventListener('pointerup', onUp);
      card.addEventListener('pointercancel', onUp);
    }

    function makeCard(item) {
      const card = document.createElement('article');
      card.className = 'oe-card';
      card.dataset.oeCard = 'on';
      card.dataset.oeId = item.id;
      card.dataset.oeKind = item.kind;
      card.dataset.oeState = item.state || 'new';

      const main = document.createElement('div');
      main.className = 'oe-card-main';
      const title = document.createElement('p');
      title.className = 'oe-card-title';
      title.dataset.oeCardTitle = 'on';
      title.textContent = item.title;
      main.appendChild(title);
      if (item.url) {
        const url = document.createElement('p');
        url.className = 'oe-card-url';
        url.dataset.oeCardUrl = 'on';
        url.textContent = item.url;
        main.appendChild(url);
      } else {
        const plain = document.createElement('p');
        plain.className = 'oe-card-plain';
        plain.dataset.oeCardPlain = 'on';
        plain.textContent = 'Plain text from this page. No link.';
        main.appendChild(plain);
      }
      card.appendChild(main);

      const meta = document.createElement('div');
      meta.className = 'oe-card-meta';
      const label = document.createElement('span');
      label.className = 'oe-state';
      label.dataset.oeStateLabel = 'on';
      label.textContent = 'New';
      meta.appendChild(label);
      card.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'oe-card-actions';
      const keep = document.createElement('button');
      keep.type = 'button';
      keep.dataset.oeKeep = 'on';
      keep.textContent = 'Keep';
      keep.setAttribute('aria-label', 'Keep ' + item.title);
      keep.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        setItemState(item, 'kept');
      });
      const drop = document.createElement('button');
      drop.type = 'button';
      drop.dataset.oeDrop = 'on';
      drop.textContent = 'Drop';
      drop.setAttribute('aria-label', 'Drop ' + item.title);
      drop.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        setItemState(item, 'dropped');
      });
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.oeCopy = 'on';
      copy.textContent = 'Copy';
      copy.setAttribute('aria-label', 'Copy ' + (item.url ? 'link ' : 'text ') + item.title);
      copy.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        copyItem(item);
      });
      actions.appendChild(keep);
      actions.appendChild(drop);
      actions.appendChild(copy);
      card.appendChild(actions);

      card.addEventListener('pointerdown', function (event) {
        startDrag(card, event);
      });
      applyState(item);
      return card;
    }

    function renderFeed() {
      const feed = state.els.feed;
      if (!feed) return;
      feed.textContent = '';
      if (!state.items.length) {
        const empty = document.createElement('p');
        empty.className = 'oe-empty';
        empty.dataset.oeEmpty = 'on';
        empty.textContent = 'Nothing here yet. Click a link on the page.';
        feed.appendChild(empty);
      } else {
        for (let i = 0; i < state.items.length; i += 1) {
          feed.appendChild(makeCard(state.items[i]));
        }
      }
      updateSummary();
    }

    function pickElement(element) {
      if (!element || !state.host || state.host.contains(element)) return null;
      const pageUrl = location.href;
      const captured = buildCapture(element, pageUrl);
      const target = captured.target;
      if (!target) return null;

      try {
        target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
      } catch (error) {
        try { target.scrollIntoView(); } catch (ignored) { /* ignore */ }
      }
      state.selected = target;
      hideHover();
      updateMark();
      tapMark();

      const existing = captured.url
        ? state.items.find(function (row) { return row.url === captured.url; })
        : null;
      if (existing) {
        const card = state.els.feed && state.els.feed.querySelector('[data-oe-id="' + existing.id + '"]');
        if (card && card.scrollIntoView) card.scrollIntoView({ block: 'nearest' });
        setStatus('Already in your feed: ' + existing.title);
        return existing;
      }

      captured.id = 'card-' + state.nextId;
      state.nextId += 1;
      captured.state = 'new';
      delete captured.target;
      state.items.push(captured);
      renderFeed();
      const card = state.els.feed && state.els.feed.querySelector('[data-oe-id="' + captured.id + '"]');
      if (card && card.scrollIntoView) {
        try { card.scrollIntoView({ block: 'nearest' }); } catch (error) { /* ignore */ }
      }
      setStatus(captured.url ? 'Picked one link. It is ready to copy.' : 'Picked one part of the page.');
      return captured;
    }

    function onClick(event) {
      if (!state.picking) return;
      if (event.button !== undefined && event.button !== 0) return;
      if (insidePanel(event)) return;
      const element = elementFromEvent(event);
      if (!element) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      pickElement(element);
    }

    function onContextMenu(event) {
      if (!state.picking) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      stopPicking('Right click stopped picking. Your cards stay here.');
    }

    function onKeyDown(event) {
      if (event.key !== 'Escape') return;
      if (state.picking) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        stopPicking('Escape stopped picking. Your cards stay here.');
      } else {
        close();
      }
    }

    function onMove(event) {
      updateHover(event);
    }

    function onScrollOrResize() {
      updateMark();
      hideHover();
    }

    function onMouseLeave() {
      hideHover();
    }

    function stopPicking(message) {
      state.picking = false;
      state.selected = null;
      hideHover();
      if (state.els.mark) {
        state.els.mark.classList.remove('is-on', 'is-tapped');
        state.els.mark.removeAttribute('data-oe-mark');
      }
      setModeUi();
      if (message) setStatus(message);
    }

    function resumePicking() {
      state.picking = true;
      setModeUi();
      setStatus('Pick mode is on. Click a link on the page.');
    }

    function close() {
      if (state.tappedTimer) clearTimeout(state.tappedTimer);
      state.copyTimers.forEach(function (timer) { clearTimeout(timer); });
      state.copyTimers.clear();
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('contextmenu', onContextMenu, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('mousemove', onMove, true);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize, true);
      document.removeEventListener('mouseleave', onMouseLeave, true);
      if (state.host && state.host.parentNode) state.host.parentNode.removeChild(state.host);
      current = null;
    }

    function mount() {
      const host = document.createElement('odins-eye-collector');
      host.id = HOST_ID;
      host.style.position = 'fixed';
      host.style.inset = '0';
      host.style.width = '0';
      host.style.height = '0';
      host.style.zIndex = '2147483647';
      host.style.pointerEvents = 'none';
      const shadow = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
      const style = document.createElement('style');
      style.textContent = [
        ':host { all: initial; }',
        '.oe-layer { position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; color: #ece6da; font: 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; -webkit-font-smoothing: antialiased; }',
        '.oe-layer *, .oe-layer *::before, .oe-layer *::after { box-sizing: border-box; }',
        '.oe-hover, .oe-mark { position: fixed; border-radius: 8px; pointer-events: none; display: none; }',
        '.oe-hover { border: 1.5px dashed rgba(215, 176, 106, 0.86); background: rgba(215, 176, 106, 0.07); }',
        '.oe-hover.is-on { display: block; }',
        '.oe-mark { border: 2px solid #d7b06a; box-shadow: 0 0 0 4px rgba(215, 176, 106, 0.2), 0 0 20px rgba(215, 176, 106, 0.12); background: rgba(215, 176, 106, 0.06); }',
        '.oe-mark.is-on { display: block; }',
        '.oe-mark.is-tapped { animation: oe-wand 760ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }',
        '.oe-mark.is-tapped::after { content: "\\2726"; position: absolute; right: -13px; top: -18px; color: #e6c486; font-size: 21px; line-height: 1; text-shadow: 0 0 12px rgba(230, 196, 134, 0.85); animation: oe-spark 760ms ease-out both; }',
        '@keyframes oe-wand { 0% { box-shadow: 0 0 0 0 rgba(230, 196, 134, 0.78), 0 0 0 0 rgba(215, 176, 106, 0.38); } 35% { box-shadow: 0 0 0 9px rgba(215, 176, 106, 0.26), 0 0 34px 12px rgba(215, 176, 106, 0.3); } 100% { box-shadow: 0 0 0 4px rgba(215, 176, 106, 0.2), 0 0 0 0 rgba(215, 176, 106, 0); } }',
        '@keyframes oe-spark { 0% { opacity: 0; transform: translate(-5px, 8px) scale(0.5) rotate(-18deg); } 35% { opacity: 1; transform: translate(0, 0) scale(1.2) rotate(8deg); } 100% { opacity: 0; transform: translate(8px, -10px) scale(0.7) rotate(22deg); } }',
        '.oe-panel { position: fixed; top: 16px; right: 16px; width: 360px; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); display: flex; flex-direction: column; pointer-events: auto; overflow: hidden; border: 1px solid #2c2922; border-radius: 16px; background: radial-gradient(120% 70% at 50% 0%, #15161d 0%, #0c0d11 62%); color: #ece6da; box-shadow: 0 22px 60px rgba(0, 0, 0, 0.52), 0 2px 8px rgba(0, 0, 0, 0.35); }',
        '.oe-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; padding: 13px 13px 10px 14px; border-bottom: 1px solid #1f2027; }',
        '.oe-brand { display: flex; align-items: flex-start; gap: 9px; min-width: 0; }',
        '.oe-brand svg { flex: 0 0 auto; display: block; margin-top: 1px; }',
        '.oe-name { margin: 0; color: #ece6da; font: 600 18px/1.1 Georgia, "Times New Roman", serif; letter-spacing: 0.01em; }',
        '.oe-status { display: block; margin: 3px 0 0; color: #a39c8f; font-size: 11.5px; line-height: 1.35; }',
        '.oe-head-actions { display: flex; align-items: center; gap: 5px; flex: 0 0 auto; }',
        '.oe-head-actions button { min-height: 26px; border: 1px solid #2a2721; border-radius: 999px; background: transparent; color: #a39c8f; font: inherit; font-size: 11px; padding: 0 8px; cursor: pointer; }',
        '.oe-head-actions button:hover { border-color: #d7b06a; color: #ece6da; }',
        '.oe-close { width: 26px; padding: 0 !important; font-size: 16px !important; line-height: 1 !important; }',
        '.oe-help { margin: 0; padding: 10px 14px 0; color: #b9b1a2; font-size: 12px; line-height: 1.5; }',
        '.oe-summary { margin: 8px 14px 0; color: #d7b06a; font-size: 11px; font-weight: 650; letter-spacing: 0.02em; }',
        '.oe-feed { display: flex; flex-direction: column; gap: 9px; min-height: 0; margin: 9px 10px 0; padding: 0 4px 4px; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #34322c transparent; }',
        '.oe-feed::-webkit-scrollbar { width: 8px; } .oe-feed::-webkit-scrollbar-thumb { background: #34322c; border-radius: 8px; }',
        '.oe-empty { margin: 6px 4px 10px; padding: 16px 12px; border: 1px dashed #2a2721; border-radius: 12px; color: #a39c8f; font-size: 12.5px; text-align: center; }',
        '.oe-card { flex: 0 0 auto; padding: 11px 12px 10px; border: 1px solid #24252c; border-radius: 12px; background: #13151b; transition: border-color 180ms ease, opacity 180ms ease, background 180ms ease; touch-action: pan-y; cursor: grab; user-select: none; }',
        '.oe-card.is-dragging { cursor: grabbing; transition: none; }',
        '.oe-card.is-kept { border-color: rgba(215, 176, 106, 0.72); background: #15171d; }',
        '.oe-card.is-dropped { opacity: 0.48; border-color: #202127; background: #0e0f13; }',
        '.oe-card-title { margin: 0; color: #ece6da; font-size: 13.5px; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }',
        '.oe-card-url { margin: 4px 0 0; color: #9a9385; font: 11px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; overflow-wrap: anywhere; }',
        '.oe-card-plain { margin: 4px 0 0; color: #7d776c; font-size: 11px; line-height: 1.4; }',
        '.oe-card-meta { margin-top: 7px; }',
        '.oe-state { display: inline-block; color: #7d776c; font-size: 10.5px; font-weight: 650; letter-spacing: 0.04em; text-transform: uppercase; }',
        '.oe-card.is-kept .oe-state { color: #d7b06a; }',
        '.oe-card-actions { display: flex; gap: 6px; margin-top: 8px; }',
        '.oe-card-actions button { min-height: 28px; padding: 0 10px; border: 1px solid #2a2721; border-radius: 8px; background: #171922; color: #d8cfbd; font: inherit; font-size: 11.5px; cursor: pointer; }',
        '.oe-card-actions button:hover { border-color: #4a4437; background: #1c1f28; color: #ece6da; }',
        '.oe-card-actions button[data-oe-copy] { margin-left: auto; border-color: rgba(215, 176, 106, 0.55); color: #d7b06a; }',
        '.oe-card-actions button.is-copied { border-color: #d7b06a; background: #d7b06a; color: #17120a; }',
        '.oe-tip { margin: 9px 14px 11px; color: #7d776c; font-size: 10.5px; line-height: 1.45; }',
        'button:focus-visible { outline: 2px solid #d7b06a; outline-offset: 2px; }',
        '@media (max-width: 680px) { .oe-panel { top: auto; left: 8px; right: 8px; bottom: 8px; width: auto; max-height: min(58vh, 540px); border-radius: 14px; } }',
        '@media (prefers-reduced-motion: reduce) { .oe-mark.is-tapped, .oe-mark.is-tapped::after { animation: none; } .oe-card { transition: none; } }'
      ].join('\n');
      shadow.appendChild(style);
      ['click', 'pointerdown', 'keydown', 'contextmenu'].forEach(function (name) {
        shadow.addEventListener(name, function (event) { event.stopPropagation(); });
      });

      const layer = document.createElement('div');
      layer.className = 'oe-layer';

      const hover = document.createElement('div');
      hover.className = 'oe-hover';
      hover.setAttribute('aria-hidden', 'true');
      layer.appendChild(hover);

      const mark = document.createElement('div');
      mark.className = 'oe-mark';
      mark.setAttribute('aria-hidden', 'true');
      layer.appendChild(mark);

      const panel = document.createElement('section');
      panel.className = 'oe-panel';
      panel.setAttribute('role', 'region');
      panel.setAttribute('aria-label', 'Odin\'s Eye card feed');
      panel.dataset.oePanel = 'on';

      const head = document.createElement('header');
      head.className = 'oe-head';
      const brand = document.createElement('div');
      brand.className = 'oe-brand';
      brand.innerHTML = '<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true" focusable="false"><rect x="1" y="1" width="30" height="30" rx="7" fill="#12141a"></rect><path d="M5.5 16C9.2 10.9 12.8 9 16 9s6.8 1.9 10.5 7C22.8 21.1 19.2 23 16 23s-6.8-1.9-10.5-7Z" fill="#0d0e12" stroke="#d7b06a" stroke-width="1.9" stroke-linejoin="round"></path><circle cx="16" cy="16" r="3.7" fill="#d7b06a"></circle><circle cx="16" cy="16" r="1.6" fill="#12141a"></circle></svg>';
      const brandText = document.createElement('div');
      const name = document.createElement('p');
      name.className = 'oe-name';
      name.textContent = 'Odin\'s Eye';
      const status = document.createElement('span');
      status.className = 'oe-status';
      status.dataset.oeStatus = 'on';
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      status.textContent = 'Pick mode is on. Click a link on the page.';
      brandText.appendChild(name);
      brandText.appendChild(status);
      brand.appendChild(brandText);
      head.appendChild(brand);

      const headActions = document.createElement('div');
      headActions.className = 'oe-head-actions';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.dataset.oeToggle = 'on';
      toggle.textContent = 'Stop picking';
      toggle.setAttribute('aria-pressed', 'true');
      toggle.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        if (state.picking) stopPicking('Picking is off. Your cards stay here.');
        else resumePicking();
      });
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'oe-close';
      closeBtn.dataset.oeClose = 'on';
      closeBtn.setAttribute('aria-label', 'Close Odin\'s Eye');
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        close();
      });
      headActions.appendChild(toggle);
      headActions.appendChild(closeBtn);
      head.appendChild(headActions);
      panel.appendChild(head);

      const help = document.createElement('p');
      help.className = 'oe-help';
      help.dataset.oeHelp = 'on';
      panel.appendChild(help);

      const summary = document.createElement('p');
      summary.className = 'oe-summary';
      summary.dataset.oeSummary = 'on';
      summary.textContent = 'No cards yet';
      panel.appendChild(summary);

      const feed = document.createElement('div');
      feed.className = 'oe-feed';
      feed.dataset.oeFeed = 'on';
      panel.appendChild(feed);

      const tip = document.createElement('p');
      tip.className = 'oe-tip';
      tip.textContent = 'Swipe a card right or tap Keep. Swipe left or tap Drop. Tap Copy to copy a link.';
      panel.appendChild(tip);

      layer.appendChild(panel);
      shadow.appendChild(layer);

      state.host = host;
      state.shadow = shadow;
      state.els = {
        panel: panel,
        hover: hover,
        mark: mark,
        status: status,
        help: help,
        summary: summary,
        feed: feed,
        toggle: toggle
      };
      (document.body || document.documentElement).appendChild(host);
      setModeUi();
      renderFeed();

      window.addEventListener('click', onClick, true);
      window.addEventListener('contextmenu', onContextMenu, true);
      window.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('mousemove', onMove, true);
      window.addEventListener('scroll', onScrollOrResize, true);
      window.addEventListener('resize', onScrollOrResize, true);
      document.addEventListener('mouseleave', onMouseLeave, true);
    }

    mount();

    return {
      resume: resumePicking,
      stop: stopPicking,
      close: close,
      isPicking: function () { return state.picking; },
      getItems: function () {
        return state.items.map(function (item) {
          return { id: item.id, kind: item.kind, title: item.title, url: item.url, site: item.site, state: item.state };
        });
      }
    };
  }

  function start() {
    if (current) {
      if (!current.isPicking()) current.resume();
      return current;
    }
    current = createPicker();
    return current;
  }

  function stop() {
    if (current) current.stop();
  }

  function close() {
    if (current) current.close();
  }

  return {
    start: start,
    stop: stop,
    close: close,
    isPicking: function () { return !!current && current.isPicking(); },
    getItems: function () { return current ? current.getItems() : []; }
  };
});
