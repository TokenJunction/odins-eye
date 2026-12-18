// Copyright (c) 2026 Token Junction LLC. All rights reserved.

// End-to-end reader tests on the saved page samples in tests/fixtures.

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const FOLDER = path.join(__dirname, '..', 'extension');
const FIXTURES = path.join(__dirname, 'fixtures');
const scanner = require(path.join(FOLDER, 'scanner.js'));

function scanFixture(name, pageUrl) {
  const html = fs.readFileSync(path.join(FIXTURES, name), 'utf8');
  const dom = new JSDOM(html, { url: pageUrl });
  return scanner.scanDocument(dom.window.document, pageUrl);
}

function urls(result) {
  return result.links.map((link) => link.url);
}

test('Gemini-style chat answer: the prose links are found and cleaned', () => {
  const result = scanFixture('gemini-chat.html', 'https://chat.example.test/c/paperwork');
  assert.equal(result.found, 24);
  assert.equal(result.kept, 6);
  assert.equal(result.links.length, 6);
  assert.deepEqual(urls(result), [
    'https://ycombinator.com/documents',
    'https://sequoiacap.com/article/writing-a-business-plan',
    'https://grants.gov/grantsws/rest/opportunities',
    'https://sba.gov/business-guide/plan-your-business/write-your-business-plan',
    'https://kickstarter.com/help/handbook',
    'https://grants.gov/'
  ]);
  const byUrl = new Map(result.links.map((link) => [link.url, link]));
  assert.equal(byUrl.get('https://ycombinator.com/documents').title, 'Y Combinator SAFE templates');
  assert.equal(byUrl.get('https://ycombinator.com/documents').site, 'ycombinator.com');
  assert.equal(byUrl.get('https://sequoiacap.com/article/writing-a-business-plan').title, 'Sequoia business plan guide');
  assert.equal(byUrl.get('https://kickstarter.com/help/handbook').title, 'Kickstarter creator handbook');
  assert.equal(byUrl.get('https://grants.gov/').title, 'Grants.gov funding opportunities');
  assert.equal(byUrl.get('https://sba.gov/business-guide/plan-your-business/write-your-business-plan').title, 'SBA business plan guide');
  assert.equal(byUrl.get('https://grants.gov/grantsws/rest/opportunities').title, 'Open federal notices feed');

  for (const link of result.links) {
    assert.doesNotMatch(link.url, /utm_|fbclid|gclid|[?#]/);
  }
  assert.equal(result.found > result.kept, true, 'junk links were found and removed');
  assert.equal(result.links.some((link) => /hidden-template|new|Share|Sign in|Privacy|Share answer|Regenerate/.test(link.url + ' ' + link.title)), false);
});

test('news article: body links stay, nav, share, related and footer links go', () => {
  const result = scanFixture('news-article.html', 'https://ledger.example/housing/permits');
  assert.equal(result.found, 24);
  assert.equal(result.kept, 4);
  assert.deepEqual(urls(result), [
    'https://example.org/reports/2026-housing-review',
    'https://data.example.gov/datasets/permits',
    'https://example.com/analysis/rates',
    'mailto:tips@example.org?subject=Housing%20story%20tip'
  ]);
  assert.deepEqual(result.links.map((link) => link.title), [
    '2026 housing review',
    'permit dataset',
    'interest rate analysis',
    'Email the newsroom about this story'
  ]);
  const joined = result.links.map((link) => link.url + ' ' + link.title).join('\n');
  assert.doesNotMatch(joined, /sharer|intent\/tweet|\/share|login|privacy|terms|rent-freeze|bridge-repair|permits-hero|letters@example/);
  assert.equal(result.found > result.kept, true);
});

test('link list page: card headings become titles for Read more links', () => {
  const result = scanFixture('link-list.html', 'https://resources.example.test/startup/links');
  assert.equal(result.found, 14);
  assert.equal(result.kept, 6);
  const byUrl = new Map(result.links.map((link) => [link.url, link]));
  assert.equal(byUrl.get('https://ycombinator.com/documents').title, 'Y Combinator SAFE templates');
  assert.equal(byUrl.get('https://sequoiacap.com/article/writing-a-business-plan').title, 'Sequoia business plan guide');
  assert.equal(byUrl.get('https://kickstarter.com/help/handbook').title, 'Kickstarter creator handbook');
  assert.equal(byUrl.get('https://resources.example.test/resources/grants-guide').title, 'Federal grants guide');
  assert.equal(byUrl.get('https://grants.gov/').title, 'Grants.gov');
  assert.equal(byUrl.get('https://sba.gov/business-guide/plan-your-business/write-your-business-plan').title, 'SBA plan worksheet');
  assert.equal(result.links.some((link) => /^Read more$|^Learn more$/i.test(link.title)), false);
  assert.equal(result.links.some((link) => /start here|pricing|log in|privacy|terms|cookies/i.test(link.title)), false);
});

test('tracking parameters and duplicates collapse to unique clean links', () => {
  const result = scanFixture('tracking-dupes.html', 'https://brief.example/guide?utm_source=newsletter');
  assert.equal(result.found, 19);
  assert.equal(result.kept, 3);
  assert.deepEqual(result.links, [
    { title: 'How to start a business: full guide', url: 'https://example.com/guide/start-a-business', site: 'example.com' },
    { title: 'Business checklist', url: 'https://example.com/guide/checklist?a=1&b=2', site: 'example.com' },
    { title: 'Funding report 2026', url: 'https://example.com/reports/funding', site: 'example.com' }
  ]);
  for (const link of result.links) {
    assert.doesNotMatch(link.url, /utm_|fbclid|gclid|mc_cid|ref=|#/);
  }
  const joined = result.links.map((link) => link.url).join('\n');
  assert.doesNotMatch(joined, /facebook|sharer|privacy|\/login|hero\.jpg|brief\.example|mailto|javascript/);
  assert.equal(result.found > result.kept, true);
});

test('page with no usable links fails closed', () => {
  const result = scanFixture('no-links.html', 'https://quiet.example/office-hours');
  assert.equal(result.found, 8);
  assert.equal(result.kept, 0);
  assert.deepEqual(result.links, []);
});

test('empty document fails closed with zero counts', () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body><p>Just words.</p></body></html>', { url: 'https://example.com/plain' });
  assert.deepEqual(scanner.scanDocument(dom.window.document, 'https://example.com/plain'), { found: 0, kept: 0, links: [] });
});

test('the injected browser entry point scans the live document', () => {
  const html = fs.readFileSync(path.join(FIXTURES, 'gemini-chat.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'https://chat.example.test/c/paperwork', runScripts: 'outside-only' });
  dom.window.eval(fs.readFileSync(path.join(FOLDER, 'link-cleaner.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(FOLDER, 'scanner.js'), 'utf8'));
  const result = dom.window.OdinsEyeScanner.scan();
  assert.equal(result.kept, 6);
  assert.equal(result.links[0].title, 'Y Combinator SAFE templates');
});
