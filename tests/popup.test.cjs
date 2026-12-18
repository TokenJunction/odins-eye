// Copyright (c) 2026 Token Junction LLC. All rights reserved.

// Popup tests in jsdom with a stub chrome API. No browser is needed.

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const FOLDER = path.join(__dirname, '..', 'extension');
const read = (name) => fs.readFileSync(path.join(FOLDER, name), 'utf8');
const tick = (ms) => new Promise((resolve) => setTimeout(resolve, ms || 15));

const SAMPLE = {
  found: 12,
  kept: 3,
  links: [
    { title: 'Y Combinator SAFE templates', url: 'https://ycombinator.com/documents', site: 'ycombinator.com' },
    { title: 'Sequoia business plan guide', url: 'https://sequoiacap.com/article/writing-a-business-plan', site: 'sequoiacap.com' },
    { title: 'Kickstarter creator handbook', url: 'https://kickstarter.com/help/handbook', site: 'kickstarter.com' }
  ]
};

async function openPopup(options) {
  const opts = options || {};
  const html = read('popup.html').replace(/<script[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'https://example.test/popup.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const win = dom.window;
  const calls = { query: [], executeScript: [], clipboard: [], downloads: [], sidePanel: [], closed: 0 };
  const tab = Object.prototype.hasOwnProperty.call(opts, 'tab') ? opts.tab : { id: 7, windowId: 3, url: 'https://example.com/article' };

  win.chrome = {
    tabs: {
      query: async (spec) => {
        calls.query.push(spec);
        return tab ? [tab] : [];
      }
    },
    scripting: {
      executeScript: async (spec) => {
        calls.executeScript.push(spec);
        if (opts.injectError) throw new Error(opts.injectError);
        if (spec.files) return [];
        if (spec.func && /OdinsEyePicker/.test(String(spec.func))) {
          return [{ result: opts.pickResult !== undefined ? opts.pickResult : true }];
        }
        return [{ result: opts.scanResult !== undefined ? opts.scanResult : SAMPLE }];
      }
    }
  };
  if (!opts.noSidePanel) {
    win.chrome.sidePanel = {
      open: async (spec) => { calls.sidePanel.push(spec); }
    };
  }
  Object.defineProperty(win.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text) => { calls.clipboard.push(text); } }
  });
  const OriginalBlob = win.Blob;
  win.Blob = function (parts, blobOptions) {
    const blob = new OriginalBlob(parts, blobOptions);
    blob.testText = parts.map(String).join('');
    return blob;
  };
  win.URL.createObjectURL = (blob) => {
    calls.downloads.push({ blob, filename: '', href: '' });
    return 'blob:test-' + calls.downloads.length;
  };
  win.URL.revokeObjectURL = () => {};
  win.HTMLAnchorElement.prototype.click = function () {
    if (this.download && calls.downloads.length) {
      calls.downloads[calls.downloads.length - 1].filename = this.download;
      calls.downloads[calls.downloads.length - 1].href = this.href;
    }
  };
  win.close = () => { calls.closed += 1; };

  win.eval(read('link-cleaner.js'));
  win.eval(read('popup.js'));
  if (win.document.readyState === 'loading') win.document.dispatchEvent(new win.Event('DOMContentLoaded'));
  await tick();
  return { dom, win, doc: win.document, calls };
}

async function click(win, element) {
  element.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  await tick(25);
}

