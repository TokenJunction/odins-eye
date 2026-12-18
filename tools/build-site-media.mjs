#!/usr/bin/env node
// Copyright (c) 2026 Token Junction LLC. All rights reserved.
//
// Rebuild the Odin's Eye product page media from the real shipped extension.
//
//   FFMPEG_BIN=/path/to/ffmpeg \
//   PIPER_BIN=/path/to/piper PIPER_MODEL=/path/to/en_US-voice.onnx \
//   node web-extensions/odins-eye/tools/build-site-media.mjs
//
// What it writes to website/odins-eye/ (or ODINS_SITE_DIR):
//   popup.png         real popup, 380 x 580 at device scale 2 (760 x 1160)
//   after.png         real card feed on the local guide page, 1440 x 900
//   demo.mp4          1920 x 1080, 24 fps, H.264 + AAC stereo, 45-75 s
//   demo-poster.jpg   a real frame from demo.mp4, 1920 x 1080
//   demo.vtt          English captions timed to the narration
// and listing/screenshot-1280x800.png for the store listing.
//
// How it works:
//   - It unzips dist/odins-eye-0.1.0.zip and serves the shipped
//     link-cleaner.js and picker.js into a local test page. No mock UI is drawn.
//   - Chromium loads tests/fixtures/demo-pick.html, the picker is turned on,
//     and real mouse clicks pick links, Copy uses the real clipboard, and real
//     pointer drags swipe cards to keep or drop them. Playwright records that
//     real page to video.
//   - Piper speaks the narration. ffmpeg mixes it and encodes the recording to
//     H.264 + AAC at 1920 x 1080, 24 fps. A poster frame is cut from demo.mp4.
//   - Every temporary file is removed at the end. Nothing is uploaded.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const REPO = path.resolve(ROOT, "../..");
const EXTENSION = path.join(ROOT, "extension");
const FIXTURES = path.join(ROOT, "tests", "fixtures");
const ZIP = path.join(ROOT, "dist", "odins-eye-0.1.0.zip");
const OUT = process.env.ODINS_SITE_DIR
  ? path.resolve(process.env.ODINS_SITE_DIR)
  : path.join(REPO, "website", "odins-eye");
const LISTING = path.join(ROOT, "listing", "screenshot-1280x800.png");
const FFMPEG = process.env.FFMPEG_BIN || "ffmpeg";
const PIPER = process.env.PIPER_BIN || "piper";
const PIPER_MODEL = process.env.PIPER_MODEL || "";
const FPS = 24;
const WIDTH = 1920;
const HEIGHT = 1080;

const SCENES = [
  {
    id: "intro",
    min: 5.6,
    caption: "Odin's Eye is a small browser tool. It picks links on any page.",
    say: "Odin's Eye is a small browser tool. It picks links on any page."
  },
  {
    id: "open",
    min: 4.8,
    caption: "Pick mode opens a calm card feed on the page. You stay right where you are.",
    say: "Pick mode opens a calm card feed on the page. You stay right where you are."
  },
  {
    id: "pick-one",
    min: 6.6,
    caption: "Click a link once. It gets a clear gold outline and a short wand tap. The page stays where it is.",
    say: "Click a link once. It gets a clear gold outline and a short wand tap. The page stays where it is."
  },
  {
    id: "pick-two",
    min: 6.0,
    caption: "Click another link. It lands in the feed as a plain text card. No page opens.",
    say: "Click another link. It lands in the feed as a plain text card. No page opens."
  },
  {
    id: "pick-paragraph",
    min: 7.4,
    caption: "A link inside a paragraph works too. You can pick any link or any plain part of the page.",
    say: "A link inside a paragraph works too. You can pick any link or any plain part of the page."
  },
  {
    id: "copy",
    min: 6.2,
    caption: "Tap Copy. The link is on your clipboard, and the button says Copied.",
    say: "Tap Copy. The link is on your clipboard, and the button says Copied."
  },
  {
    id: "keep",
    min: 5.6,
    caption: "Swipe right, or tap Keep, to keep a card.",
    say: "Swipe right, or tap Keep, to keep a card."
  },
  {
    id: "drop",
    min: 6.8,
    caption: "Swipe left, or tap Drop, to drop a card. The feed stays calm and counts your picks.",
    say: "Swipe left, or tap Drop, to drop a card. The feed stays calm and counts your picks."
  },
  {
    id: "stop",
    min: 6.0,
    caption: "Press Esc or right click to stop picking. Your cards stay in the feed.",
    say: "Press Esc or right click to stop picking. Your cards stay in the feed."
  },
  {
    id: "close",
    min: 8.2,
    caption: "Odin's Eye. Pick links. Keep the good ones. Free while in testing. No card. No account. Nothing is sent anywhere. odin.valos.live",
    say: "Odin's Eye. Pick links. Keep the good ones. Free while in testing. No card. No account. Nothing is sent anywhere. odin dot valos dot live."
  }
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function wavSeconds(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") return 0;
  let offset = 12;
  let byteRate = 0;
  let dataSize = 0;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === "fmt ") byteRate = buf.readUInt32LE(offset + 16);
    if (id === "data") {
      dataSize = size;
      break;
    }
    offset += 8 + size + (size % 2);
  }
  return byteRate ? dataSize / byteRate : 0;
}

