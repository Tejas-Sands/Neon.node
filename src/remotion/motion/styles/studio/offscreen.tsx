// styles/studio/offscreen.tsx — ONE shared WebGL renderer for every library
// object and ornament Studio draws (art.tsx). Each <Shot> is a plain 2D
// canvas: on every frame the shared renderer draws the shot's 3D content
// into a corner of its own drawing buffer and the shot copies those pixels
// out (drawImage), all inside one layout effect, so the capture always sees
// the frame's own picture.
//
// WHY: every <ThreeCanvas> owns a WebGL context and Chrome keeps only about
// 16 alive per page (the oldest is dropped, its canvas goes blank). The
// Gallery shows 24 objects at once and a scene's objects come on top of its
// band canvases, so library art never opens a context of its own.
//
// The lights match kit Set3D (same intensities and directions, the look's
// floor tone as the hemisphere's ground), no tone mapping, sRGB output — as
// @react-three/fiber's `flat` canvas — so a library object is lit exactly
// like the scene's numerals and coins.
import React from "react";
import * as THREE from "three";

let R: THREE.WebGLRenderer | null = null;
let SIDE = 0;
let SCENE: THREE.Scene | null = null;
let HEMI: THREE.HemisphereLight | null = null;

function renderer(need: number): THREE.WebGLRenderer {
  const side = Math.min(4096, Math.max(512, Math.ceil(need / 256) * 256));
  if (!R) {
    const canvas = document.createElement("canvas");
    R = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(1);
    R.outputColorSpace = THREE.SRGBColorSpace;
    R.toneMapping = THREE.NoToneMapping;
    R.setClearColor(0x000000, 0);
    R.autoClear = false;
  }
  if (side > SIDE) {
    R.setSize(side, side, false);
    SIDE = side;
  }
  return R;
}

function stage(ground: string): THREE.Scene {
  if (!SCENE) {
    SCENE = new THREE.Scene();
    SCENE.add(new THREE.AmbientLight(0xffffff, 1.05));
    HEMI = new THREE.HemisphereLight(0xffffff, ground, 0.9);
    SCENE.add(HEMI);
    const key = new THREE.DirectionalLight(0xffffff, 1.75);
    key.position.set(-4, 9, 8);
    SCENE.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.45);
    fill.position.set(6, 3, 5);
    SCENE.add(fill);
  }
  HEMI!.groundColor.set(ground);
  return SCENE;
}

export interface ShotSpec {
  content: THREE.Object3D;
  camera: THREE.Camera;
  /** The look's floor tone (the hemisphere light's ground colour). */
  ground: string;
}

/** Draw `spec` into `target` (its pixel size). */
function shoot(target: HTMLCanvasElement, spec: ShotSpec): void {
  const w = target.width;
  const h = target.height;
  if (w < 1 || h < 1) return;
  const r = renderer(Math.max(w, h));
  const scene = stage(spec.ground);
  scene.add(spec.content);
  // WebGL's viewport origin is the buffer's bottom-left; the 2D copy reads
  // from the top-left, so the shot is drawn in the buffer's top-left corner.
  r.setViewport(0, SIDE - h, w, h);
  r.setScissor(0, SIDE - h, w, h);
  r.setScissorTest(true);
  r.clear(true, true, true);
  r.render(scene, spec.camera);
  r.setScissorTest(false);
  scene.remove(spec.content);
  const g = target.getContext("2d");
  if (!g) return;
  g.clearRect(0, 0, w, h);
  g.drawImage(r.domElement, 0, 0, w, h, 0, 0, w, h);
}

const dpr = () => (typeof window !== "undefined" && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1);

const stills = new Map<string, HTMLCanvasElement>();

/** A w x h px canvas showing the 3D content `build` returns, redrawn every
 * render (every frame). `build` runs inside the layout effect, never during
 * render, so a Node import of this module touches no DOM or GL. A settled
 * picture may pass `stillKey` (a key of everything it depends on): it is
 * drawn once and copied from then on — a pure memo, so any frame order gives
 * the same pixels. */
export const Shot: React.FC<{ w: number; h: number; build: () => ShotSpec | null; stillKey?: string; style?: React.CSSProperties }> = ({ w, h, build, stillKey, style }) => {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const k = dpr();
  const pw = Math.max(1, Math.round(w * k));
  const ph = Math.max(1, Math.round(h * k));
  React.useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    const key = stillKey ? `${stillKey}|${c.width}x${c.height}` : "";
    const still = key ? stills.get(key) : undefined;
    if (still) {
      const g = c.getContext("2d");
      g?.clearRect(0, 0, c.width, c.height);
      g?.drawImage(still, 0, 0);
      return;
    }
    const spec = build();
    if (!spec) {
      c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
      return;
    }
    shoot(c, spec);
    if (key) {
      const copy = document.createElement("canvas");
      copy.width = c.width;
      copy.height = c.height;
      copy.getContext("2d")?.drawImage(c, 0, 0);
      if (stills.size > 64) stills.clear();
      stills.set(key, copy);
    }
  });
  return <canvas ref={ref} width={pw} height={ph} style={{ position: "absolute", width: w, height: h, display: "block", pointerEvents: "none", ...style }} />;
};

// ---------------------------------------------------------------------------
// Shared resources (cached: built once per tab)
// ---------------------------------------------------------------------------
const clayCache = new Map<string, THREE.MeshStandardMaterial>();
/** Matte clay, as kit Clay. */
export const clayMat = (color: string): THREE.MeshStandardMaterial => {
  let m = clayCache.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0 });
    clayCache.set(color, m);
  }
  return m;
};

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

const shadowMats = new Map<number, THREE.MeshBasicMaterial>();
let unitPlane: THREE.PlaneGeometry | null = null;
/** A soft contact shadow on the floor (y = 0), as kit Shadow. */
export function shadowMesh(x: number, z: number, w: number, d: number, opacity: number): THREE.Mesh | null {
  const q = Math.round(Math.max(0, Math.min(1, opacity)) * 50);
  if (q < 1) return null;
  let m = shadowMats.get(q);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, opacity: q / 50, depthWrite: false, color: "#1d1a22" });
    shadowMats.set(q, m);
  }
  unitPlane ??= new THREE.PlaneGeometry(1, 1);
  const mesh = new THREE.Mesh(unitPlane, m);
  mesh.position.set(x, 0.003, z);
  mesh.rotation.set(-Math.PI / 2, 0, 0);
  mesh.scale.set(w, d, 1);
  return mesh;
}
