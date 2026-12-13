// styles/brutal/art.tsx — Brutal's object library (engine/library): objects
// and ornaments cut like the style's cards and stickers — flat fills, 6 px
// ink outlines, hard offset ink shadows (no blur). Shapes only: no words.
//
// OBJECTS, three treatments (the fill is one of the look's card fills, or
// white; every fill clears 7:1 under the ink):
//   0 sticker  a die-cut sticker: the solid in a fill, a white border, an
//              ink outline round that, a hard shadow.
//   1 tile     an outlined card tile in a fill with a hard shadow, the
//              figure on it in ink.
//   2 solid    the solid in a fill with an ink outline and a hard shadow.
//   Without a solid, the line art is stroked wide in the fill and inked on
//   top. A risk object is solid ink with white lines.
// ORNAMENTS:
//   pointer   block arrow, die-cut arrow sticker, double chevrons
//   ring      outlined box, two-tone ring, double ring
//   underline squiggle, fat two-tone squiggle, zigzag
//   accent    asterisk, starburst, sparkle
//   frame     tape over the four corners, tape over two corners, corner
//             brackets — ink stays within FRAME_PAD of the box edge
// MOTION: entrances stamp (slams down from 1.6x in 4 frames, accelerating),
// drop and slide (accelerating into place); each hits and presses into its
// shadow (back up over 3 frames). Idles none and wiggle. Ornaments stamp.
import React from "react";
import { useCurrentFrame } from "remotion";
import { ICONS } from "../../engine/icons";
import { type Entrance, type Idle, idlePose } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp, hash } from "../../engine/rng";
import { EASE, prog } from "../../engine/timeline";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { INK, LINE, PRESS, SLAM, U, WHITE, pressAt, slamP } from "./kit";
import type { BrutalLook } from "./look";

