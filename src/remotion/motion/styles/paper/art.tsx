// styles/paper/art.tsx — Paper's object library (engine/library): how a
// library object and an ornament are put down on the page.
//
// OBJECTS, three treatments:
//   0 ink stamp         a rubber-stamp impression in stamp-pad ink, uneven:
//                       a round double-ring stamp, a square plate, or the
//                       bare figure over a halftone shade.
//   1 cut-out           coloured paper cut to the object (Tabler's solid when
//                       it has one, otherwise cut round the printed line art
//                       with a paper margin), a hard 3 px shadow, a 2-4° tilt,
//                       held down by a strip of tape.
//   2 printed clipping  the line art printed on a torn scrap of card, with a
//                       halftone patch and two caption rules (no words).
// ORNAMENTS (never words, never verdict marks): torn-tag and inked pointers,
// marker rings, highlighter and inked underlines, stamped stars and bursts,
// tape and pin frames.
// MOTION: entrances stamp / slide / flip / drop and idles none / sway, held
// on twos like everything on the page, with the style's handling wobble
// while a thing travels. Marks draw on in one unit; stamps press in steps.
import React from "react";
import { useCurrentFrame } from "remotion";
import { ICONS } from "../../engine/icons";
import { type Entrance, type Idle, objectPose, poseTransform } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import { ornamentPaths, type OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp, hash } from "../../engine/rng";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { INK_MASK, STAG, Tape, Torn, UNIT, ent, halftoneUri, ringPath, scribblePath, shown, stampStep, two, wob } from "./kit";
import type { PaperLook } from "./look";

const TREATMENTS = ["ink stamp", "cut-out", "printed clipping"] as const;
const ENTRANCES: readonly Entrance[] = ["stamp", "slide", "flip", "drop"];
const IDLES: readonly Idle[] = ["none", "sway"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 4, ring: 3, underline: 4, accent: 4, frame: 3 };
/** An object's entrance in frames: about one unit, eight steps on twos. */
export const ENTER_DUR = 16;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;
const sideOf = (salt: number, k: number) => (hash(salt, k) < 0.5 ? -1 : 1);
const pickColor = (salt: number, k: number, list: string[]) => list[Math.min(list.length - 1, Math.floor(hash(salt, k) * list.length))];

/** Uneven stamp-pad ink, fixed per salt. */
const inkMask = (salt: number): React.CSSProperties => {
  const pos = `${Math.round(hash(salt, 11) * 400)}px ${Math.round(hash(salt, 12) * 400)}px`;
  return { WebkitMaskImage: INK_MASK, maskImage: INK_MASK, WebkitMaskSize: "420px 420px", maskSize: "420px 420px", WebkitMaskPosition: pos, maskPosition: pos };
};

/** Tabler line art (24-unit paths) in a g x g box. */
const Glyph: React.FC<{ paths: string[]; g: number; color: string; width: number; style?: React.CSSProperties }> = ({ paths, g, color, width, style }) => (
  <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", overflow: "visible", ...style }}>
    {paths.map((d, i) => (
      <path key={i} d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    ))}
  </svg>
);

