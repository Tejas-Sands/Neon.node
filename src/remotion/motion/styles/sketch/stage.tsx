// styles/sketch/stage.tsx — the Sketch stage: one big page (ruled, grid,
// dotted, sketchbook or whiteboard) that the camera moves over, the cuts
// (a camera slide to the next area of the page, or an eraser wipe), the
// top chrome, and the closing pull-back that shows every scene as a tile
// on the page (engine/fx RecapGrid).
//
// The camera: a slide into scene i moves the camera by a whole page (1080
// across or 1920 down, or both), so the ruling lands back on itself and
// the outgoing scene leaves as the incoming one arrives, both on the same
// vector — one page, one move. All on twos.
//
// The eraser: over the outgoing scene's last ERASE frames a felt eraser
// zig-zags down the page and its trail masks the scene out (a mask image,
// never a fade); the next scene is then written on the clean page.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { mix, rgba } from "../../engine/color";
import { RecapGrid } from "../../engine/fx";
import { hash } from "../../engine/rng";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { activeIndex } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { DRAW, Mark, boxStrokes, clamp, fitOne, hiInk, lineStroke, tickStroke, two, typeCss, useKit, writeClip, writeTimes, type P } from "./kit";
import { ruleInk, type CutKind, type SketchLook } from "./look";

/** Frames of a camera slide (into a scene). */
export const SLIDE = 14;
/** Frames of an eraser wipe (the end of the outgoing scene). */
export const ERASE = 14;
/** Frames of the closing pull-back, and of the tiles landing in it. */
const RECAP = 44;
const RECAP_LAND = 30;

/** The cut into scene i (i >= 1). */
export const cutInto = (look: SketchLook, i: number): CutKind => look.cutPool[Math.min(look.cutPool.length - 1, Math.floor(hash(look.kindSalt + 101, i) * look.cutPool.length))];

/** The camera's move into scene i, px (a whole page across and/or down). */
export function panOf(look: SketchLook, i: number): [number, number] {
  const r = hash(look.kindSalt + 211, i);
  if (look.pans === 0 || r < 0.4) return [0, SAFE.H];
  if (look.pans === 1 || r < 0.72) return [SAFE.W, 0];
  return [(hash(look.kindSalt + 223, i) < 0.5 ? -1 : 1) * SAFE.W, SAFE.H];
}

const slideAt = (f: number) => DRAW(clamp(two(f) / SLIDE));

/** Whether the closing pull-back plays, and from which frame: only over
 * the outro (the logo beat), never over the story's own narration, and
 * only once the channel name has been on screen for a while. */
