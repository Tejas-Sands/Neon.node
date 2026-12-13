// styles/terminal/art.tsx — Terminal's object library (engine/library):
// objects printed by the console and ornaments made of its own furniture.
// Nothing eases: a thing is printed or not, and changes in whole steps. The
// only glyphs drawn are - = > # * + . (never a letter or a digit).
//
// OBJECTS, three treatments (phosphor: the display tube colour; risk in the
// alert colour; glow from drop-shadow only):
//   0 pixel   the object's line art rasterised onto a cell grid (the kit's
//             PixelIcon, as the icon beat draws it).
//   1 ascii   ASCII art from the object's solid (else its line art): each
//             cell's coverage, lit from the top left, picks one of
//             . - = + * # in the body face; spaces are dark.
//   2 window  the line art inside a box-drawing window: a lit title bar
//             with three furniture cells (no text), side and bottom lines.
// ORNAMENTS (the box a scene gives is the mark's own box):
//   pointer   --> and ==> typed out to the box's width, a cell arrow
//   ring      box rings: single line, double line, corners only
//   underline ==== and ---- typed out, a row of lit cells
//   accent    a block cursor (blinks), an underscore cursor (blinks), an
//             inverse cell
//   frame     [ ] brackets as grid lines, box corners, a dashed box — all
//             within FRAME_PAD
// MOTION: entrances wipe (printed row by row), flicker (the shared flicker:
// whole on/off states, at most 3 changes a second), draw (typed: ASCII in
// reading order behind a block cursor; the pixel and window rows behind it);
// idles pulse (a cursor blinks at the object's lower right, the style's
// blink) and none.
import React from "react";
import { useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import { faceCss } from "../../engine/fonts";
import { ICONS } from "../../engine/icons";
import type { Entrance, Idle } from "../../engine/library/motion";
import { enterPose } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { PixelIcon, bloomOf, glowBox, glowText, ink, kitOf } from "./kit";
import { BLINK, UNIT, type TermLook } from "./look";

const TREATMENTS = ["pixel", "ascii", "window"] as const;
const ENTRANCES: readonly Entrance[] = ["wipe", "flicker", "draw"];
const IDLES: readonly Idle[] = ["pulse", "none"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames (the hook needs <= 46). */
export const ENTER_DUR = UNIT * 3;
/** A frame's strokes keep within this many px of its box edge. */
export const FRAME_PAD = 30;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;
/** 0 -> 1 in whole frame steps over [at, at + dur). */
const stepFrac = (f: number, at: number, dur: number) => (f < at ? 0 : dur <= 0 ? 1 : Math.min(1, (f - at + 1) / dur));

// --- ASCII --------------------------------------------------------------------
/** Darkest to brightest; a space is an unlit cell. */
const RAMP = [" ", ".", "-", "=", "+", "*", "#"];
const PIXEL_N = 24;
const ASCII_COLS = 24;
const ASCII_ROWS = 12;
const asciiCache = new Map<string, string[]>();

/** The object's ASCII rows: coverage per cell (cells twice as tall as wide)
 * times a light from the top left, mapped onto RAMP. */
function asciiOf(id: string): string[] {
  const hit = asciiCache.get(id);
  if (hit) return hit;
  if (typeof document === "undefined") return [];
  const SS = 8;
  const W = ASCII_COLS * SS;
  const H = ASCII_ROWS * SS * 2;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  if (!ctx) return [];
  ctx.setTransform(W / 24, 0, 0, H / 24, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#fff";
  const sil = SOLIDS[id];
  if (sil) for (const d of sil) ctx.fill(new Path2D(d));
  else {
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const d of ICONS[id] ?? ICONS.node) ctx.stroke(new Path2D(d));
  }
  const data = ctx.getImageData(0, 0, W, H).data;
  const ch = SS * 2;
  const rows: string[] = [];
  for (let r = 0; r < ASCII_ROWS; r++) {
    let line = "";
    for (let c = 0; c < ASCII_COLS; c++) {
      let cov = 0;
      for (let y = 0; y < ch; y++) for (let x = 0; x < SS; x++) cov += data[((r * ch + y) * W + c * SS + x) * 4 + 3];
      cov /= ch * SS * 255;
      // Light from the top left: brighter there, never below 45%.
      const u = (c + 0.5) / ASCII_COLS;
      const v = (r + 0.5) / ASCII_ROWS;
      const lit = 1 - 0.55 * Math.min(1, Math.max(0, (u + v) / 2 - 0.15) / 0.85);
      const level = cov < 0.12 ? 0 : Math.max(1, Math.min(RAMP.length - 1, Math.round(cov * lit * (RAMP.length - 1))));
      line += RAMP[level];
    }
    rows.push(line.replace(/\s+$/, ""));
  }
  asciiCache.set(id, rows);
  return rows;
}

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
export const TerminalObject: React.FC<ObjectArtProps<TermLook>> = ({ look, id, size, variant, at, salt, risk = false }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const k = kitOf(look);
  const pal = k.pal;
  const kind = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const land = at + ENTER_DUR;
  const tr = mod(variant, TREATMENTS.length);
  const tone = risk ? pal.alert : pal.hot;
  const glow = bloomOf(pal, tone);
  const entering = f < land;
  // Flicker: whole on/off states (the shared rule); the others print.
  if (entering && kind === "flicker" && enterPose("flicker", f, at, ENTER_DUR, salt).opacity < 0.5) return null;
  const p = entering && kind !== "flicker" ? stepFrac(f, at, ENTER_DUR) : 1;
  const typed = kind === "draw" && entering;
  const cursorBox = (x: number, y: number, w: number, h: number) => <div style={{ position: "absolute", left: x, top: y, width: w, height: h, background: tone, boxShadow: glowBox(glow, 0.5) }} />;

  let body: React.ReactNode;
  let cursor: React.ReactNode = null;
  if (tr === 1) {
    const rows = asciiOf(id);
    const cwc = size / ASCII_COLS;
    const adv = k.body.m.adv["0"] ?? k.body.m.def;
    const fs = cwc / adv;
    const rh = size / ASCII_ROWS;
    const top = 0;
    const total = rows.reduce((n, r) => n + r.length, 0);
    let budget = Math.round(p * total);
    let lastR = -1;
    let lastC = 0;
    const shownRows = rows.map((r, i) => {
      if (!entering) return r;
      if (kind === "wipe") return i < Math.ceil(p * ASCII_ROWS) ? r : "";
      const take = Math.max(0, Math.min(r.length, budget));
      budget -= take;
      if (take > 0 || (budget >= 0 && lastR < 0 && i === 0)) {
        lastR = i;
        lastC = take;
      }
      return r.slice(0, take);
    });
    body = (
      <div style={{ position: "absolute", left: 0, top, width: size, filter: `drop-shadow(0 0 6px ${rgba(glow, 0.55)})` }}>
        {shownRows.map((r, i) => (
          <div key={i} style={{ ...faceCss(k.body), fontSize: fs, height: rh, lineHeight: `${rh}px`, whiteSpace: "pre", color: tone, fontVariantLigatures: "none" }}>
            {ink(k.body, r)}
          </div>
        ))}
      </div>
    );
    if (typed && lastR >= 0) cursor = cursorBox(lastC * cwc, lastR * rh + rh * 0.12, cwc, rh * 0.76);
  } else if (tr === 2) {
    // A window: title bar, side and bottom lines, the line art inside.
    const t = Math.max(3, Math.round(size * 0.012));
    const bar = Math.round(size * 0.14);
    const cell = Math.round(bar * 0.42);
    const ic = Math.round(size * 0.6);
    const shownH = entering && kind !== "flicker" ? Math.ceil(p * 6) / 6 : 1;
    body = (
      <div style={{ position: "absolute", inset: 0, clipPath: shownH < 1 ? `inset(0 -20px ${((1 - shownH) * 100).toFixed(2)}% -20px)` : undefined }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: bar, background: tone, boxShadow: glowBox(glow, 0.7), display: "flex", alignItems: "center", justifyContent: "flex-end", gap: Math.round(cell * 0.5), paddingRight: Math.round(cell * 0.8) }}>
          {[0, 1, 2].map((i) => (
            <span key={i} style={{ width: cell, height: cell, background: pal.glass, opacity: i === 2 ? 1 : 0.55 }} />
          ))}
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, top: bar, bottom: 0, borderLeft: `${t}px solid ${tone}`, borderRight: `${t}px solid ${tone}`, borderBottom: `${t}px solid ${tone}`, boxShadow: `0 0 12px ${rgba(glow, 0.4)}` }} />
        <svg width={ic} height={ic} viewBox="0 0 24 24" fill="none" style={{ position: "absolute", left: (size - ic) / 2, top: bar + (size - bar - ic) / 2, overflow: "visible", filter: `drop-shadow(0 0 8px ${rgba(glow, 0.6)})` }}>
          {(ICONS[id] ?? ICONS.node).map((d, i) => (
            <path key={i} d={d} stroke={tone} strokeWidth={1.8} strokeLinecap="square" strokeLinejoin="miter" />
          ))}
        </svg>
      </div>
    );
    if (typed) cursor = cursorBox(t * 3, Math.min(size - bar * 0.5, Math.ceil(p * 6) / 6 * size) - bar * 0.5, bar * 0.36, bar * 0.5);
  } else {
    const n = PIXEL_N;
    const rows = entering && kind !== "flicker" ? Math.ceil(p * n) : n;
    body = (
      <div style={{ position: "absolute", inset: 0 }}>
        <PixelIcon name={id} n={n} size={size} color={tone} glow={glow} rows={rows} />
      </div>
    );
    if (typed) cursor = cursorBox(size * 0.92, (rows / n) * size - size / n, size / n, size / n);
  }

  // Pulse: the resting cursor blinks at the lower right (BLINK on, BLINK off).
  if (!entering && idle === "pulse" && Math.floor((f - land) / BLINK) % 2 === 0) {
    const cw = Math.max(8, Math.round(size * 0.06));
    cursor = cursorBox(size - cw, size - Math.round(cw * 1.5), cw, Math.round(cw * 1.4));
  }
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      {body}
      {cursor}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments
