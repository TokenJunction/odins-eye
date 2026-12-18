#!/usr/bin/env node
// Copyright (c) 2026 Token Junction LLC. All rights reserved.
//
// Build the Odin's Eye packages from extension/.
//
//   dist/odins-eye-<version>.zip            Chrome and Edge (manifest at zip root)
//   dist/odins-eye-<version>-firefox.zip    Same code, Firefox manifest variant
//
// When the site folder exists beside this folder in the ValhallaOS tree
// (website/odins-eye/, or ODINS_SITE_DIR), the two zips are copied there too
// so the product page always downloads the current package. A standalone fork
// has no site folder, so that copy is skipped.
//
// Unzip the Chrome/Edge zip into a folder and load that folder unpacked, or
// upload the zip to a store dashboard as is. No network access is used.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const EXTENSION = path.join(ROOT, "extension");
const DIST = path.join(ROOT, "dist");

const manifest = JSON.parse(fs.readFileSync(path.join(EXTENSION, "manifest.json"), "utf8"));
const version = manifest.version;

function copyFolder(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) copyFolder(source, target);
    else fs.copyFileSync(source, target);
  }
}

function zipFolder(staging, outFile) {
  fs.rmSync(outFile, { force: true });
  execFileSync("zip", ["-r", "-X", "-q", outFile, "."], { cwd: staging, stdio: "inherit" });
}

function firefoxManifest(source) {
  const copy = JSON.parse(JSON.stringify(source));
  delete copy.side_panel;
  copy.permissions = (copy.permissions || []).filter((name) => name !== "sidePanel");
  copy.browser_specific_settings = {
    gecko: {
      id: "odins-eye@valos.live",
      strict_min_version: "115.0"
    }
  };
  return copy;
}

fs.mkdirSync(DIST, { recursive: true });
const work = fs.mkdtempSync(path.join(os.tmpdir(), "odins-eye-"));

try {
  const chromeStage = path.join(work, "chrome");
  copyFolder(EXTENSION, chromeStage);
  const chromeZip = path.join(DIST, `odins-eye-${version}.zip`);
  zipFolder(chromeStage, chromeZip);
  console.log("built " + path.relative(process.cwd(), chromeZip));

  const firefoxStage = path.join(work, "firefox");
  copyFolder(EXTENSION, firefoxStage);
  fs.writeFileSync(path.join(firefoxStage, "manifest.json"), JSON.stringify(firefoxManifest(manifest), null, 2) + "\n");
  const firefoxZip = path.join(DIST, `odins-eye-${version}-firefox.zip`);
  zipFolder(firefoxStage, firefoxZip);
  console.log("built " + path.relative(process.cwd(), firefoxZip));

  const siteDir = process.env.ODINS_SITE_DIR || path.resolve(ROOT, "../../website/odins-eye");
  if (fs.existsSync(siteDir)) {
    for (const [name, source] of [
      [`odins-eye-${version}.zip`, chromeZip],
      [`odins-eye-${version}-firefox.zip`, firefoxZip]
    ]) {
      const target = path.join(siteDir, name);
      fs.copyFileSync(source, target);
      console.log("synced " + path.relative(process.cwd(), target));
    }
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