export function recapFrom(beats: Beat[], starts: number[]): number | null {
  const n = beats.length;
  if (n < 4 || beats[n - 1].kind !== "logo") return null;
  const from = Math.max(starts[n - 1] + 40, starts[n] - RECAP);
  return starts[n] - from >= RECAP_LAND + 8 ? from : null;
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------
function pageLayers(look: SketchLook): { image: string[]; size: string[] } {
  const g = look.ground;
  const rule = ruleInk(g);
  const S = 60;
  if (g.kind === "ruled") {
    return {
      image: [
        `linear-gradient(180deg, ${rgba(rule, 0)} 0px, ${rgba(rule, 0)} ${S - 2}px, ${rule} ${S - 2}px, ${rule} ${S}px)`,
        `linear-gradient(90deg, ${rgba(g.margin, 0)} 0px, ${rgba(g.margin, 0)} 150px, ${g.margin} 150px, ${g.margin} 152px, ${rgba(g.margin, 0)} 152px, ${rgba(g.margin, 0)} 158px, ${g.margin} 158px, ${g.margin} 160px, ${rgba(g.margin, 0)} 160px)`,
      ],
      size: [`${SAFE.W}px ${S}px`, `${SAFE.W}px ${SAFE.H}px`],
    };
  }
  if (g.kind === "grid") {
    return {
      image: [
        `linear-gradient(180deg, ${rgba(rule, 0)} 0px, ${rgba(rule, 0)} ${S - 2}px, ${rule} ${S - 2}px, ${rule} ${S}px)`,
        `linear-gradient(90deg, ${rgba(rule, 0)} 0px, ${rgba(rule, 0)} ${S - 2}px, ${rule} ${S - 2}px, ${rule} ${S}px)`,
      ],
      size: [`${S}px ${S}px`, `${S}px ${S}px`],
    };
  }
  if (g.kind === "dots") {
    return { image: [`radial-gradient(circle at ${S / 2}px ${S / 2}px, ${rule} 0px, ${rule} 2.6px, ${rgba(rule, 0)} 3.4px)`], size: [`${S}px ${S}px`] };
  }
  // Sketchbook tooth or whiteboard ghosts: soft blotches on a page-sized tile.
  const blot = (j: number, sx: number, sy: number, a: number) =>
    `radial-gradient(ellipse ${Math.round(sx)}px ${Math.round(sy)}px at ${Math.round(hash(look.kindSalt + 31, j) * SAFE.W)}px ${Math.round(hash(look.kindSalt + 37, j) * SAFE.H)}px, ${rgba(g.rule, a)} 0%, ${rgba(g.rule, 0)} 100%)`;
  const board = g.kind === "board";
  const image = [0, 1, 2, 3, 4].map((j) => (board ? blot(j, 260 + hash(look.kindSalt + 41, j) * 240, 46 + hash(look.kindSalt + 43, j) * 40, 0.75) : blot(j, 300 + hash(look.kindSalt + 41, j) * 300, 260 + hash(look.kindSalt + 43, j) * 300, 0.55)));
  return { image, size: image.map(() => `${SAFE.W}px ${SAFE.H}px`) };
}

const Page: React.FC<{ look: SketchLook; cam: [number, number] }> = ({ look, cam }) => {
  const { image, size } = React.useMemo(() => pageLayers(look), [look]);
  const pos = `${(-cam[0]).toFixed(1)}px ${(-cam[1]).toFixed(1)}px`;
  return (
    <AbsoluteFill
      style={{
        backgroundColor: look.ground.paper,
        backgroundImage: image.join(", "),
        backgroundSize: size.join(", "),
        backgroundPosition: image.map(() => pos).join(", "),
        backgroundRepeat: "repeat",
      }}
    />
  );
};

// ---------------------------------------------------------------------------
// The eraser
// ---------------------------------------------------------------------------
/** The eraser's zig-zag down the content area, as a polyline. */
const ERASE_PATH: P[] = (() => {
  const pts: P[] = [];
  const top = 170;
  const bottom = Math.round(SAFE.H * (1 - SAFE.bottom)) + 120;
  const passes = 7;
  for (let j = 0; j <= passes; j++) {
    const y = top + ((bottom - top) * j) / passes;
    pts.push([j % 2 === 0 ? -140 : SAFE.W + 140, y + (j % 2 === 0 ? 0 : 60)]);
  }
  return pts;
})();
const ERASE_LEN = ERASE_PATH.slice(1).reduce((s, p, j) => s + Math.hypot(p[0] - ERASE_PATH[j][0], p[1] - ERASE_PATH[j][1]), 0);

/** Point at share p of the eraser's path. */
function eraserAt(p: number): P {
  let left = p * ERASE_LEN;
  for (let j = 1; j < ERASE_PATH.length; j++) {
    const a = ERASE_PATH[j - 1];
    const b = ERASE_PATH[j];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= seg) return [a[0] + ((b[0] - a[0]) * left) / seg, a[1] + ((b[1] - a[1]) * left) / seg];
    left -= seg;
  }
  return ERASE_PATH[ERASE_PATH.length - 1];
}

