// styles/studio/art.tsx — Studio's object library (engine/library): objects
// and ornaments in matte clay, lit like the scene's numerals and coins. All
// of it is drawn by ONE shared WebGL renderer (offscreen.tsx), never a
// canvas of its own: Chrome keeps only ~16 WebGL contexts per page.
//
// OBJECTS stand on an implied floor at 88% of their box, under the scenes'
// camera (orthographic, tilted EL down), with a soft contact shadow:
//   0 coin     a solid coin standing on its edge, the object printed on its
//              face in plate white (a risk: an ink coin), as the icon scene.
//   1 clay     the object itself in clay: Tabler's solid extruded and
//              bevelled when there is one, else the line art rolled into clay
//              rope (a tube along every stroke, round ends).
//   2 plinth   the line art in clay rope standing on a clay drum.
// Colours: coins deep (risk: ink); clay objects deep or one of the set's two
// toy colours (risk: ink); plinths the neutral clay.
// ORNAMENTS are clay laid flat on the picture plane (a front-on camera, so a
// ring hugs its box exactly), every stroke a clay rope that rolls out along
// its path:
//   pointer   block arrow (extruded), rope arrow, swooping rope arrow
//   ring      rounded rope loop, squarish loop, broken loop — all hug the box
//             (an ellipse round a wide number cuts its end digits)
//   underline bowed rope, double rope, grooved bar
//   accent    a cluster of clay balls, a row of beads, a little arc of dots
//   frame     corner brackets, a rounded rope frame, plinth bars (a shelf
//             above and a plinth below) — every stroke inside FRAME_PAD of
//             the box edge, so a block inset by FRAME_PAD is never crossed
// MOTION: entrances drop (a tumble from the top of the box), spin (in place,
// like a tossed coin) and rise (from the bottom of the box) — every move stays
// inside the object's box, the free space its scene found; idles sway (a
// turntable, ±12°) and bob. During a cut an object orbits with
// the camera like the scene's sets.
import { getLength, getPointAtLength, getSubpaths } from "@remotion/paths";
import React from "react";
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ICONS } from "../../engine/icons";
import { type Entrance, type Idle, objectPose } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp, hash } from "../../engine/rng";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { CAM, CutContext, EL, INK, PLATE, TUMBLE, U, ZOOM, arriveP } from "./kit";
import type { StudioLook } from "./look";
import { Shot, clayMat, shadowMesh, type ShotSpec } from "./offscreen";

const TREATMENTS = ["coin", "clay", "plinth"] as const;
const ENTRANCES: readonly Entrance[] = ["drop", "spin", "rise"];
const IDLES: readonly Idle[] = ["sway", "bob"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames: the style's tumble. */
export const ENTER_DUR = TUMBLE;
/** A frame's strokes keep within this many px of its box edge. */
export const FRAME_PAD = 30;
/** Where an object's floor sits in its box (fraction of the box height). */
export const FLOOR = 0.88;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;
type P = [number, number];

// ---------------------------------------------------------------------------
// Object geometry, in the icons' 24-unit grid: centred on x and z, standing
// on y = 0. Cached per id.
// ---------------------------------------------------------------------------
interface Built {
  geo: THREE.BufferGeometry;
  w: number;
  h: number;
  d: number;
}

/** Rope radius in icon units (Tabler strokes are 2 wide). */
const ICON_R = 1.05;

function settle(geo: THREE.BufferGeometry): Built {
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  return { geo, w: b.max.x - b.min.x, h: b.max.y - b.min.y, d: b.max.z - b.min.z };
}

const ball = (x: number, y: number, z: number, r: number) => new THREE.SphereGeometry(r, 16, 12).translate(x, y, z);

/** Points along a path's subpaths (y flipped up), about `step` apart, with
 * whether each subpath closes on itself. */
function pathPoints(d: string, step: number, flip: (p: P) => P): { pts: P[]; closed: boolean; dot: boolean }[] {
  return getSubpaths(d).map((sub) => {
    const len = getLength(sub);
    if (len < 0.05) {
      const p = getPointAtLength(sub, 0);
      return { pts: [flip([p.x, p.y])], closed: false, dot: true };
    }
    const n = Math.max(2, Math.ceil(len / step));
    const pts: P[] = [];
    for (let i = 0; i <= n; i++) {
      const p = getPointAtLength(sub, (len * i) / n);
      const q = flip([p.x, p.y]);
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 1e-4) pts.push(q);
    }
    const a = pts[0];
    const z = pts[pts.length - 1];
    const closed = pts.length > 3 && Math.hypot(a[0] - z[0], a[1] - z[1]) < step * 0.2;
    if (closed) pts.pop();
    return { pts, closed, dot: pts.length < 2 };
  });
}

