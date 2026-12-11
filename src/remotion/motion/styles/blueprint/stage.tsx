// ============================================================================
// styles/blueprint/stage.tsx — the drafting sheet.
// ----------------------------------------------------------------------------
// ONE large sheet. Every scene sits in its own framed region of it
// (look.ts regionPositions) and a single camera transform moves between
// regions at each cut: pan + a shallow pull-back, 16-20 frames, ease-in-out.
// The major grid is locked to the sheet; the minor grid and a far layer of
// construction lines slide at 0.9x and 0.8x, and re-register whenever the
// camera rests. At rest the camera is an integer translate at zoom 1, so type
// is crisp. Frame 0 is always at rest (cover rule, AI_CONTEXT §4.19).
//
// Cheap by construction: the grids are CSS gradients, the paper grain is one
// static tile, region chrome is memoised and only the regions next to the
// camera are mounted.
// ============================================================================
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import { faceCss } from "../../engine/fonts";
import { makeRng } from "../../engine/rng";
import { CHANNEL_NAME } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { fitOneLine } from "../../engine/text";
import { activeIndex } from "../../engine/timeline";
import type { StageProps } from "../../engine/types";
import { DASH, HatchDefs, W, facesOf, hatchFill, type Faces } from "./kit";
import { BORDER as B, FRAME_H, FRAME_W, TRAVEL_LEAD, cameraAt, regionPositions, titleBlockRect, type BlueprintLook, type Pt } from "./look";

// The sheet's grid is anchored on the content column's top-left corner.
const ANCHOR_X = 90;
const ANCHOR_Y = 300;
// Layers are drawn larger than the frame so they still cover it at zoom 0.9.
const OX = 80;
const OY = 130;

const layerBox: React.CSSProperties = {
  position: "absolute",
  left: -OX,
  top: -OY,
  width: FRAME_W + OX * 2,
  height: FRAME_H + OY * 2,
  pointerEvents: "none",
};

const zoomOf = (z: number): string | undefined => (z === 1 ? undefined : `scale(${z})`);

/** A square line grid as two CSS gradients. (cx, cy) is the camera position
 * already multiplied by this layer's rate. */
const GridLayer: React.FC<{ step: number; w: number; color: string; cx: number; cy: number; z: number; opacity?: number; under?: string; underSize?: string }> = ({
  step,
  w,
  color,
  cx,
  cy,
  z,
  opacity,
  under,
  underSize,
}) => {
  const half = Math.floor(w / 2);
  const px = ANCHOR_X - cx + OX - half;
  const py = ANCHOR_Y - cy + OY - half;
  const images = [
    `linear-gradient(90deg, ${color} 0, ${color} ${w}px, transparent ${w}px)`,
    `linear-gradient(180deg, ${color} 0, ${color} ${w}px, transparent ${w}px)`,
  ];
  const sizes = [`${step}px ${step}px`, `${step}px ${step}px`];
  const poss = [`${px}px ${py}px`, `${px}px ${py}px`];
  if (under) {
    images.push(under);
    sizes.push(underSize ?? "auto");
    poss.push(`${-cx + OX}px ${-cy + OY}px`);
  }
  return (
    <div
      style={{
        ...layerBox,
        backgroundImage: images.join(","),
        backgroundSize: sizes.join(","),
        backgroundPosition: poss.join(","),
        opacity,
        transform: zoomOf(z),
      }}
    />
  );
};

/** Sparse 60-degree construction lines far behind the drawing. The pattern is
 * invariant along the lines, so only the camera's component across them
 * matters — the layer shifts by that, modulo one period. */
const FAR_PERIOD = 560;
const FAR_ANGLE = 60;
const FarLayer: React.FC<{ color: string; cx: number; cy: number; z: number }> = ({ color, cx, cy, z }) => {
  const a = (FAR_ANGLE * Math.PI) / 180;
  // CSS gradient angle 60deg: the gradient line points to the upper right.
  const nx = Math.sin(a);
  const ny = -Math.cos(a);
  const across = -(cx * nx + cy * ny);
  const s = ((across % FAR_PERIOD) + FAR_PERIOD) % FAR_PERIOD;
  const pad = FAR_PERIOD + 40;
  return (
    <div
      style={{
        position: "absolute",
        left: -OX - pad,
        top: -OY - pad,
        width: FRAME_W + (OX + pad) * 2,
        height: FRAME_H + (OY + pad) * 2,
        pointerEvents: "none",
        backgroundImage: `repeating-linear-gradient(${FAR_ANGLE}deg, transparent 0, transparent ${FAR_PERIOD - 2}px, ${color} ${FAR_PERIOD - 2}px, ${color} ${FAR_PERIOD}px)`,
        transform: `${z === 1 ? "" : `scale(${z}) `}translate(${Math.round(nx * s * 10) / 10}px, ${Math.round(ny * s * 10) / 10}px)`,
      }}
    />
  );
};