function makeNarration(work) {
  if (!PIPER_MODEL || !fs.existsSync(PIPER_MODEL)) {
    throw new Error("Set PIPER_MODEL to a piper .onnx voice file, for example en_US-lessac-medium.onnx");
  }
  let cursor = 0;
  for (let i = 0; i < SCENES.length; i += 1) {
    const scene = SCENES[i];
    const wav = path.join(work, `scene-${String(i + 1).padStart(2, "0")}.wav`);
    const result = spawnSync(PIPER, ["--model", PIPER_MODEL, "--output_file", wav], {
      input: scene.say + "\n",
      encoding: "utf8",
      env: process.env
    });
    if (result.error) throw result.error;
    if (result.status !== 0 || !fs.existsSync(wav)) {
      throw new Error("Piper failed on scene " + scene.id + ": " + String(result.stderr || "").slice(0, 400));
    }
    const spoken = wavSeconds(wav);
    scene.wav = wav;
    scene.spoken = spoken;
    scene.duration = Math.max(scene.min, spoken + 1.15);
    scene.start = cursor;
    scene.end = cursor + scene.duration;
    cursor += scene.duration;
  }
  const total = cursor;
  if (total < 45 || total > 75) throw new Error("Narration made the video " + total.toFixed(1) + " s; expected 45-75 s");
  const inputs = [];
  const filters = [];
  for (let i = 0; i < SCENES.length; i += 1) {
    inputs.push("-i", SCENES[i].wav);
    const delay = Math.round(SCENES[i].start * 1000);
    filters.push("[" + i + ":a]aresample=48000,pan=stereo|c0=c0|c1=c0,adelay=" + delay + "|" + delay + "[a" + i + "]");
  }
  const mix = SCENES.map((_, i) => "[a" + i + "]").join("");
  filters.push(mix + "amix=inputs=" + SCENES.length + ":duration=longest:normalize=0,alimiter=limit=0.94,apad=whole_dur=" + total.toFixed(3) + "[mix]");
  const narration = path.join(work, "narration.wav");
  const args = ["-y", "-hide_banner", "-loglevel", "error", ...inputs, "-filter_complex", filters.join(";"), "-map", "[mix]", "-ar", "48000", "-ac", "2", "-t", total.toFixed(3), narration];
  const mixed = spawnSync(FFMPEG, args, { encoding: "utf8" });
  if (mixed.error) throw mixed.error;
  if (mixed.status !== 0) throw new Error("ffmpeg narration mix failed: " + String(mixed.stderr || "").slice(0, 600));
  return { total, narration };
}

function stamp(seconds) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = String(Math.floor(ms / 3600000)).padStart(2, "0");
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0");
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, "0");
  const r = String(ms % 1000).padStart(3, "0");
  return h + ":" + m + ":" + s + "." + r;
}

function writeVtt(total) {
  const lines = ["WEBVTT", ""];
  SCENES.forEach((scene, i) => {
    const end = Math.min(scene.end, total);
    lines.push(String(i + 1));
    lines.push(stamp(scene.start) + " --> " + stamp(end));
    lines.push(scene.caption);
    lines.push("");
  });
  fs.writeFileSync(path.join(OUT, "demo.vtt"), lines.join("\n"), "utf8");
}

function startServer(buildDir) {
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml"
  };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      let file;
      if (urlPath.startsWith("/ext/")) {
        file = path.join(buildDir, path.basename(urlPath.slice(5)));
      } else {
        file = path.join(FIXTURES, path.basename(urlPath === "/" ? "/demo-pick.html" : urlPath));
      }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404, { "content-type": "text/plain" });
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
      res.end(fs.readFileSync(file));
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

