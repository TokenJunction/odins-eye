// Copyright (c) 2026 Token Junction LLC. All rights reserved.

// Pure-function tests for the Odin's Eye link cleaner.

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const cleaner = require(path.join(__dirname, '..', 'extension', 'link-cleaner.js'));

test('tracking parameters are removed and real parameters are kept in order', () => {
  assert.equal(
    cleaner.cleanUrl('https://www.Example.com/guide/?utm_source=x&b=2&utm_medium=y&a=1&fbclid=abc&gclid=def#top'),
    'https://example.com/guide?a=1&b=2'
  );
  assert.equal(cleaner.cleanUrl('https://example.com/a?utm_campaign=launch&utm_content=hero&ref=abc&mc_cid=1&mc_eid=2'), 'https://example.com/a');
  assert.equal(cleaner.cleanUrl('https://example.com/a?utm_source=x&utm_source=y'), 'https://example.com/a');
  assert.equal(cleaner.cleanUrl('https://example.com/'), 'https://example.com/');
  assert.equal(cleaner.cleanUrl('https://example.com'), 'https://example.com/');
  assert.equal(cleaner.cleanUrl('http://example.com:80/path/'), 'http://example.com/path');
  assert.equal(cleaner.cleanUrl('https://example.com:443/path/'), 'https://example.com/path');
  assert.equal(cleaner.cleanUrl('https://example.com:8443/path/'), 'https://example.com:8443/path');
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id', 'fbclid', 'gclid', 'dclid', 'gbraid', 'msclkid', 'ttclid', 'igshid', 'mc_cid', 'mc_eid', 'mkt_tok', '_hsenc', '_hsmi', 'pk_campaign', 'hsa_cam']) {
    assert.equal(cleaner.isTrackingParam(key), true, key);
  }
  for (const key of ['id', 'page', 'q', 'lang', 'v']) {
    assert.equal(cleaner.isTrackingParam(key), false, key);
  }
});

test('relative links resolve against the page and bad URLs are refused', () => {
  assert.equal(cleaner.cleanUrl('/resources/guide?utm_source=x', 'https://example.com/start/'), 'https://example.com/resources/guide');
  assert.equal(cleaner.cleanUrl('guide.html', 'https://example.com/start/page.html'), 'https://example.com/start/guide.html');
  assert.equal(cleaner.cleanUrl('#section', 'https://example.com/page'), 'https://example.com/page');
  assert.equal(cleaner.cleanUrl('javascript:void(0)', 'https://example.com/'), null);
  assert.equal(cleaner.cleanUrl('mailto:hello@example.com', 'https://example.com/'), null);
  assert.equal(cleaner.cleanUrl('data:text/html,hi', 'https://example.com/'), null);
  assert.equal(cleaner.cleanUrl('tel:+15551234', 'https://example.com/'), null);
  assert.equal(cleaner.cleanUrl('not a url'), null);
  assert.equal(cleaner.cleanUrl('http://['), null);
  assert.equal(cleaner.cleanUrl('', 'https://example.com/'), null);
  assert.equal(cleaner.cleanUrl(null), null);
  assert.equal(cleaner.cleanUrl('https://user:pass@example.com/secret'), null);
});

test('junk URLs are dropped: login, privacy, share, assets and same-page anchors', () => {
  for (const url of [
    'https://example.com/login',
    'https://example.com/account/login?return=/guide',
    'https://login.example.com/',
    'https://example.com/privacy-policy',
    'https://example.com/terms',
    'https://example.com/cookies',
    'https://example.com/share?url=x',
    'https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fexample.com',
    'https://twitter.com/intent/tweet?url=x',
    'https://x.com/intent/tweet?url=x',
    'https://www.linkedin.com/shareArticle?mini=true&url=x',
    'https://api.whatsapp.com/send?text=x',
    'https://cdn.example.com/images/hero.jpg',
    'https://example.com/app.js',
    'https://example.com/site.css',
    'https://accounts.google.com/ServiceLogin'
  ]) {
    assert.equal(cleaner.isJunkUrl(url), true, url);
  }
  for (const url of [
    'https://example.com/guide/start-a-business',
    'https://www.ycombinator.com/documents',
    'https://example.com/files/safe-template.docx',
    'https://example.com/report.pdf',
    'https://grants.gov/'
  ]) {
    assert.equal(cleaner.isJunkUrl(url), false, url);
  }
  assert.equal(cleaner.isSamePage('https://example.com/guide', 'https://www.example.com/guide/?utm_source=x#top'), true);
  assert.equal(cleaner.isSamePage('https://example.com/guide?page=2', 'https://example.com/guide'), false);
  assert.equal(cleaner.isSamePage('https://example.com/other', 'https://example.com/guide'), false);
});

