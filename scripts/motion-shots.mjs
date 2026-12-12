#!/usr/bin/env node
// Still frames + labelled contact sheets for the motion engine.
//
//   node scripts/motion-shots.mjs --entry <main|style-id> --fixture <props.json>
//        --seed <n[,n...]> --frames <auto|dense|a,b,c> --out <dir>
//        [--scale 0.3] [--style <id>] [--pack <name>] [--cols 5] [--rows 2]
//        [--no-sheet] [--keep-bundle] [--concurrency 2]
//   MOTION_GL=swangle  open Chrome with that GL backend (WebGL styles: studio)
//
//   --entry main        composition MyComp from src/remotion/index.ts (the
//                       production entry, real public/ symlinked in)
//   --entry <style-id>  composition MotionDev from
//                       src/remotion/motion/dev/entry-<id>.tsx with an empty
//                       public dir: one style's code only, so a half-written
//                       neighbour can never break this bundle
//   --entry gallery     composition Gallery (dev/Gallery.tsx): one style's
//                       object library. Needs --style; --page objects (the
//                       default) or ornaments; no --fixture. --frames auto
//                       or dense step through the entrances into the idle.
//   --style / --pack    write theme.motionStyle / theme.formatPack
//   --frames auto       frame 0 + per scene: start+6, middle, end-8
//   --frames dense      frame 0 + per scene: start+2, start+10, middle, end-4
//   --frames s3,s5      a close look at scenes 3 and 5 (0-based): nine frames
//                       each, dense through the entrance; mixes with numbers
//   --keep-bundle       reuse the bundle from a previous run if it exists
//
// Several seeds write into <out>/s<seed>/. Frames are f<frame>.png; sheets
// are sheet-<k>.png, each tile labelled with its frame and scene number.
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { bundle } = require("@remotion/bundler");
const { openBrowser, renderStill, selectComposition } = require("@remotion/renderer");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (!a.startsWith("--")) continue;
  const key = a.slice(2);
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith("--")) args[key] = true;
  else {
    args[key] = next;
    i++;
  }
}
const need = (k) => {
  if (args[k] === undefined || args[k] === true) {
    console.error(`motion-shots: missing --${k}`);
    process.exit(2);
  }
  return String(args[k]);
};

const entry = need("entry");
const isMain = entry === "main";
const isGallery = entry === "gallery";
const fixturePath = isGallery ? null : path.resolve(ROOT, need("fixture"));
const seeds = need("seed").split(",").map((s) => Number(s.trim()));
const framesArg = need("frames");
const outBase = path.resolve(ROOT, need("out"));
const scale = Number(args.scale ?? 0.3);
const cols = Number(args.cols ?? 5);
const rows = Number(args.rows ?? 2);
const concurrency = Number(args.concurrency ?? 2);
const TIMEOUT_MS = 180000; // fonts load from the network; the machine may be busy

if (seeds.some((s) => !Number.isFinite(s))) {
  console.error("motion-shots: --seed must be a number or a comma list of numbers");
  process.exit(2);
}

const entryPoint = isMain
  ? path.join(ROOT, "src/remotion/index.ts")
  : path.join(ROOT, `src/remotion/motion/dev/entry-${entry}.tsx`);
const compositionId = isMain ? "MyComp" : isGallery ? "Gallery" : "MotionDev";
if (!fs.existsSync(entryPoint)) {
  console.error(`motion-shots: no entry file ${path.relative(ROOT, entryPoint)}`);
  process.exit(2);
}

const GALLERY_LEN = 120; // dev/Gallery.tsx GALLERY_FRAMES
const GALLERY_PICKS = {
  auto: [0, 24, 32, 40, 48, 56, 66, 80, 100, 119],
  dense: [0, 20, 22, 24, 26, 28, 30, 32, 36, 40, 44, 48, 52, 56, 60, 66, 72, 80, 100, 119],
};
const page = String(args.page ?? "objects");
if (isGallery) {
  need("style");
  if (page !== "objects" && page !== "ornaments") {
    console.error(`motion-shots: --page must be objects or ornaments (got "${page}")`);
    process.exit(2);
  }
}

const baseProps = isGallery ? { scenes: [{ durationInFrames: GALLERY_LEN }] } : JSON.parse(fs.readFileSync(fixturePath, "utf8"));
baseProps.theme = { ...(baseProps.theme ?? {}) };
if (typeof args.style === "string") baseProps.theme.motionStyle = args.style;
if (typeof args.pack === "string") baseProps.theme.formatPack = args.pack;
const propsFor = (seed) =>
  isGallery ? { style: String(args.style), seed, page } : { ...baseProps, theme: { ...baseProps.theme, seed } };

const durs = (baseProps.scenes ?? []).map((s) => Math.max(1, Math.round(s.durationInFrames)));
const starts = [0];
for (const d of durs) starts.push(starts[starts.length - 1] + d);
const total = starts[starts.length - 1];