const OVERLAY_CSS = `
  #demo-cursor { position: fixed; left: 0; top: 0; z-index: 2147483647; width: 28px; height: 28px; pointer-events: none; margin: -2px 0 0 -2px; filter: drop-shadow(0 4px 7px rgba(0,0,0,0.38)); }
  #demo-cursor svg { display: block; }
  #demo-ring { position: fixed; left: 0; top: 0; z-index: 2147483647; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%; border: 3px solid #d7b06a; pointer-events: none; opacity: 0; }
  #demo-ring.is-on { animation: demo-ring 480ms ease-out both; }
  @keyframes demo-ring { 0% { opacity: 0.9; transform: scale(0.4); } 100% { opacity: 0; transform: scale(2.6); } }
  #demo-caption { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%); z-index: 2147483647; width: min(1480px, calc(100vw - 80px)); padding: 15px 26px; border: 1px solid rgba(215,176,106,0.5); border-radius: 14px; background: rgba(12,13,17,0.93); color: #f4ecdd; font: 500 27px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; text-align: center; box-shadow: 0 12px 34px rgba(0,0,0,0.34); pointer-events: none; opacity: 0; transition: opacity 180ms ease; }
  #demo-caption.is-on { opacity: 1; }
  body.demo-recording { cursor: none; }
  body.demo-recording a, body.demo-recording button { cursor: none; }
`;

async function addOverlays(page) {
  await page.addStyleTag({ content: OVERLAY_CSS });
  await page.evaluate(() => {
    const cursor = document.createElement("div");
    cursor.id = "demo-cursor";
    cursor.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M5 3l14 8-6 1.6L10.4 19 5 3Z" fill="#fff8ec" stroke="#16181d" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    const ring = document.createElement("div");
    ring.id = "demo-ring";
    const caption = document.createElement("div");
    caption.id = "demo-caption";
    document.body.appendChild(cursor);
    document.body.appendChild(ring);
    document.body.appendChild(caption);
    document.addEventListener("mousemove", (event) => {
      cursor.style.left = event.clientX + "px";
      cursor.style.top = event.clientY + "px";
    }, true);
    document.addEventListener("mousedown", (event) => {
      ring.style.left = event.clientX + "px";
      ring.style.top = event.clientY + "px";
      ring.classList.remove("is-on");
      void ring.offsetWidth;
      ring.classList.add("is-on");
    }, true);
    document.body.classList.add("demo-recording");
  });
}

async function frontOverlays(page) {
  await page.evaluate(() => {
    for (const id of ["demo-cursor", "demo-ring", "demo-caption"]) {
      const el = document.getElementById(id);
      if (el && el.parentNode) el.parentNode.appendChild(el);
    }
  });
}

async function setCaption(page, text, on) {
  await page.evaluate(([value, show]) => {
    const el = document.getElementById("demo-caption");
    if (!el) return;
    el.textContent = value;
    el.classList.toggle("is-on", !!show);
  }, [text, on !== false]);
}

async function injectPicker(page, buildDir) {
  await page.addScriptTag({ path: path.join(buildDir, "link-cleaner.js") });
  await page.addScriptTag({ path: path.join(buildDir, "picker.js") });
}

async function startPicker(page) {
  await page.evaluate(() => { window.OdinsEyePicker.start(); });
  await frontOverlays(page);
}

async function moveMouse(page, x, y, duration) {
  const from = await page.evaluate(() => {
    const c = document.getElementById("demo-cursor");
    return { x: parseFloat(c.style.left || "0") + 2, y: parseFloat(c.style.top || "0") + 2 };
  });
  const steps = Math.max(10, Math.round(duration / 32));
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    await page.mouse.move(from.x + (x - from.x) * eased, from.y + (y - from.y) * eased);
    await sleep(duration / steps);
  }
}

async function moveToBox(page, box, duration) {
  const from = await page.evaluate(() => {
    const c = document.getElementById("demo-cursor");
    return { x: parseFloat(c.style.left || "0") + 2, y: parseFloat(c.style.top || "0") + 2 };
  });
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const steps = Math.max(10, Math.round(duration / 30));
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    await page.mouse.move(from.x + (x - from.x) * eased, from.y + (y - from.y) * eased);
    await sleep(duration / steps);
  }
}