const TREATMENTS = ["sticker", "tile", "solid"] as const;
const ENTRANCES: readonly Entrance[] = ["stamp", "drop", "slide"];
const IDLES: readonly Idle[] = ["none", "wiggle"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames: the move, the hit and the press. */
export const ENTER_DUR = U + PRESS + 1;
/** A frame's ink keeps within this many px of its box edge. */
export const FRAME_PAD = 30;
/** A die-cut sticker's white border, px. */
const BORDER = 12;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;
const r1 = (v: number) => Number(v.toFixed(1));
const pts = (list: [number, number][]) => list.map(([x, y]) => `${r1(x)},${r1(y)}`).join(" ");

/** The entrance at frame f: scale, offset (fractions of the size) and the
 * press depth (0..1) after the hit. */
function landing(kind: Entrance, f: number, at: number, salt: number): { scale: number; x: number; y: number; press: number; seen: boolean } {
  if (f < at) return { scale: 1, x: 0, y: 0, press: 0, seen: false };
  const move = kind === "slide" ? U : SLAM;
  const p = kind === "slide" ? prog(f, at, at + move, EASE.in) : slamP(f, at);
  const press = pressAt(f, [at + move]);
  if (kind === "stamp") return { scale: 1.6 - 0.6 * p, x: 0, y: 0, press, seen: true };
  if (kind === "drop") return { scale: 1, x: 0, y: -0.55 * (1 - p), press, seen: true };
  const side = hash(salt, 11) < 0.5 ? -1 : 1;
  return { scale: 1, x: side * 0.7 * (1 - p), y: 0, press, seen: true };
}

/** A hard shadow's offset for a thing of this size, px. */
const shadowOf = (look: BrutalLook, size: number) => {
  const k = clamp(size / 220, 0.45, 1);
  return { dx: look.shadow.dx * k, dy: look.shadow.dy * k };
};

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
export const BrutalObject: React.FC<ObjectArtProps<BrutalLook>> = ({ look, id, size, variant, at, salt, risk = false }) => {
  const f = useCurrentFrame();
  const enter = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const L0 = landing(enter, f, at, salt);
  if (!L0.seen) return null;
  const settled = f >= at + ENTER_DUR;
  const rot = settled ? idlePose(idle, f, at + ENTER_DUR, salt).rot : 0;
  const tr = mod(variant, TREATMENTS.length);
  // A sticker's figure never takes white: it would vanish into its border.
  const fills = [...look.fills, WHITE];
  const pool = tr === 0 ? look.fills : fills;
  const fill = risk ? INK : pool[mod(hash(salt, 5) * pool.length, pool.length)];
  const line = risk ? WHITE : INK;
  const sil = SOLIDS[id];
  const paths = ICONS[id] ?? ICONS.node;
  const sh = shadowOf(look, size);
  // The body presses into its shadow: it moves by the press, the shadow stays.
  const px = sh.dx * L0.press;
  const py = sh.dy * L0.press;
  let body: React.ReactNode;
  if (tr === 1) {
    const t = Math.round(size * 0.84);
    const o = (size - t) / 2;
    const g = t * 0.58;
    const rad = Math.min(look.radius, t * 0.18);
    const ink = risk ? WHITE : INK;
    body = (
      <>
        <div style={{ position: "absolute", left: o + sh.dx, top: o + sh.dy, width: t, height: t, background: INK, borderRadius: rad }} />
        <div style={{ position: "absolute", left: o + px, top: o + py, width: t, height: t, boxSizing: "border-box", background: fill === WHITE && !risk ? WHITE : fill, border: `${LINE}px solid ${INK}`, borderRadius: rad }}>
          <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: (t - 2 * LINE - g) / 2, top: (t - 2 * LINE - g) / 2, overflow: "visible" }}>
            {sil ? (
              sil.map((d, i) => <path key={i} d={d} fill={ink} />)
            ) : (
              <g fill="none" stroke={ink} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round">
                {paths.map((d, i) => (
                  <path key={i} d={d} />
                ))}
              </g>
            )}
          </svg>
        </div>
      </>
    );
  } else {
    const g = size * (tr === 0 ? 0.74 : 0.8);
    const u = 24 / g;
    const outline = LINE * 2 * u;
    const border = tr === 0 ? BORDER * 2 * u : 0;
    const shape = (colour: string, extra: number, key: string) =>
      sil ? (
        <g key={key}>
          {sil.map((d, i) => (
            <path key={i} d={d} fill={colour} stroke={extra ? colour : "none"} strokeWidth={extra} strokeLinejoin="round" />
          ))}
        </g>
      ) : (
        <g key={key} fill="none" stroke={colour} strokeWidth={3.6 + extra} strokeLinecap="round" strokeLinejoin="round">
          {paths.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
      );
    const o = (size - g) / 2;
    body = (
      <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: o, top: o, overflow: "visible" }}>
        <g transform={`translate(${r1(sh.dx * u)} ${r1(sh.dy * u)})`}>{shape(INK, border + outline, "s")}</g>
        <g transform={px || py ? `translate(${r1(px * u)} ${r1(py * u)})` : undefined}>
          {shape(INK, border + outline, "o")}
          {tr === 0 && shape(WHITE, border, "b")}
          {shape(fill, 0, "f")}
          {!sil && (
            <g fill="none" stroke={line} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
              {paths.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </g>
          )}
        </g>
      </svg>
    );
  }
  const tf = [L0.x || L0.y ? `translate(${(L0.x * size).toFixed(1)}px, ${(L0.y * size).toFixed(1)}px)` : "", L0.scale !== 1 ? `scale(${L0.scale.toFixed(4)})` : "", rot ? `rotate(${rot.toFixed(3)}deg)` : ""].filter(Boolean).join(" ");
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <div style={{ position: "absolute", inset: 0, transform: tf || undefined }}>{body}</div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments
// ---------------------------------------------------------------------------
/** A fat right-pointing block arrow filling w x h. */
const arrowPts = (x: number, y: number, w: number, h: number) =>
  pts([
    [x, y + h * 0.3],
    [x + w * 0.54, y + h * 0.3],
    [x + w * 0.54, y],
    [x + w, y + h / 2],
    [x + w * 0.54, y + h],
    [x + w * 0.54, y + h * 0.7],
    [x, y + h * 0.7],
  ]);

const starPts = (cx: number, cy: number, R: number, inner: number, n: number, turn = -Math.PI / 2) =>
  pts(
    Array.from({ length: n * 2 }, (_, i): [number, number] => {
      const a = turn + (Math.PI * i) / n;
      const r = i % 2 === 0 ? R : R * inner;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    }),
  );