test('junk text and generic text are told apart', () => {
  for (const text of ['Log in', 'Sign in', 'Sign up', 'Share', 'Share on Facebook', 'Share this article', 'Tweet', 'Privacy Policy', 'Terms of Service', 'Cookie policy', 'Back to top', 'Skip to content', 'Open menu', 'Home', 'Toggle navigation']) {
    assert.equal(cleaner.isJunkText(text), true, text);
  }
  for (const text of ['Read more', 'Learn more', 'View details', 'Y Combinator SAFE templates', 'Grants.gov funding opportunities']) {
    assert.equal(cleaner.isJunkText(text), false, text);
  }
  assert.equal(cleaner.isGenericText('Read more'), true);
  assert.equal(cleaner.isGenericText('Read more about SAFE notes'), false);
});

test('mailto links are dropped unless they are useful', () => {
  assert.equal(cleaner.isUsefulMailto('mailto:tips@example.org?subject=Housing%20story%20tip', 'Email the newsroom'), true);
  assert.equal(cleaner.isUsefulMailto('mailto:tips@example.org', 'Email the newsroom about this story'), true);
  assert.equal(cleaner.isUsefulMailto('mailto:letters@example.org', 'Email us'), false);
  assert.equal(cleaner.isUsefulMailto('mailto:hello@example.org', 'Contact'), false);
  assert.equal(cleaner.isUsefulMailto('mailto:?subject=Chat', 'Email'), false);
  assert.equal(cleaner.isUsefulMailto('mailto:not-an-address', 'Email the grants office'), false);
  assert.equal(cleaner.cleanMailto('mailto:tips@example.org?subject=Housing%20tip&utm_source=x'), 'mailto:tips@example.org?subject=Housing%20tip');
});

test('site names and fallback titles come from the URL, never from thin air', () => {
  assert.equal(cleaner.siteFromUrl('https://www.ycombinator.com/documents'), 'ycombinator.com');
  assert.equal(cleaner.siteFromUrl('https://docs.google.com/document/d/abc'), 'docs.google.com');
  assert.equal(cleaner.siteFromUrl('mailto:tips@example.org'), 'example.org');
  assert.equal(cleaner.siteFromUrl('javascript:void(0)'), '');
  assert.equal(cleaner.titleFromUrl('https://example.com/guide/write-a-business-plan'), 'Write a business plan');
  assert.equal(cleaner.titleFromUrl('https://example.com/guide/write-a-business-plan.html'), 'Write a business plan');
  assert.equal(cleaner.titleFromUrl('https://example.com/'), 'example.com');
  assert.equal(cleaner.titleFromUrl('https://example.com/files/safe-template.docx'), 'Safe template');
  assert.equal(cleaner.titleFromUrl('mailto:tips@example.org'), 'tips@example.org');
});

test('extractLinks deduplicates, merges titles, and counts found and kept', () => {
  const candidates = [
    { rawUrl: 'https://www.example.com/guide/start?utm_source=a#one', text: 'How to start a business', context: { inProse: true, inMain: true }, order: 0 },
    { rawUrl: 'https://example.com/guide/start/?utm_source=b&fbclid=c', text: 'How to start a business: full guide', context: { inProse: true, inArticle: true }, order: 1 },
    { rawUrl: 'https://example.com/guide/start?gclid=d', text: 'start', context: { inProse: true }, order: 2 },
    { rawUrl: 'https://example.com/login', text: 'Log in', context: {}, order: 3 },
    { rawUrl: 'https://example.com/other', text: 'Share on Facebook', context: {}, order: 4 },
    { rawUrl: 'https://example.com/third', text: 'Third guide', context: { inNav: true }, order: 5 },
    { rawUrl: '#section', text: 'Read the FAQ', context: { inProse: true }, order: 6 },
    { hidden: true, rawUrl: 'https://example.com/hidden', text: 'Hidden link', context: { hidden: true }, order: 7 }
  ];
  const result = cleaner.extractLinks(candidates, { pageUrl: 'https://example.com/page' });
  assert.equal(result.found, candidates.length);
  assert.equal(result.kept, 1);
  assert.deepEqual(result.links, [
    { title: 'How to start a business: full guide', url: 'https://example.com/guide/start', site: 'example.com' }
  ]);
});

