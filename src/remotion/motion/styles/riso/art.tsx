// styles/riso/art.tsx — Riso's object library (engine/library): objects and
// ornaments printed like the rest of the sheet. Each ink is its own plate,
// printed with multiply; ink A and ink B print off register (3-6 px, three
// times that as they land, then a pixel of drift, on twos); the key plate
// is always in register. Shapes only: no words, no outlines round panels.
//
// OBJECTS, three treatments. Every one keeps the figure's lines in the key
// ink, so it reads on the paper and on either bright ink:
//   0 overprint  the solid in ink A, the lines in the key, a ghost of the
//                lines in ink B (the two bright plates off register).
//   1 halftone   the solid as a screen of ink A dots, the lines in the key.
//   2 solid      the solid in the key ink alone, with the ink's dropout
//                speckle (the line art stroked wide when there is no solid).
//   A risk object prints its solid in the key with the lines knocked out.
// ORNAMENTS (each plate wipes on in the feed direction, A then key then B):
//   pointer   overprinted block arrow, line arrow with a ghost, triangles
//             on a bar
//   ring      overprinted ring, scribbled loop, thick ring with a dashed
//             ring inside
//   underline zigzag scribble, looped scribble, two wavy lines
//   accent    overprinted star, sparkle, a cluster of small stars
//   frame     registration targets, crop marks, off-register targets — ink
//             stays within FRAME_PAD of the box edge
// MOTION: entrances wipe (each plate prints top to bottom, the second ink a
// stagger after the first), slide and pop, all on twos; idles drift (on
// twos) and none.
import React from "react";
import { useCurrentFrame } from "remotion";
import { ICONS } from "../../engine/icons";
import { type Entrance, type Idle, enterPose, idlePose } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp, hash } from "../../engine/rng";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { STAG, U, printP, twos, wipeCss } from "./kit";
import type { RisoLook } from "./look";

