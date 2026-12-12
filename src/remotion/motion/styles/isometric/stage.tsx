// styles/isometric/stage.tsx — the Isometric stage: one big tabletop with an
// iso grid that the camera pans over, the cuts (a pan along one of the iso
// axes to the next patch of floor), the top chrome, and the closing
// pull-back that shows every scene as a tile (engine/fx RecapGrid).
//
// The camera: the pan into scene i moves the camera by a whole frame along
// an iso axis (down-right or down-left at 30 degrees, or straight down), so
// the outgoing scene leaves as the incoming one arrives, both on the same
// vector — one floor, one move. The grid is fixed to the floor.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { RecapGrid } from "../../engine/fx";
import { hash } from "../../engine/rng";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { activeIndex } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { C30, PAN, Prism, clamp, fitOne, typeCss, useKit } from "./kit";
import { NEUTRAL_TOY, gridInk, type IsoLook } from "./look";

/** Frames of a pan (into a scene). */
export const PAN_F = 16;
/** Frames of the closing pull-back, and of the tiles landing in it. */
const RECAP = 44;
const RECAP_LAND = 30;

/** The three iso axes as whole-frame moves: down-right, down-left, down. */
const AXES: [number, number][] = [
  [SAFE.W, Math.round(SAFE.W * Math.tan(Math.PI / 6))],
  [-SAFE.W, Math.round(SAFE.W * Math.tan(Math.PI / 6))],
  [0, SAFE.H],
];

/** The camera's move into scene i, px. */
export function panOf(look: IsoLook, i: number): [number, number] {
  if (look.pans === 0) return AXES[Math.floor(hash(look.kindSalt + 401, 0) * 3) % 3];
  if (look.pans === 1) return AXES[(i + Math.floor(hash(look.kindSalt + 403, 0) * 2)) % 2];
  return AXES[Math.floor(hash(look.kindSalt + 409, i) * 3) % 3];
}

const panAt = (f: number) => PAN(clamp(f / PAN_F));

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
// The floor: an iso grid (two families of lines at +/-30 degrees) fixed to
// the world.
// ---------------------------------------------------------------------------
const Floor: React.FC<{ look: IsoLook; cam: [number, number] }> = ({ look, cam }) => {
  const g = look.grid;
  const W = g * Math.sqrt(3);
  const H = g;
  const mod = (a: number, m: number) => ((a % m) + m) % m;
  const ox = mod(-cam[0], W);
  const oy = mod(-cam[1], H);
  const ink = gridInk(look.floor);
  const lines: [number, number, number, number][] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      lines.push([dx * W, dy * H, dx * W + W, dy * H + H]);
      lines.push([dx * W, dy * H + H, dx * W + W, dy * H]);
    }
  }
  return (
    <svg width={SAFE.W} height={SAFE.H} style={{ position: "absolute", left: 0, top: 0 }}>
      <defs>
        <pattern id="iso-floor-grid" width={W} height={H} patternUnits="userSpaceOnUse" patternTransform={`translate(${ox.toFixed(2)} ${oy.toFixed(2)})`}>
          {lines.map(([x1, y1, x2, y2], j) => (
            <line key={j} x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={2.5} />
          ))}
        </pattern>
      </defs>
      <rect width={SAFE.W} height={SAFE.H} fill="url(#iso-floor-grid)" />
    </svg>
  );
};

// ---------------------------------------------------------------------------
// Cuts
// ---------------------------------------------------------------------------
const makeWrap = (look: IsoLook): React.FC<SceneWrapProps> => {
  const Wrap: React.FC<SceneWrapProps> = ({ index, beat, last, children }) => {
    const f = useCurrentFrame();
    if (f >= beat.dur && last) return null;
    let dx = 0;
    let dy = 0;
    if (index > 0) {
      const [px, py] = panOf(look, index);
      const k = 1 - panAt(f);
      dx += px * k;
      dy += py * k;
    }
    if (!last && f >= beat.dur) {
      const [px, py] = panOf(look, index + 1);
      const k = panAt(f - beat.dur);
      dx -= px * k;
      dy -= py * k;
    }
    return <AbsoluteFill style={dx || dy ? { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)` } : undefined}>{children}</AbsoluteFill>;
  };
  return Wrap;
};

/** The camera's position at global frame F. */
function cameraAt(look: IsoLook, starts: number[], n: number, F: number): [number, number] {
  let x = 0;
  let y = 0;
  for (let i = 1; i < n; i++) {
    if (F < starts[i]) break;
    const [px, py] = panOf(look, i);
    const k = panAt(F - starts[i]);
    x += px * k;
    y += py * k;
  }
  return [x, y];
}

// ---------------------------------------------------------------------------
// Chrome: the channel's name, and the progress as a row of little blocks
// (or a count): passed and current blocks in the toy colours, the current
// one hopping as it arrives.
// ---------------------------------------------------------------------------
const Chrome: React.FC<{ look: IsoLook; beats: Beat[]; starts: number[] }> = ({ look, beats, starts }) => {
  const k = useKit(look);
  const n = beats.length;
  const active = activeIndex(starts, k.f);
  const mark = fitOne(k, "display", CHANNEL_NAME, 360, 34);
  const pad2 = (v: number) => String(v).padStart(2, "0");
  const count = fitOne(k, "copy", `${pad2(active + 1)} / ${pad2(n)}`, 200, 32);
  const s = 15;
  const W = 2 * s * C30;
  return (
    <div style={{ position: "absolute", left: SAFE.side, right: SAFE.side, top: 150, height: 52, display: "flex", alignItems: "center", justifyContent: "space-between", pointerEvents: "none" }}>
      <div style={{ ...typeCss(mark.spec, mark.size), color: k.ink }}>{mark.text}</div>
      {n > 1 && n <= 12 ? (
        <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 2 * s + 12 }}>
          {beats.map((_, i) => {
            const hop = clamp((k.f - starts[i]) / 14);
            const lift = i === active && hop > 0 && hop < 1 ? 12 * Math.sin(Math.PI * hop) : 0;
            return (
              <div key={i} style={{ width: W, transform: lift ? `translateY(${(-lift).toFixed(1)}px)` : undefined }}>
                <Prism w={s} d={s} h={s} color={i <= active ? look.toys[i % 3] : NEUTRAL_TOY} />
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ ...typeCss(count.spec, count.size), color: k.soft }}>{count.text}</div>
      )}
    </div>
  );
};

export const Stage: React.FC<StageProps<IsoLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const F = useCurrentFrame();
  const Wrap = React.useMemo(() => makeWrap(look), [look]);
  const cam = cameraAt(look, starts, beats.length, F);
  const recapAt = recapFrom(beats, starts);
  return (
    <AbsoluteFill style={{ backgroundColor: look.floor.bg, overflow: "hidden" }}>
      <Floor look={look} cam={cam} />
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={PAN_F} Wrap={Wrap} />
      {recapAt !== null && F >= recapAt && (
        <RecapGrid beats={beats} starts={starts} renderScene={renderScene} at={recapAt} dur={RECAP_LAND} layout={beats.length <= 6 ? "strip" : "bento"} gap={26} radius={10} ground={look.floor.bg} />
      )}
      {(recapAt === null || F < recapAt) && <Chrome look={look} beats={beats} starts={starts} />}
      {captions}
    </AbsoluteFill>
  );
};