test('the popup opens ready to pick or read, with the privacy line and no early page read', async () => {
  const { doc, calls } = await openPopup();
  const pick = doc.getElementById('pick');
  const scan = doc.getElementById('scan');
  assert.equal(pick.textContent, 'Pick links on this page');
  assert.equal(pick.className, 'primary');
  assert.equal(scan.textContent, 'Read all links');
  assert.equal(scan.className, 'secondary');
  assert.match(doc.querySelector('.tagline').textContent, /Pick links\. Keep the good ones\./);
  assert.match(doc.getElementById('intro').textContent, /Click Pick links, then click a link on the page\./);
  assert.equal(calls.executeScript.length, 0, 'nothing is injected before the click');
  assert.equal(calls.query.length, 0, 'the popup does not touch tabs before the click');
  assert.match(doc.querySelector('.privacy').textContent, /Private by design: runs in your browser\. Nothing is sent anywhere\./);
  assert.match(doc.querySelector('.testing').textContent, /Free while in testing\. No card\. No account\./);
  assert.match(doc.querySelector('.maker').textContent, /Odin's Eye · ValhallaOS™ by Token Junction/);
  assert.equal(doc.getElementById('results').hidden, true);
  assert.equal(doc.getElementById('intro').hidden, false);
  assert.equal(doc.querySelector('h1').textContent, "Odin's Eye");
});

test('clicking Read all links reads only the active tab and shows counts and cleaned rows', async () => {
  const { win, doc, calls } = await openPopup();
  await click(win, doc.getElementById('scan'));

  assert.equal(JSON.stringify(calls.query), JSON.stringify([{ active: true, lastFocusedWindow: true }]));
  assert.equal(calls.executeScript.length, 2);
  assert.equal(JSON.stringify(calls.executeScript[0]), JSON.stringify({ target: { tabId: 7 }, files: ['link-cleaner.js', 'scanner.js'] }));
  assert.equal(calls.executeScript[1].target.tabId, 7);
  assert.equal(typeof calls.executeScript[1].func, 'function');

  assert.equal(doc.getElementById('results').hidden, false);
  assert.equal(doc.getElementById('counts').textContent, 'Found 12 · Kept 3');
  const rows = doc.querySelectorAll('#link-list .link-row');
  assert.equal(rows.length, 3);

  const first = rows[0];
  const box = first.querySelector('input[type="checkbox"]');
  assert.equal(box.checked, true);
  const title = first.querySelector('.link-title');
  assert.equal(title.textContent, 'Y Combinator SAFE templates');
  assert.equal(title.getAttribute('href'), 'https://ycombinator.com/documents');
  assert.equal(title.getAttribute('title'), 'https://ycombinator.com/documents');
  assert.equal(title.getAttribute('target'), '_blank');
  assert.equal(first.querySelector('.link-site').textContent, 'ycombinator.com');
  const url = first.querySelector('.link-url');
  assert.equal(url.textContent, 'https://ycombinator.com/documents');
  assert.equal(url.getAttribute('title'), 'https://ycombinator.com/documents');
  assert.equal(first.querySelector('.favicon').textContent, 'Y');

  for (const id of ['copy-all', 'copy-selected', 'copy-markdown', 'download-csv', 'download-json']) {
    assert.equal(doc.getElementById(id).disabled, false, id + ' is enabled');
  }
  assert.equal(doc.getElementById('copy-all').textContent, 'Copy all');
  assert.equal(doc.getElementById('copy-selected').textContent, 'Copy selected');
  assert.equal(doc.getElementById('copy-markdown').textContent, 'Copy as Markdown');
  assert.equal(doc.getElementById('download-csv').textContent, 'Download CSV');
  assert.equal(doc.getElementById('download-json').textContent, 'Download JSON');
  assert.equal(doc.getElementById('scan').textContent, 'Read all links');
});

test('copy all, copy selected and copy as Markdown put clean text on the clipboard', async () => {
  const { win, doc, calls } = await openPopup();
  await click(win, doc.getElementById('scan'));
  const boxes = doc.querySelectorAll('#link-list .link-row input[type="checkbox"]');

  boxes[0].checked = false;
  boxes[0].dispatchEvent(new win.Event('change'));
  await click(win, doc.getElementById('copy-selected'));
  assert.equal(calls.clipboard.pop(), 'https://sequoiacap.com/article/writing-a-business-plan\nhttps://kickstarter.com/help/handbook');
  assert.match(doc.getElementById('action-note').textContent, /Copied 2 links\./);

  await click(win, doc.getElementById('copy-all'));
  assert.equal(calls.clipboard.pop(), SAMPLE.links.map((link) => link.url).join('\n'));

  await click(win, doc.getElementById('copy-markdown'));
  assert.equal(calls.clipboard.pop(), [
    '- [Y Combinator SAFE templates](https://ycombinator.com/documents)',
    '- [Sequoia business plan guide](https://sequoiacap.com/article/writing-a-business-plan)',
    '- [Kickstarter creator handbook](https://kickstarter.com/help/handbook)'
  ].join('\n'));
});

test('filter narrows the list, keeps counts, and select-all works on visible rows', async () => {
  const { win, doc } = await openPopup();
  await click(win, doc.getElementById('scan'));
  const filter = doc.getElementById('filter');

  filter.value = 'sequoia';
  filter.dispatchEvent(new win.Event('input'));
  assert.equal(doc.querySelectorAll('#link-list .link-row').length, 1);
  assert.equal(doc.querySelector('#link-list .link-title').textContent, 'Sequoia business plan guide');
  assert.equal(doc.getElementById('counts').textContent, 'Found 12 · Kept 3');
  assert.equal(doc.getElementById('no-match').hidden, true);

  filter.value = 'zzz-nothing';
  filter.dispatchEvent(new win.Event('input'));
  assert.equal(doc.querySelectorAll('#link-list .link-row').length, 0);
  assert.equal(doc.getElementById('no-match').hidden, false);
  assert.equal(doc.getElementById('no-match').textContent, 'No links match your filter.');

  filter.value = 'com';
  filter.dispatchEvent(new win.Event('input'));
  const selectAll = doc.getElementById('select-all');
  assert.equal(doc.querySelectorAll('#link-list .link-row').length, 3);
  selectAll.checked = false;
  selectAll.dispatchEvent(new win.Event('change'));
  assert.equal(doc.getElementById('copy-selected').disabled, true, 'nothing is selected');
  selectAll.checked = true;
  selectAll.dispatchEvent(new win.Event('change'));
  assert.equal(doc.getElementById('copy-selected').disabled, false);
});

test('download CSV and JSON create local files with the kept links', async () => {
  const { win, doc, calls } = await openPopup();
  await click(win, doc.getElementById('scan'));
  await click(win, doc.getElementById('download-csv'));
  await click(win, doc.getElementById('download-json'));
  assert.equal(calls.downloads.length, 2);
  assert.equal(calls.downloads[0].filename, 'odins-eye-links.csv');
  assert.match(calls.downloads[0].blob.type, /^text\/csv/);
  assert.match(calls.downloads[0].blob.testText, /^\uFEFFTitle,URL,Site\r\nY Combinator SAFE templates,https:\/\/ycombinator\.com\/documents,ycombinator\.com\r\n/);
  assert.equal(calls.downloads[1].filename, 'odins-eye-links.json');
  assert.deepEqual(JSON.parse(calls.downloads[1].blob.testText), SAMPLE.links);
});

test('no usable links fails closed with the exact line and zero kept', async () => {
  const { win, doc, calls } = await openPopup({ scanResult: { found: 8, kept: 0, links: [] } });
  await click(win, doc.getElementById('scan'));
  assert.equal(doc.getElementById('results').hidden, false);
  assert.equal(doc.getElementById('counts').textContent, 'Found 8 · Kept 0');
  assert.equal(doc.getElementById('empty-state').hidden, false);
  assert.equal(doc.getElementById('empty-state').textContent, 'No usable links on this page');
  assert.equal(doc.getElementById('link-list').hidden, true);
  assert.equal(doc.querySelectorAll('#link-list .link-row').length, 0);
  assert.equal(doc.getElementById('result-tools').hidden, true);
  assert.equal(calls.clipboard.length, 0);
});

test('blocked pages explain plainly why they cannot be read and never inject', async () => {
  const blocked = [
    [{ id: 1, windowId: 1, url: 'chrome://extensions/' }, /cannot read browser pages/],
    [{ id: 1, windowId: 1, url: 'edge://extensions/' }, /cannot read browser pages/],
    [{ id: 1, windowId: 1, url: 'https://chromewebstore.google.com/detail/abc' }, /Chrome Web Store pages\. Chrome blocks extensions/],
    [{ id: 1, windowId: 1, url: 'https://microsoftedge.microsoft.com/addons/detail/abc' }, /Edge Add-ons pages\. Edge blocks extensions/],
    [{ id: 1, windowId: 1, url: 'file:///home/me/links.html' }, /Allow access to file URLs/]
  ];
  for (const [tab, pattern] of blocked) {
    const { win, doc, calls } = await openPopup({ tab });
    await click(win, doc.getElementById('scan'));
    assert.equal(calls.executeScript.length, 0, tab.url + ' must not be injected');
    assert.equal(doc.getElementById('message').hidden, false);
    assert.match(doc.getElementById('message-text').textContent, pattern);
    assert.equal(doc.getElementById('results').hidden, true);
    assert.equal(doc.getElementById('link-list').hidden, true);
  }
});

test('a failed injection shows a plain message and leaves the button ready', async () => {
  const { win, doc } = await openPopup({ injectError: 'Cannot access contents of url' });
  await click(win, doc.getElementById('scan'));
  assert.equal(doc.getElementById('message').hidden, false);
  assert.match(doc.getElementById('message-text').textContent, /Odin's Eye cannot read this page/);
  assert.equal(doc.getElementById('scan').disabled, false);
  assert.equal(doc.getElementById('scan').textContent, 'Read all links');
});

test('scanner data with unsafe or malformed rows never reaches the list', async () => {
  const { win, doc } = await openPopup({
    scanResult: {
      found: 4,
      kept: 4,
      links: [
        { title: 'Good guide', url: 'https://example.com/good', site: 'example.com' },
        { title: 'Bad script', url: 'javascript:alert(1)', site: 'evil.test' },
        { title: 'Bad data', url: 'data:text/html,oops', site: 'evil.test' }
      ]
    }
  });
  await click(win, doc.getElementById('scan'));
  assert.equal(doc.querySelectorAll('#link-list .link-row').length, 1);
  assert.equal(doc.getElementById('counts').textContent, 'Found 4 · Kept 1');
  assert.equal(doc.querySelector('#link-list a').getAttribute('href'), 'https://example.com/good');
});

test('clicking Pick links injects the picker and starts it on the active tab', async () => {
  const { win, doc, calls } = await openPopup();
  await click(win, doc.getElementById('pick'));
  assert.equal(calls.query.length, 1);
  assert.equal(calls.executeScript.length, 2);
  assert.equal(JSON.stringify(calls.executeScript[0]), JSON.stringify({ target: { tabId: 7 }, files: ['link-cleaner.js', 'picker.js'] }));
  assert.equal(calls.executeScript[1].target.tabId, 7);
  assert.match(String(calls.executeScript[1].func), /OdinsEyePicker/);
  assert.equal(doc.getElementById('message').hidden, false);
  assert.match(doc.getElementById('message-text').textContent, /Pick mode is on\. Click a link on the page\./);
  assert.match(doc.getElementById('message-text').textContent, /You never leave the page\./);
  assert.equal(doc.getElementById('results').hidden, true);
  assert.equal(doc.getElementById('pick').disabled, false);
  assert.equal(doc.getElementById('pick').textContent, 'Pick links on this page');
  assert.equal(doc.getElementById('scan').textContent, 'Read all links');
});

test('Pick links stays off on blocked pages and explains plainly', async () => {
  const { win, doc, calls } = await openPopup({ tab: { id: 3, windowId: 2, url: 'chrome://extensions/' } });
  await click(win, doc.getElementById('pick'));
  assert.equal(calls.executeScript.length, 0, 'blocked page is never injected');
  assert.match(doc.getElementById('message-text').textContent, /cannot read browser pages/);
  assert.equal(doc.getElementById('results').hidden, true);
});

test('a failed picker start shows a plain message and leaves the buttons ready', async () => {
  const { win, doc } = await openPopup({ pickResult: false });
  await click(win, doc.getElementById('pick'));
  assert.match(doc.getElementById('message-text').textContent, /cannot turn on pick mode on this page/);
  assert.equal(doc.getElementById('pick').disabled, false);
  assert.equal(doc.getElementById('scan').disabled, false);
});

test('the side panel button opens the panel when supported and stays hidden when not', async () => {
  const withPanel = await openPopup();
  const button = withPanel.doc.getElementById('open-panel');
  assert.equal(button.hidden, false);
  await click(withPanel.win, button);
  assert.equal(JSON.stringify(withPanel.calls.sidePanel), JSON.stringify([{ windowId: 3 }]));
  assert.equal(withPanel.calls.closed, 1);

  const without = await openPopup({ noSidePanel: true });
  assert.equal(without.doc.getElementById('open-panel').hidden, true);
});
