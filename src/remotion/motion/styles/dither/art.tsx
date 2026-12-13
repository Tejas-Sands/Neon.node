// styles/dither/art.tsx — Dither's object library (engine/library): objects
// rasterised onto the dither grid and shaded with the look's Bayer matrix in
// the two inks; ornaments drawn as hard pixels. No words; type is never
// touched.
//
// OBJECTS, three treatments (the silhouette is the object's solid when the
// library has one, else its line art stroked bold), rasterised at one cell
// per CELL px (the pixel outline at two):
//   0 shaded  a dithered solid: the silhouette lit from the look's light
//             (a pseudo-sphere over its bounds), thresholded per cell by the
//             Bayer matrix, with a one-cell ink outline.
//   1 pixel   a 1-bit pixel outline: only the silhouette's edge cells, at
//             double cells, in ink.
//   2 shadow  the plate language: paper body in an ink outline over a 50%
//             dithered drop shadow.
//   A risk draws inverted: paper on a solid ink square (the style's
//   inverted block).
// ORNAMENTS (the box a scene gives is the mark's own box):
//   pointer   pixel arrows: solid, a shaft dithering up to the head, chevrons
//   ring      dithered rings: a pixel ellipse, an ellipse in a 50% halo, a
//             notched pixel box
//   underline checker underlines: a two-row checker, a dither ramp, a rule
//             over a dotted row
//   accent    pixel stars: a sparkle, a diamond, an eight-point star (the
//             sparkle and the star blink their tips once every 60 frames)
//   frame     pixel brackets: corner brackets, square brackets, an outlined
//             plate with a dithered shadow — all within FRAME_PAD
// MOTION (everything on twos, like the style): entrances wipe (revealed a
// cell column at a time), flicker (Bayer levels stutter on), pop (grows in
// eighths); idles pulse (a threshold shimmer: the Bayer matrix shifts a cell
// for 16 frames every 96) and none.
import React, { useLayoutEffect, useRef } from "react";
import { ICONS } from "../../engine/icons";
import type { Entrance, Idle } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { CELL, U, clamp, ditherMask, stepP, thresholdAt, two, useKit } from "./kit";
import type { DitherLook, Light } from "./look";

const TREATMENTS = ["shaded", "pixel", "shadow"] as const;
const ENTRANCES: readonly Entrance[] = ["wipe", "flicker", "pop"];
const IDLES: readonly Idle[] = ["pulse", "none"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames (the hook needs <= 38). */
export const ENTER_DUR = U * 2;
/** A frame's strokes keep within this many px of its box edge. */
export const FRAME_PAD = 30;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;

const rgbOf = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};

const LIGHTS: Record<Light, [number, number, number]> = {
  left: [-0.55, -0.55, 0.63],
  right: [0.55, -0.55, 0.63],
  top: [0, -0.78, 0.62],
};