/** One static grain tile (alpha noise), built once per video. */
const useGrain = (seed: number): string =>
  React.useMemo(() => {
    if (typeof document === "undefined") return "";
    const S = 128;
    const cv = document.createElement("canvas");
    cv.width = S;
    cv.height = S;
    const ctx = cv.getContext("2d");
    if (!ctx) return "";
    const img = ctx.createImageData(S, S);
    const rng = makeRng(((seed >>> 0) % 0x7fffffff) + 17);
    for (let i = 0; i < S * S; i++) {
      const v = rng();
      const light = v > 0.5;
      const a = Math.pow(Math.abs(v - 0.5) * 2, 2) * 30;
      img.data[i * 4] = light ? 255 : 0;
      img.data[i * 4 + 1] = light ? 255 : 0;
      img.data[i * 4 + 2] = light ? 255 : 0;
      img.data[i * 4 + 3] = a;
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL("image/png");
  }, [seed]);

// ---------------------------------------------------------------------------
// Region chrome: border, zone ticks, centring marks, registration targets and
// the title block. Static per region — the frame of a view is already on the
// sheet when the camera gets there; only the drawing inside draws itself.
// ---------------------------------------------------------------------------
const TitleCell: React.FC<{ x: number; y: number; w: number; h: number; children?: React.ReactNode }> = ({ x, y, w, h, children }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, display: "flex", alignItems: "center", justifyContent: "flex-start", paddingLeft: 18, boxSizing: "border-box", whiteSpace: "nowrap" }}>
    {children}
  </div>
);

const TitleBlock: React.FC<{ look: BlueprintLook; fc: Faces; index: number; total: number }> = ({ look, fc, index, total }) => {
  const p = look.palette;
  const pos = look.titleBlock;
  const sheet = `SHEET ${index + 1} OF ${total}`;
  const bottom = pos === "bottom";
  const { x, y, w, h } = titleBlockRect(look);
  const nameSize = fitOneLine(CHANNEL_NAME, fc.display.m, { maxW: bottom ? 250 : w - 44, base: (bottom ? 30 : 34) / fc.display.m.cap, trackingEm: 0.06 });
  const sheetSize = fitOneLine(sheet, fc.label.m, { maxW: bottom ? 276 : 208, base: 17 / fc.label.m.cap, trackingEm: 0.1 });
  const n = Math.min(total, 12);
  const sq = 10;
  const gap = 6;
  const boxes = (bx: number, by: number) => (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <rect key={i} x={bx + i * (sq + gap)} y={by - sq / 2} width={sq} height={sq} fill={i <= index ? p.accent : "none"} stroke={i <= index ? p.accent : p.line} strokeWidth={1.5} />
      ))}
    </g>
  );
  const name = (
    <div style={{ ...faceCss(fc.display), fontSize: nameSize, letterSpacing: "0.06em", color: p.ink, lineHeight: 1 }}>{CHANNEL_NAME}</div>
  );
  const sheetEl = <div style={{ ...faceCss(fc.label), fontSize: sheetSize, letterSpacing: "0.1em", color: p.dim, lineHeight: 1 }}>{sheet}</div>;
  if (bottom) {
    const c1 = 300;
    const c2 = 620;
    const c3 = w - 150;
    return (
      <div style={{ position: "absolute", left: x, top: y, width: w, height: h }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <rect x={0} y={0} width={w} height={h} fill={rgba(p.plate, 0.55)} />
          <line x1={0} y1={0} x2={w} y2={0} stroke={p.ink} strokeWidth={W.med} />
          {[c1, c2, c3].map((cx) => (
            <line key={cx} x1={cx} y1={0} x2={cx} y2={h} stroke={p.ink} strokeWidth={2} />
          ))}
          <rect x={c3 + 2} y={2} width={w - c3 - 4} height={h - 4} fill={hatchFill("dim")} />
          {boxes(c2 + 18, h / 2)}
        </svg>
        <TitleCell x={0} y={0} w={c1} h={h}>
          {name}
        </TitleCell>
        <TitleCell x={c1} y={0} w={c2 - c1} h={h}>
          {sheetEl}
        </TitleCell>
      </div>
    );
  }
  const rowA = 68;
  const split = 240;
  const right = pos === "top-right";
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <rect x={0} y={0} width={w} height={h} fill={rgba(p.plate, 0.55)} />
        <line x1={0} y1={h} x2={w} y2={h} stroke={p.ink} strokeWidth={W.med} />
        <line x1={right ? 0 : w} y1={0} x2={right ? 0 : w} y2={h} stroke={p.ink} strokeWidth={W.med} />
        <line x1={0} y1={rowA} x2={w} y2={rowA} stroke={p.ink} strokeWidth={2} />
        <line x1={split} y1={rowA} x2={split} y2={h} stroke={p.ink} strokeWidth={2} />
        {boxes(split + 14, rowA + (h - rowA) / 2)}
      </svg>
      <TitleCell x={0} y={0} w={w} h={rowA}>
        {name}
      </TitleCell>
      <TitleCell x={0} y={rowA} w={split} h={h - rowA}>
        {sheetEl}
      </TitleCell>
    </div>
  );
};