/** A clay rope (tube) along a point list; round ends when open. */
function ropeGeometry(pts: P[], closed: boolean, r: number, perUnit: number, radial = 10): { tube: THREE.TubeGeometry; curve: THREE.CatmullRomCurve3 } {
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    closed,
    "centripetal",
  );
  const segs = Math.max(8, Math.ceil(curve.getLength() * perUnit));
  return { tube: new THREE.TubeGeometry(curve, segs, r, radial, closed), curve };
}

const ropeCache = new Map<string, Built>();
/** The line art rolled into clay rope. */
function ropeOf(id: string): Built {
  const hit = ropeCache.get(id);
  if (hit) return hit;
  const parts: THREE.BufferGeometry[] = [];
  for (const d of ICONS[id] ?? ICONS.node) {
    for (const sub of pathPoints(d, 0.5, ([x, y]) => [x, 24 - y])) {
      if (sub.dot) {
        parts.push(ball(sub.pts[0][0], sub.pts[0][1], 0, ICON_R * 1.15));
        continue;
      }
      parts.push(ropeGeometry(sub.pts, sub.closed, ICON_R, 2).tube);
      if (!sub.closed) {
        const a = sub.pts[0];
        const z = sub.pts[sub.pts.length - 1];
        parts.push(ball(a[0], a[1], 0, ICON_R), ball(z[0], z[1], 0, ICON_R));
      }
    }
  }
  const out = settle(mergeGeometries(parts) ?? new THREE.SphereGeometry(ICON_R));
  ropeCache.set(id, out);
  return out;
}

const solidCache = new Map<string, Built | null>();
/** Tabler's solid, extruded and bevelled; null without one. */
function solidOf(id: string): Built | null {
  if (solidCache.has(id)) return solidCache.get(id)!;
  const sil = SOLIDS[id];
  let out: Built | null = null;
  if (sil && sil.length) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g transform="matrix(1 0 0 -1 0 24)">${sil.map((d) => `<path d="${d}" fill="#000"/>`).join("")}</g></svg>`;
    const shapes = new SVGLoader().parse(svg).paths.flatMap((p) => p.toShapes());
    if (shapes.length) out = settle(new THREE.ExtrudeGeometry(shapes, { depth: 2.4, bevelEnabled: true, bevelThickness: 0.55, bevelSize: 0.35, bevelSegments: 3, curveSegments: 10 }));
  }
  solidCache.set(id, out);
  return out;
}

const texCache = new Map<string, THREE.CanvasTexture>();
/** The line art printed in `color` on a transparent square (the coin face). */
function iconTexture(id: string, color: string): THREE.CanvasTexture {
  const key = `${id}|${color}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.scale(256 / 24, 256 / 24);
  g.lineWidth = 2.5;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = color;
  for (const d of ICONS[id] ?? ICONS.node) g.stroke(new Path2D(d));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (texCache.size > 200) texCache.clear();
  texCache.set(key, tex);
  return tex;
}

const faceMats = new Map<string, THREE.MeshBasicMaterial>();
const faceMat = (id: string, color: string) => {
  const key = `${id}|${color}`;
  let m = faceMats.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ map: iconTexture(id, color), transparent: true, toneMapped: false, depthWrite: false });
    if (faceMats.size > 200) faceMats.clear();
    faceMats.set(key, m);
  }
  return m;
};

