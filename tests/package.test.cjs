// Copyright (c) 2026 Token Junction LLC. All rights reserved.

// Package and paper checks: manifest, icons, privacy, docs, listing and zips.

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const EXTENSION = path.join(ROOT, 'extension');
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(EXTENSION, 'manifest.json'), 'utf8'));

function walk(dir, base) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = base ? base + '/' + entry.name : entry.name;
    if (entry.isDirectory()) out.push(...walk(full, rel));
    else out.push(rel);
  }
  return out;
}

function pngSize(file) {
  const bytes = fs.readFileSync(file);
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], path.basename(file) + ' is a PNG');
  assert.equal(bytes.subarray(12, 16).toString('ascii'), 'IHDR');
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

test("manifest is Manifest V3 for Odin's Eye with least permissions and no hosts", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, "Odin's Eye");
  assert.equal(manifest.version, '0.1.0');
  assert.equal(manifest.action.default_title, "Odin's Eye");
  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.equal(manifest.side_panel.default_path, 'popup.html');
  assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'sidePanel']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined, 'no content script runs without a click');
  assert.equal(manifest.background, undefined, 'no background worker is needed');
  assert.equal(manifest.storage, undefined);
  const text = JSON.stringify(manifest);
  assert.doesNotMatch(text, /<all_urls>/);
  assert.doesNotMatch(text, /"tabs"/);
  assert.doesNotMatch(text, /"history"/);
  assert.doesNotMatch(text, /"cookies"/);
  assert.doesNotMatch(text, /"webRequest"/);
  assert.equal(manifest.content_security_policy.extension_pages, "script-src 'self'; object-src 'self'");
  assert.equal(manifest.description.length <= 132, true, 'manifest description fits the 132-character field');
  assert.match(manifest.description, /Runs only in your browser/);
  assert.match(manifest.author, /ValhallaOS/);
});

test('icons are the four PNG sizes and the extension folder has exactly the expected files', () => {
  for (const size of [16, 32, 48, 128]) {
    const name = 'icons/icon-' + size + '.png';
    assert.equal(manifest.icons[String(size)], name);
    assert.equal(manifest.action.default_icon[String(size)], name);
    assert.deepEqual(pngSize(path.join(EXTENSION, name)), [size, size]);
  }
  assert.deepEqual(walk(EXTENSION).sort(), [
    'icons/icon-128.png',
    'icons/icon-16.png',
    'icons/icon-32.png',
    'icons/icon-48.png',
    'link-cleaner.js',
    'manifest.json',
    'picker.js',
    'popup.css',
    'popup.html',
    'popup.js',
    'scanner.js'
  ]);
});

