// motion/dev/Gallery.tsx — dev-only review sheet for one style's object
// library (styles/<id>/art.tsx): every treatment drawing the same 8 sample
// objects, or every ornament role x variant, on the style's own ground.
//
//   node scripts/motion-shots.mjs --entry gallery --style <id>
//        --page objects|ornaments --seed 11 --frames auto --out <dir>
//
// Cells enter left to right (column k at 20 + 4k), so one strip of frames
// shows each entrance, the landing and the idle. Production never loads this.
import React from "react";
import { AbsoluteFill } from "remotion";
import { ORNAMENT_ROLES, type OrnamentRole } from "../engine/library/ornaments";
import { hash } from "../engine/rng";
import type { StyleId } from "../engine/types";
import { STYLES } from "../index";

export const GALLERY_FRAMES = 120;
/** One per column; every one is an ICONS name (vocabulary or legacy icon). */
export const GALLERY_OBJECTS = ["robot", "vacuum-cleaner", "battery-charging", "device-mobile", "coffee", "rocket", "car", "brain"] as const;
export type GalleryPage = "objects" | "ornaments";
export type GalleryProps = { style: StyleId; seed: number; page: GalleryPage };

const W = 1080;
const H = 1920;
const CELL = 120;
const enterAt = (col: number) => 20 + col * 4;
const saltOf = (seed: number, row: number, col: number) => Math.floor(hash(seed >>> 0, 7000 + row * 64 + col) * 0x7fffffff);

/** Ornament boxes per role, before shrinking a row to fit the width. */
const BOX: Record<OrnamentRole, [number, number]> = {
  pointer: [200, 90],
  ring: [200, 110],
  underline: [200, 46],
  accent: [110, 110],
  frame: [180, 120],
};

const Label: React.FC<{ x: number; y: number; children: React.ReactNode }> = ({ x, y, children }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      padding: "4px 12px",
      borderRadius: 8,
      background: "rgba(0, 0, 0, 0.55)",
      color: "#ffffff",
      fontFamily: "monospace",
      fontSize: 22,
      whiteSpace: "nowrap",
    }}
  >
    {children}
  </div>
);

/** A grey stand-in for a line of words, so rings, frames and underlines are
 * seen against the text they mark. */
const WordsBar: React.FC<{ x: number; y: number; w: number; h: number }> = ({ x, y, w, h }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: h / 3, background: "rgba(128, 128, 128, 0.35)" }} />
);

export const Gallery: React.FC<GalleryProps> = ({ style, seed, page }) => {
  const s = STYLES[style];
  const art = s?.art;
  if (!s || !art) {
    return (
      <AbsoluteFill style={{ background: "#1b1b1f", alignItems: "center", justifyContent: "center" }}>
        <Label x={80} y={900}>{`${style}: no object library yet`}</Label>
      </AbsoluteFill>
    );
  }
  const look = s.deriveLook(seed >>> 0);
  const { Object: Obj, Ornament } = art;

  if (page === "ornaments") {
    const rowH = 300;
    const top = (H - ORNAMENT_ROLES.length * rowH) / 2 + 60;
    return (
      <AbsoluteFill style={{ background: art.ground(look) }}>
        <Label x={40} y={60}>{`${style} · ornaments · seed ${seed}`}</Label>
        {ORNAMENT_ROLES.map((role, row) => {
          const n = Math.max(1, art.ornaments[role]);
          const gap = role === "frame" ? 70 : 24;
          const w = Math.min(BOX[role][0], (W - 80 - (n - 1) * gap) / n);
          const h = BOX[role][1];
          const left0 = (W - (n * w + (n - 1) * gap)) / 2;
          const y = top + row * rowH + 90;
          return (
            <React.Fragment key={role}>
              <Label x={40} y={top + row * rowH - 10}>{`${role} × ${art.ornaments[role]}`}</Label>
              {Array.from({ length: n }, (_, col) => {
                const x = left0 + col * (w + gap);
                const bar =
                  role === "underline" ? <WordsBar x={x + 0.05 * w} y={y - 40} w={0.9 * w} h={30} />
                  : role === "ring" || role === "frame" ? <WordsBar x={x + 0.2 * w} y={y + 0.38 * h} w={0.6 * w} h={0.24 * h} />
                  : null;
                return (
                  <React.Fragment key={col}>
                    {bar}
                    <div style={{ position: "absolute", left: x, top: y, width: w, height: h }}>
                      <Ornament look={look} role={role} w={w} h={h} variant={col} at={enterAt(col)} salt={saltOf(seed, row, col)} />
                    </div>
                  </React.Fragment>
                );
              })}
            </React.Fragment>
          );
        })}
      </AbsoluteFill>
    );
  }

  const cols = GALLERY_OBJECTS.length;
  const gap = (W - cols * CELL) / (cols + 1);
  const rowH = CELL + 120;
  const top = (H - art.treatments.length * rowH) / 2 + 40;
  return (
    <AbsoluteFill style={{ background: art.ground(look) }}>
      <Label x={40} y={60}>{`${style} · objects · seed ${seed}`}</Label>
      {art.treatments.map((name, row) => (
        <React.Fragment key={name}>
          <Label x={40} y={top + row * rowH}>{`${row} ${name}`}</Label>
          {GALLERY_OBJECTS.map((id, col) => (
            <div key={id} style={{ position: "absolute", left: gap + col * (CELL + gap), top: top + row * rowH + 60, width: CELL, height: CELL }}>
              <Obj look={look} id={id} size={CELL} variant={row} at={enterAt(col)} salt={saltOf(seed, row, col)} />
            </div>
          ))}
        </React.Fragment>
      ))}
    </AbsoluteFill>
  );
};
