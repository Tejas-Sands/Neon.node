// styles/studio/kit.tsx — primitives of the Studio style: the arrival and
// camera curves, HTML type, frosted plates, and the 3D layer: band canvases
// (three.js through @remotion/three) with an orthographic camera tilted down
// onto the floor, so a point in the set maps to an exact stage pixel and the
// HTML type lines up with the objects; clay lighting; extruded numerals and
// toy primitives that tumble into place; contact shadows; the camera move of
// a cut (CutContext).
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every string goes through the
// engine's whole-word fitter and each returned line is ONE nowrap block, so
// a word can never split. 3D type is only ever numerals, option/answer
// letters and the chrome word VS (each glyph its own mesh: not words).
import { ThreeCanvas } from "@remotion/three";
import React from "react";
import { Easing, useCurrentFrame } from "remotion";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
import { FontLoader, type Font } from "three/examples/jsm/loaders/FontLoader.js";
import { face, faceCss, type Face } from "../../engine/fonts";
import { clamp, hash } from "../../engine/rng";
import { COLUMN_W, SAFE } from "../../engine/safe";
import { fitLines, fitOneLine, textWidth, type Fit } from "../../engine/text";
import { INK, PLATE, type StudioLook } from "./look";
import typefaceJson from "./typeface-unbounded-900.json";

// ---------------------------------------------------------------------------
// Motion language (look.ts header)
// ---------------------------------------------------------------------------
/** Base unit, frames. */
export const U = 14;
/** Stagger, frames. */
export const STAG = 4;
/** Arrivals: cubic-bezier(0.22, 1, 0.36, 1). */
export const CURVE = Easing.bezier(0.22, 1, 0.36, 1);
/** The camera: cubic-bezier(0.65, 0, 0.35, 1). */
export const CAM = Easing.bezier(0.65, 0, 0.35, 1);
/** Frames an object takes to tumble into place. */
export const TUMBLE = 22;

export function arriveP(f: number, at: number, dur = U): number {
  if (f <= at) return 0;
  const t = (f - at) / dur;
  return t >= 1 ? 1 : CURVE(t);
}
export const arrived = (at: number, dur = U) => at + dur;

/** An HTML arrival: hidden before `at`, then it rises `dy` px into place and
 * fades up over its first five frames. */
export function arriveCss(f: number, at: number, dy = 30, dur = U): React.CSSProperties {
  if (f < at) return { visibility: "hidden" };
  const p = arriveP(f, at, dur);
  if (p >= 1) return {};
  return { transform: `translateY(${((1 - p) * dy).toFixed(2)}px)`, opacity: Math.min(1, (f - at + 1) / 5) };
}

// ---------------------------------------------------------------------------
// Kit
// ---------------------------------------------------------------------------
export interface Kit {
  look: StudioLook;
  display: Face;
  copy: Face;
  label: Face;
  deep: string;
  f: number;
}

export const kitOf = (look: StudioLook, f = 0): Kit => ({
  look,
  display: face(look.pairing.display),
  copy: face(look.pairing.copy),
  label: face(look.pairing.label),
  deep: look.set.deep,
  f,
});

export const useKit = (look: StudioLook): Kit => kitOf(look, useCurrentFrame());

export const COL = {
  x: SAFE.side,
  w: COLUMN_W,
  top: Math.round(SAFE.H * SAFE.top),
  bottom: Math.round(SAFE.H * (1 - SAFE.bottom)),
  get h() {
    return this.bottom - this.top;
  },
} as const;

export const W = SAFE.W;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const At: React.FC<{ x?: number; y: number; w?: number; h?: number; children?: React.ReactNode; style?: React.CSSProperties }> = ({ x, y, w, h, children, style }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, ...style }}>{children}</div>
);

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------
export type Role = "display" | "copy" | "label";

export interface RoleSpec {
  face: Face;
  track: number;
  lh: number;
  upper: boolean;
  tabular: boolean;
}

export const roleOf = (k: Kit, role: Role): RoleSpec => {
  const p = k.look.pairing;
  if (role === "display") return { face: k.display, track: p.track, lh: p.lh, upper: false, tabular: false };
  if (role === "label") return { face: k.label, track: 0.06, lh: 1.2, upper: true, tabular: false };
  return { face: k.copy, track: 0, lh: 1.28, upper: false, tabular: false };
};