// --- Rasterising ------------------------------------------------------------
interface Mask {
  n: number;
  inside: Uint8Array;
  /** Bounds of the inside cells. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const maskCache = new Map<string, Mask>();

/** The object's silhouette on an n x n grid (24-unit art scaled to n). */
function maskOf(id: string, n: number): Mask {
  const key = `${id}|${n}`;
  const hit = maskCache.get(key);
  if (hit) return hit;
  const cv = document.createElement("canvas");
  cv.width = n;
  cv.height = n;
  const ctx = cv.getContext("2d")!;
  ctx.scale(n / 24, n / 24);
  const sil = SOLIDS[id];
  if (sil) {
    for (const d of sil) ctx.fill(new Path2D(d));
  } else {
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const d of ICONS[id] ?? ICONS.node) ctx.stroke(new Path2D(d));
  }
  const data = ctx.getImageData(0, 0, n, n).data;
  const inside = new Uint8Array(n * n);
  let x0 = n;
  let y0 = n;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (data[(y * n + x) * 4 + 3] > 127) {
        inside[y * n + x] = 1;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const m = { n, inside, x0, y0, x1, y1 };
  if (maskCache.size > 400) maskCache.clear();
  maskCache.set(key, m);
  return m;
}

const at = (m: Mask, x: number, y: number) => (x >= 0 && y >= 0 && x < m.n && y < m.n ? m.inside[y * m.n + x] : 0);
const edge = (m: Mask, x: number, y: number) => at(m, x, y) === 1 && (!at(m, x - 1, y) || !at(m, x + 1, y) || !at(m, x, y - 1) || !at(m, x, y + 1));

/** The object drawn on the grid: `tr` the treatment, `ph` the Bayer phase
 * (the shimmer), `fill` the pixel treatment's interior flash level. */
const Raster: React.FC<{ look: DitherLook; id: string; n: number; cell: number; tr: number; ink: string; paper: string; ph: number; fill: number }> = ({ look, id, n, cell, tr, ink, paper, ph, fill }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const m = maskOf(id, n);
    const img = ctx.createImageData(n, n);
    const I = rgbOf(ink);
    const P = rgbOf(paper);
    const L = LIGHTS[look.light];
    const B = look.bayer;
    const put = (x: number, y: number, c: [number, number, number]) => {
      const o = (y * n + x) * 4;
      img.data[o] = c[0];
      img.data[o + 1] = c[1];
      img.data[o + 2] = c[2];
      img.data[o + 3] = 255;
    };
    const cx = (m.x0 + m.x1 + 1) / 2;
    const cy = (m.y0 + m.y1 + 1) / 2;
    const r = Math.max(2, Math.max(m.x1 - m.x0, m.y1 - m.y0) / 2 + 1);
    const sh = Math.max(2, Math.round(n * 0.05));
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const inn = at(m, x, y) === 1;
        if (tr === 1) {
          if (edge(m, x, y)) put(x, y, I);
          else if (inn && fill > 0 && thresholdAt(B, x, y) < fill) put(x, y, I);
          continue;
        }
        if (tr === 2) {
          if (inn) put(x, y, edge(m, x, y) ? I : P);
          else if (at(m, x - sh, y - sh) && thresholdAt(B, x + ph, y + ph) < 0.5) put(x, y, I);
          continue;
        }
        if (!inn) continue;
        if (edge(m, x, y)) {
          put(x, y, I);
          continue;
        }
        const dx = (x + 0.5 - cx) / r;
        const dy = (y + 0.5 - cy) / r;
        const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, dx * dx + dy * dy)));
        const b = 0.12 + 0.88 * Math.max(0, dx * L[0] + dy * L[1] + nz * L[2]);
        put(x, y, b > thresholdAt(B, x + ph, y + ph) ? P : I);
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [look.light, look.bayer, id, n, tr, ink, paper, ph, fill]);
  return <canvas ref={ref} width={n} height={n} style={{ display: "block", width: n * cell, height: n * cell, imageRendering: "pixelated" }} />;
};

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
const FLICKER = [0.25, 0, 0.5, 0.25, 0.75, 0.5, 1, 1];