const RegionChrome = React.memo<{ look: BlueprintLook; fc: Faces; index: number; total: number; x: number; y: number }>(function RegionChrome({ look, fc, index, total, x, y }) {
  const p = look.palette;
  const M = look.grid.major;
  // Zone ticks on the major grid, pointing in from the border.
  let ticks = "";
  for (let gx = ANCHOR_X % M; gx < FRAME_W; gx += M) {
    if (gx <= B.l + 8 || gx >= B.r - 8) continue;
    ticks += `M${gx} ${B.t}v16M${gx} ${B.b}v-16`;
  }
  for (let gy = ANCHOR_Y % M; gy < FRAME_H; gy += M) {
    if (gy <= B.t + 8 || gy >= B.b - 8) continue;
    ticks += `M${B.l} ${gy}h16M${B.r} ${gy}h-16`;
  }
  // Registration targets sit in the corners the title block does not use.
  const tb = look.titleBlock;
  const targets: [number, number][] = [];
  if (tb !== "top-left") targets.push([B.l + 54, B.t + 54]);
  if (tb !== "top-right") targets.push([B.r - 54, B.t + 54]);
  if (tb !== "bottom") targets.push([B.l + 54, B.b - 54], [B.r - 54, B.b - 54]);
  const mid = FRAME_W / 2;
  const midY = FRAME_H / 2;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: FRAME_W, height: FRAME_H, pointerEvents: "none" }}>
      <svg width={FRAME_W} height={FRAME_H} viewBox={`0 0 ${FRAME_W} ${FRAME_H}`} fill="none" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <rect x={B.l - 14} y={B.t - 14} width={B.r - B.l + 28} height={B.b - B.t + 28} stroke={p.line} strokeWidth={1.5} />
        <rect x={B.l} y={B.t} width={B.r - B.l} height={B.b - B.t} stroke={p.ink} strokeWidth={W.med} opacity={0.92} />
        <path d={ticks} stroke={p.ink} strokeWidth={2} opacity={0.75} />
        {/* centring marks */}
        <path
          d={`M${mid} ${B.t - 14}v40M${mid - 9} ${B.t + 12}l9 14l9 -14M${mid} ${B.b + 14}v-40M${mid - 9} ${B.b - 12}l9 -14l9 14M${B.l - 14} ${midY}h40M${B.l + 12} ${midY - 9}l14 9l-14 9M${B.r + 14} ${midY}h-40M${B.r - 12} ${midY - 9}l-14 9l14 9`}
          stroke={p.ink}
          strokeWidth={2}
          opacity={0.75}
        />
        {/* graphic scale: alternating blocks, deliberately unnumbered */}
        {tb !== "bottom" && (
          <g>
            {[0, 1, 2, 3, 4].map((i) => (
              <rect key={i} x={150 + i * 56} y={B.b - 62} width={56} height={12} fill={i % 2 === 0 ? p.line : "none"} stroke={p.line} strokeWidth={1.5} />
            ))}
            <path d={`M150 ${B.b - 72}v32M430 ${B.b - 72}v32`} stroke={p.line} strokeWidth={1.5} />
          </g>
        )}
        {targets.map(([tx, ty], i) => (
          <g key={i} stroke={p.line} strokeWidth={2}>
            <circle cx={tx} cy={ty} r={15} />
            <path d={`M${tx - 27} ${ty}h54M${tx} ${ty - 27}v54`} />
          </g>
        ))}
      </svg>
      <TitleBlock look={look} fc={fc} index={index} total={total} />
    </div>
  );
});