export interface FitOpts {
  maxW: number;
  base: number;
  min?: number;
  maxLines: number;
}

export interface Fitted extends Fit {
  spec: RoleSpec;
  widths: number[];
  width: number;
  height: number;
}

const fitCache = new Map<string, Fit>();

export function fitRole(k: Kit, role: Role, text: string, o: FitOpts): Fitted {
  const spec = roleOf(k, role);
  const str = spec.upper ? text.toUpperCase() : text;
  const key = `${spec.face.key}|${spec.track}|${o.maxW}|${o.base}|${o.min ?? ""}|${o.maxLines}|${str}`;
  let fit = fitCache.get(key);
  if (!fit) {
    fit = fitLines(str, spec.face.m, { maxW: o.maxW, base: o.base, min: o.min, maxLines: o.maxLines, trackingEm: spec.track, tabular: spec.tabular, balance: true });
    if (fitCache.size > 4000) fitCache.clear();
    fitCache.set(key, fit);
  }
  const widths = fit.lines.map((ln) => textWidth(ln, spec.face.m, fit!.size, spec.track, spec.tabular));
  return { ...fit, spec, widths, width: Math.max(0, ...widths), height: fit.lines.length * fit.size * spec.lh };
}

export function fitBlock(k: Kit, role: Role, text: string, o: FitOpts, maxH?: number): Fitted {
  let fit = fitRole(k, role, text, o);
  if (maxH === undefined) return fit;
  const floor = o.min ?? 1;
  let base = Math.min(o.base, fit.size);
  for (let i = 0; i < 10 && fit.height > maxH && base > floor; i++) {
    base = Math.max(floor, Math.floor(base * Math.min(0.94, maxH / fit.height)));
    fit = fitRole(k, role, text, { ...o, base });
  }
  return fit;
}

export function fitOne(k: Kit, role: Role, text: string, maxW: number, base: number): { size: number; text: string; width: number; spec: RoleSpec } {
  const spec = roleOf(k, role);
  const str = (spec.upper ? text.toUpperCase() : text).trim().split(/\s+/).filter(Boolean).join(" ");
  const size = fitOneLine(str, spec.face.m, { maxW, base, trackingEm: spec.track, tabular: spec.tabular });
  return { size, text: str, width: textWidth(str, spec.face.m, size, spec.track, spec.tabular), spec };
}

export const typeCss = (spec: RoleSpec, size: number): React.CSSProperties => ({
  ...faceCss(spec.face),
  fontSize: size,
  lineHeight: `${(size * spec.lh).toFixed(1)}px`,
  letterSpacing: spec.track ? `${spec.track}em` : undefined,
  fontVariantNumeric: spec.tabular ? "tabular-nums" : undefined,
  whiteSpace: "nowrap",
});

/** Fitted lines in ink, arriving one after another. */
export const Lines: React.FC<{ k: Kit; fit: Fitted; color?: string; align?: "left" | "center"; at?: number; stag?: number; style?: React.CSSProperties }> = ({ k, fit, color = INK, align = "left", at, stag = STAG, style }) => {
  const css = typeCss(fit.spec, fit.size);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : "flex-start", color, ...style }}>
      {fit.lines.map((line, li) => (
        <div key={li} style={{ ...css, ...(at === undefined ? {} : arriveCss(k.f, at + li * stag)) }}>
          {line}
        </div>
      ))}
    </div>
  );
};

/** A frosted plate: near-white, a hairline edge, a soft shadow. */
export const plateCss = (radius: number | string = 999): React.CSSProperties => ({
  background: PLATE,
  borderRadius: radius,
  boxShadow: "0 0 0 1px rgba(22,23,29,0.07), 0 10px 26px rgba(22,23,29,0.12)",
  color: INK,
});

/** A label on a frosted plate. */
export const Label: React.FC<{ k: Kit; text: string; at: number; maxW: number; size?: number; role?: Role; style?: React.CSSProperties }> = ({ k, text, at, maxW, size = 28, role = "label", style }) => {
  if (!text) return null;
  const padX = Math.round(size * 0.75);
  const one = fitOne(k, role, text, maxW - padX * 2, size);
  return <div style={{ ...plateCss(), ...typeCss(one.spec, one.size), padding: `${Math.round(size * 0.4)}px ${padX}px`, width: "fit-content", ...arriveCss(k.f, at, 16) }}>{one.text}</div>;
};
export const labelH = (size = 28) => Math.round(size * 1.2) + Math.round(size * 0.4) * 2;