// ---------------------------------------------------------------------------
export const TerminalOrnament: React.FC<OrnamentArtProps<TermLook>> = ({ look, role, w, h, variant, at, salt: _salt }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const k = kitOf(look);
  const pal = k.pal;
  const v = mod(variant, ORNAMENTS[role]);
  const c = pal.accent;
  const glow = bloomOf(pal, c);
  const p = stepFrac(f, at, UNIT * 2);
  const box = (children: React.ReactNode, style?: React.CSSProperties) => <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, ...style }}>{children}</div>;
  /** Glyphs typed out to the box's width (one size, monospace). */
  const typed = (unit: string, end: string) => {
    const adv = k.body.m.adv["0"] ?? k.body.m.def;
    const fs = Math.max(12, Math.min(h * 0.9, 48));
    const n = Math.max(2, Math.floor(w / (fs * adv)));
    const full = unit.repeat(n - end.length) + end;
    const s = full.slice(0, Math.ceil(p * full.length));
    return box(<div style={{ ...faceCss(k.body), fontSize: fs, height: h, lineHeight: `${h}px`, whiteSpace: "pre", color: c, textShadow: glowText(glow, 1), fontVariantLigatures: "none" }}>{s}</div>);
  };
  const rowsShown = (steps: number) => Math.ceil(p * steps) / steps;
  const printed = (style: React.CSSProperties, children?: React.ReactNode) => {
    const r = rowsShown(4);
    return box(children, { ...style, clipPath: r < 1 ? `inset(-20px -20px ${((1 - r) * 100).toFixed(2)}% -20px)` : undefined });
  };

  switch (role) {
    case "pointer": {
      if (v === 0) return typed("-", ">");
      if (v === 1) return typed("=", ">");
      // A cell arrow: a shaft of cells, then a stepped head.
      const cell = Math.max(6, Math.floor(h / 7));
      const gap = Math.max(2, Math.round(cell * 0.22));
      const cols = Math.floor(w / cell);
      const cy = Math.floor(h / cell / 2);
      const cells: [number, number][] = [];
      for (let x = 0; x < cols - 3; x++) cells.push([x, cy]);
      for (let i = 0; i < 4; i++) {
        cells.push([cols - 4 + i, cy]);
        if (i < 3) cells.push([cols - 4 + i, cy - (3 - i)], [cols - 4 + i, cy + (3 - i)]);
      }
      const shown = Math.ceil(p * cells.length);
      return box(
        <svg width={w} height={h} style={{ position: "absolute", inset: 0, overflow: "visible", filter: `drop-shadow(0 0 8px ${rgba(glow, 0.55)})` }}>
          {cells.slice(0, shown).map(([x, y], i) => (
            <rect key={i} x={x * cell + gap / 2} y={(h - 7 * cell) / 2 + (y - cy + 3) * cell + gap / 2} width={cell - gap} height={cell - gap} fill={c} />
          ))}
        </svg>,
      );
    }
    case "ring": {
      const shadow = `0 0 12px ${rgba(glow, 0.4)}`;
      if (v === 0) return printed({}, <div style={{ position: "absolute", inset: 2, border: `3px solid ${c}`, boxShadow: `${shadow}, inset ${shadow}` }} />);
      if (v === 1) return printed({}, <div style={{ position: "absolute", inset: 2, border: `9px double ${c}`, boxShadow: shadow }} />);
      const a = Math.min(w, h) * 0.28;
      const corner = (pos: React.CSSProperties, x: "Top" | "Bottom", y: "Left" | "Right") => <div style={{ position: "absolute", width: a, height: a, ...pos, [`border${x}`]: `5px solid ${c}`, [`border${y}`]: `5px solid ${c}` }} />;
      return printed(
        { filter: `drop-shadow(0 0 8px ${rgba(glow, 0.45)})` },
        <>
          {corner({ left: 2, top: 2 }, "Top", "Left")}
          {corner({ right: 2, top: 2 }, "Top", "Right")}
          {corner({ left: 2, bottom: 2 }, "Bottom", "Left")}
          {corner({ right: 2, bottom: 2 }, "Bottom", "Right")}
        </>,
      );
    }
    case "underline": {
      if (v === 0) return typed("=", "");
      if (v === 1) return typed("-", "");
      const cw = Math.max(10, k.cw * 0.6);
      const n = Math.floor(w / cw);
      const lit = Math.ceil(p * n);
      const gap = Math.max(3, Math.round(cw * 0.22));
      const hh = Math.max(6, Math.round(h * 0.5));
      return box(<div style={{ position: "absolute", left: 0, top: (h - hh) / 2, width: lit * cw - gap, height: hh, background: `repeating-linear-gradient(90deg, ${c} 0 ${cw - gap}px, transparent ${cw - gap}px ${cw}px)`, filter: `drop-shadow(0 0 8px ${rgba(glow, 0.6)})` }} />);
    }
    case "accent": {
      const blinkOn = Math.floor((f - at) / BLINK) % 2 === 0;
      const m = Math.min(w, h);
      if (v === 0) return box(blinkOn ? <div style={{ position: "absolute", left: (w - m * 0.5) / 2, top: (h - m * 0.8) / 2, width: m * 0.5, height: m * 0.8, background: c, boxShadow: glowBox(glow, 0.6) }} /> : null);
      if (v === 1) return box(blinkOn ? <div style={{ position: "absolute", left: (w - m * 0.6) / 2, top: h / 2 + m * 0.25, width: m * 0.6, height: Math.max(4, m * 0.12), background: c, boxShadow: glowBox(glow, 0.6) }} /> : null);
      const s = m * 0.7;
      return box(
        <div style={{ position: "absolute", left: (w - s) / 2, top: (h - s) / 2, width: s, height: s, background: c, boxShadow: glowBox(glow, 0.6) }}>
          <div style={{ position: "absolute", left: s * 0.3, top: s * 0.3, width: s * 0.4, height: s * 0.4, background: pal.glass }} />
        </div>,
      );
    }
    case "frame": {
      const ins = 4;
      const t = 3;
      const s = Math.min(22, FRAME_PAD - ins - 2);
      if (v === 0) {
        // [ ] as grid lines.
        const br = (side: "left" | "right") => <div style={{ position: "absolute", [side]: ins, top: ins, bottom: ins, width: s, borderTop: `${t}px solid ${c}`, borderBottom: `${t}px solid ${c}`, [side === "left" ? "borderLeft" : "borderRight"]: `${t}px solid ${c}` }} />;
        return printed({ filter: `drop-shadow(0 0 8px ${rgba(glow, 0.45)})` }, <>{br("left")}{br("right")}</>);
      }
      if (v === 1) {
        const corner = (pos: React.CSSProperties, x: "Top" | "Bottom", y: "Left" | "Right") => <div style={{ position: "absolute", width: s, height: s, ...pos, [`border${x}`]: `${t}px solid ${c}`, [`border${y}`]: `${t}px solid ${c}` }} />;
        return printed(
          { filter: `drop-shadow(0 0 8px ${rgba(glow, 0.45)})` },
          <>
            {corner({ left: ins, top: ins }, "Top", "Left")}
            {corner({ right: ins, top: ins }, "Top", "Right")}
            {corner({ left: ins, bottom: ins }, "Bottom", "Left")}
            {corner({ right: ins, bottom: ins }, "Bottom", "Right")}
          </>,
        );
      }
      const dash = Math.max(10, k.cw * 0.6);
      const hz = `repeating-linear-gradient(90deg, ${c} 0 ${dash * 0.6}px, transparent ${dash * 0.6}px ${dash}px)`;
      const vt = `repeating-linear-gradient(180deg, ${c} 0 ${dash * 0.6}px, transparent ${dash * 0.6}px ${dash}px)`;
      return printed(
        {},
        <>
          <div style={{ position: "absolute", left: ins, right: ins, top: ins, height: t, background: hz }} />
          <div style={{ position: "absolute", left: ins, right: ins, bottom: ins, height: t, background: hz }} />
          <div style={{ position: "absolute", left: ins, top: ins, bottom: ins, width: t, background: vt }} />
          <div style={{ position: "absolute", right: ins, top: ins, bottom: ins, width: t, background: vt }} />
        </>,
      );
    }
  }
};

export const art: StyleArt<TermLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.palette.glass,
  Object: TerminalObject,
  Ornament: TerminalOrnament,
};