/** Continuation line across the gap between two consecutive regions. */
const Connector: React.FC<{ a: Pt; b: Pt; color: string }> = ({ a, b, color }) => {
  const dx = Math.sign(b.x - a.x);
  const dy = Math.sign(b.y - a.y);
  if ((dx !== 0) === (dy !== 0)) return null;
  const e = 22;
  let x1: number;
  let y1: number;
  let x2: number;
  let y2: number;
  if (dx !== 0) {
    y1 = y2 = a.y + FRAME_H / 2;
    x1 = dx > 0 ? a.x + FRAME_W - e : a.x + e;
    x2 = dx > 0 ? b.x + e : b.x + FRAME_W - e;
  } else {
    x1 = x2 = a.x + FRAME_W / 2;
    y1 = dy > 0 ? a.y + FRAME_H - e : a.y + e;
    y2 = dy > 0 ? b.y + e : b.y + FRAME_H - e;
  }
  const minX = Math.min(x1, x2) - 20;
  const minY = Math.min(y1, y2) - 20;
  const w = Math.abs(x2 - x1) + 40;
  const h = Math.abs(y2 - y1) + 40;
  const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  return (
    <svg width={w} height={h} viewBox={`${minX} ${minY} ${w} ${h}`} fill="none" style={{ position: "absolute", left: minX, top: minY, overflow: "visible", pointerEvents: "none" }}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={2} strokeDasharray={DASH.centre} />
      <path d="M0 0L-22 -8L-22 8Z" fill={color} transform={`translate(${x2} ${y2}) rotate(${ang})`} />
    </svg>
  );
};

const SheetCtx = React.createContext<Pt[]>([]);

/** Places a scene at its region of the sheet. The scene itself only holds
 * once settled; the camera does all the travelling. */
const RegionWrap: React.FC<SceneWrapProps> = ({ index, children }) => {
  const pos = React.useContext(SheetCtx)[index] ?? { x: 0, y: 0 };
  return <div style={{ position: "absolute", left: pos.x, top: pos.y, width: FRAME_W, height: FRAME_H }}>{children}</div>;
};

export const Stage: React.FC<StageProps<BlueprintLook>> = ({ look, seed, beats, starts, renderScene, captions }) => {
  const f = useCurrentFrame();
  const p = look.palette;
  const fc = facesOf(look);
  const n = beats.length;
  const pos = React.useMemo(() => regionPositions(n, look), [n, look]);
  const cam = cameraAt(f, starts, pos, look.travel);
  const active = activeIndex(starts, f);
  const grain = useGrain(seed);
  const z = cam.z;

  // Only the regions the camera can see are mounted.
  const near: number[] = [];
  for (let i = Math.max(0, active - 1); i <= Math.min(n - 1, active + 1); i++) near.push(i);

  const tx = FRAME_W / 2 - (cam.x + FRAME_W / 2) * z;
  const ty = FRAME_H / 2 - (cam.y + FRAME_H / 2) * z;
  const world = z === 1 ? `translate(${-cam.x}px, ${-cam.y}px)` : `translate(${Math.round(tx * 100) / 100}px, ${Math.round(ty * 100) / 100}px) scale(${z})`;

  return (
    <AbsoluteFill style={{ backgroundColor: p.bg, overflow: "hidden" }}>
      <HatchDefs look={look} />

      {/* Uneven light across the stock (fixed to the lens, not the sheet). */}
      <AbsoluteFill style={{ background: `radial-gradient(95% 62% at 28% 22%, ${rgba(p.ink, 0.075)} 0%, ${rgba(p.ink, 0)} 72%)` }} />

      <FarLayer color={rgba(p.ink, 0.07)} cx={cam.x * 0.8} cy={cam.y * 0.8} z={z} />
      <GridLayer step={look.grid.minor} w={1} color={p.gridMinor} cx={cam.x * 0.9} cy={cam.y * 0.9} z={z} opacity={1 - 0.45 * cam.moving} />
      <GridLayer step={look.grid.major} w={2} color={p.gridMajor} cx={cam.x} cy={cam.y} z={z} under={grain ? `url(${grain})` : undefined} underSize="256px 256px" />

      <div style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, transformOrigin: "0 0", transform: world }}>
        {near.map((i) => (
          <RegionChrome key={`chrome${i}`} look={look} fc={fc} index={i} total={n} x={pos[i].x} y={pos[i].y} />
        ))}
        {near.map((i) => (i + 1 < n ? <Connector key={`link${i}`} a={pos[i]} b={pos[i + 1]} color={p.line} /> : null))}
        <SheetCtx.Provider value={pos}>
          <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={Math.max(0, look.travel - TRAVEL_LEAD + 1)} Wrap={RegionWrap} />
        </SheetCtx.Provider>
      </div>

      {captions}

      {/* Soft fall-off toward the edges; never crushes the corners. */}
      <AbsoluteFill style={{ pointerEvents: "none", background: `radial-gradient(120% 88% at 50% 46%, ${rgba(p.plate, 0)} 58%, ${rgba(p.plate, 0.5)} 100%)` }} />
    </AbsoluteFill>
  );
};