test('ranking puts descriptive article links ahead of thin or noisy ones', () => {
  const result = cleaner.extractLinks([
    { rawUrl: 'https://example.com/tag/grants', text: 'Grants', context: { inProse: true, inMain: true }, order: 0 },
    { rawUrl: 'https://example.com/read-more', text: 'Read more', context: { inProse: true, inMain: true }, order: 1 },
    { rawUrl: 'https://example.com/guide/funding', text: 'Federal grant funding guide for new nonprofits', context: { inProse: true, inMain: true, inArticle: true }, order: 2 }
  ], { pageUrl: 'https://example.com/page' });
  assert.equal(result.links[0].url, 'https://example.com/guide/funding');
  assert.equal(result.kept, 3);
});

test('fail closed: empty input and all-junk input produce no links', () => {
  assert.deepEqual(cleaner.extractLinks([], { pageUrl: 'https://example.com/' }), { found: 0, kept: 0, links: [] });
  assert.deepEqual(cleaner.extractLinks(null, {}), { found: 0, kept: 0, links: [] });
  const junk = cleaner.extractLinks([
    { rawUrl: 'https://example.com/login', text: 'Log in', context: {}, order: 0 },
    { rawUrl: 'https://example.com/privacy', text: 'Privacy Policy', context: {}, order: 1 },
    { rawUrl: 'javascript:void(0)', text: 'Share', context: {}, order: 2 },
    { rawUrl: '/page#top', text: 'Read more', context: { inProse: true }, order: 3 }
  ], { pageUrl: 'https://example.com/page' });
  assert.equal(junk.found, 4);
  assert.equal(junk.kept, 0);
  assert.deepEqual(junk.links, []);
});

test('copy and download formats are stable and safe to quote', () => {
  const links = [
    { title: 'Safe [draft] guide', url: 'https://example.com/wiki/Foo_(bar)', site: 'example.com' },
    { title: 'A "quoted", comma title', url: 'https://example.org/guide', site: 'example.org' }
  ];
  assert.equal(cleaner.toUrlList(links), 'https://example.com/wiki/Foo_(bar)\nhttps://example.org/guide');
  assert.equal(cleaner.toUrlList([]), '');
  assert.equal(
    cleaner.toMarkdown(links),
    '- [Safe \\[draft\\] guide](https://example.com/wiki/Foo_%28bar%29)\n- [A "quoted", comma title](https://example.org/guide)'
  );
  assert.equal(cleaner.toMarkdown([]), '');
  assert.equal(
    cleaner.toCsv(links),
    'Title,URL,Site\r\nSafe [draft] guide,https://example.com/wiki/Foo_(bar),example.com\r\n"A ""quoted"", comma title",https://example.org/guide,example.org\r\n'
  );
  assert.equal(cleaner.toCsv([]), 'Title,URL,Site\r\n');
  assert.deepEqual(JSON.parse(cleaner.toJson(links)), links);
  assert.deepEqual(JSON.parse(cleaner.toJson([])), []);
});

test('blocked pages explain plainly why they cannot be read', () => {
  assert.match(cleaner.blockedPageReason('chrome://extensions'), /cannot read browser pages/);
  assert.match(cleaner.blockedPageReason('edge://extensions/'), /cannot read browser pages/);
  assert.match(cleaner.blockedPageReason('about:blank'), /cannot read browser pages/);
  assert.match(cleaner.blockedPageReason('https://chromewebstore.google.com/detail/abc'), /Chrome Web Store.*Chrome blocks extensions/);
  assert.match(cleaner.blockedPageReason('https://chrome.google.com/webstore/detail/abc'), /Chrome Web Store/);
  assert.match(cleaner.blockedPageReason('https://microsoftedge.microsoft.com/addons/detail/abc'), /Edge Add-ons.*Edge blocks extensions/);
  assert.match(cleaner.blockedPageReason('https://addons.mozilla.org/en-US/firefox/addon/abc/'), /Firefox Add-ons/);
  assert.match(cleaner.blockedPageReason('file:///home/me/page.html'), /Allow access to file URLs/);
  assert.match(cleaner.blockedPageReason(''), /cannot read this tab/);
  assert.equal(cleaner.blockedPageReason('https://example.com/article'), '');
  assert.equal(cleaner.blockedPageReason('http://localhost:8123/page.html'), '');
});