// ---------------------------------------------------------------------------
// The camera move of a cut: the stage tells each scene how far its set has
// swung in (enter 0..1) and away (exit 0..1).
// ---------------------------------------------------------------------------
export const CutContext = React.createContext<{ enter: number; exit: number }>({ enter: 1, exit: 0 });

// ---------------------------------------------------------------------------
// The 3D layer
// ---------------------------------------------------------------------------
/** Camera tilt down onto the floor, rad. */
export const EL = (13 * Math.PI) / 180;
/** Pixels per world unit in every set. */
export const ZOOM = 100;
const CAM_D = 20;

/** A band of the stage drawn in 3D, and where its floor (y = 0, z = 0)
 * meets the picture, band-local px from the top. */
export interface Band extends Rect {
  floor: number;
}
export const band = (x: number, y: number, w: number, h: number, floor = h - 40): Band => ({ x, y, w, h, floor });
/** Where a set point lands on the STAGE, px (orthographic, tilted by EL). */
export const toPx = (b: Band, x: number, y: number, z = 0): [number, number] => [b.x + b.w / 2 + x * ZOOM, b.y + b.floor - (y * Math.cos(EL) - z * Math.sin(EL)) * ZOOM];
/** World x for a stage x. */
export const worldX = (b: Band, px: number) => (px - b.x - b.w / 2) / ZOOM;
/** World y (at z = 0) for a stage y. */
export const worldY = (b: Band, py: number) => (b.y + b.floor - py) / (ZOOM * Math.cos(EL));

/** A band of the stage drawn in 3D: a transparent canvas over the
 * cyclorama, lit like a product shot. Children are three.js elements in
 * world units (1 unit = ZOOM px); the floor is y = 0. During a cut the
 * whole set orbits by the look's side. */
export const Set3D: React.FC<{ k: Kit; r: Band; children: React.ReactNode }> = ({ k, r, children }) => {
  const cut = React.useContext(CutContext);
  const side = k.look.side;
  const swing = side * (1 - CAM(clamp(cut.enter))) * 0.7 - side * CAM(clamp(cut.exit)) * 0.7;
  const drift = Math.sin(k.f / 70) * 0.025;
  const w = Math.round(r.w);
  const h = Math.round(r.h);
  // The camera looks at the band's centre; the floor sits r.floor px down.
  const floorY = (h / 2 - r.floor) / (ZOOM * Math.cos(EL));
  return (
    <div style={{ position: "absolute", left: r.x, top: r.y, width: w, height: h, pointerEvents: "none" }}>
      <ThreeCanvas
        width={w}
        height={h}
        orthographic
        flat
        camera={{ zoom: ZOOM, position: [0, CAM_D * Math.sin(EL), CAM_D * Math.cos(EL)], near: 0.1, far: 80 }}
        gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
      >
        <ambientLight intensity={1.05} />
        <hemisphereLight args={["#ffffff", k.look.cyc.floor, 0.9]} />
        <directionalLight position={[-4, 9, 8]} intensity={1.75} />
        <directionalLight position={[6, 3, 5]} intensity={0.45} />
        <group position={[0, floorY, 0]}>
          <group rotation={[0, swing + drift, 0]}>{children}</group>
        </group>
      </ThreeCanvas>
    </div>
  );
};

/** Clay: matte plastic. */
export const Clay: React.FC<{ color: string }> = ({ color }) => <meshStandardMaterial color={color} roughness={0.62} metalness={0} />;