async function moveTo(page, selector, duration) {
  const locator = page.locator(selector).first();
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error("No bounding box for " + selector);
  await moveToBox(page, box, duration || 650);
}

async function clickAt(page, selector, duration) {
  const locator = page.locator(selector).first();
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error("No bounding box for " + selector);
  await moveToBox(page, box, duration || 650);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.down();
  await sleep(70);
  await page.mouse.up();
  await page.mouse.move(x + 1, y + 1);
}

async function moveToLocator(page, locator, duration) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error("No bounding box for locator");
  await moveToBox(page, box, duration || 650);
  return box;
}

async function swipe(page, locator, dx, duration) {
  const box = await moveToLocator(page, locator, 550);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.down();
  await sleep(90);
  const steps = 18;
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    await page.mouse.move(x + dx * t, y);
    await sleep(duration / steps);
  }
  await sleep(80);
  await page.mouse.up();
}

async function recordDemo(work, buildDir, scenes, total) {
  const server = await startServer(buildDir);
  const base = "http://127.0.0.1:" + server.address().port;
  const videoDir = path.join(work, "recording");
  fs.mkdirSync(videoDir, { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    permissions: ["clipboard-read", "clipboard-write"],
    recordVideo: { dir: videoDir, size: { width: WIDTH, height: HEIGHT } }
  });
  const page = await context.newPage();
  const video = page.video();
  const t0 = Date.now();
  await page.goto(base + "/demo-pick.html", { waitUntil: "load" });
  const startUrl = page.url();
  await injectPicker(page, buildDir);
  await addOverlays(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await setCaption(page, scenes[0].caption, false);
  await page.mouse.move(540, 360);

  const until = async (seconds) => {
    const at = t0 + seconds * 1000;
    const wait = at - Date.now();
    if (wait > 0) await sleep(wait);
  };
  const endAt = async (scene) => {
    await until(scene.end - 0.08);
  };

  // Scene 1: calm page, cursor drifts across the article.
  let scene = scenes[0];
  await until(scene.start + 0.25);
  await setCaption(page, scene.caption, true);
  await moveMouse(page, 760, 430, Math.min(1400, (scene.duration - 1.2) * 1000));
  await moveMouse(page, 640, 520, 900);
  await endAt(scene);

  // Scene 2: pick mode opens a calm feed.
  scene = scenes[1];
  await until(scene.start + 0.18);
  await startPicker(page);
  await setCaption(page, scene.caption, true);
  await page.waitForTimeout(450);
  await moveMouse(page, 1280, 520, 1100);
  await page.waitForTimeout(650);
  await endAt(scene);

  // Scene 3: one click picks the first card. Clear gold outline + wand tap.
  scene = scenes[2];
  await until(scene.start + 0.2);
  await setCaption(page, scene.caption, true);
  await clickAt(page, "#demo-link-1", 850);
  await page.waitForTimeout(920);
  let items = await page.evaluate(() => window.OdinsEyePicker.getItems());
  if (items.length !== 1 || items[0].url !== "https://north.example/notes") throw new Error("First pick failed in the demo recording");
  if (page.url() !== startUrl) throw new Error("First link click navigated away in the demo recording");
  await page.waitForTimeout(500);
  await endAt(scene);

  // Scene 4: second pick from a card link.
  scene = scenes[3];
  await until(scene.start + 0.2);
  await setCaption(page, scene.caption, true);
  await clickAt(page, "#demo-link-2", 850);
  await page.waitForTimeout(950);
  items = await page.evaluate(() => window.OdinsEyePicker.getItems());
  if (items.length !== 2 || items[1].url !== "https://north.example/maps" || page.url() !== startUrl) {
    throw new Error("Second pick failed in the demo recording");
  }
  await endAt(scene);

  // Scene 5: a link inside a paragraph, then a plain element.
  scene = scenes[4];
  await until(scene.start + 0.2);
  await setCaption(page, scene.caption, true);
  await clickAt(page, "#demo-link-3", 750);
  await page.waitForTimeout(900);
  await clickAt(page, "#demo-plain", 750);
  await page.waitForTimeout(900);
  items = await page.evaluate(() => window.OdinsEyePicker.getItems());
  if (items.length !== 4 || items[2].url !== "https://north.example/reading" || items[3].kind !== "element") {
    throw new Error("Paragraph or plain element pick failed in the demo recording");
  }
  await endAt(scene);

  // Scene 6: Copy puts the cleaned link on the real clipboard.
  scene = scenes[5];
  await until(scene.start + 0.2);
  await setCaption(page, scene.caption, true);
  const copyButton = page.locator('[data-oe-id="' + items[0].id + '"] [data-oe-copy]');
  await clickAtLocator(page, copyButton, 850);
  await page.waitForTimeout(650);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  if (clip !== "https://north.example/notes") throw new Error("Demo Copy did not reach the clipboard: " + clip);
  const copyLabel = (await copyButton.textContent()).trim();
  if (copyLabel !== "Copied") throw new Error("Demo Copy button did not say Copied: " + copyLabel);
  await page.waitForTimeout(850);
  await endAt(scene);

  // Scene 7: swipe right keeps a card.
  scene = scenes[6];
  await until(scene.start + 0.2);
  await setCaption(page, scene.caption, true);
  const keepCard = page.locator('[data-oe-id="' + items[1].id + '"]');
  await swipe(page, keepCard, 132, 700);
  await page.waitForTimeout(750);
  if ((await keepCard.getAttribute("data-oe-state")) !== "kept") throw new Error("Demo swipe right did not keep the card");
  await endAt(scene);

  // Scene 8: swipe left drops a card; the feed counts both.
  scene = scenes[7];
  await until(scene.start + 0.2);
  await setCaption(page, scene.caption, true);
  const dropCard = page.locator('[data-oe-id="' + items[2].id + '"]');
  await swipe(page, dropCard, -132, 700);
  await page.waitForTimeout(800);
  if ((await dropCard.getAttribute("data-oe-state")) !== "dropped") throw new Error("Demo swipe left did not drop the card");
  await page.waitForTimeout(500);
  await endAt(scene);

  // Scene 9: Escape stops picking; cards stay.
  scene = scenes[8];
  await until(scene.start + 0.2);
  await setCaption(page, scene.caption, true);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(550);
  if (await page.evaluate(() => window.OdinsEyePicker.isPicking())) throw new Error("Demo Escape did not stop picking");
  await moveMouse(page, 930, 640, 1200);
  await page.waitForTimeout(900);
  await endAt(scene);

  // Scene 10: hold on the calm feed and the address.
  scene = scenes[9];
  await until(scene.start + 0.2);
  await setCaption(page, scene.caption, true);
  await page.waitForTimeout(800);
  await moveMouse(page, 880, 700, 1800);
  await endAt(scene);
  await until(total);

  await setCaption(page, "", false);
  await page.close();
  const recording = path.join(work, "demo-recording.webm");
  await video.saveAs(recording);
  await context.close();
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
  return recording;
}

async function clickAtLocator(page, locator, duration) {
  const box = await moveToLocator(page, locator, duration || 650);
  await page.mouse.down();
  await sleep(70);
  await page.mouse.up();
  await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2 + 1);
}

