#!/usr/bin/env node
// Copyright (c) 2026 Token Junction LLC. All rights reserved.
//
// Capture the store screenshot from a real local test page.
//
//   node web-extensions/odins-eye/tools/capture-screenshot.mjs
//
// What runs:
//   1. A local HTTP server serves tests/fixtures/gemini-chat.html.
//   2. Chromium (Playwright) loads a temporary copy of extension/ with one
//      change: http://127.0.0.1/* is added to host_permissions so the popup
//      page, opened as a tab, can read the active test tab without a toolbar
//      click. The popup and scanner code are the shipped files.
//   3. The popup is scanned, brought to the front at 380 x 580 and captured.
//   4. The test page and the popup are composed into 1280 x 800.
//
// The harness copy is deleted after the run. The extension package is not
// changed. Needs Playwright's Chromium: npx playwright install chromium.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const EXTENSION = path.join(ROOT, "extension");
const FIXTURE = path.join(ROOT, "tests", "fixtures", "gemini-chat.html");
const OUT = path.join(ROOT, "listing", "screenshot-1280x800.png");

function copyFolder(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) copyFolder(source, target);
    else fs.copyFileSync(source, target);
  }
}

function extensionId(extPath) {
  const hash = crypto.createHash("sha256").update(extPath, "utf8").digest();
  let id = "";
  for (let i = 0; i < 16; i += 1) {
    id += String.fromCharCode(97 + ((hash[i] >> 4) & 0x0f));
    id += String.fromCharCode(97 + (hash[i] & 0x0f));
  }
  return id;
}

async function main() {
  const html = fs.readFileSync(FIXTURE, "utf8");
  const server = http.createServer((request, response) => {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(html);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  const home = path.join(os.homedir(), "tmp");
  fs.mkdirSync(home, { recursive: true });
  const work = fs.mkdtempSync(path.join(home, "odins-eye-capture-"));
  const harness = path.join(work, "extension");
  copyFolder(EXTENSION, harness);
  const manifestPath = path.join(harness, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.host_permissions = [`http://127.0.0.1:${port}/*`];
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  const profile = path.join(work, "profile");
  const pageShot = path.join(work, "page.png");
  const popupShot = path.join(work, "popup.png");

  let context;
  try {
    context = await chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: true,
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      args: [
        `--disable-extensions-except=${harness}`,
        `--load-extension=${harness}`,
        "--no-sandbox"
      ]
    });

    const testPage = context.pages()[0] || await context.newPage();
    await testPage.setViewportSize({ width: 860, height: 800 });
    await testPage.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load" });
    await testPage.screenshot({ path: pageShot });

    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId(harness)}/popup.html`);
    await testPage.bringToFront();
    await popupPage.evaluate(() => document.getElementById("scan").click());
    await popupPage.waitForFunction(() => {
      const counts = document.getElementById("counts");
      const message = document.getElementById("message");
      return (counts && /^Found /.test(counts.textContent)) ||
        (message && !message.hidden && message.dataset.kind !== "loading");
    }, null, { polling: 100, timeout: 20000 });

    const state = await popupPage.evaluate(() => ({
      counts: document.getElementById("counts").textContent,
      rows: Array.from(document.querySelectorAll(".link-row .link-title")).map((node) => node.textContent),
      message: document.getElementById("message").hidden ? "" : document.getElementById("message-text").textContent
    }));
    if (!state.rows.length) {
      throw new Error("the popup did not get scan results: " + JSON.stringify(state));
    }

    await popupPage.bringToFront();
    await popupPage.setViewportSize({ width: 380, height: 580 });
    await popupPage.waitForTimeout(250);
    const size = await popupPage.evaluate(() => [window.innerWidth, window.innerHeight]);
    if (size[0] !== 380 || size[1] !== 580) throw new Error("popup viewport is " + size.join("x"));
    await popupPage.screenshot({ path: popupShot });

    const toData = (file) => "data:image/png;base64," + fs.readFileSync(file).toString("base64");
    const composer = await context.newPage();
    await composer.setViewportSize({ width: 1280, height: 800 });
    await composer.setContent(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; }
  html, body { margin: 0; width: 1280px; height: 800px; overflow: hidden; background: #090a0e; }
  .stage { position: relative; display: flex; width: 1280px; height: 800px; background: radial-gradient(120% 90% at 78% 42%, #171922 0%, #0a0b0f 62%); }
  .page { flex: 0 0 860px; width: 860px; height: 800px; overflow: hidden; border-right: 1px solid #23252d; }
  .page img { display: block; width: 860px; height: 800px; }
  .panel { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 18px; }
  .popup { border-radius: 12px; overflow: hidden; box-shadow: 0 26px 64px rgba(0,0,0,.6), 0 0 0 1px rgba(236,230,218,.10); }
  .popup img { display: block; width: 380px; height: 580px; }
  .caption { font: 11px/1.3 -apple-system, "Segoe UI", Arial, sans-serif; color: #8b8579; letter-spacing: .03em; text-align: center; }
  .caption b { color: #d7b06a; font-weight: 600; }
</style></head>
<body><div class="stage">
  <div class="page"><img src="${toData(pageShot)}" alt="Local chat test page"></div>
  <div class="panel">
    <div class="popup"><img src="${toData(popupShot)}" alt="Odin's Eye popup"></div>
    <div class="caption"><b>Odin's Eye</b> · popup at 380 px, reading a local test page</div>
  </div>
</div></body></html>`, { waitUntil: "load" });
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    await composer.screenshot({ path: OUT });
    console.log("captured " + path.relative(process.cwd(), OUT));
    console.log("scan result in popup: " + state.counts + " (" + state.rows.length + " rows)");
  } finally {
    if (context) await context.close().catch(() => {});
    server.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("capture-screenshot failed: " + (error && error.message ? error.message : error));
  process.exit(1);
});