test('the popup loads only packaged scripts, has no inline script and uses the one gold accent', () => {
  const html = read('extension/popup.html');
  const css = read('extension/popup.css');
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(scripts, ['link-cleaner.js', 'popup.js']);
  assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), false, 'no inline script');
  assert.equal(/\son[a-z]+\s*=/i.test(html), false, 'no inline event handler');
  assert.match(html, /<link rel="stylesheet" href="popup\.css">/);
  assert.match(html, /id="pick" class="primary"[^>]*>Pick links on this page</);
  assert.match(html, /id="scan" class="secondary"[^>]*>Read all links</);
  assert.match(html, /Free while in testing\. No card\. No account\./);
  assert.match(html, /Private by design: runs in your browser\. Nothing is sent anywhere\./);
  assert.match(html, /Odin's Eye · ValhallaOS™ by Token Junction™/);
  assert.match(css, /#d7b06a/);
  assert.match(css, /width:\s*380px/);
  assert.match(css, /@media \(min-width: 400px\)/, 'wider side panel layout exists');
  assert.doesNotMatch(html + css, /url\(\s*["']?https?:/i, 'no remote stylesheet assets');
});

test('extension code has no network calls, remote code or analytics', () => {
  const files = walk(EXTENSION).filter((file) => /\.(?:js|html|css|json)$/.test(file));
  const offenders = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(EXTENSION, file), 'utf8');
    if (file === 'manifest.json') continue;
    if (/\bfetch\s*\(/.test(text)) offenders.push(file + ': fetch');
    if (/\bXMLHttpRequest\b/.test(text)) offenders.push(file + ': XMLHttpRequest');
    if (/\bWebSocket\b/.test(text)) offenders.push(file + ': WebSocket');
    if (/\bsendBeacon\b/.test(text)) offenders.push(file + ': sendBeacon');
    if (/navigator\.connection/.test(text)) offenders.push(file + ': connection');
    if (/\beval\s*\(/.test(text)) offenders.push(file + ': eval');
    if (/\bnew\s+Function\s*\(/.test(text)) offenders.push(file + ': new Function');
    if (/\bimportScripts\s*\(/.test(text)) offenders.push(file + ': importScripts');
    if (/<script[^>]+src=["'](?:https?:)?\/\//i.test(text)) offenders.push(file + ': remote script');
    if (/https?:\/\/(?!www\.w3\.org\/)[a-z0-9]/i.test(text)) offenders.push(file + ': remote URL');
    if (/analytics|gtag|googletagmanager|mixpanel|segment\.io|posthog|sentry|honeybadger/i.test(text)) offenders.push(file + ': analytics');
    if (/<img[^>]+src=["']https?:/i.test(text)) offenders.push(file + ': remote image');
  }
  assert.deepEqual(offenders, []);
});

test('public copy does not show the owner name or a home address', () => {
  const files = [];
  for (const top of ['README.md', 'PRIVACY.md', 'LICENSE', 'CONTRIBUTING.md', 'CHANGELOG.md', 'package.json', '.github', 'extension', 'listing', 'tests', 'tools']) {
    const full = path.join(ROOT, top);
    if (fs.statSync(full).isDirectory()) {
      for (const rel of walk(full)) {
        if (/\.(?:png|zip)$/.test(rel)) continue;
        files.push(path.join(top, rel));
      }
    } else files.push(top);
  }
  const offenders = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (new RegExp(['ke', 'ene'].join('') + '|' + ['jo', 'seph'].join(''), 'i').test(text)) offenders.push(file + ': owner name');
    if (/\b\d{2,5}\s+[A-Z][a-z]+\s+(?:Street|St\.|Avenue|Ave\.|Road|Rd\.|Lane|Ln\.|Drive|Dr\.|Boulevard|Blvd\.)\b/.test(text)) offenders.push(file + ': street address');
    if (new RegExp('\\b(?:' + ['Va', 'lOS'].join('') + '|' + ['VA', 'LOS'].join('') + '|' + ['Xo', 'nk'].join('') + ')\\b').test(text)) offenders.push(file + ': wrong brand form');
  }
  assert.deepEqual(offenders, []);
});

test('README names the install steps, exact files, privacy line and zip', () => {
  const readme = read('README.md');
  assert.match(readme, /^# Odin's Eye/m);
  assert.match(readme, /ValhallaOS™ by Token Junction™/);
  assert.match(readme, /Free while in testing|free while in testing/);
  assert.match(readme, /Private by design:/);
  assert.match(readme, /Nothing from the page is sent to our servers or anyone else\./);
  assert.match(readme, /chrome:\/\/extensions/);
  assert.match(readme, /edge:\/\/extensions/);
  assert.match(readme, /Developer mode/);
  assert.match(readme, /Load unpacked/);
  assert.match(readme, /dist\/odins-eye-0\.1\.0\.zip/);
  assert.match(readme, /No usable links on this page/);
  assert.match(readme, /does not collect user data/);
  assert.match(readme, /https:\/\/odin\.valos\.live/);
  assert.match(readme, /https:\/\/gitlab\.com\/valos1\/odins-eye/);
  assert.match(readme, /extension\/picker\.js/);
  assert.match(readme, /Swipe right/);
  assert.match(readme, /releases\/download\/v0\.1\.0\/odins-eye-0\.1\.0\.zip/);
  assert.match(readme, /PRIVACY\.md/);
  assert.doesNotMatch(readme, /valos-core|monorepo|website\/scripts/i, 'no internal monorepo paths in the public README');
  const listed = [
    'README.md',
    'PRIVACY.md',
    'LICENSE',
    'CONTRIBUTING.md',
    'CHANGELOG.md',
    'package.json',
    '.github/ISSUE_TEMPLATE/bug_report.yml',
    '.github/ISSUE_TEMPLATE/feature_request.yml',
    ...walk(EXTENSION).map((file) => 'extension/' + file),
    'tools/build-icons.mjs',
    'tools/package.mjs',
    'listing/screenshot-1280x800.png',
    'dist/odins-eye-0.1.0.zip',
    'dist/odins-eye-0.1.0-firefox.zip'
  ];
  for (const file of listed) {
    assert.match(readme, new RegExp('`' + file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '`'), file + ' is in the README file list');
  }
});

test('fork-ready documents and issue templates are present and safe to publish', () => {
  const licence = read('LICENSE');
  assert.match(licence, /^MIT License\n/);
  assert.match(licence, /Copyright \(c\) 2026 TokenJunction/);
  assert.match(licence, /Permission is hereby granted, free of charge/);
  assert.match(licence, /THE SOFTWARE IS PROVIDED "AS IS"/);

  const contributing = read('CONTRIBUTING.md');
  assert.match(contributing, /^# Contributing to Odin's Eye/m);
  assert.match(contributing, /node tools\/package\.mjs/);
  assert.match(contributing, /Private by design/);
  assert.match(contributing, /Never put personal\s+names or home addresses/);
  assert.match(contributing, /chrome:\/\/extensions/);
  assert.match(contributing, /node tools\/package\.mjs/);

  const privacy = read('PRIVACY.md');
  assert.match(privacy, /^# Odin's Eye privacy statement/m);
  assert.match(privacy, /Odin's Eye does not collect user data\./);
  assert.match(privacy, /makes no network calls/);
  assert.match(privacy, /Does not use browser storage|does not use browser storage/);
  assert.match(privacy, /TokenJunction, a sole proprietor trading as/);
  assert.match(privacy, /github\.com\/TokenJunction\/odins-eye\/issues/);

  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.name, 'odins-eye');
  assert.equal(pkg.version, '0.1.0');
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.scripts.package, 'node tools/package.mjs');
  assert.equal(pkg.scripts.icons, 'node tools/build-icons.mjs');

  const changelog = read('CHANGELOG.md');
  assert.match(changelog, /^# Changelog/m);
  assert.match(changelog, /## \[Unreleased\]/);
  assert.match(changelog, /## \[0\.1\.0\] - 2026-12-17/);
  assert.match(changelog, /MIT `LICENSE`/);
  assert.match(changelog, /Not submitted|not submitted/);
  assert.match(changelog, /not tested in Firefox/);

  const bug = read('.github/ISSUE_TEMPLATE/bug_report.yml');
  assert.match(bug, /^name: Bug report$/m);
  assert.match(bug, /^description: /m);
  assert.match(bug, /^body:$/m);
  assert.match(bug, /label: Browser/);
  assert.match(bug, /id: steps/);

  const feature = read('.github/ISSUE_TEMPLATE/feature_request.yml');
  assert.match(feature, /^name: Feature request$/m);
  assert.match(feature, /^description: /m);
  assert.match(feature, /^body:$/m);
  assert.match(feature, /Privacy and permissions/);

  const readme = read('README.md');
  assert.match(readme, /## Privacy and permissions/);
  assert.match(readme, /## Licence/);
  assert.match(readme, /## Build and package/);
  assert.match(readme, /https:\/\/odin\.valos\.live/);
  assert.match(readme, /https:\/\/gitlab\.com\/valos1\/odins-eye/);
  assert.match(readme, /extension\/picker\.js/);
  assert.match(readme, /Swipe right/);
  assert.match(readme, /https:\/\/github\.com\/TokenJunction\/odins-eye/);
  assert.match(readme, /Copyright \(c\) 2026 TokenJunction/);
  assert.match(readme, /ValhallaOS is operated by TokenJunction, a sole proprietor trading as/);

  const distZip = path.join(ROOT, 'dist', 'odins-eye-0.1.0.zip');
  assert.equal(fs.existsSync(distZip), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'dist', 'odins-eye-0.1.0-firefox.zip')), true);
  assert.equal(fs.existsSync(path.join(ROOT, '.git')), false, 'this folder is the public repo source, not a nested git repo');
});

test('the listing draft has the name, short summary, plain description, screenshot and privacy answer', () => {
  const listing = read('listing/store-listings.md');
  assert.match(listing, /Odin's Eye/);
  assert.match(listing, /\$5/);
  assert.match(listing, /no registration fee/);
  assert.match(listing, /Not submitted|\*\*Not submitted|not submitted/i);
  assert.match(listing, /does not collect user data/);
  assert.match(listing, /activeTab/);
  assert.match(listing, /scripting/);
  assert.match(listing, /sidePanel/);
  assert.match(listing, /listing\/screenshot-1280x800\.png/);
  assert.match(listing, /ValhallaOS™ by Token Junction™/);
  const summaryMatch = listing.match(/\*\*Summary[^\n]*\n\n```\n([\s\S]*?)\n```/);
  assert.ok(summaryMatch, 'summary code block exists');
  assert.equal(summaryMatch[1].length <= 180, true, 'summary is 180 characters or fewer');
  assert.equal(summaryMatch[1].length <= 132, true, 'summary also fits the 132-character store field');
  const descriptionMatch = listing.match(/\*\*Description[^\n]*\n\n```\n([\s\S]*?)\n```/);
  assert.ok(descriptionMatch, 'description code block exists');
  assert.equal(descriptionMatch[1].length >= 250, true, 'Edge needs at least 250 characters');
  assert.equal(descriptionMatch[1].length <= 10000, true);
});

test('the store screenshot is a 1280 x 800 PNG', () => {
  const file = path.join(ROOT, 'listing', 'screenshot-1280x800.png');
  assert.deepEqual(pngSize(file), [1280, 800]);
  assert.equal(fs.statSync(file).size > 20000, true);
});

test('zips contain the package at the root, and the Firefox zip uses the Firefox manifest variant', () => {
  const version = manifest.version;
  const chromeZip = path.join(ROOT, 'dist', 'odins-eye-' + version + '.zip');
  const firefoxZip = path.join(ROOT, 'dist', 'odins-eye-' + version + '-firefox.zip');
  assert.equal(fs.existsSync(chromeZip), true);
  assert.equal(fs.existsSync(firefoxZip), true);
  const expected = walk(EXTENSION).sort();
  const entries = (zip) => execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split(/\r?\n/).filter((name) => name && !name.endsWith('/')).sort();
  assert.deepEqual(entries(chromeZip), expected);
  assert.deepEqual(entries(firefoxZip), expected);
  const fromChrome = execFileSync('unzip', ['-p', chromeZip, 'manifest.json'], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(fromChrome), manifest);
  const firefox = JSON.parse(execFileSync('unzip', ['-p', firefoxZip, 'manifest.json'], { encoding: 'utf8' }));
  assert.equal(firefox.name, "Odin's Eye");
  assert.equal(firefox.side_panel, undefined);
  assert.deepEqual(firefox.permissions, ['activeTab', 'scripting']);
  assert.equal(firefox.browser_specific_settings.gecko.id, 'odins-eye@valos.live');
  const sampleChrome = execFileSync('unzip', ['-p', chromeZip, 'link-cleaner.js'], { encoding: 'utf8' });
  const sampleFirefox = execFileSync('unzip', ['-p', firefoxZip, 'link-cleaner.js'], { encoding: 'utf8' });
  assert.equal(sampleChrome, sampleFirefox);
});