// ---------------------------------------------------------------------------
// Object treatments (each draws in a size x size box; the pose moves it)
// ---------------------------------------------------------------------------
const StampArt: React.FC<{ look: PaperLook; paths: string[]; size: number; salt: number; ink: string }> = ({ look, paths, size, salt, ink }) => {
  const kind = mod(hash(salt, 8) * 3, 3);
  const pitch = Math.max(8, Math.round(size / 22));
  const tone =
    kind === 0
      ? (u: number, v: number) => {
          const d = Math.hypot(u - 0.5, v - 0.5) * 2;
          return d > 0.84 ? 0 : d < 0.58 ? 0 : (0.12 + 0.5 * ((d - 0.58) / 0.26)) * (0.55 + 0.45 * (u + v) * 0.5);
        }
      : kind === 1
        ? (u: number, v: number) => {
            const inside = u > 0.1 && u < 0.9 && v > 0.1 && v < 0.9;
            const far = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2;
            return inside && far > 0.62 ? 0.1 + 0.45 * clamp((u + v - 0.6) / 1.2) : 0;
          }
        : (u: number, v: number) => (Math.hypot(u - 0.5, v - 0.5) < 0.47 ? 0.34 * Math.pow(clamp((u + v - 1.12) / 0.8), 1.4) : 0);
  const uri = halftoneUri(`paper-obj-stamp-${kind}-${ink}-${size}`, size, size, pitch, ink, tone);
  const g = size * (kind === 2 ? 0.72 : 0.5);
  const line = Math.max(4, size * 0.026);
  return (
    <div style={{ position: "absolute", inset: 0, color: ink, ...inkMask(salt) }}>
      <div style={{ position: "absolute", inset: 0, backgroundImage: uri }} />
      {kind === 0 && (
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ position: "absolute", inset: 0 }}>
          <circle cx={size / 2} cy={size / 2} r={size / 2 - line} fill="none" stroke={ink} strokeWidth={line} />
          <circle cx={size / 2} cy={size / 2} r={size / 2 - line - size * 0.05} fill="none" stroke={ink} strokeWidth={Math.max(2, line * 0.35)} />
        </svg>
      )}
      {kind === 1 && (
        <div style={{ position: "absolute", inset: size * 0.08, border: `${line.toFixed(1)}px solid ${ink}`, borderRadius: size * 0.12, boxSizing: "border-box" }} />
      )}
      <Glyph paths={paths} g={g} color={ink} width={kind === 2 ? 2.3 : 2} style={{ left: (size - g) / 2, top: (size - g) / 2 }} />
    </div>
  );
};

/** Paper margin round the line art, in 24-unit strokes. */
const MARGIN = 4.4;

const CutArt: React.FC<{ look: PaperLook; id: string; paths: string[]; size: number; salt: number; risk: boolean }> = ({ look, id, paths, size, salt, risk }) => {
  const pal = look.palette;
  const solid = SOLIDS[id];
  const g = size * (solid ? 0.84 : 0.76);
  const off = (3 * 24) / g;
  const fill = solid ? (risk ? pal.accent : pickColor(salt, 10, [pal.accent, pal.ink, pal.accentInk])) : risk ? pal.marker : pickColor(salt, 10, [pal.card, pal.marker]);
  const shapes = solid ?? paths;
  const cut = (color: string) =>
    shapes.map((d, i) => <path key={i} d={d} fill={color} stroke={solid ? "none" : color} strokeWidth={solid ? 0 : MARGIN} strokeLinecap="round" strokeLinejoin="round" />);
  const tw = size * 0.44;
  return (
    <>
      <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, overflow: "visible" }}>
        <g transform={`translate(${off.toFixed(3)} ${off.toFixed(3)})`} opacity={0.26}>
          {cut("#000")}
        </g>
        {cut(fill)}
        {!solid && paths.map((d, i) => <path key={`l${i}`} d={d} fill="none" stroke={pal.ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />)}
      </svg>
      <Tape id={mod(salt, 9973) + 1} color={pal.markCard} w={tw} h={size * 0.13} rot={sideOf(salt, 13) * (5 + hash(salt, 14) * 7)} style={{ left: (size - tw) / 2, top: size * 0.02 }} />
    </>
  );
};

const ClipArt: React.FC<{ look: PaperLook; paths: string[]; size: number; salt: number; risk: boolean }> = ({ look, paths, size, salt, risk }) => {
  const pal = look.palette;
  const W = Math.round(size * 0.88);
  const ink = risk ? pal.accentInk : pal.ink;
  const uri = halftoneUri(`paper-obj-clip-${pal.name}-${W}`, W, W, Math.max(7, Math.round(size / 26)), pal.ink, (u, v) => 0.42 * Math.pow(clamp((u + v - 0.95) / 1.05), 1.3));
  const g = W * 0.6;
  const rule = Math.max(2, size * 0.014);
  return (
    <div style={{ position: "absolute", left: (size - W) / 2, top: (size - W) / 2, width: W, height: W }}>
      <Torn id={mod(salt, 9973) + 3} bg={pal.card} rim={pal.card} depth={Math.max(4, size * 0.03)} nx={9} ny={9}>
        <div style={{ position: "relative", width: W, height: W }}>
          <div style={{ position: "absolute", inset: 0, backgroundImage: uri, opacity: 0.3 }} />
          <Glyph paths={paths} g={g} color={ink} width={1.7} style={{ left: (W - g) / 2, top: W * 0.1 }} />
          <div style={{ position: "absolute", left: W * 0.2, top: W * 0.77, width: W * 0.6, height: rule, background: ink }} />
          <div style={{ position: "absolute", left: W * 0.2, top: W * 0.77 + rule + W * 0.045, width: W * 0.36, height: rule, background: ink, opacity: 0.7 }} />
        </div>
      </Torn>
    </div>
  );
};