export const DitherObject: React.FC<ObjectArtProps<DitherLook>> = ({ look, id, size, variant, at: t0, salt, risk = false }) => {
  const k = useKit(look);
  const f = two(k.f);
  if (f < t0) return null;
  const kind = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const land = t0 + ENTER_DUR;
  const p = stepP(k.f, t0, ENTER_DUR);
  const tr = mod(variant, TREATMENTS.length);
  const cell = tr === 1 ? CELL * 2 : CELL;
  const pad = risk ? Math.round(size * 0.1 / cell) * cell : 0;
  const n = Math.max(6, Math.floor((size - pad * 2) / cell));
  const ink = risk ? look.paper.bg : look.ink;
  const paper = risk ? look.ink : look.paper.bg;
  // Pulse: a threshold shimmer for 16 frames every 96.
  const t = f - land;
  const on = idle === "pulse" && t >= 0 && t % 96 < 16;
  const ph = on ? 1 + Math.floor((t % 96) / 4) : 0;
  const fill = on ? 0.25 * (1 - (t % 96) / 16) : 0;

  let style: React.CSSProperties = {};
  if (f < land) {
    if (kind === "wipe") {
      const shown = Math.round(p * n) * cell;
      style = { clipPath: `inset(0 ${Math.max(0, size - pad - shown)}px 0 0)` };
    } else if (kind === "flicker") {
      style = ditherMask(FLICKER[Math.min(FLICKER.length - 1, Math.floor((f - t0) / 2))], look.bayer);
    } else {
      style = { transform: `scale(${(0.5 + 0.5 * Math.round(p * 8) / 8).toFixed(3)})` };
    }
  }
  const off = Math.floor((size - n * cell) / 2);
  return (
    <div style={{ position: "relative", width: size, height: size, ...style }}>
      {risk && <div style={{ position: "absolute", inset: 0, background: look.ink }} />}
      <div style={{ position: "absolute", left: off, top: off }}>
        <Raster look={look} id={id} n={n} cell={cell} tr={tr} ink={ink} paper={paper} ph={ph} fill={fill} />
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments
// ---------------------------------------------------------------------------
type Cell = [number, number];

const Cells: React.FC<{ list: Cell[]; c: number; color: string; w: number; h: number; ox?: number; oy?: number }> = ({ list, c, color, w, h, ox = 0, oy = 0 }) => (
  <svg width={w} height={h} shapeRendering="crispEdges" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
    <g fill={color}>
      {list.map(([x, y], i) => (
        <rect key={i} x={ox + x * c} y={oy + y * c} width={c} height={c} />
      ))}
    </g>
  </svg>
);

const bitmap = (rows: readonly string[]): Cell[] => {
  const out: Cell[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === "X") out.push([x, y]);
  });
  return out;
};

const SPARKLE = ["...X...", "...X...", "..XXX..", "XXXXXXX", "..XXX..", "...X...", "...X..."];
const DIAMOND = ["..X..", ".XXX.", "XXXXX", ".XXX.", "..X.."];
const STAR8 = ["X..X..X", ".X.X.X.", "..XXX..", "XXXXXXX", "..XXX..", ".X.X.X.", "X..X..X"];
/** A star's tips (they blink). */
const tipsOf = (rows: readonly string[]): ((x: number, y: number) => boolean) => {
  const n = rows.length - 1;
  return (x, y) => x === 0 || y === 0 || x === n || y === n;
};

/** An ellipse's cells on a grid: the outline (inside with an outside
 * neighbour), or the band just outside it. */
function ellipseCells(gw: number, gh: number, band: number): { line: Cell[]; halo: Cell[] } {
  const cx = gw / 2;
  const cy = gh / 2;
  const rx = gw / 2 - band - 0.5;
  const ry = gh / 2 - band - 0.5;
  const d = (x: number, y: number) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
  const inn = (x: number, y: number) => d(x, y) <= 1;
  const line: Cell[] = [];
  const halo: Cell[] = [];
  const rb = (1 + (band + 0.5) / Math.min(rx, ry)) ** 2;
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      if (inn(x, y) && (!inn(x - 1, y) || !inn(x + 1, y) || !inn(x, y - 1) || !inn(x, y + 1))) line.push([x, y]);
      else if (!inn(x, y) && d(x, y) <= rb) halo.push([x, y]);
    }
  return { line, halo };
}