let shadowTex: THREE.Texture | null = null;
const shadowTexture = (): THREE.Texture => {
  if (shadowTex) return shadowTex;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(0,0,0,1)");
  grad.addColorStop(0.55, "rgba(0,0,0,0.45)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
};

/** A soft contact shadow on the floor (y = 0) under an object. */
export const Shadow: React.FC<{ x: number; z?: number; w: number; d: number; opacity: number }> = ({ x, z = 0, w, d, opacity }) =>
  opacity <= 0.01 ? null : (
    <mesh position={[x, 0.003, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[w, d]} />
      <meshBasicMaterial map={shadowTexture()} transparent opacity={opacity} depthWrite={false} color="#1d1a22" />
    </mesh>
  );

// ---------------------------------------------------------------------------
// Extruded type (Unbounded 900): one cached, centred geometry per glyph.
// ---------------------------------------------------------------------------
let fontCache: Font | null = null;
const font3d = (): Font => (fontCache ??= new FontLoader().parse(typefaceJson as never));
const RES = (typefaceJson as { resolution: number }).resolution;
const GLYPHS = (typefaceJson as { glyphs: Record<string, { ha: number; x_min: number; x_max: number }> }).glyphs;
/** Extrusion depth at size 1. */
export const DEPTH = 0.34;

interface Glyph3D {
  geo: THREE.BufferGeometry;
  /** Advance, and the glyph box's centre and size, at size 1. */
  ha: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

const glyphCache = new Map<string, Glyph3D | null>();
function glyph3d(ch: string): Glyph3D | null {
  if (glyphCache.has(ch)) return glyphCache.get(ch)!;
  const g = GLYPHS[ch];
  if (!g) {
    glyphCache.set(ch, null);
    return null;
  }
  const geo = new TextGeometry(ch, { font: font3d(), size: 1, depth: DEPTH, curveSegments: 6, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.022, bevelSegments: 2 });
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const out: Glyph3D = { geo, ha: g.ha / RES, cx: (bb.min.x + bb.max.x) / 2, cy: (bb.min.y + bb.max.y) / 2, w: bb.max.x - bb.min.x, h: bb.max.y - bb.min.y };
  geo.center();
  glyphCache.set(ch, out);
  return out;
}

/** The height of the 3D face's digits at size 1 (the "0" glyph's box). */
export const cap3d = () => glyph3d("0")?.h ?? 0.78;

/** A glyph's advance at size 1. The face's digits are tabular, so a narrow
 * one ("1") sits in a full digit slot and "1TB" read as "1 TB": a glyph is
 * never given more side room than the "0" has. */
const advance3d = (ch: string) => {
  const g = GLYPHS[ch];
  if (!g) return (GLYPHS["0"].ha * 0.5) / RES;
  const z = GLYPHS["0"];
  return Math.min(g.ha, g.x_max - g.x_min + (z.ha - (z.x_max - z.x_min))) / RES;
};

/** Width of a string in the 3D face at size 1 (advances). */
export const width3d = (text: string) => [...text].reduce((a, ch) => a + advance3d(ch), 0);

/** The horizontal extent of a string's glyph boxes at size 1, relative to
 * its centre, laid out exactly as Type3D lays it (a glyph's box can reach
 * past its advance: the "B" of "1 TB"). */
export function span3d(text: string): [number, number] {
  const total = width3d(text);
  let pen = -total / 2;
  let lo = Infinity;
  let hi = -Infinity;
  for (const ch of text) {
    const g = glyph3d(ch);
    const adv = advance3d(ch);
    const left = pen;
    pen += adv;
    if (!g) continue;
    const gx = left + (adv < g.ha - 1e-6 ? adv / 2 : g.cx);
    lo = Math.min(lo, gx - g.w / 2);
    hi = Math.max(hi, gx + g.w / 2);
  }
  return Number.isFinite(lo) ? [lo, hi] : [-total / 2, total / 2];
}

/** The 3D face has these characters (digits, capitals, number signs). */
export const has3d = (text: string) => [...text].every((ch) => ch === " " || Boolean(GLYPHS[ch]));

export interface TumbleSpec {
  /** Frame the first glyph starts falling (scene-local). */
  at: number;
  /** Frames a glyph takes to land (default TUMBLE). */
  dur?: number;
  /** Frames between glyphs. */
  stag?: number;
  /** Salt for each glyph's spin. */
  salt: number;
  /** Fall height, world units. */
  drop?: number;
}

/** A pose falling from `drop` above its rest and turning into place. */
export function tumblePose(f: number, t0: number, salt: number, drop: number, dur = TUMBLE) {
  const p = arriveP(f, t0, dur);
  const q = 1 - p;
  const h1 = hash(salt, 1) - 0.5;
  const h2 = hash(salt, 2) - 0.5;
  const h3 = hash(salt, 3) - 0.5;
  return { p, y: q * q * drop, rx: q * (1.4 + h1), ry: q * h2 * 2.2, rz: q * h3 * 1.6, visible: f >= t0 };
}

/** A string of extruded glyphs standing on the floor at (x, z), its
 * baseline at y = 0 and centred on x; each glyph tumbles into place. */
export const Type3D: React.FC<{ k: Kit; text: string; size: number; x?: number; z?: number; color: string; tumble?: TumbleSpec; shadow?: boolean }> = ({ k, text, size, x = 0, z = 0, color, tumble, shadow = true }) => {
  const total = width3d(text) * size;
  let pen = x - total / 2;
  return (
    <>
      {[...text].map((ch, i) => {
        const g = glyph3d(ch);
        const adv = advance3d(ch);
        const left = pen;
        pen += adv * size;
        if (!g) return null;
        const pose = tumble ? tumblePose(k.f, tumble.at + i * (tumble.stag ?? 2), tumble.salt * 31 + i, tumble.drop ?? 3.2, tumble.dur) : { p: 1, y: 0, rx: 0, ry: 0, rz: 0, visible: true };
        if (!pose.visible) return null;
        // A narrowed glyph is centred in its slot; the rest keep their box.
        const gx = left + (adv < g.ha - 1e-6 ? adv / 2 : g.cx) * size;
        const gy = g.cy * size + pose.y;
        return (
          <React.Fragment key={i}>
            <mesh geometry={g.geo} position={[gx, gy, z]} rotation={[pose.rx, pose.ry, pose.rz]} scale={[size, size, size]}>
              <Clay color={color} />
            </mesh>
            {shadow && <Shadow x={gx} z={z + 0.05} w={g.w * size * 1.25} d={DEPTH * size * 3.4} opacity={0.26 * pose.p} />}
          </React.Fragment>
        );
      })}
    </>
  );
};

// ---------------------------------------------------------------------------
// Toys: primitives that tumble onto the floor.
// ---------------------------------------------------------------------------
export type ToyKind = "box" | "ball" | "can" | "cone" | "ring" | "pill";
export const TOY_KINDS: ToyKind[] = ["box", "ball", "can", "cone", "ring", "pill"];

const toyGeo = new Map<string, THREE.BufferGeometry>();
function toyGeometry(kind: ToyKind): THREE.BufferGeometry {
  const hit = toyGeo.get(kind);
  if (hit) return hit;
  let g: THREE.BufferGeometry;
  switch (kind) {
    case "box":
      g = new RoundedBoxGeometry(1, 1, 1, 3, 0.14);
      break;
    case "ball":
      g = new THREE.SphereGeometry(0.55, 40, 24);
      break;
    case "can":
      g = new THREE.CylinderGeometry(0.48, 0.48, 1, 40);
      break;
    case "cone":
      g = new THREE.ConeGeometry(0.55, 1.05, 40);
      break;
    case "ring":
      g = new THREE.TorusGeometry(0.4, 0.17, 20, 48);
      break;
    default:
      g = new THREE.CapsuleGeometry(0.3, 0.55, 8, 24);
  }
  toyGeo.set(kind, g);
  return g;
}

/** Half the resting height of a toy at size 1 (its centre's height). */
const restHalf = (kind: ToyKind) => (kind === "ball" ? 0.55 : kind === "ring" ? 0.57 : kind === "pill" ? 0.575 : 0.5);

/** A toy falling onto the floor at (x, z), turning into its resting pose. */
export const Toy: React.FC<{ k: Kit; kind: ToyKind; x: number; z?: number; size: number; color: string; at: number; salt: number }> = ({ k, kind, x, z = 0, size, color, at, salt }) => {
  const pose = tumblePose(k.f, at, salt, 4.5);
  if (!pose.visible) return null;
  const restY = hash(salt, 9) * Math.PI * 2;
  return (
    <>
      <mesh geometry={toyGeometry(kind)} position={[x, restHalf(kind) * size + pose.y, z]} rotation={[pose.rx, restY + pose.ry, pose.rz]} scale={[size, size, size]}>
        <Clay color={color} />
      </mesh>
      <Shadow x={x} z={z} w={size * 1.3} d={size * 1.1} opacity={0.32 * pose.p} />
    </>
  );
};

/** A rounded slab facing the camera (buttons, coins' plinths), centred at
 * (x, y) with its front face at z = depth / 2. */
export function slabGeometry(w: number, h: number, depth: number, radius: number): THREE.BufferGeometry {
  const r = Math.min(radius, w / 2, h / 2);
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, curveSegments: 16 });
  g.translate(0, 0, -depth / 2);
  return g;
}

export { clamp, hash, INK, PLATE };