function mediaDuration(file) {
  const result = spawnSync(FFMPEG, ["-hide_banner", "-i", file], { encoding: "utf8" });
  const match = String(result.stderr || "").match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function encodeVideo(recording, narration, total) {
  const duration = mediaDuration(recording);
  const extra = Math.max(0, duration - total);
  const trimStart = extra > 0.15 ? Math.min(extra - 0.05, 1.6) : 0;
  const out = path.join(OUT, "demo.mp4");
  const args = [
    "-y", "-hide_banner", "-loglevel", "error",
    "-ss", trimStart.toFixed(3), "-i", recording, "-i", narration,
    "-map", "0:v:0", "-map", "1:a:0", "-t", total.toFixed(3),
    "-vf", "scale=" + WIDTH + ":" + HEIGHT + ":force_original_aspect_ratio=decrease,pad=" + WIDTH + ":" + HEIGHT + ":(ow-iw)/2:(oh-ih)/2:color=0x0c0d11,fps=" + FPS,
    "-c:v", "libx264", "-preset", "medium", "-crf", "27", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "128k",
    "-movflags", "+faststart", "-t", total.toFixed(3), out
  ];
  const result = spawnSync(FFMPEG, args, { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("ffmpeg encode failed: " + String(result.stderr || "").slice(0, 800));
  return out;
}

function makePoster(video, at) {
  const out = path.join(OUT, "demo-poster.jpg");
  const result = spawnSync(FFMPEG, ["-y", "-hide_banner", "-loglevel", "error", "-ss", at.toFixed(2), "-i", video, "-frames:v", "1", "-q:v", "2", out], { encoding: "utf8" });
  if (result.status !== 0) throw new Error("ffmpeg poster failed: " + String(result.stderr || "").slice(0, 400));
}

async function captureStills(work, buildDir, scenes) {
  const server = await startServer(buildDir);
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  // Real popup, 380 x 580 at 2x.
  const popupContext = await browser.newContext({ viewport: { width: 380, height: 580 }, deviceScaleFactor: 2 });
  const popupPage = await popupContext.newPage();
  await popupPage.goto(base + "/ext/popup.html", { waitUntil: "load" });
  await popupPage.waitForTimeout(250);
  await popupPage.screenshot({ path: path.join(OUT, "popup.png") });
  await popupContext.close();

  // after.png: real card feed with picks, copy, keep and drop at 1440 x 900.
  const afterContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const afterPage = await afterContext.newPage();
  await afterPage.goto(base + "/demo-pick.html", { waitUntil: "load" });
  await injectPicker(afterPage, buildDir);
  await startPicker(afterPage);
  for (const selector of ["#demo-link-1", "#demo-link-2", "#demo-link-3"]) {
    await afterPage.locator(selector).click();
    await afterPage.waitForTimeout(160);
  }
  let items = await afterPage.evaluate(() => window.OdinsEyePicker.getItems());
  await afterPage.locator('[data-oe-id="' + items[0].id + '"] [data-oe-copy]').click();
  await afterPage.waitForTimeout(180);
  await afterPage.locator('[data-oe-id="' + items[1].id + '"] [data-oe-keep]').click();
  await afterPage.locator('[data-oe-id="' + items[2].id + '"] [data-oe-drop]').click();
  await afterPage.evaluate(() => window.scrollTo(0, 0));
  await afterPage.waitForTimeout(350);
  await afterPage.screenshot({ path: path.join(OUT, "after.png") });
  await afterContext.close();

  // Store listing screenshot at 1280 x 800.
  const listingContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ["clipboard-read", "clipboard-write"] });
  const listingPage = await listingContext.newPage();
  await listingPage.goto(base + "/demo-pick.html", { waitUntil: "load" });
  await injectPicker(listingPage, buildDir);
  await startPicker(listingPage);
  for (const selector of ["#demo-link-1", "#demo-link-2", "#demo-link-3"]) {
    await listingPage.locator(selector).click();
    await listingPage.waitForTimeout(160);
  }
  items = await listingPage.evaluate(() => window.OdinsEyePicker.getItems());
  await listingPage.locator('[data-oe-id="' + items[0].id + '"] [data-oe-copy]').click();
  await listingPage.locator('[data-oe-id="' + items[1].id + '"] [data-oe-keep]').click();
  await listingPage.locator('[data-oe-id="' + items[2].id + '"] [data-oe-drop]').click();
  await listingPage.evaluate(() => window.scrollTo(0, 0));
  await listingPage.waitForTimeout(350);
  await listingPage.screenshot({ path: LISTING });
  await listingContext.close();

  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

async function main() {
  if (!fs.existsSync(ZIP)) throw new Error("Missing published zip: " + ZIP + " (run node tools/package.mjs first)");
  fs.mkdirSync(OUT, { recursive: true });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "odins-eye-media-"));
  try {
    const buildDir = path.join(work, "build");
    execFileSync("unzip", ["-q", ZIP, "-d", buildDir]);
    for (const name of ["link-cleaner.js", "picker.js", "popup.html", "popup.css", "popup.js"]) {
      if (!fs.existsSync(path.join(buildDir, name))) throw new Error("Published zip is missing " + name);
    }
    const { total, narration } = makeNarration(work);
    writeVtt(total);
    console.log("narration and captions: " + total.toFixed(1) + " s");
    const recording = await recordDemo(work, buildDir, SCENES, total);
    console.log("recorded real picker on demo-pick.html");
    const video = encodeVideo(recording, narration, total);
    makePoster(video, SCENES[2].start + 2.5);
    await captureStills(work, buildDir, SCENES);
    console.log("wrote demo.mp4, demo-poster.jpg, demo.vtt, popup.png, after.png and listing/screenshot-1280x800.png");
    console.log("demo.mp4: " + fs.statSync(video).size + " bytes, " + total.toFixed(1) + " s");
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("build-site-media: " + (error && error.stack ? error.stack : String(error)));
  process.exitCode = 1;
});
