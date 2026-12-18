/* Copyright (c) 2026 Token Junction LLC. All rights reserved. */

/*
 * Odin's Eye popup.
 * The popup never reads a page on its own. It injects the picker or the reader
 * into the active tab only after the person clicks Pick links or Read all links.
 */

(function () {
  'use strict';

  function init() {
    const api = globalThis.browser || globalThis.chrome || {};
    const cleaner = globalThis.OdinsEyeCleaner;
    const byId = function (id) { return document.getElementById(id); };

    const els = {
      pick: byId('pick'),
      scan: byId('scan'),
      openPanel: byId('open-panel'),
      intro: byId('intro'),
      message: byId('message'),
      messageText: byId('message-text'),
      results: byId('results'),
      counts: byId('counts'),
      selectAllWrap: byId('select-all-wrap'),
      selectAll: byId('select-all'),
      tools: byId('result-tools'),
      filter: byId('filter'),
      list: byId('link-list'),
      noMatch: byId('no-match'),
      emptyState: byId('empty-state'),
      actionNote: byId('action-note'),
      copyAll: byId('copy-all'),
      copySelected: byId('copy-selected'),
      copyMarkdown: byId('copy-markdown'),
      downloadCsv: byId('download-csv'),
      downloadJson: byId('download-json')
    };

    if (!els.scan || !els.pick || !cleaner) return;

    const state = {
      found: 0,
      links: [],
      selected: new Set(),
      query: '',
      busy: false,
      noteTimer: 0
    };

    function setNote(text) {
      if (state.noteTimer) {
        clearTimeout(state.noteTimer);
        state.noteTimer = 0;
      }
      els.actionNote.textContent = text || '';
      if (text) {
        state.noteTimer = setTimeout(function () {
          els.actionNote.textContent = '';
          state.noteTimer = 0;
        }, 2200);
      }
    }

    function showMessage(text, kind) {
      els.intro.hidden = true;
      els.results.hidden = true;
      els.message.hidden = false;
      els.message.dataset.kind = kind || 'info';
      els.messageText.textContent = text;
    }

    function hideMessage() {
      els.message.hidden = true;
      els.messageText.textContent = '';
      delete els.message.dataset.kind;
    }

    function setBusy(busy) {
      state.busy = busy;
      els.pick.disabled = !!busy;
      els.scan.disabled = !!busy;
      els.pick.textContent = busy === 'pick' ? 'Starting…' : 'Pick links on this page';
      els.scan.textContent = busy === 'scan' ? 'Reading this page…' : 'Read all links';
      els.pick.setAttribute('aria-busy', busy === 'pick' ? 'true' : 'false');
      els.scan.setAttribute('aria-busy', busy === 'scan' ? 'true' : 'false');
    }

    function safeHref(url) {
      return /^(?:https?:\/\/|mailto:)/i.test(String(url || '')) ? String(url) : '';
    }

    function sanitizeLinks(links) {
      const out = [];
      if (!Array.isArray(links)) return out;
      for (let i = 0; i < links.length; i += 1) {
        const item = links[i];
        if (!item || typeof item !== 'object') continue;
        const url = safeHref(item.url);
        if (!url) continue;
        const title = String(item.title || '').trim() || cleaner.titleFromUrl(url) || url;
        const site = String(item.site || '').trim() || cleaner.siteFromUrl(url);
        out.push({ title: title, url: url, site: site });
      }
      return out;
    }

    function toneFor(text) {
      const value = String(text || '');
      let hash = 0;
      for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) % 9973;
      return hash % 6;
    }

    function initialFor(link) {
      const site = String(link.site || cleaner.siteFromUrl(link.url) || link.title || '?').replace(/^www\./i, '');
      const match = site.match(/[a-z0-9]/i);
      return match ? match[0].toUpperCase() : '?';
    }

    function filteredIndices() {
      const terms = state.query.split(/\s+/).filter(Boolean);
      const out = [];
      for (let i = 0; i < state.links.length; i += 1) {
        const link = state.links[i];
        if (!terms.length) {
          out.push(i);
          continue;
        }
        const haystack = (link.title + ' ' + link.site + ' ' + link.url).toLowerCase();
        let ok = true;
        for (let t = 0; t < terms.length; t += 1) {
          if (haystack.indexOf(terms[t]) === -1) {
            ok = false;
            break;
          }
        }
        if (ok) out.push(i);
      }
      return out;
    }

    function updateSelectAll() {
      const rows = filteredIndices();
      let checked = 0;
      rows.forEach(function (index) { if (state.selected.has(index)) checked += 1; });
      els.selectAll.disabled = rows.length === 0;
      els.selectAll.checked = rows.length > 0 && checked === rows.length;
      els.selectAll.indeterminate = checked > 0 && checked < rows.length;
    }

    function updateButtons() {
      const total = state.links.length;
      const selected = state.selected.size;
      els.copyAll.disabled = total === 0;
      els.copySelected.disabled = selected === 0;
      els.copyMarkdown.disabled = total === 0;
      els.downloadCsv.disabled = total === 0;
      els.downloadJson.disabled = total === 0;
    }

    function renderList() {
      const rows = filteredIndices();
      els.list.textContent = '';
      els.noMatch.hidden = rows.length > 0;
      rows.forEach(function (index) {
        const link = state.links[index];
        const li = document.createElement('li');
        li.className = 'link-row';
        li.dataset.index = String(index);

        const checkLabel = document.createElement('label');
        checkLabel.className = 'check';
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = state.selected.has(index);
        box.setAttribute('aria-label', 'Select ' + link.title);
        box.addEventListener('change', function () {
          if (box.checked) state.selected.add(index);
          else state.selected.delete(index);
          updateButtons();
          updateSelectAll();
        });
        checkLabel.appendChild(box);

        const chip = document.createElement('span');
        chip.className = 'favicon';
        chip.setAttribute('aria-hidden', 'true');
        chip.dataset.tone = String(toneFor(link.site || link.url));
        chip.textContent = initialFor(link);

        const main = document.createElement('div');
        main.className = 'link-main';

        const anchor = document.createElement('a');
        anchor.className = 'link-title';
        anchor.href = link.url;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.title = link.url;
        anchor.textContent = link.title;

        const meta = document.createElement('div');
        meta.className = 'link-meta';
        const site = document.createElement('span');
        site.className = 'link-site';
        site.textContent = link.site;
        const url = document.createElement('span');
        url.className = 'link-url';
        url.title = link.url;
        url.textContent = link.url;
        meta.appendChild(site);
        meta.appendChild(url);

        main.appendChild(anchor);
        main.appendChild(meta);
        li.appendChild(checkLabel);
        li.appendChild(chip);
        li.appendChild(main);
        els.list.appendChild(li);
      });
    }

    function renderResults() {
      hideMessage();
      els.intro.hidden = true;
      els.results.hidden = false;
      const total = state.links.length;
      els.counts.textContent = 'Found ' + state.found + ' · Kept ' + total;
      const empty = total === 0;
      els.selectAllWrap.hidden = empty;
      els.tools.hidden = empty;
      els.emptyState.hidden = !empty;
      els.list.hidden = empty;
      if (empty) {
        els.list.textContent = '';
        els.noMatch.hidden = true;
        updateButtons();
        return;
      }
      renderList();
      updateButtons();
      updateSelectAll();
    }

    async function copyText(text) {
      if (!text) return false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (error) { /* try the fallback below */ }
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

    function countLabel(count) {
      return count + (count === 1 ? ' link' : ' links');
    }

    async function copyAll() {
      if (!state.links.length) return;
      const ok = await copyText(cleaner.toUrlList(state.links));
      setNote(ok ? 'Copied ' + countLabel(state.links.length) + '.' : 'Could not copy. Select the links and copy them by hand.');
    }

    async function copySelected() {
      const picked = state.links.filter(function (_, index) { return state.selected.has(index); });
      if (!picked.length) return;
      const ok = await copyText(cleaner.toUrlList(picked));
      setNote(ok ? 'Copied ' + countLabel(picked.length) + '.' : 'Could not copy. Select the links and copy them by hand.');
    }

    async function copyMarkdown() {
      if (!state.links.length) return;
      const ok = await copyText(cleaner.toMarkdown(state.links));
      setNote(ok ? 'Copied ' + countLabel(state.links.length) + ' as Markdown.' : 'Could not copy. Select the links and copy them by hand.');
    }

    function download(filename, mime, text) {
      const blob = new Blob([text], { type: mime });
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(function () { URL.revokeObjectURL(href); }, 1000);
    }

    function downloadCsv() {
      if (!state.links.length) return;
      download('odins-eye-links.csv', 'text/csv;charset=utf-8', '\uFEFF' + cleaner.toCsv(state.links));
      setNote('Downloaded CSV.');
    }

    function downloadJson() {
      if (!state.links.length) return;
      download('odins-eye-links.json', 'application/json', cleaner.toJson(state.links));
      setNote('Downloaded JSON.');
    }

    async function activeTab() {
      try {
        const tabs = await api.tabs.query({ active: true, lastFocusedWindow: true });
        return tabs && tabs[0] ? tabs[0] : null;
      } catch (error) {
        return null;
      }
    }

    async function usableTab() {
      const tab = await activeTab();
      if (!tab || typeof tab.id !== 'number') {
        showMessage("Odin's Eye cannot read this tab. Open a normal web page and try again.", 'blocked');
        return null;
      }
      const blocked = cleaner.blockedPageReason(tab.url || '');
      if (blocked) {
        showMessage(blocked, 'blocked');
        return null;
      }
      if (!api.scripting || typeof api.scripting.executeScript !== 'function') {
        showMessage("Odin's Eye cannot read pages in this browser window.", 'error');
        return null;
      }
      return tab;
    }

    async function runPick() {
      if (state.busy) return;
      setNote('');
      hideMessage();
      const tab = await usableTab();
      if (!tab) return;
      setBusy('pick');
      els.intro.hidden = true;
      els.results.hidden = true;
      els.message.hidden = false;
      els.message.dataset.kind = 'loading';
      els.messageText.textContent = 'Turning on pick mode…';
      try {
        await api.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['link-cleaner.js', 'picker.js']
        });
        const injected = await api.scripting.executeScript({
          target: { tabId: tab.id },
          func: function () {
            if (!globalThis.OdinsEyePicker) return false;
            globalThis.OdinsEyePicker.start();
            return true;
          }
        });
        const ok = !!(injected && injected[0] && injected[0].result);
        if (!ok) throw new Error('picker-not-ready');
        els.message.dataset.kind = 'info';
        els.messageText.textContent = "Pick mode is on. Click a link on the page. It lands in a card feed. Press Esc or right click to stop. You never leave the page.";
      } catch (error) {
        showMessage("Odin's Eye cannot turn on pick mode on this page. Some sites, browser pages and stores block extensions. Reload the page and try again.", 'error');
      } finally {
        setBusy(null);
      }
    }

    async function runScan() {
      if (state.busy) return;
      setNote('');
      hideMessage();
      const tab = await usableTab();
      if (!tab) return;
      setBusy('scan');
      els.intro.hidden = true;
      els.results.hidden = true;
      els.message.hidden = false;
      els.message.dataset.kind = 'loading';
      els.messageText.textContent = 'Reading this page…';
      try {
        await api.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['link-cleaner.js', 'scanner.js']
        });
        const injected = await api.scripting.executeScript({
          target: { tabId: tab.id },
          func: function () { return globalThis.OdinsEyeScanner.scan(); }
        });
        const data = injected && injected[0] && injected[0].result;
        if (!data || !Array.isArray(data.links)) throw new Error('empty-result');
        const links = sanitizeLinks(data.links);
        state.links = links;
        state.found = Math.max(Number(data.found) || 0, links.length);
        state.selected = new Set(links.map(function (_, index) { return index; }));
        state.query = '';
        els.filter.value = '';
        renderResults();
        setNote('');
      } catch (error) {
        showMessage("Odin's Eye cannot read this page. Some sites, browser pages and stores block extensions. Reload the tab and try again.", 'error');
      } finally {
        setBusy(null);
      }
    }

    async function openSidePanel() {
      try {
        const tab = await activeTab();
        if (!tab || typeof tab.windowId !== 'number') return;
        await api.sidePanel.open({ windowId: tab.windowId });
        window.close();
      } catch (error) {
        setNote("Use the browser side panel menu to open Odin's Eye.");
      }
    }

    function setupPanelButton() {
      const canOpen = !!(api.sidePanel && typeof api.sidePanel.open === 'function');
      els.openPanel.hidden = !canOpen;
      if (canOpen) els.openPanel.addEventListener('click', openSidePanel);
    }

    els.pick.addEventListener('click', runPick);
    els.scan.addEventListener('click', runScan);
    els.filter.addEventListener('input', function () {
      state.query = els.filter.value.trim().toLowerCase();
      renderList();
      updateSelectAll();
      setNote('');
    });
    els.selectAll.addEventListener('change', function () {
      const rows = filteredIndices();
      if (els.selectAll.checked) rows.forEach(function (index) { state.selected.add(index); });
      else rows.forEach(function (index) { state.selected.delete(index); });
      renderList();
      updateButtons();
      updateSelectAll();
    });
    els.copyAll.addEventListener('click', copyAll);
    els.copySelected.addEventListener('click', copySelected);
    els.copyMarkdown.addEventListener('click', copyMarkdown);
    els.downloadCsv.addEventListener('click', downloadCsv);
    els.downloadJson.addEventListener('click', downloadJson);

    updateButtons();
    setupPanelButton();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