const PaperObject: React.FC<ObjectArtProps<PaperLook>> = ({ look, id, size, variant, at, salt, risk = false }) => {
  const f = useCurrentFrame();
  const t = two(f);
  const pose = objectPose(entrancePick(salt, ENTRANCES), idlePick(salt, IDLES), t, at, ENTER_DUR, salt);
  if (pose.opacity <= 0.001) return null;
  const k = mod(variant, TREATMENTS.length);
  const paths = ICONS[id] ?? ICONS.node;
  const pal = look.palette;
  const moving = 1 - clamp((t - at) / ENTER_DUR);
  const tilt = sideOf(salt, 6) * (k === 0 ? 4 + hash(salt, 7) * 4 : k === 1 ? 2 + hash(salt, 7) * 2 : 0.8 + hash(salt, 7) * 1.6);
  const rot = pose.rot + tilt + moving * wob(f, mod(salt, 100003), 1.6 * look.jitter);
  const ink = risk ? pal.accentInk : hash(salt, 9) < 0.6 ? pal.accentInk : pal.ink;
  const tf = poseTransform({ ...pose, rot }, size);
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <div style={{ position: "absolute", inset: 0, transform: tf === "none" ? undefined : tf, opacity: pose.opacity }}>
        {k === 0 && <StampArt look={look} paths={paths} size={size} salt={salt} ink={ink} />}
        {k === 1 && <CutArt look={look} id={id} paths={paths} size={size} salt={salt} risk={risk} />}
        {k === 2 && <ClipArt look={look} paths={paths} size={size} salt={salt} risk={risk} />}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments (each in a w x h box; pointers point right)
// ---------------------------------------------------------------------------
/** Stroke paths drawn on with a dash offset; p per path (or one for all). */
const Strokes: React.FC<{ paths: string[]; p: number | number[]; color: string; width: number; w: number; h: number; opacity?: number; style?: React.CSSProperties }> = ({
  paths,
  p,
  color,
  width,
  w,
  h,
  opacity = 1,
  style,
}) => (
  <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", ...style }}>
    {paths.map((d, i) => {
      const pi = Array.isArray(p) ? (p[i] ?? p[p.length - 1]) : p;
      return pi > 0.001 ? (
        <path key={i} d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={(1 - pi).toFixed(4)} opacity={opacity} />
      ) : null;
    })}
  </svg>
);

/** Four steps down onto the page, as kit's RubberStamp. */
const pressScale = (k: number) => (k <= 0 ? 1.32 : k === 1 ? 1.08 : k === 2 ? 0.97 : 1);

function tagPath(w: number, h: number, salt: number): string {
  const [x0, x1, xt] = [0.03 * w, 0.7 * w, 0.97 * w];
  const [y0, y1, ym] = [0.22 * h, 0.78 * h, 0.5 * h];
  const j = (k: number) => (hash(salt, 60 + k) - 0.5) * Math.min(h * 0.07, 6);
  const n = Math.max(4, Math.round((x1 - x0) / 16));
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) pts.push([x0 + ((x1 - x0) * i) / n, y0 + j(i)]);
  pts.push([xt, ym]);
  for (let i = n; i >= 0; i--) pts.push([x0 + ((x1 - x0) * i) / n, y1 + j(100 + i)]);
  pts.push([x0 + j(200) * 0.6, ym + j(201)]);
  return `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
}

function starPath(cx: number, cy: number, R: number, r: number, turn: number): string {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const a = turn + (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 ? r : R;
    d += `${i ? "L" : "M"}${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
  }
  return `${d}Z`;
}