export const DitherOrnament: React.FC<OrnamentArtProps<DitherLook> & { tone?: "on" }> = ({ look, role, w, h, variant, at: t0, salt: _salt, tone }) => {
  const k = useKit(look);
  const f = two(k.f);
  if (f < t0) return null;
  const v = mod(variant, ORNAMENTS[role]);
  const ink = tone === "on" ? look.paper.bg : look.ink;
  const B = look.bayer;
  const p = stepP(k.f, t0, U * 2);
  const dIn = ditherMask(stepP(k.f, t0, U), B);
  const wipe = (c: number): React.CSSProperties => (p >= 1 ? {} : { clipPath: `inset(-50% ${Math.max(0, w - Math.round((p * w) / c) * c)}px -50% -50%)` });
  const box = (style: React.CSSProperties, children: React.ReactNode) => <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, ...style }}>{children}</div>;

  switch (role) {
    case "pointer": {
      const c = clamp(Math.floor(h / 7), CELL, 16);
      const gw = Math.floor(w / c);
      const oy = Math.floor((h - 7 * c) / 2);
      const head = 4;
      const hx = gw - head;
      const list: Cell[] = [];
      if (v === 2) {
        // Three chevrons, one cell thick.
        const step = Math.max(5, Math.floor(gw / 3));
        for (let j = 0; j < 3; j++) {
          const x0 = gw - 4 - j * step;
          for (let i = 0; i < 4; i++) {
            list.push([x0 + i, i]);
            if (i < 3) list.push([x0 + i, 6 - i]);
          }
        }
        return box(wipe(c), <Cells list={list} c={c} color={ink} w={w} h={h} oy={oy} />);
      }
      for (let y = 0; y < 7; y++) {
        const span = 4 - Math.abs(3 - y);
        for (let i = 0; i < span; i++) list.push([hx + i, y]);
      }
      for (let x = 0; x < hx; x++)
        for (let y = 2; y <= 4; y++) {
          // v1: the shaft dithers up to the head.
          if (v === 1 && thresholdAt(B, x, y) >= (x + 1) / hx) continue;
          list.push([x, y]);
        }
      return box(wipe(c), <Cells list={list} c={c} color={ink} w={w} h={h} oy={oy} />);
    }
    case "ring": {
      if (v === 2) {
        // A notched pixel box.
        const c = 8;
        const gw = Math.floor(w / c);
        const gh = Math.floor(h / c);
        const list: Cell[] = [];
        for (let x = 1; x < gw - 1; x++) list.push([x, 0], [x, gh - 1]);
        for (let y = 1; y < gh - 1; y++) list.push([0, y], [gw - 1, y]);
        return box(dIn, <Cells list={list} c={c} color={ink} w={w} h={h} ox={(w - gw * c) / 2} oy={(h - gh * c) / 2} />);
      }
      // Even grids: the centre falls between cells, so no extreme is a
      // lone one-cell nub.
      const c = v === 1 ? CELL : 8;
      const gw = Math.floor(w / c / 2) * 2;
      const gh = Math.floor(h / c / 2) * 2;
      const band = v === 1 ? 3 : 0;
      const { line, halo } = ellipseCells(gw, gh, band);
      const thick: Cell[] = v === 1 ? line.flatMap(([x, y]) => [[x, y] as Cell, [x + (x < gw / 2 ? 1 : -1), y] as Cell]) : line;
      const dots = v === 1 ? halo.filter(([x, y]) => thresholdAt(B, x, y) < 0.3) : [];
      return box(dIn, <Cells list={[...thick, ...dots]} c={c} color={ink} w={w} h={h} ox={(w - gw * c) / 2} oy={(h - gh * c) / 2} />);
    }
    case "underline": {
      if (v === 1) {
        // A dither ramp: solid at the left, thinning to the right.
        const c = CELL;
        const gw = Math.floor(w / c);
        const gh = clamp(Math.floor(h / c / 2), 2, 4);
        const list: Cell[] = [];
        for (let x = 0; x < gw; x++) for (let y = 0; y < gh; y++) if (thresholdAt(B, x, y) < 1 - (x / gw) * 0.88) list.push([x, y]);
        return box(wipe(c), <Cells list={list} c={c} color={ink} w={w} h={h} oy={Math.round((h - gh * c) / 2)} />);
      }
      const c = clamp(Math.floor(h / 3), CELL, 8);
      const gw = Math.floor(w / c);
      const list: Cell[] = [];
      if (v === 0) {
        // A two-row checker.
        for (let x = 0; x < gw; x++) list.push([x, x % 2]);
        return box(wipe(c), <Cells list={list} c={c} color={ink} w={w} h={h} oy={Math.round((h - 2 * c) / 2)} />);
      }
      for (let x = 0; x < gw; x++) {
        list.push([x, 0]);
        if (x % 2 === 0) list.push([x, 2]);
      }
      return box(wipe(c), <Cells list={list} c={c} color={ink} w={w} h={h} oy={Math.round((h - 3 * c) / 2)} />);
    }
    case "accent": {
      const rows = v === 0 ? SPARKLE : v === 1 ? DIAMOND : STAR8;
      const c = Math.max(2, Math.floor(Math.min(w, h) / rows.length));
      const tip = tipsOf(rows);
      const blink = v !== 1 && f >= t0 + U && (f - t0 - U) % 60 < 4;
      const list = bitmap(rows).filter(([x, y]) => !(blink && tip(x, y)));
      const S = rows.length * c;
      return box(dIn, <Cells list={list} c={c} color={ink} w={w} h={h} ox={Math.floor((w - S) / 2)} oy={Math.floor((h - S) / 2)} />);
    }
    case "frame": {
      const c = 8;
      const ins = 4;
      const gw = Math.floor((w - ins * 2) / c);
      const gh = Math.floor((h - ins * 2) / c);
      const ox = Math.floor((w - gw * c) / 2);
      const oy = Math.floor((h - gh * c) / 2);
      const list: Cell[] = [];
      if (v === 0) {
        const a = Math.min(3, Math.floor(gw / 3), Math.floor(gh / 3));
        for (let i = 0; i < a; i++) {
          list.push([i, 0], [0, i], [gw - 1 - i, 0], [gw - 1, i], [i, gh - 1], [0, gh - 1 - i], [gw - 1 - i, gh - 1], [gw - 1, gh - 1 - i]);
        }
        return box(dIn, <Cells list={list} c={c} color={ink} w={w} h={h} ox={ox} oy={oy} />);
      }
      if (v === 1) {
        for (let y = 0; y < gh; y++) list.push([0, y], [gw - 1, y]);
        list.push([1, 0], [1, gh - 1], [gw - 2, 0], [gw - 2, gh - 1]);
        return box(dIn, <Cells list={list} c={c} color={ink} w={w} h={h} ox={ox} oy={oy} />);
      }
      // An outlined plate over a dithered shadow (SH px down-right).
      const SH = CELL * 3;
      const b = CELL;
      const shadow: Cell[] = [];
      const sx0 = Math.floor((w - ins - SH) / CELL);
      const sy0 = Math.floor((h - ins - SH) / CELL);
      const gx = Math.floor((w - ins) / CELL);
      const gy = Math.floor((h - ins) / CELL);
      const ix = Math.floor((ins + SH) / CELL);
      for (let x = ix; x < gx; x++) for (let y = sy0; y < gy; y++) if (thresholdAt(B, x, y) < 0.5) shadow.push([x, y]);
      for (let y = ix; y < sy0; y++) for (let x = sx0; x < gx; x++) if (thresholdAt(B, x, y) < 0.5) shadow.push([x, y]);
      return box(dIn, (
        <>
          <Cells list={shadow} c={CELL} color={ink} w={w} h={h} />
          <div style={{ position: "absolute", left: ins, top: ins, width: w - ins * 2 - SH, height: h - ins * 2 - SH, boxSizing: "border-box", border: `${b}px solid ${ink}` }} />
        </>
      ));
    }
  }
};

export const art: StyleArt<DitherLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.paper.bg,
  Object: DitherObject,
  Ornament: DitherOrnament,
};