const sceneOf = (f) => {
  let i = 0;
  while (i < durs.length - 1 && f >= starts[i + 1]) i++;
  return i;
};
const pickFrames = () => {
  if (isGallery && (framesArg === "auto" || framesArg === "dense")) return GALLERY_PICKS[framesArg];
  const set = new Set([0]);
  const add = (f) => set.add(Math.min(total - 1, Math.max(0, Math.round(f))));
  if (framesArg === "auto" || framesArg === "dense") {
    durs.forEach((d, i) => {
      const s = starts[i];
      if (framesArg === "auto") {
        add(s + Math.min(6, d - 1));
        add(s + d / 2);
        add(s + Math.max(0, d - 8));
      } else {
        add(s + Math.min(2, d - 1));
        add(s + Math.min(10, d - 1));
        add(s + d / 2);
        add(s + Math.max(0, d - 4));
      }
    });
  } else {
    set.clear();
    for (const part of framesArg.split(",")) {
      const sm = part.trim().match(/^s(\d+)$/);
      if (sm) {
        const i = Number(sm[1]);
        if (i >= durs.length) {
          console.error(`motion-shots: no scene ${i} (fixture has ${durs.length})`);
          process.exit(2);
        }
        const st = starts[i];
        const d = durs[i];
        for (const k of [0, 4, 8, 12, 18, 26, Math.round(d / 2), d - 8, d - 1]) add(st + Math.max(0, Math.min(d - 1, k)));
        continue;
      }
      const f = Number(part.trim());
      if (!Number.isFinite(f)) {
        console.error(`motion-shots: bad frame "${part}"`);
        process.exit(2);
      }
      // Explicit frames are kept past the fixture's end: a dev entry (FxLab)
      // can be longer than the fixture. Frames past the composition are
      // dropped when rendering.
      set.add(Math.max(0, Math.round(f)));
    }
  }
  return [...set].sort((a, b) => a - b);
};
const frames = pickFrames();

const bundleDir = path.join(ROOT, "out/motion-dev/_bundles", entry);
const haveBundle = fs.existsSync(path.join(bundleDir, "index.html"));

const run = async () => {
  let serveUrl = bundleDir;
  if (!(args["keep-bundle"] && haveBundle)) {
    fs.rmSync(bundleDir, { recursive: true, force: true });
    fs.mkdirSync(bundleDir, { recursive: true });
    const emptyPublic = fs.mkdtempSync(path.join(os.tmpdir(), "motion-public-"));
    const t0 = Date.now();
    serveUrl = await bundle({
      entryPoint,
      outDir: bundleDir,
      publicDir: isMain ? path.join(ROOT, "public") : emptyPublic,
      symlinkPublicDir: isMain,
      enableCaching: true,
      webpackOverride: isMain ? (c) => require("@remotion/tailwind-v4").enableTailwind(c) : (c) => c,
    });
    console.log(`bundled ${entry} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }

  // MOTION_GL=swangle for WebGL styles (Studio), as the production render's --gl.
  const browser = await openBrowser("chrome", process.env.MOTION_GL ? { chromiumOptions: { gl: process.env.MOTION_GL } } : {});
  let failed = 0;
  try {
    for (const seed of seeds) {
      const outDir = seeds.length > 1 ? path.join(outBase, `s${seed}`) : outBase;
      fs.rmSync(outDir, { recursive: true, force: true });
      fs.mkdirSync(outDir, { recursive: true });
      const inputProps = propsFor(seed);
      const composition = await selectComposition({
        serveUrl,
        id: compositionId,
        inputProps,
        puppeteerInstance: browser,
        timeoutInMilliseconds: TIMEOUT_MS,
      });
      const queue = frames.filter((f) => f < composition.durationInFrames);
      const t0 = Date.now();
      const items = [];
      let next = 0;
      const worker = async () => {
        while (next < queue.length) {
          const f = queue[next++];
          const output = path.join(outDir, `f${String(f).padStart(4, "0")}.png`);
          try {
            await renderStill({
              composition,
              serveUrl,
              output,
              frame: f,
              inputProps,
              scale,
              imageFormat: "png",
              puppeteerInstance: browser,
              overwrite: true,
              timeoutInMilliseconds: TIMEOUT_MS,
            });
            items.push({ f, output });
          } catch (err) {
            failed++;
            console.error(`  frame ${f} failed: ${String(err && err.message ? err.message : err).split("\n")[0]}`);
          }
        }
      };
      await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
      items.sort((a, b) => a.f - b.f);
      console.log(
        `seed ${seed}: ${items.length}/${queue.length} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${path.relative(ROOT, outDir)}`,
      );
      if (!args["no-sheet"] && items.length) {
        const spec = items.map((it) => `${it.output}|f${it.f} s${sceneOf(it.f)}`);
        const res = spawnSync(
          "python3",
          [path.join(ROOT, "scripts/motion-sheet.py"), outDir, String(cols), String(rows), ...spec],
          { stdio: "inherit" },
        );
        if (res.status !== 0) failed++;
      }
    }
  } finally {
    await browser.close({ silent: true });
  }
  if (failed) {
    console.error(`motion-shots: ${failed} failure(s)`);
    process.exit(1);
  }
};

run().catch((err) => {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