const BrutalOrnament: React.FC<OrnamentArtProps<BrutalLook>> = ({ look, role, w, h, variant, at, salt }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const v = mod(variant, ORNAMENTS[role]);
  const m = Math.min(w, h);
  const sh = shadowOf(look, m * 1.4);
  const fillA = look.fills[mod(hash(salt, 6) * look.fills.length, look.fills.length)];
  const p = slamP(f, at);
  const press = pressAt(f, [at + SLAM]);
  const s = 1.5 - 0.5 * p;
  // Everything with a shadow draws it at (dx, dy) and the body pressed.
  const withShadow = (node: (dx: number, dy: number, ink: string | null) => React.ReactNode) => (
    <>
      <g transform={`translate(${r1(sh.dx)} ${r1(sh.dy)})`}>{node(0, 0, INK)}</g>
      <g transform={press ? `translate(${r1(sh.dx * press)} ${r1(sh.dy * press)})` : undefined}>{node(0, 0, null)}</g>
    </>
  );
  let g: React.ReactNode = null;
  if (role === "pointer") {
    const ah = Math.min(h - 10 - sh.dy, (w - 10) * 0.72);
    const y = (h - sh.dy - ah) / 2;
    if (v === 0) {
      g = withShadow((_x, _y, ink) => <polygon points={arrowPts(5, y, w - 12 - Math.abs(sh.dx), ah)} fill={ink ?? fillA} stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />);
    } else if (v === 1) {
      const aw = w - 12 - BORDER - Math.abs(sh.dx);
      const ah2 = Math.min(ah, aw * 0.6);
      const y2 = (h - sh.dy - ah2) / 2;
      g = (
        <g transform={`rotate(${-look.tilt} ${r1(w / 2)} ${r1(h / 2)})`}>
          {withShadow((_x, _y, ink) =>
            ink ? (
              <polygon points={arrowPts(6 + BORDER / 2, y2, aw, ah2)} fill={INK} stroke={INK} strokeWidth={BORDER + LINE * 2} strokeLinejoin="round" />
            ) : (
              <>
                <polygon points={arrowPts(6 + BORDER / 2, y2, aw, ah2)} fill={INK} stroke={INK} strokeWidth={BORDER + LINE * 2} strokeLinejoin="round" />
                <polygon points={arrowPts(6 + BORDER / 2, y2, aw, ah2)} fill={WHITE} stroke={WHITE} strokeWidth={BORDER} strokeLinejoin="round" />
                <polygon points={arrowPts(6 + BORDER / 2, y2, aw, ah2)} fill={fillA} />
              </>
            ),
          )}
        </g>
      );
    } else {
      const c = Math.min(ah, (w - 12 - Math.abs(sh.dx)) / 2.1);
      const chev = (x0: number) => pts([[x0, y], [x0 + c * 0.5, y], [x0 + c, y + ah / 2], [x0 + c * 0.5, y + ah], [x0, y + ah], [x0 + c * 0.5, y + ah / 2]]);
      g = withShadow((_x, _y, ink) => (
        <>
          <polygon points={chev(5)} fill={ink ?? fillA} stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
          <polygon points={chev(5 + c * 0.95)} fill={ink ?? fillA} stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
        </>
      ));
    }
  } else if (role === "ring") {
    const ww = w - 12 - Math.abs(sh.dx);
    const hh = h - 12 - sh.dy;
    const x0 = 6 + (sh.dx < 0 ? -sh.dx : 0);
    if (v === 0) {
      const rad = Math.min(look.radius + 6, hh / 2);
      g = withShadow((_x, _y, ink) => <rect x={x0} y={6} width={ww} height={hh} rx={rad} fill="none" stroke={ink ?? INK} strokeWidth={7} />);
    } else if (v === 1) {
      g = withShadow((_x, _y, ink) => (
        <>
          <ellipse cx={x0 + ww / 2} cy={6 + hh / 2} rx={ww / 2 - 4} ry={hh / 2 - 4} fill="none" stroke={INK} strokeWidth={20} />
          {!ink && <ellipse cx={x0 + ww / 2} cy={6 + hh / 2} rx={ww / 2 - 4} ry={hh / 2 - 4} fill="none" stroke={fillA} strokeWidth={8} />}
        </>
      ));
    } else {
      g = (
        <>
          <ellipse cx={x0 + ww / 2} cy={6 + hh / 2} rx={ww / 2 - 4} ry={hh / 2 - 4} fill="none" stroke={INK} strokeWidth={6} />
          <ellipse cx={x0 + ww / 2} cy={6 + hh / 2} rx={Math.max(4, ww / 2 - 18)} ry={Math.max(4, hh / 2 - 18)} fill="none" stroke={INK} strokeWidth={6} />
        </>
      );
    }
  } else if (role === "underline") {
    const cy = (h - sh.dy) / 2;
    const x1 = w - 8 - Math.abs(sh.dx);
    if (v === 2) {
      const n = 8;
      const a = Math.min(h * 0.22, 10);
      const zz = Array.from({ length: n + 1 }, (_, i): [number, number] => [8 + ((x1 - 8) * i) / n, cy + (i % 2 ? -a : a)]);
      g = withShadow((_x, _y, ink) => <polyline points={pts(zz)} fill="none" stroke={ink ?? INK} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />);
    } else {
      const n = 32;
      const a = Math.min(h * 0.2, 9);
      const d = Array.from({ length: n + 1 }, (_, i) => `${i ? "L" : "M"} ${r1(8 + ((x1 - 8) * i) / n)} ${r1(cy + Math.sin((i / n) * Math.PI * 5) * a)}`).join(" ");
      g =
        v === 0 ? (
          <path d={d} fill="none" stroke={INK} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          withShadow((_x, _y, ink) => (
            <>
              <path d={d} fill="none" stroke={INK} strokeWidth={20} strokeLinecap="round" strokeLinejoin="round" />
              {!ink && <path d={d} fill="none" stroke={fillA} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />}
            </>
          ))
        );
    }
  } else if (role === "accent") {
    const cx = (w - Math.abs(sh.dx)) / 2;
    const cy = (h - sh.dy) / 2;
    const R = (m - Math.max(Math.abs(sh.dx), sh.dy)) * 0.44;
    if (v === 0) {
      const bars = [0, 60, 120].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return `M ${r1(cx - Math.sin(a) * R)} ${r1(cy - Math.cos(a) * R)} L ${r1(cx + Math.sin(a) * R)} ${r1(cy + Math.cos(a) * R)}`;
      });
      g = withShadow((_x, _y, ink) => (
        <>
          <path d={bars.join(" ")} fill="none" stroke={INK} strokeWidth={R * 0.42 + LINE * 2} strokeLinecap="round" />
          {!ink && <path d={bars.join(" ")} fill="none" stroke={fillA} strokeWidth={R * 0.42} strokeLinecap="round" />}
        </>
      ));
    } else {
      const P = v === 1 ? starPts(cx, cy, R, 0.7, 12) : starPts(cx, cy, R, 0.28, 4);
      g = withShadow((_x, _y, ink) => <polygon points={P} fill={ink ?? fillA} stroke={INK} strokeWidth={5} strokeLinejoin="round" />);
    }
  } else {
    // Frames: within FRAME_PAD of the box edge, no shadow (tape lies flat).
    const corners: [number, number, number][] = [
      [0, 0, -45],
      [w, 0, 45],
      [w, h, -45],
      [0, h, 45],
    ];
    if (v === 2) {
      const a = 22;
      const t = 8;
      const sign: [number, number][] = [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ];
      g = corners.map(([x, y], i) => {
        const [sx, sy] = sign[i];
        const ix = x + sx * (t / 2);
        const iy = y + sy * (t / 2);
        return <path key={i} d={`M ${r1(ix + sx * a)} ${r1(iy)} H ${r1(ix)} V ${r1(iy + sy * a)}`} fill="none" stroke={INK} strokeWidth={t} strokeLinecap="square" />;
      });
    } else {
      const use = v === 0 ? [0, 1, 2, 3] : [0, 2];
      const tape = look.fills[mod(hash(salt, 7) * look.fills.length, look.fills.length)];
      g = use.map((i) => {
        const [x, y, deg] = corners[i];
        return <rect key={i} x={r1(x - 30)} y={r1(y - 11)} width={60} height={22} fill={tape} stroke={INK} strokeWidth={4} transform={`rotate(${deg} ${r1(x)} ${r1(y)})`} />;
      });
    }
  }
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", transform: s !== 1 ? `scale(${s.toFixed(4)})` : undefined }}>
      {g}
    </svg>
  );
};

export const art: StyleArt<BrutalLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.ground.bg,
  Object: BrutalObject,
  Ornament: BrutalOrnament,
};
