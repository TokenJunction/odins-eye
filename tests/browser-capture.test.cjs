// Copyright (c) 2026 Token Junction LLC. All rights reserved.

/*
 * Real browser tests for left-click capture.
 *
 * The tests unzip the published Chrome/Edge package (dist/odins-eye-0.1.0.zip),
 * load the shipped link-cleaner.js and picker.js from that unzipped build into
 * a real Chromium page, and click real elements with the mouse. They check:
 *   - a normal link, a button-styled link, a link inside a paragraph, an image
 *     link with no text and a plain element all pick the right element;
 *   - the gold outline lands over the picked element;
 *   - the right href (cleaned) or plain text is captured;
 *   - the page never navigates and the page's own click handlers do not run;
 *   - Copy puts the link on the real clipboard and shows "Copied";
 *   - swipe and tap Keep/Drop work, and feed clicks never navigate;
 *   - Escape and a right click stop picking.
 *
 * Run: node --test web-extensions/odins-eye/tests/browser-capture.test.cjs
 * Needs the Playwright Chromium browser: npx playwright install chromium
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const ZIP = path.join(ROOT, 'dist', 'odins-eye-0.1.0.zip');
const FIXTURES = path.join(__dirname, 'fixtures');

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const name = path.basename(urlPath === '/' ? '/pick-test.html' : urlPath);
      const file = path.join(FIXTURES, name);
      if (!fs.existsSync(file)) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(fs.readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function shadowState(page) {
  return page.evaluate(() => {
    const host = document.getElementById('odins-eye-collector');
    const shadow = host && host.shadowRoot;
    if (!shadow) return { hasHost: false };
    const mark = shadow.querySelector('[data-oe-mark]');
    const markBox = mark ? (() => {
      const r = mark.getBoundingClientRect();
      const cs = getComputedStyle(mark);
      return {
        x: r.x, y: r.y, width: r.width, height: r.height,
        display: cs.display,
        border: cs.borderTopColor,
        tapped: mark.classList.contains('is-tapped')
      };
    })() : null;
    return {
      hasHost: true,
      picking: shadow.querySelector('[data-oe-panel]').dataset.picking === 'on',
      mark: markBox,
      status: shadow.querySelector('[data-oe-status]').textContent,
      summary: shadow.querySelector('[data-oe-summary]').textContent,
      anchors: shadow.querySelectorAll('a').length,
      cards: [...shadow.querySelectorAll('[data-oe-card]')].map((card) => ({
        id: card.dataset.oeId,
        kind: card.dataset.oeKind,
        state: card.dataset.oeState,
        title: card.querySelector('[data-oe-card-title]').textContent,
        url: card.querySelector('[data-oe-card-url]') ? card.querySelector('[data-oe-card-url]').textContent : '',
        plain: card.querySelector('[data-oe-card-plain]') ? card.querySelector('[data-oe-card-plain]').textContent : '',
        stateLabel: card.querySelector('[data-oe-state-label]').textContent,
        copyText: card.querySelector('[data-oe-copy]').textContent
      }))
    };
  });
}

function assertMarkCovers(mark, box, label) {
  assert.ok(mark, label + ': gold outline is shown');
  assert.notEqual(mark.display, 'none', label + ': outline is visible');
  assert.match(mark.border, /215,\s*176,\s*106/, label + ': outline uses the gold accent');
  assert.ok(mark.x <= box.x + 1.5, label + ': outline starts left of the element');
  assert.ok(mark.y <= box.y + 1.5, label + ': outline starts above the element');
  assert.ok(mark.x + mark.width >= box.x + box.width - 1.5, label + ': outline covers the right edge');
  assert.ok(mark.y + mark.height >= box.y + box.height - 1.5, label + ': outline covers the bottom edge');
  assert.ok(mark.width <= box.width + 20 && mark.height <= box.height + 20, label + ': outline hugs the element');
}

test('published zip build: real clicks pick every element type, never navigate, and Copy uses the clipboard', async (t) => {
  assert.ok(fs.existsSync(ZIP), 'Run node tools/package.mjs first: ' + ZIP + ' is missing');
  const unpacked = fs.mkdtempSync(path.join(os.tmpdir(), 'odins-eye-browser-'));
  execFileSync('unzip', ['-q', ZIP, '-d', unpacked]);
  const server = await startServer();
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  t.after(async () => {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(unpacked, { recursive: true, force: true });
  });

  await page.goto(base + '/pick-test.html', { waitUntil: 'domcontentloaded' });
  const startUrl = page.url();
  await page.evaluate(() => {
    window.__pageClicks = 0;
    document.querySelectorAll('a').forEach((anchor) => anchor.addEventListener('click', () => { window.__pageClicks += 1; }));
  });

  // Load only the scripts shipped inside the published zip.
  await page.addScriptTag({ path: path.join(unpacked, 'link-cleaner.js') });
  await page.addScriptTag({ path: path.join(unpacked, 'picker.js') });
  await page.evaluate(() => { window.OdinsEyePicker.start(); });
  assert.equal(await page.evaluate(() => window.OdinsEyePicker.isPicking()), true, 'pick mode starts on');

  const cases = [
    {
      selector: '#normal-link',
      expect: { kind: 'link', title: 'Normal link to the guide', url: 'https://example.org/normal' }
    },
    {
      selector: '#styled-link',
      expect: { kind: 'link', title: 'Button styled link', url: 'https://example.org/button' }
    },
    {
      selector: '#inline-link',
      expect: { kind: 'link', title: 'a story link inside a paragraph', url: 'https://example.org/story' }
    },
    {
      selector: '#photo',
      expect: { kind: 'link', title: 'Photo', url: 'https://example.org/photo' },
      covers: '#image-link'
    },
    {
      selector: '#plain',
      expect: { kind: 'element', title: 'A plain block of text with no link.', url: '' }
    }
  ];

  for (const item of cases) {
    const before = await page.evaluate(() => window.OdinsEyePicker.getItems().length);
    await page.locator(item.selector).click();
    await page.waitForTimeout(40);
    assert.equal(page.url(), startUrl, item.selector + ': click did not navigate');
    assert.equal(await page.evaluate(() => window.__pageClicks), 0, item.selector + ': page click handler did not run');

    const items = await page.evaluate(() => window.OdinsEyePicker.getItems());
    assert.equal(items.length, before + 1, item.selector + ': one new card was added');
    const captured = items[items.length - 1];
    assert.equal(captured.kind, item.expect.kind, item.selector + ': card kind');
    assert.equal(captured.title, item.expect.title, item.selector + ': card title');
    assert.equal(captured.url, item.expect.url, item.selector + ': captured href or empty for a plain element');
    assert.equal(captured.state, 'new', item.selector + ': new card starts as new');

    const targetBox = await page.locator(item.covers || item.selector).boundingBox();
    const view = await shadowState(page);
    assertMarkCovers(view.mark, targetBox, item.selector);
    assert.equal(view.mark.tapped, true, item.selector + ': gold wand tap animation starts');
    assert.equal(view.anchors, 0, 'the feed is plain text and holds no links');
  }

  // A link far below the fold: click it near the bottom edge, then the picker
  // scrolls it into view and outlines it.
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    const el = document.getElementById('far-link');
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top - window.innerHeight + 44);
  });
  const farBefore = await page.evaluate(() => window.scrollY);
  const farBox = await page.locator('#far-link').boundingBox();
  assert.ok(farBox && farBox.y > 0 && farBox.y < 800, 'far link starts inside the bottom edge of the viewport');
  await page.mouse.click(farBox.x + farBox.width / 2, farBox.y + farBox.height / 2);
  await page.waitForTimeout(40);
  const farAfter = await page.evaluate(() => window.scrollY);
  assert.ok(farAfter > farBefore + 100, 'the picker scrolled the far link into view');
  const farItems = await page.evaluate(() => window.OdinsEyePicker.getItems());
  const farItem = farItems[farItems.length - 1];
  assert.equal(farItem.url, 'https://example.org/far');
  assert.equal(farItem.title, 'A link far down the page');
  const farView = await shadowState(page);
  assertMarkCovers(farView.mark, await page.locator('#far-link').boundingBox(), 'far link');
  assert.equal(page.url(), startUrl, 'far link click did not navigate');

  // Copy every link card: the real clipboard holds the cleaned link and the
  // button says "Copied".
  const linkItems = farItems.filter((item) => item.kind === 'link');
  assert.equal(linkItems.length, 5, 'five links were captured');
  for (const item of linkItems) {
    const card = page.locator('[data-oe-id="' + item.id + '"]');
    await card.locator('[data-oe-copy]').click();
    await page.waitForTimeout(60);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), item.url, 'clipboard holds ' + item.url);
    assert.equal((await card.locator('[data-oe-copy]').textContent()).trim(), 'Copied', 'button says Copied');
    const view = await shadowState(page);
    assert.match(view.status, /Copied\./, 'status says Copied');
    assert.equal(page.url(), startUrl, 'Copy never navigates');
  }

  // Plain text cards copy their text and stay on the page.
  const plainItem = farItems.find((item) => item.kind === 'element');
  const plainCard = page.locator('[data-oe-id="' + plainItem.id + '"]');
  await plainCard.locator('[data-oe-copy]').click();
  await page.waitForTimeout(60);
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), plainItem.title);
  assert.equal((await plainCard.locator('[data-oe-copy]').textContent()).trim(), 'Copied');

  // Swipe right keeps a card, swipe left drops a card. Keep and Drop taps work.
  const normalItem = linkItems.find((item) => item.url === 'https://example.org/normal');
  const normalCard = page.locator('[data-oe-id="' + normalItem.id + '"]');
  await normalCard.scrollIntoViewIfNeeded();
  let box = await normalCard.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 130, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(50);
  assert.equal(await normalCard.getAttribute('data-oe-state'), 'kept', 'swipe right keeps the card');
  assert.equal((await normalCard.locator('[data-oe-state-label]').textContent()).trim(), 'Kept');

  const styledItem = linkItems.find((item) => item.url === 'https://example.org/button');
  const styledCard = page.locator('[data-oe-id="' + styledItem.id + '"]');
  await styledCard.scrollIntoViewIfNeeded();
  box = await styledCard.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 130, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(50);
  assert.equal(await styledCard.getAttribute('data-oe-state'), 'dropped', 'swipe left drops the card');
  assert.equal((await styledCard.locator('[data-oe-state-label]').textContent()).trim(), 'Dropped');

  const inlineItem = linkItems.find((item) => item.url === 'https://example.org/story');
  const inlineCard = page.locator('[data-oe-id="' + inlineItem.id + '"]');
  await inlineCard.scrollIntoViewIfNeeded();
  await inlineCard.locator('[data-oe-keep]').click();
  assert.equal(await inlineCard.getAttribute('data-oe-state'), 'kept', 'Keep tap keeps the card');
  const imageItem = linkItems.find((item) => item.url === 'https://example.org/photo');
  const imageCard = page.locator('[data-oe-id="' + imageItem.id + '"]');
  await imageCard.scrollIntoViewIfNeeded();
  await imageCard.locator('[data-oe-drop]').click();
  assert.equal(await imageCard.getAttribute('data-oe-state'), 'dropped', 'Drop tap drops the card');
  assert.equal(page.url(), startUrl, 'feed button clicks never navigate');
  const summary = (await shadowState(page)).summary;
  assert.match(summary, /2 kept/, 'summary counts kept cards');
  assert.match(summary, /2 dropped/, 'summary counts dropped cards');

  // Right click cancels picking and hides the gold outline; cards stay.
  await page.mouse.click(640, 500, { button: 'right' });
  await page.waitForTimeout(40);
  let view = await shadowState(page);
  assert.equal(view.picking, false, 'right click stops picking');
  assert.equal(view.mark, null, 'gold outline clears when picking stops');
  assert.equal((await page.evaluate(() => window.OdinsEyePicker.isPicking())), false);
  assert.equal(view.cards.length, 6, 'cards stay in the feed after cancel');
  await page.locator('#plain').click();
  await page.waitForTimeout(40);
  assert.equal((await page.evaluate(() => window.OdinsEyePicker.getItems())).length, 6, 'clicks do not capture after cancel');
  assert.equal(page.url(), startUrl, 'cancel keeps the page in place');

  // Pick more, then Escape cancels. Cards stay.
  await page.locator('[data-oe-toggle]').click();
  assert.equal(await page.evaluate(() => window.OdinsEyePicker.isPicking()), true, 'Pick more resumes pick mode');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(40);
  view = await shadowState(page);
  assert.equal(view.picking, false, 'Escape stops picking');
  assert.equal(view.mark, null, 'Escape clears the outline');
  assert.equal(view.cards.length, 6, 'cards stay after Escape');
  assert.equal(page.url(), startUrl, 'the page never moved');
});