/** A mask image: opaque everywhere but the eraser's trail so far. */
function eraseMask(p: number): string {
  const d = `M ${ERASE_PATH.map(([x, y]) => `${x} ${y}`).join(" L ")}`;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${SAFE.W}' height='${SAFE.H}'>` +
    `<defs><mask id='m'><rect width='${SAFE.W}' height='${SAFE.H}' fill='white'/>` +
    `<path d='${d}' fill='none' stroke='black' stroke-width='300' stroke-linecap='round' stroke-linejoin='round' pathLength='1' stroke-dasharray='${p.toFixed(4)} 1'/></mask></defs>` +
    `<rect width='${SAFE.W}' height='${SAFE.H}' fill='black' mask='url(#m)'/></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

const Eraser: React.FC<{ look: SketchLook; p: number }> = ({ look, p }) => {
  const [x, y] = eraserAt(p);
  const tilt = -18 + 10 * Math.sin(p * Math.PI * 7);
  return (
    <div
      style={{
        position: "absolute",
        left: x - 120,
        top: y - 52,
        width: 240,
        height: 104,
        transform: `rotate(${tilt.toFixed(1)}deg)`,
        filter: `drop-shadow(0 10px 12px ${rgba("#000000", 0.22)})`,
      }}
    >
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 70, borderRadius: 18, background: mix(look.ink.ink, look.accent, 0.35) }} />
      <div style={{ position: "absolute", left: 6, right: 6, top: 64, height: 40, borderRadius: "6px 6px 12px 12px", background: mix(look.ground.paper, "#8b8f96", 0.55) }} />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Cuts
// ---------------------------------------------------------------------------
const makeWrap = (look: SketchLook): React.FC<SceneWrapProps> => {
  const Wrap: React.FC<SceneWrapProps> = ({ index, beat, last, children }) => {
    const f = useCurrentFrame();
    const outCut = last ? null : cutInto(look, index + 1);
    // Past its end (the tail): only a slide keeps the scene on screen.
    if (f >= beat.dur && outCut !== "slide") return null;
    let dx = 0;
    let dy = 0;
    if (index > 0 && cutInto(look, index) === "slide") {
      const [px, py] = panOf(look, index);
      const k = 1 - slideAt(f);
      dx += px * k;
      dy += py * k;
    }
    if (outCut === "slide" && f >= beat.dur) {
      const [px, py] = panOf(look, index + 1);
      const k = slideAt(f - beat.dur);
      dx -= px * k;
      dy -= py * k;
    }
    const eraseP = outCut === "erase" ? DRAW(clamp(two(f - (beat.dur - ERASE)) / (ERASE - 2))) : 0;
    const style: React.CSSProperties = {};
    if (dx || dy) style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    if (eraseP > 0) {
      const m = eraseMask(eraseP);
      Object.assign(style, { maskImage: m, WebkitMaskImage: m, maskSize: `${SAFE.W}px ${SAFE.H}px`, WebkitMaskSize: `${SAFE.W}px ${SAFE.H}px`, maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat" });
    }
    return (
      <>
        <AbsoluteFill style={style}>{children}</AbsoluteFill>
        {eraseP > 0 && eraseP < 1 && <Eraser look={look} p={eraseP} />}
      </>
    );
  };
  return Wrap;
};

/** The camera's position at global frame F. */
function cameraAt(look: SketchLook, starts: number[], n: number, F: number): [number, number] {
  let x = 0;
  let y = 0;
  for (let i = 1; i < n; i++) {
    if (F < starts[i]) break;
    if (cutInto(look, i) !== "slide") continue;
    const [px, py] = panOf(look, i);
    const k = slideAt(F - starts[i]);
    x += px * k;
    y += py * k;
  }
  return [x, y];
}

// ---------------------------------------------------------------------------
// Chrome: the channel's name written in the corner, and the progress as a
// row of checkboxes (or a written count)
// ---------------------------------------------------------------------------
const Chrome: React.FC<{ look: SketchLook; beats: Beat[]; starts: number[] }> = ({ look, beats, starts }) => {
  const k = useKit(look);
  const n = beats.length;
  const active = activeIndex(starts, k.f);
  const mark = fitOne(k, "display", CHANNEL_NAME, 340, 36);
  const [t] = writeTimes([mark.width], -100);
  const pad2 = (v: number) => String(v).padStart(2, "0");
  const count = fitOne(k, "copy", `${pad2(active + 1)} / ${pad2(n)}`, 200, 32);
  const B = 26;
  return (
    <div style={{ position: "absolute", left: SAFE.side, right: SAFE.side, top: 148, height: 52, display: "flex", alignItems: "center", justifyContent: "space-between", pointerEvents: "none" }}>
      <div style={{ position: "relative" }}>
        <div style={{ ...typeCss(mark.spec, mark.size), color: k.ink, ...writeClip(k.f, t.start, t.dur, mark.width) }}>{mark.text}</div>
        <Mark k={k} w={mark.width} h={12} strokes={[lineStroke(0, 6, mark.width * 0.7, 3, 2, 5, 5)]} color={k.accent} width={look.stroke * 0.5} at={-80} dur={6} salt={7} style={{ position: "absolute", left: 0, bottom: -10 }} />
      </div>
      {look.chrome === "boxes" && n > 1 && n <= 12 ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {beats.map((_, i) => (
            <div key={i} style={{ position: "relative", width: B, height: B }}>
              {i === active && <div style={{ position: "absolute", left: 3, top: 3, width: B - 6, height: B - 6, background: hiInk(k), opacity: 0.85 }} />}
              <Mark k={k} w={B} h={B} strokes={boxStrokes(2, 2, B - 4, B - 4, 60 + i, 3)} color={k.soft} width={2.6} at={-90} dur={4} salt={70 + i} boil={0.5} style={{ position: "absolute", inset: 0 }} />
              {i < active && <Mark k={k} w={B} h={B} strokes={[tickStroke(-2, -4, B + 6, 80 + i)]} color={k.accent} width={3.6} at={starts[i + 1]} dur={4} salt={90 + i} boil={0.5} style={{ position: "absolute", inset: 0 }} />}
            </div>
          ))}
        </div>
      ) : (
        <div style={{ ...typeCss(count.spec, count.size), color: k.soft }}>{count.text}</div>
      )}
    </div>
  );
};

export const Stage: React.FC<StageProps<SketchLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const F = useCurrentFrame();
  const Wrap = React.useMemo(() => makeWrap(look), [look]);
  const cam = cameraAt(look, starts, beats.length, F);
  const recapAt = recapFrom(beats, starts);
  return (
    <AbsoluteFill style={{ backgroundColor: look.ground.paper, overflow: "hidden" }}>
      <Page look={look} cam={cam} />
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={SLIDE} Wrap={Wrap} />
      {recapAt !== null && F >= recapAt && (
        <RecapGrid beats={beats} starts={starts} renderScene={renderScene} at={recapAt} dur={RECAP_LAND} layout={beats.length <= 6 ? "strip" : "bento"} gap={26} radius={8} ground={look.ground.paper} />
      )}
      {(recapAt === null || F < recapAt) && <Chrome look={look} beats={beats} starts={starts} />}
      {captions}
    </AbsoluteFill>
  );
};