const coinGeo = new THREE.CylinderGeometry(1, 1, 1, 64);
const drumGeo = new THREE.CylinderGeometry(1, 1.05, 1, 48);
const planeGeo = new THREE.PlaneGeometry(1, 1);

const camCache = new Map<number, THREE.OrthographicCamera>();
/** The scenes' camera over an s x s px box: orthographic, ZOOM px a unit,
 * tilted EL down onto the floor. */
function objectCamera(s: number): THREE.OrthographicCamera {
  const hit = camCache.get(s);
  if (hit) return hit;
  const half = s / 2 / ZOOM;
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 80);
  cam.position.set(0, 20 * Math.sin(EL), 20 * Math.cos(EL));
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  if (camCache.size > 64) camCache.clear();
  camCache.set(s, cam);
  return cam;
}

/** The shared pose read as a 3D move: lift (up), x, and turns (rad). `box`
 * is the object's box in world units: every move keeps the object inside
 * it, because the box is the free space the layout found and the canvas is
 * the box (a fall from higher would cross the words above it). */
function motion3d(entr: Entrance, idle: Idle, f: number, at: number, salt: number, objW: number, box: number) {
  const pose = objectPose(entr, idle, f, at, ENTER_DUR, salt);
  let lift = 0;
  let x = 0;
  let rx = 0;
  let ry = 0;
  let rz = 0;
  if (f < at + ENTER_DUR) {
    const q = 1 - (f < at ? 0 : arriveP(f, at, ENTER_DUR));
    switch (entr) {
      case "drop":
        // Falls from the top of its box, turning into place (kit
        // tumblePose); pose.y runs -0.6 -> 0 with a small overshoot.
        lift = (-pose.y / 0.6) * box * 0.2;
        rx = q * (1.1 + (hash(salt, 31) - 0.5));
        ry = q * (hash(salt, 32) - 0.5) * 1.8;
        rz = q * (hash(salt, 33) - 0.5) * 0.9;
        break;
      case "spin":
        // Spins in place like a tossed coin, a turn and a half to rest.
        ry = (pose.rot / 90) * Math.PI * 1.5;
        break;
      default:
        // rise: comes up from the bottom of its box, turning to the camera.
        lift = (-pose.y / 0.4) * box * 0.12;
        ry = q * (hash(salt, 34) < 0.5 ? -1 : 1) * 1.1;
    }
  } else if (idle === "sway") {
    ry = ((pose.rot * 5) / 180) * Math.PI;
  } else if (idle === "bob") {
    lift = -pose.y * objW * 1.4;
  }
  return { opacity: pose.opacity, lift, x, rx, ry, rz };
}

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
const StudioObject: React.FC<ObjectArtProps<StudioLook>> = ({ look, id, size, variant, at, salt, risk = false }) => {
  const f = useCurrentFrame();
  const cut = React.useContext(CutContext);
  const entr = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const S = Math.max(8, Math.round(size));
  const objW = (S * 0.7) / ZOOM;
  const m = motion3d(entr, idle, f, at, salt, objW, S / ZOOM);
  if (m.opacity <= 0.001) return null;
  const tr = mod(variant, TREATMENTS.length);
  const swing = look.side * (1 - CAM(clamp(cut.enter))) * 0.7 - look.side * CAM(clamp(cut.exit)) * 0.7;
  const drift = Math.sin(f / 70) * 0.025;
  const toy = [look.set.deep, look.set.deep, look.set.a, look.set.b][Math.floor(hash(salt, 8) * 4) % 4];

  const build = (): ShotSpec => {
    const root = new THREE.Group();
    root.position.y = (S / 2 - S * FLOOR) / (ZOOM * Math.cos(EL));
    // body: the move; yawG: the turn toward the camera; tumble: x/z turns
    // about the object's centre.
    const body = new THREE.Group();
    const yawG = new THREE.Group();
    const tumble = new THREE.Group();
    body.add(yawG);
    yawG.add(tumble);
    root.add(body);
    let hc = 0;
    let shadowW = objW;
    let shadowD = objW * 0.4;
    let shadowA = 0.28;
    let yaw = look.yaw;
    if (tr === 0) {
      const R = (S * 0.39) / ZOOM;
      const thick = R * 0.26;
      hc = R;
      const coin = new THREE.Mesh(coinGeo, clayMat(risk ? INK : look.set.deep));
      coin.rotation.x = Math.PI / 2;
      coin.scale.set(R, thick, R);
      const face = new THREE.Mesh(planeGeo, faceMat(id, PLATE));
      const icon = R * 2 * 0.5;
      face.scale.set(icon, icon, 1);
      face.position.z = thick / 2 + 0.012;
      // The same print on the back: a spinning coin never shows a blank face.
      const back = new THREE.Mesh(planeGeo, faceMat(id, PLATE));
      back.scale.set(icon, icon, 1);
      back.rotation.y = Math.PI;
      back.position.z = -thick / 2 - 0.012;
      tumble.add(coin, face, back);
      shadowW = R * 2.4;
      shadowD = thick * 4;
      shadowA = 0.32;
      yaw = look.yaw * 0.7;
    } else {
      const fig = tr === 1 ? (solidOf(id) ?? ropeOf(id)) : ropeOf(id);
      const color = risk ? INK : tr === 1 ? toy : look.set.deep;
      const scale = (tr === 2 ? objW * 0.66 : objW) / Math.max(fig.w, fig.h, 1e-6);
      const figH = fig.h * scale;
      const mesh = new THREE.Mesh(fig.geo, clayMat(color));
      mesh.scale.set(scale, scale, scale);
      if (tr === 2) {
        const Rp = (S * 0.34) / ZOOM;
        const hp = (S * 0.1) / ZOOM;
        hc = (hp + figH) / 2;
        const drum = new THREE.Mesh(drumGeo, clayMat(look.set.clay));
        drum.scale.set(Rp, hp, Rp);
        drum.position.y = hp / 2 - hc;
        mesh.position.y = hp - hc;
        tumble.add(drum, mesh);
        shadowW = Rp * 3;
        shadowD = Rp * 2;
        shadowA = 0.3;
      } else {
        hc = figH / 2;
        mesh.position.y = -hc;
        tumble.add(mesh);
        shadowW = fig.w * scale * 1.2;
        shadowD = Math.max(fig.d * scale * 3.2, objW * 0.3);
      }
    }
    body.position.set(m.x, m.lift + hc, 0);
    yawG.rotation.y = yaw + m.ry + swing + drift;
    tumble.rotation.set(m.rx, 0, m.rz);
    const sh = shadowMesh(m.x, 0, shadowW, shadowD, shadowA * clamp(1 - Math.max(0, m.lift) / (objW * 1.4)));
    if (sh) root.add(sh);
    return { content: root, camera: objectCamera(S), ground: look.cyc.floor };
  };

  return (
    <div style={{ position: "relative", width: S, height: S, opacity: m.opacity < 1 ? m.opacity : undefined }}>
      <Shot w={S} h={S} build={build} style={{ left: 0, top: 0 }} />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments: clay on the picture plane, in px (1 unit = 1 px), seen front-on
// ---------------------------------------------------------------------------
interface Rope {
  pts: P[];
  closed: boolean;
}
interface Ball {
  x: number;
  y: number;
  r: number;
  color: string;
}
interface Bar {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  /** Grows from its left end (else from its centre). */
  fromLeft: boolean;
}
interface OrnSpec {
  ropes: Rope[];
  r: number;
  color: string;
  balls: Ball[];
  bars: Bar[];
  /** The extruded block arrow, in the box. */
  block: boolean;
}

/** A rounded slab facing the camera, centred, its bevel in px (kit
 * slabGeometry's bevel is sized for world units and vanishes at px scale). */
function pxSlab(w: number, h: number, depth: number, radius: number): THREE.BufferGeometry {
  const bevel = Math.max(1, Math.min(4, h * 0.18));
  const r = Math.max(0.5, Math.min(radius, w / 2, h / 2) - bevel);
  const iw = Math.max(1, w - bevel * 2);
  const ih = Math.max(1, h - bevel * 2);
  const sh = new THREE.Shape();
  sh.moveTo(-iw / 2 + r, -ih / 2);
  sh.lineTo(iw / 2 - r, -ih / 2);
  sh.quadraticCurveTo(iw / 2, -ih / 2, iw / 2, -ih / 2 + r);
  sh.lineTo(iw / 2, ih / 2 - r);
  sh.quadraticCurveTo(iw / 2, ih / 2, iw / 2 - r, ih / 2);
  sh.lineTo(-iw / 2 + r, ih / 2);
  sh.quadraticCurveTo(-iw / 2, ih / 2, -iw / 2, ih / 2 - r);
  sh.lineTo(-iw / 2, -ih / 2 + r);
  sh.quadraticCurveTo(-iw / 2, -ih / 2, -iw / 2 + r, -ih / 2);
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 12 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** A shade of `a` toward `b` (t = 0..1), as a hex string. */
const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

const quad = (a: P, c: P, b: P, n: number): P[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
  });

/** Two short ropes for an arrowhead at the end of a shaft. */
function headOf(shaft: P[], size: number): Rope[] {
  const tip = shaft[shaft.length - 1];
  const back = shaft[Math.max(0, shaft.length - 3)];
  const a = Math.atan2(tip[1] - back[1], tip[0] - back[0]);
  const side = (s: number): Rope => ({ pts: [[tip[0] + Math.cos(a + Math.PI - s) * size, tip[1] + Math.sin(a + Math.PI - s) * size], tip], closed: false });
  return [side(0.55), side(-0.55)];
}

/** Extra points on every segment longer than `step` (a spline through a
 * bare polyline rounds its corners off and bulges between far points). */
function dense(pts: P[], closed: boolean, step: number): P[] {
  const out: P[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    out.push(a);
    if (i === n - 1 && !closed) break;
    const b = pts[(i + 1) % n];
    const k = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / step);
    for (let j = 1; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  }
  return out;
}

/** A rounded rectangle as a closed point list. */
function roundRect(x0: number, y0: number, x1: number, y1: number, cr: number, per = 10): P[] {
  const r = Math.max(1, Math.min(cr, (x1 - x0) / 2, (y1 - y0) / 2));
  const corners: [number, number, number][] = [
    [x1 - r, y0 + r, -Math.PI / 2],
    [x1 - r, y1 - r, 0],
    [x0 + r, y1 - r, Math.PI / 2],
    [x0 + r, y0 + r, Math.PI],
  ];
  const pts: P[] = [];
  for (const [cx, cy, a0] of corners) for (let j = 0; j <= per; j++) pts.push([cx + r * Math.cos(a0 + (j / per) * (Math.PI / 2)), cy + r * Math.sin(a0 + (j / per) * (Math.PI / 2))]);
  return pts;
}

/** A squarish loop (|x/rx|^4 + |y/ry|^4 = 1). */
function squircle(cx: number, cy: number, rx: number, ry: number, n = 72): P[] {
  const sq = (v: number) => Math.sign(v) * Math.sqrt(Math.abs(v));
  return Array.from({ length: n }, (_, j): P => {
    const a = (j / n) * Math.PI * 2;
    return [cx + sq(Math.cos(a)) * rx, cy + sq(Math.sin(a)) * ry];
  });
}

function ornamentSpec(look: StudioLook, role: OrnamentRole, v: number, w: number, h: number, salt: number): OrnSpec {
  const m = Math.min(w, h);
  const s = mod(salt, 100003);
  const deep = look.set.deep;
  const spec: OrnSpec = { ropes: [], r: clamp(0.07 * m, 4, 8), color: deep, balls: [], bars: [], block: false };
  const e = spec.r + 2;
  switch (role) {
    case "pointer": {
      if (v === 0) {
        spec.block = true;
        break;
      }
      const flip = hash(s, 9) < 0.5;
      const Y = (t: number) => (flip ? 1 - t : t) * h;
      const shaft = v === 1 ? quad([e + 0.02 * w, Y(0.58)], [0.5 * w, Y(0.5 + (hash(s, 1) - 0.5) * 0.3)], [w - e, Y(0.44)], 16) : quad([e + 0.02 * w, Y(0.8)], [0.42 * w, Y(0.04)], [w - e, Y(0.44)], 18);
      spec.ropes.push({ pts: shaft, closed: false }, ...headOf(shaft, Math.min(28, 0.34 * h, 0.2 * w)));
      break;
    }
    case "ring":
      if (v === 0) spec.ropes.push({ pts: roundRect(e, e, w - e, h - e, 0.3 * (h - 2 * e)), closed: true });
      else if (v === 1) spec.ropes.push({ pts: squircle(w / 2, h / 2, w / 2 - e, h / 2 - e), closed: true });
      else {
        // A broken loop: the rounded loop in four pieces, gaps mid-edge.
        const loop = roundRect(e, e, w - e, h - e, 0.3 * (h - 2 * e), 10);
        const n = loop.length;
        const q = n / 4;
        for (let k = 0; k < 4; k++) {
          const a = Math.round(k * q - q * 0.38);
          const b = Math.round(k * q + q * 0.38);
          const piece: P[] = [];
          for (let j = a; j <= b; j++) piece.push(loop[mod(j, n)]);
          spec.ropes.push({ pts: piece, closed: false });
        }
      }
      break;
    case "underline":
      spec.r = clamp(0.15 * h, 4, 8);
      if (v === 0) spec.ropes.push({ pts: quad([spec.r + 2, 0.56 * h], [0.5 * w, 0.68 * h], [w - spec.r - 2, 0.44 * h], 18), closed: false });
      else if (v === 1)
        spec.ropes.push(
          { pts: quad([spec.r + 2, 0.32 * h], [0.5 * w, 0.4 * h], [w - spec.r - 2, 0.28 * h], 18), closed: false },
          { pts: quad([0.14 * w, 0.74 * h], [0.5 * w, 0.8 * h], [0.88 * w, 0.7 * h], 14), closed: false },
        );
      else {
        const bh = Math.max(10, 0.6 * h);
        spec.bars.push({ x: 2, y: (h - bh) / 2, w: w - 4, h: bh, color: deep, fromLeft: true });
        spec.bars.push({ x: 0.08 * w, y: h / 2 - Math.max(2, 0.05 * h), w: 0.84 * w, h: Math.max(3, 0.1 * h), color: mix(deep, INK, 0.45), fromLeft: true });
      }
      break;
    case "accent": {
      const cols = [deep, look.set.a, look.set.b];
      if (v === 0) {
        spec.balls.push({ x: 0.42 * w, y: 0.6 * h, r: 0.22 * m, color: cols[0] }, { x: 0.74 * w, y: 0.3 * h, r: 0.14 * m, color: cols[1] }, { x: 0.22 * w, y: 0.24 * h, r: 0.09 * m, color: cols[2] });
      } else if (v === 1) {
        [0.15, 0.12, 0.09, 0.065].forEach((r, i) => spec.balls.push({ x: (0.24 + i * 0.19) * w, y: (0.76 - i * 0.19) * h, r: r * m, color: cols[i % 3] }));
      } else {
        for (let i = 0; i < 5; i++) {
          const a = ((-150 + i * 30) * Math.PI) / 180;
          spec.balls.push({ x: w / 2 + 0.4 * m * Math.cos(a), y: 0.8 * h + 0.55 * m * Math.sin(a), r: (0.075 + hash(s, 50 + i) * 0.04) * m, color: cols[(i + Math.floor(hash(s, 49) * 3)) % 3] });
        }
      }
      break;
    }
    case "frame":
    default: {
      spec.color = look.set.clay;
      spec.r = Math.min(spec.r, 7);
      const i = spec.r + 3;
      if (v === 0) {
        const a = Math.min(64, 0.2 * m + 10);
        spec.ropes.push(
          { pts: [[i, i + a], [i, i], [i + a, i]], closed: false },
          { pts: [[w - i - a, i], [w - i, i], [w - i, i + a]], closed: false },
          { pts: [[w - i, h - i - a], [w - i, h - i], [w - i - a, h - i]], closed: false },
          { pts: [[i + a, h - i], [i, h - i], [i, h - i - a]], closed: false },
        );
      } else if (v === 1) spec.ropes.push({ pts: roundRect(i, i, w - i, h - i, 26), closed: true });
      else {
        const bh = 16;
        spec.bars.push({ x: 0, y: 4, w, h: bh, color: look.set.clay, fromLeft: false }, { x: 0, y: h - 4 - bh, w, h: bh, color: look.set.clay, fromLeft: false });
      }
    }
  }
  return spec;
}

interface OrnGeo {
  tubes: { tube: THREE.TubeGeometry; curve: THREE.CatmullRomCurve3; closed: boolean; radial: number }[];
  bars: THREE.BufferGeometry[];
  block: THREE.BufferGeometry | null;
}
const ornCache = new Map<string, { spec: OrnSpec; geo: OrnGeo }>();

function ornamentOf(look: StudioLook, role: OrnamentRole, v: number, w: number, h: number, salt: number) {
  const key = `${role}|${v}|${w}|${h}|${salt}|${look.set.name}`;
  const hit = ornCache.get(key);
  if (hit) return { key, ...hit };
  const spec = ornamentSpec(look, role, v, w, h, salt);
  // Box px (y down) to world (y up, centred).
  const toW = ([x, y]: P): P => [x - w / 2, h / 2 - y];
  const tubes = spec.ropes.map((rp) => {
    const pts = dense(rp.pts, rp.closed, 8).map(toW);
    const { tube, curve } = ropeGeometry(pts, rp.closed, spec.r, 0.35, 12);
    return { tube, curve, closed: rp.closed, radial: 12 };
  });
  const bars = spec.bars.map((b, i) => (i === 1 && role === "underline" ? pxSlab(b.w, b.h, 2, b.h / 2) : pxSlab(b.w, b.h, Math.max(6, b.h * 0.8), b.h / 2)));
  let block: THREE.BufferGeometry | null = null;
  if (spec.block) {
    // The payoff's arrow (viewBox 100 x 60), fitted to the box and extruded.
    const sc = Math.min(w / 100, h / 60);
    const ox = (w - 100 * sc) / 2;
    const oy = (h - 60 * sc) / 2;
    const raw: P[] = [[4, 22], [58, 22], [58, 4], [96, 30], [58, 56], [58, 38], [4, 38]];
    const shape = new THREE.Shape(raw.map(([x, y]) => new THREE.Vector2(...toW([ox + x * sc, oy + y * sc]))));
    block = new THREE.ExtrudeGeometry(shape, { depth: Math.max(8, 14 * sc), bevelEnabled: true, bevelThickness: 3 * sc + 1, bevelSize: 2.4 * sc + 0.6, bevelSegments: 3 });
    block.translate(0, 0, -Math.max(8, 14 * sc) / 2);
  }
  const out = { spec, geo: { tubes, bars, block } };
  if (ornCache.size > 120) ornCache.clear();
  ornCache.set(key, out);
  return { key, ...out };
}

const unitBall = new THREE.SphereGeometry(1, 24, 16);
const easeOutBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;

const frontCams = new Map<string, THREE.OrthographicCamera>();
function frontCamera(cw: number, ch: number): THREE.OrthographicCamera {
  const key = `${cw}x${ch}`;
  const hit = frontCams.get(key);
  if (hit) return hit;
  const cam = new THREE.OrthographicCamera(-cw / 2, cw / 2, ch / 2, -ch / 2, 1, 4000);
  cam.position.set(0, 0, 1000);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  if (frontCams.size > 64) frontCams.clear();
  frontCams.set(key, cam);
  return cam;
}

const StudioOrnament: React.FC<OrnamentArtProps<StudioLook>> = ({ look, role, w, h, variant, at, salt }) => {
  const f = useCurrentFrame();
  if (f < at || w < 4 || h < 4) return null;
  const v = mod(variant, ORNAMENTS[role]);
  const W0 = Math.round(w);
  const H0 = Math.round(h);
  const { key, spec, geo } = ornamentOf(look, role, v, W0, H0, salt);
  const dur = role === "accent" ? 8 : U;
  const p = arriveP(f, at, dur);
  const n = geo.tubes.length;
  const ballsEnd = at + 8 + spec.balls.length * 3;
  const settled = p >= 1 && f >= ballsEnd;
  const M = Math.ceil(spec.r + 6);
  const cw = W0 + 2 * M;
  const ch = H0 + 2 * M;
  // Solid pieces (block arrow, bars) fade in over their first third.
  const fade = spec.block || spec.bars.length ? clamp(((f - at + 1) / dur) * 3) : 1;

  const build = (): ShotSpec => {
    const root = new THREE.Group();
    const mat = clayMat(spec.color);
    geo.tubes.forEach(({ tube, curve, closed, radial }, i) => {
      const q = clamp(p * n - i);
      if (q <= 0) return;
      const segs = tube.parameters.tubularSegments;
      const shown = q >= 1 ? segs : Math.max(1, Math.floor(segs * q));
      const mesh = new THREE.Mesh(tube, mat);
      // drawRange is read at draw time; this tube is drawn only in this shot.
      // Set on every tube a shot draws, so a cached tube never keeps an old range.
      tube.setDrawRange(0, shown >= segs ? Infinity : shown * radial * 6);
      root.add(mesh);
      const capAt = (t: number) => {
        const c = curve.getPointAt(t);
        const b = new THREE.Mesh(unitBall, mat);
        b.position.copy(c);
        b.scale.setScalar(spec.r);
        root.add(b);
      };
      if (!closed) {
        capAt(0);
        capAt(Math.min(1, shown / segs));
      }
    });
    spec.bars.forEach((b, i) => {
      const g = new THREE.Mesh(geo.bars[i], clayMat(b.color));
      const sx = Math.max(0.001, p);
      const cx = b.x + b.w / 2 - W0 / 2;
      const left = b.x - W0 / 2;
      g.scale.set(sx, 1, 1);
      // The groove sits just proud of the bar's front face; every bar is
      // tipped back a little so its top shows.
      const groove = role === "underline" && i === 1;
      const front = groove ? spec.bars[0].h * 0.4 + Math.min(4, spec.bars[0].h * 0.18) + 0.6 : 0;
      const tip = 0.45;
      const yc = H0 / 2 - (groove ? spec.bars[0].y + spec.bars[0].h / 2 : b.y + b.h / 2);
      g.position.set(b.fromLeft ? left + (b.w * sx) / 2 : cx, yc - Math.sin(tip) * front, Math.cos(tip) * front);
      g.rotation.x = tip;
      root.add(g);
    });
    if (geo.block) {
      const g = new THREE.Mesh(geo.block, mat);
      g.position.x = -(1 - p) * W0 * 0.3;
      // Turned a little so the extrusion's top and tail show.
      g.rotation.set(0.3, 0.35, 0);
      root.add(g);
    }
    spec.balls.forEach((b, i) => {
      const t = clamp((f - at - i * 3) / 8);
      if (t <= 0) return;
      const g = new THREE.Mesh(unitBall, clayMat(b.color));
      g.position.set(b.x - W0 / 2, H0 / 2 - b.y, 0);
      g.scale.setScalar(Math.max(0.001, b.r * easeOutBack(t)));
      root.add(g);
    });
    return { content: root, camera: frontCamera(cw, ch), ground: look.cyc.floor };
  };

  return (
    <div style={{ position: "relative", width: W0, height: H0, opacity: fade < 1 ? fade : undefined }}>
      <Shot w={cw} h={ch} build={build} stillKey={settled ? key : undefined} style={{ left: -M, top: -M }} />
    </div>
  );
};

export const art: StyleArt<StudioLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => `linear-gradient(180deg, ${look.cyc.top} 0%, ${look.cyc.top} 38%, ${look.cyc.floor} 100%)`,
  Object: StudioObject,
  Ornament: StudioOrnament,
};
