#!/usr/bin/env node
// Copyright (c) 2026 Token Junction LLC. All rights reserved.
//
// Draw the Odin's Eye icons: our own mark, an almond eye with a gold ringed
// iris and a dark pupil on a calm dark rounded tile. No image library and no
// downloads: shapes are drawn into a pixel grid and written as PNG.
//
//   node tools/build-icons.mjs
//   node tools/build-icons.mjs --check

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, "../extension/icons");
const SIZES = [16, 32, 48, 128];
const check = process.argv.includes("--check");

function hex(value) {
  return [parseInt(value.slice(1, 3), 16), parseInt(value.slice(3, 5), 16), parseInt(value.slice(5, 7), 16)];
}

const BG = hex("#12141a");
const EYE_DARK = hex("#0d0e12");
const GOLD = hex("#d7b06a");

function insideRoundBox(x, y, half, radius) {
  const qx = Math.max(Math.abs(x) - (half - radius), 0);
  const qy = Math.max(Math.abs(y) - (half - radius), 0);
  return Math.hypot(qx, qy) <= radius;
}

// Almond eye: intersection of two circular arcs with tips at (+/-W, 0).
function eyeShape(W, H) {
  const R = (W * W + H * H) / (2 * H);
  const d = R - H;
  return { W, R, d };
}

const OUTER = eyeShape(11.4, 6.2);
const INNER = eyeShape(9.7, 4.6);

function insideEye(x, y, shape) {
  const W = shape.W;
  return Math.abs(x) <= W && x * x + (Math.abs(y) + shape.d) ** 2 <= shape.R ** 2;
}

function outsideInnerToEye(x, y) {
  return !insideEye(x, y, INNER);
}

function sampleColor(x, y) {
  // Rounded dark tile, full-bleed at 32 units square.
  if (!insideRoundBox(x - 16, y - 16, 15.4, 7)) return null;
  let color = BG;

  const dx = x - 16;
  const dy = y - 16;

  if (insideEye(dx, dy, OUTER)) {
    if (outsideInnerToEye(dx, dy)) {
      color = GOLD;
    } else {
      color = EYE_DARK;
      const dist = Math.hypot(dx, dy);
      if (dist <= 3.55) color = GOLD;
      if (dist <= 1.55) color = EYE_DARK;
    }
  }
  return color;
}

function pixels(size) {
  const samples = size <= 32 ? 8 : 4;
  const data = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let hits = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const x = ((px + (sx + 0.5) / samples) / size) * 32;
          const y = ((py + (sy + 0.5) / samples) / size) * 32;
          const color = sampleColor(x, y);
          if (!color) continue;
          r += color[0];
          g += color[1];
          b += color[2];
          hits += 1;
        }
      }
      const at = (py * size + px) * 4;
      if (hits > 0) {
        data[at] = Math.round(r / hits);
        data[at + 1] = Math.round(g / hits);
        data[at + 2] = Math.round(b / hits);
      }
      data[at + 3] = Math.round((hits / (samples * samples)) * 255);
    }
  }
  return data;
}

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = -1;
  for (let i = 0; i < buffer.length; i += 1) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size, data) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * stride] = 0;
    data.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

fs.mkdirSync(OUT, { recursive: true });
let stale = 0;
for (const size of SIZES) {
  const file = path.join(OUT, `icon-${size}.png`);
  const bytes = png(size, pixels(size));
  if (check) {
    const current = fs.existsSync(file) ? fs.readFileSync(file) : null;
    if (!current || !current.equals(bytes)) {
      console.error("stale: " + path.relative(process.cwd(), file));
      stale += 1;
    }
    continue;
  }
  fs.writeFileSync(file, bytes);
  console.log("wrote " + path.relative(process.cwd(), file));
}
if (check && stale) process.exit(1);
if (check) console.log("icons are current");