const TREATMENTS = ["overprint", "halftone", "solid"] as const;
const ENTRANCES: readonly Entrance[] = ["wipe", "slide", "pop"];
const IDLES: readonly Idle[] = ["drift", "none"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames: three plates, a stagger apart. */
export const ENTER_DUR = U + STAG * 2;
/** A frame's ink keeps within this many px of its box edge. */
export const FRAME_PAD = 30;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;
const r1 = (v: number) => Number(v.toFixed(1));
const pts = (list: [number, number][]) => list.map(([x, y]) => `${r1(x)},${r1(y)}`).join(" ");

type Ink = "a" | "b" | "key";

/** A bright plate's offset from register at frame f (whole px): 3-6 px by
 * the look, three times that as it prints, settling over two units, then a
 * pixel of drift on twos. Ink B sits across from ink A so they overprint. */
function misreg(look: RisoLook, f: number, plate: "a" | "b", salt: number, at: number): { x: number; y: number } {
  const angA = hash(look.kindSalt + 141, salt) * Math.PI * 2;
  const ang = plate === "a" ? angA : angA + Math.PI * (0.6 + 0.8 * hash(look.kindSalt + 143, salt));
  const mag = clamp(look.reg, 3, 6);
  const settle = 1 + 2 * (1 - printP(f, at, U * 2));
  const ph = hash(look.kindSalt + 147, salt) * Math.PI * 2 + (plate === "a" ? 0 : 2.1);
  const drift = Math.sin((twos(f) / 96) * Math.PI * 2 + ph);
  return { x: Math.round(Math.cos(ang) * mag * settle + drift), y: Math.round(Math.sin(ang) * mag * settle + drift * 0.6) };
}

/** One plate: an svg printed with multiply, off register for A and B. */
const PlateSvg: React.FC<{ look: RisoLook; ink: Ink; w: number; h: number; viewBox?: string; f: number; at: number; salt: number; wipe: React.CSSProperties; children: React.ReactNode }> = ({ look, ink, w, h, viewBox, f, at, salt, wipe, children }) => {
  const off = ink === "key" ? { x: 0, y: 0 } : misreg(look, f, ink, salt, at);
  return (
    <svg
      width={w}
      height={h}
      viewBox={viewBox ?? `0 0 ${w} ${h}`}
      style={{ position: "absolute", left: off.x, top: off.y, overflow: "visible", mixBlendMode: "multiply", ...wipe }}
    >
      {children}
    </svg>
  );
};

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
export const RisoObject: React.FC<ObjectArtProps<RisoLook>> = ({ look, id, size, variant, at, salt, risk = false }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const enter = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const ft = twos(f, at);
  const entering = f < at + ENTER_DUR;
  let x = 0;
  let y = 0;
  let scale = 1;
  let opacity = 1;
  if (entering && enter !== "wipe") {
    const p = enterPose(enter, ft, at, U, salt);
    x = p.x * size;
    scale = p.scale;
    opacity = p.opacity;
  } else if (!entering) {
    const p = idlePose(idle, twos(f, at + ENTER_DUR), at + ENTER_DUR, salt);
    x = p.x * size;
    y = p.y * size;
  }
  const tr = mod(variant, TREATMENTS.length);
  const g = size * 0.86;
  const sil = SOLIDS[id];
  const paths = ICONS[id] ?? ICONS.node;
  const u = 24 / g;
  const tag = `rs${mod(salt, 1e6)}${id.replace(/[^a-z0-9]/g, "")}${tr}`;
  const paper = look.stock.bg;
  // The plates print A, key, B: each wipes on a stagger after the last.
  const wipeOf = (i: number): React.CSSProperties => (entering && enter === "wipe" ? wipeCss(f, at + i * STAG, U) : {});
  const fillShape = (colour: string) =>
    sil
      ? sil.map((d, i) => <path key={i} d={d} fill={colour} />)
      : paths.map((d, i) => <path key={i} d={d} fill="none" stroke={colour} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" />);
  const lineArt = (colour: string, sw = 1.8) => (
    <g fill="none" stroke={colour} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </g>
  );
  const vb = "0 0 24 24";
  const plates: React.ReactNode[] = [];
  const keySolid = (i: number) => (
    <PlateSvg key="k" look={look} ink="key" w={g} h={g} viewBox={vb} f={f} at={at} salt={salt} wipe={wipeOf(i)}>
      <defs>
        <pattern id={`${tag}s`} width={36 * u} height={36 * u} patternUnits="userSpaceOnUse">
          {Array.from({ length: 11 }, (_, j) => (
            <circle key={j} cx={hash(salt, 300 + j) * 36 * u} cy={hash(salt, 400 + j) * 36 * u} r={(0.9 + hash(salt, 500 + j) * 1.3) * u} fill={paper} />
          ))}
        </pattern>
        <mask id={`${tag}m`} maskUnits="userSpaceOnUse" x={-6} y={-6} width={36} height={36}>
          {fillShape("#fff")}
        </mask>
      </defs>
      {fillShape(look.key.hex)}
      {risk ? lineArt(paper, 1.6) : <rect x={-6} y={-6} width={36} height={36} fill={`url(#${tag}s)`} mask={`url(#${tag}m)`} />}
    </PlateSvg>
  );
  if (risk) {
    plates.push(keySolid(0));
    plates.push(
      <PlateSvg key="b" look={look} ink="b" w={g} h={g} viewBox={vb} f={f} at={at + STAG} salt={salt} wipe={wipeOf(1)}>
        {lineArt(look.b.hex)}
      </PlateSvg>,
    );
  } else if (tr === 0) {
    plates.push(
      <PlateSvg key="a" look={look} ink="a" w={g} h={g} viewBox={vb} f={f} at={at} salt={salt} wipe={wipeOf(0)}>
        {fillShape(look.a.hex)}
      </PlateSvg>,
      <PlateSvg key="k" look={look} ink="key" w={g} h={g} viewBox={vb} f={f} at={at} salt={salt} wipe={wipeOf(1)}>
        {lineArt(look.key.hex)}
      </PlateSvg>,
      <PlateSvg key="b" look={look} ink="b" w={g} h={g} viewBox={vb} f={f} at={at + STAG * 2} salt={salt} wipe={wipeOf(2)}>
        {lineArt(look.b.hex, 1.5)}
      </PlateSvg>,
    );
  } else if (tr === 1) {
    const pitch = Math.max(1.2, 8.5 * u);
    plates.push(
      <PlateSvg key="a" look={look} ink="a" w={g} h={g} viewBox={vb} f={f} at={at} salt={salt} wipe={wipeOf(0)}>
        <defs>
          <pattern id={`${tag}h`} width={pitch} height={pitch} patternUnits="userSpaceOnUse" patternTransform="rotate(22)">
            <circle cx={pitch / 2} cy={pitch / 2} r={pitch * 0.36} fill={look.a.hex} />
          </pattern>
          <mask id={`${tag}m`} maskUnits="userSpaceOnUse" x={-6} y={-6} width={36} height={36}>
            {fillShape("#fff")}
          </mask>
        </defs>
        <rect x={-6} y={-6} width={36} height={36} fill={`url(#${tag}h)`} mask={`url(#${tag}m)`} />
      </PlateSvg>,
      <PlateSvg key="k" look={look} ink="key" w={g} h={g} viewBox={vb} f={f} at={at} salt={salt} wipe={wipeOf(1)}>
        {lineArt(look.key.hex)}
      </PlateSvg>,
    );
  } else plates.push(keySolid(0));
  const tf = [x || y ? `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` : "", scale !== 1 ? `scale(${scale.toFixed(4)})` : ""].filter(Boolean).join(" ");
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <div style={{ position: "absolute", inset: 0, opacity, transform: tf || undefined }}>
        <div style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, width: g, height: g }}>{plates}</div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments
// ---------------------------------------------------------------------------
/** A fat right-pointing block arrow filling w x h. */
const arrowPts = (x: number, y: number, w: number, h: number) =>
  pts([
    [x, y + h * 0.31],
    [x + w * 0.56, y + h * 0.31],
    [x + w * 0.56, y],
    [x + w, y + h / 2],
    [x + w * 0.56, y + h],
    [x + w * 0.56, y + h * 0.69],
    [x, y + h * 0.69],
  ]);

/** An n-point star centred at (cx, cy). */
const starPts = (cx: number, cy: number, R: number, inner: number, n: number, turn = -Math.PI / 2) =>
  pts(
    Array.from({ length: n * 2 }, (_, i): [number, number] => {
      const a = turn + (Math.PI * i) / n;
      const r = i % 2 === 0 ? R : R * inner;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    }),
  );

/** A registration target: a circle and its cross hairs. */
const target = (cx: number, cy: number, r: number, arm: number, colour: string, sw: number, key: string) => (
  <g key={key} fill="none" stroke={colour} strokeWidth={sw}>
    <circle cx={cx} cy={cy} r={r} />
    <line x1={cx - arm} y1={cy} x2={cx + arm} y2={cy} />
    <line x1={cx} y1={cy - arm} x2={cx} y2={cy + arm} />
  </g>
);

const RisoOrnament: React.FC<OrnamentArtProps<RisoLook>> = ({ look, role, w, h, variant, at, salt }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const v = mod(variant, ORNAMENTS[role]);
  const A = look.a.hex;
  const B = look.b.hex;
  const K = look.key.hex;
  const m = Math.min(w, h);
  const layers: Partial<Record<Ink, React.ReactNode>> = {};
  if (role === "pointer") {
    const ah = Math.min(h - 6, (w - 6) * 0.72);
    const y = (h - ah) / 2;
    if (v === 0) {
      layers.a = <polygon points={arrowPts(3, y, w - 6, ah)} fill={A} />;
      layers.b = <polygon points={arrowPts(3, y, w - 6, ah)} fill={B} />;
    } else if (v === 1) {
      const sw = Math.max(7, ah * 0.16);
      const head = Math.min(ah * 0.48, w * 0.3);
      const d = `M ${r1(sw)} ${r1(h / 2)} H ${r1(w - sw)} M ${r1(w - sw - head)} ${r1(h / 2 - head)} L ${r1(w - sw)} ${r1(h / 2)} L ${r1(w - sw - head)} ${r1(h / 2 + head)}`;
      layers.key = <path d={d} fill="none" stroke={K} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />;
      layers.b = <path d={d} fill="none" stroke={B} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />;
    } else {
      const bh = ah * 0.5;
      const c = Math.min(ah * 0.8, (w - 6) / 3.1);
      layers.a = <rect x={3} y={h / 2 - bh / 2} width={w - 6} height={bh} rx={bh / 2} fill={A} />;
      layers.b = (
        <>
          {[0, 1, 2].map((i) => {
            const x0 = 3 + (w - 6 - 3 * c) / 2 + i * c;
            return <polygon key={i} points={pts([[x0, h / 2 - c * 0.5], [x0 + c * 0.86, h / 2], [x0, h / 2 + c * 0.5]])} fill={B} />;
          })}
        </>
      );
    }
  } else if (role === "ring") {
    const rx = w / 2 - 10;
    const ry = h / 2 - 10;
    if (v === 0) {
      layers.a = <ellipse cx={w / 2} cy={h / 2} rx={rx} ry={ry} fill="none" stroke={A} strokeWidth={12} />;
      layers.b = <ellipse cx={w / 2} cy={h / 2} rx={rx} ry={ry} fill="none" stroke={B} strokeWidth={12} />;
    } else if (v === 1) {
      // A scribbled loop: an ellipse drawn round once and a bit, wandering.
      const n = 44;
      const p: string[] = [];
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * Math.PI * 2 * 1.22 - Math.PI * 0.6;
        const wob = 1 - 0.07 * (i / n) + 0.025 * Math.sin(i * 1.7 + hash(salt, 9) * 6);
        p.push(`${i ? "L" : "M"} ${r1(w / 2 + Math.cos(t) * rx * wob)} ${r1(h / 2 + Math.sin(t) * ry * wob)}`);
      }
      layers.b = <path d={p.join(" ")} fill="none" stroke={B} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />;
      layers.key = <path d={p.join(" ")} fill="none" stroke={K} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />;
    } else {
      layers.a = <ellipse cx={w / 2} cy={h / 2} rx={rx} ry={ry} fill="none" stroke={A} strokeWidth={16} />;
      layers.b = <ellipse cx={w / 2} cy={h / 2} rx={Math.max(4, rx - 16)} ry={Math.max(4, ry - 16)} fill="none" stroke={B} strokeWidth={5} strokeDasharray="16 12" strokeLinecap="round" />;
    }
  } else if (role === "underline") {
    const cy = h / 2;
    if (v === 0) {
      const k = 9;
      const a = Math.min(h * 0.32, 14);
      const zz: [number, number][] = [];
      for (let i = 0; i <= k; i++) zz.push([6 + ((w - 12) * i) / k, cy + (i % 2 ? -a : a) * (0.8 + 0.4 * hash(salt, 30 + i))]);
      layers.b = <polyline points={pts(zz)} fill="none" stroke={B} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />;
      layers.key = <polyline points={pts(zz)} fill="none" stroke={K} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />;
    } else if (v === 1) {
      // Cursive loops along the line.
      const loops = Math.max(4, Math.round(w / 70));
      const step = (w - 24) / loops;
      const r = Math.min(h * 0.3, step * 0.42);
      const p: string[] = [`M 8 ${r1(cy + r * 0.6)}`];
      for (let i = 0; i < loops; i++) {
        const x0 = 12 + i * step;
        p.push(`C ${r1(x0 + step * 0.9)} ${r1(cy + r)}, ${r1(x0 + step * 0.95)} ${r1(cy - r * 1.3)}, ${r1(x0 + step * 0.55)} ${r1(cy - r * 1.2)}`);
        p.push(`C ${r1(x0 + step * 0.15)} ${r1(cy - r * 1.1)}, ${r1(x0 + step * 0.3)} ${r1(cy + r)}, ${r1(x0 + step * 1.05)} ${r1(cy + r * 0.6)}`);
      }
      layers.a = <path d={p.join(" ")} fill="none" stroke={A} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />;
      layers.b = <path d={p.join(" ")} fill="none" stroke={B} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />;
    } else {
      const wave = (dy: number) => {
        const n = 24;
        const a = Math.min(h * 0.16, 7);
        return Array.from({ length: n + 1 }, (_, i) => `${i ? "L" : "M"} ${r1(6 + ((w - 12) * i) / n)} ${r1(cy + dy + Math.sin((i / n) * Math.PI * 6) * a)}`).join(" ");
      };
      const gap = Math.min(h * 0.22, 10);
      layers.a = <path d={wave(-gap)} fill="none" stroke={A} strokeWidth={8} strokeLinecap="round" />;
      layers.b = <path d={wave(gap)} fill="none" stroke={B} strokeWidth={8} strokeLinecap="round" />;
    }
  } else if (role === "accent") {
    const cx = w / 2;
    const cy = h / 2;
    const R = m * 0.46;
    if (v === 0) {
      layers.a = <polygon points={starPts(cx, cy, R, 0.46, 5)} fill={A} />;
      layers.b = <polygon points={starPts(cx, cy, R, 0.46, 5)} fill={B} />;
    } else if (v === 1) {
      layers.b = <polygon points={starPts(cx, cy, R, 0.22, 4)} fill={B} />;
      layers.a = <polygon points={starPts(cx - R * 0.5, cy + R * 0.45, R * 0.42, 0.22, 4)} fill={A} />;
    } else {
      layers.a = (
        <>
          <polygon points={starPts(cx - R * 0.3, cy + R * 0.2, R * 0.66, 0.45, 5)} fill={A} />
          <polygon points={starPts(cx + R * 0.62, cy - R * 0.55, R * 0.3, 0.45, 5)} fill={A} />
        </>
      );
      layers.b = <polygon points={starPts(cx + R * 0.5, cy + R * 0.55, R * 0.38, 0.45, 5)} fill={B} />;
    }
  } else {
    // Frames: marks at the four corners, within FRAME_PAD of the edges.
    const c = 15;
    const corners: [number, number][] = [
      [c, c],
      [w - c, c],
      [w - c, h - c],
      [c, h - c],
    ];
    if (v === 0) {
      layers.key = <>{corners.map(([x, y], i) => target(x, y, 9, 15, K, 3, `t${i}`))}</>;
    } else if (v === 1) {
      const L = 24;
      const g = 8;
      const sign: [number, number][] = [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ];
      const ex: [number, number][] = [
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
      ];
      layers.key = (
        <g stroke={K} strokeWidth={3} strokeLinecap="square">
          {ex.map(([x, y], i) => {
            const [sx, sy] = sign[i];
            return (
              <g key={i}>
                <line x1={x + sx * (g + 2)} y1={y + sy * g} x2={x + sx * (g + L - 4)} y2={y + sy * g} />
                <line x1={x + sx * g} y1={y + sy * (g + 2)} x2={x + sx * g} y2={y + sy * (g + L - 4)} />
              </g>
            );
          })}
        </g>
      );
    } else {
      layers.a = <>{corners.map(([x, y], i) => target(x, y, 9, 15, A, 4, `a${i}`))}</>;
      layers.b = <>{corners.map(([x, y], i) => target(x, y, 9, 15, B, 4, `b${i}`))}</>;
    }
  }
  // The plates print A, key, B, each wiping on in the feed direction.
  const order: Ink[] = ["a", "key", "b"];
  let i = 0;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h }}>
      {order.map((ink) => {
        const node = layers[ink];
        if (!node) return null;
        const t = at + i * STAG;
        i++;
        return (
          <PlateSvg key={ink} look={look} ink={ink} w={w} h={h} f={f} at={t} salt={salt} wipe={wipeCss(f, t, U)}>
            {node}
          </PlateSvg>
        );
      })}
    </div>
  );
};

export const art: StyleArt<RisoLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.stock.bg,
  Object: RisoObject,
  Ornament: RisoOrnament,
};