const Pin: React.FC<{ x: number; y: number; r: number; color: string; ink: string; p: number }> = ({ x, y, r, color, ink, p }) => (
  <svg width={r * 4} height={r * 4} viewBox={`${-r * 2} ${-r * 2} ${r * 4} ${r * 4}`} style={{ position: "absolute", left: x - r * 2, top: y - r * 2 - (1 - p) * r * 3, overflow: "visible" }}>
    <ellipse cx={r * 0.45} cy={r * 0.75} rx={r * 0.95} ry={r * 0.8} fill="rgba(0,0,0,0.24)" />
    <circle r={r} fill={color} stroke={ink} strokeWidth={Math.max(1.5, r * 0.12)} />
    <circle cx={-r * 0.35} cy={-r * 0.35} r={r * 0.3} fill="rgba(255,255,255,0.55)" />
  </svg>
);

const PaperOrnament: React.FC<OrnamentArtProps<PaperLook>> = ({ look, role, w, h, variant, at, salt }) => {
  const f = useCurrentFrame();
  if (!shown(f, at)) return null;
  const pal = look.palette;
  const v = mod(variant, ORNAMENTS[role]);
  const m = Math.min(w, h);
  const box: React.CSSProperties = { position: "absolute", left: 0, top: 0, width: w, height: h };
  const press = (children: React.ReactNode) => (
    <div style={{ ...box, transform: `scale(${pressScale(stampStep(f, at))})`, ...inkMask(salt) }}>{children}</div>
  );

  if (role === "pointer") {
    if (v === 0) {
      const p = ent(f, at, UNIT);
      const rest = sideOf(salt, 21) * (1 + hash(salt, 22) * 2);
      const d = tagPath(w, h, salt);
      return (
        <div style={{ ...box, transform: `translate(${(-(1 - p) * 0.35 * w).toFixed(1)}px, 0px) rotate(${(rest + (1 - p) * wob(f, mod(salt, 100003), 2 * look.jitter)).toFixed(2)}deg)` }}>
          <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
            <path d={d} fill="rgba(0,0,0,0.22)" transform="translate(3 4)" />
            <path d={d} fill={pal.card} />
            <circle cx={0.15 * w} cy={0.5 * h} r={0.08 * h} fill={pal.paper} stroke={pal.markCard} strokeWidth={Math.max(2, h * 0.035)} />
          </svg>
        </div>
      );
    }
    const paths = ornamentPaths("pointer", v === 1 ? 1 : v === 2 ? 2 : 3, w, h, salt, v === 3 ? 0.15 : 0.5);
    if (v === 3) return press(<Strokes paths={paths} p={1} color={pal.accentInk} width={clamp(m * 0.11, 5, 14)} w={w} h={h} />);
    const sp = ent(f, at, 12);
    const hp = ent(f, at + 10, 6);
    return <Strokes paths={paths} p={[sp, hp]} color={v === 1 ? pal.accent : pal.ink} width={clamp(m * (v === 1 ? 0.07 : 0.06), 4, 10)} w={w} h={h} />;
  }

  // Rings hug a rectangle (squared loops, a rounded box): they circle wide
  // type without cutting its corners.
  if (role === "ring") {
    if (v === 0) return <Strokes paths={[ringPath(w, h, mod(salt, 100003), 3.4)]} p={ent(f, at)} color={pal.accent} width={clamp(m * 0.05, 6, 13)} w={w} h={h} opacity={0.9} />;
    if (v === 1) return <Strokes paths={ornamentPaths("ring", 2, w, h, salt, 0.9)} p={ent(f, at)} color={pal.accentInk} width={clamp(m * 0.04, 5, 10)} w={w} h={h} />;
    const a = ringPath(w, h, mod(salt, 100003), 3.2);
    const b = ringPath(w, h, mod(salt + 7, 100003), 3.6);
    return <Strokes paths={[a, b]} p={[ent(f, at), ent(f, at + STAG * 2)]} color={pal.ink} width={clamp(m * 0.022, 3, 6)} w={w} h={h} />;
  }

  if (role === "underline") {
    if (v === 0) {
      const p = ent(f, at, 10);
      const j = (k: number) => (hash(salt, 70 + k) - 0.5) * h * 0.18;
      const [y0, y1] = [0.2 * h, 0.82 * h];
      const d = `M${(0.01 * w + j(0)).toFixed(1)} ${(y0 + j(1)).toFixed(1)}L${(0.99 * w).toFixed(1)} ${(y0 + j(2)).toFixed(1)}L${(0.985 * w + j(3)).toFixed(1)} ${(y1 + j(4)).toFixed(1)}L${(0.02 * w).toFixed(1)} ${(y1 + j(5)).toFixed(1)}Z`;
      return (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ ...box, overflow: "visible", mixBlendMode: "multiply", clipPath: `inset(-10% ${((1 - p) * 100).toFixed(1)}% -10% -2%)` }}>
          <path d={d} fill={pal.marker} opacity={0.88} />
        </svg>
      );
    }
    if (v === 1) return <Strokes paths={[scribblePath(w, h, mod(salt, 100003))]} p={ent(f, at)} color={pal.accent} width={clamp(h * 0.14, 5, 10)} w={w} h={h} />;
    if (v === 2) {
      const paths = ornamentPaths("underline", 1, w, h, salt, 0.25);
      return <Strokes paths={paths} p={[ent(f, at), ent(f, at + STAG)]} color={pal.ink} width={clamp(h * 0.08, 3, 6)} w={w} h={h} />;
    }
    return <Strokes paths={ornamentPaths("underline", 2, w, h, salt, 0.3)} p={ent(f, at)} color={pal.accent} width={clamp(h * 0.12, 4, 9)} w={w} h={h} />;
  }

  if (role === "accent") {
    if (v === 0) {
      const R = m * 0.46;
      return press(
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <path d={starPath(w / 2, h / 2, R, R * 0.44, (hash(salt, 23) - 0.5) * 0.5)} fill={pal.accentInk} />
        </svg>,
      );
    }
    if (v === 2) return press(<Strokes paths={ornamentPaths("accent", 2, w, h, salt, 0)} p={1} color={pal.accentInk} width={clamp(m * 0.1, 5, 12)} w={w} h={h} />);
    const paths = ornamentPaths("accent", v === 1 ? 0 : 1, w, h, salt, v === 1 ? 0.25 : 0.15);
    const p = v === 1 ? paths.map((_, i) => ent(f, at + i * 2, 8)) : ent(f, at, 10);
    return <Strokes paths={paths} p={p} color={v === 1 ? pal.accent : pal.ink} width={clamp(m * (v === 1 ? 0.07 : 0.05), 3, 9)} w={w} h={h} />;
  }

  // frame: tape strips or pins at the block's corners
  if (v === 2) {
    const r = clamp(m * 0.06, 9, 18);
    return (
      <div style={box}>
        <Pin x={r * 1.6} y={r * 1.6} r={r} color={pal.accent} ink={pal.ink} p={ent(f, at, 8)} />
        <Pin x={w - r * 1.6} y={r * 1.6} r={r} color={pal.accent} ink={pal.ink} p={ent(f, at + STAG, 8)} />
      </div>
    );
  }
  const tw = clamp(m * 0.42, 70, 170);
  const th = tw * 0.27;
  const corners: [number, number, number][] = v === 0 ? [[0, 0, -42], [w, h, -42]] : [[0, 0, -42], [w, 0, 42], [w, h, -42], [0, h, 42]];
  return (
    <div style={box}>
      {corners.map(([cx, cy, deg], i) =>
        shown(f, at + i * STAG) ? <Tape key={i} id={mod(salt, 9973) + 11 + i} color={pal.markCard} w={tw} h={th} rot={deg + (hash(salt, 30 + i) - 0.5) * 8} style={{ left: cx - tw / 2, top: cy - th / 2 }} /> : null,
      )}
    </div>
  );
};

export const art: StyleArt<PaperLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.palette.paper,
  Object: PaperObject,
  Ornament: PaperOrnament,
};
