// styles/tiles/stage.tsx — the wall: a frieze above and below the words, a
// wave of quarter turns crossing it, and the flood that is this style's cut.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { hash } from "../../engine/rng";
import { SceneTrack } from "../../engine/SceneTrack";
import { EASE, activeIndex, prog } from "../../engine/timeline";
import type { StageProps } from "../../engine/types";
import { ChannelLine, useCut } from "../../engine/world";
import { fillsOf, groundOf, inkOf, type TilesLook } from "./look";
import { Piece, SHAPE_COUNT, T } from "./shapes";
import { turn } from "./world";

const COLS = 9;
const ROWS = 16;
/** Rows of the frieze; the rest is the words' flat ground. */
const FRIEZE = [0, 11, 12, 13, 14, 15];
/** The flood: covered by frame 0 of the next scene, clear by CLEAR. */
const COVER = 13;
const CLEAR = 16;

export const Wall: React.FC<{ look: TilesLook; i: number; f: number; rows: readonly number[]; grow?: (c: number, r: number) => number; own?: boolean }> = ({ look, i, f, rows, grow, own }) => {
  const ground = groundOf(look, i);
  const fills = fillsOf(look, i);
  return (
    <svg width={COLS * T} height={ROWS * T} style={{ position: "absolute", left: 0, top: 0 }}>
      {rows.flatMap((r) =>
        Array.from({ length: COLS }, (_, c) => {
          const g = grow ? grow(c, r) : 1;
          if (g <= 0) return null;
          const s = hash(look.kindSalt + i * 131, r * 16 + c);
          const k = Math.floor(s * SHAPE_COUNT * 7) % SHAPE_COUNT;
          const late = (look.wave > 0 ? c : COLS - c) * 3 + r * 2;
          const clock = f + 400 - late;
          const fill = fills[Math.floor(s * 991) % fills.length];
          const back = s > 0.55 ? fills[Math.floor(s * 577) % fills.length] : ground;
          return <Piece key={`${r}-${c}`} k={k} x={c * T} y={r * T} deg={90 * (Math.floor(clock / look.period) + Math.floor(s * 53)) + turn(clock % look.period, 0)} fill={fill} ground={back === fill || !own ? (back === fill ? ground : back) : back} scale={g} />;
        }),
      )}
    </svg>
  );
};

const Flood: React.FC<{ look: TilesLook; starts: number[]; f: number }> = ({ look, starts, f }) => {
  const cut = useCut(starts, COVER, CLEAR);
  if (!cut) return null;
  const { i, t } = cut;
  // 0..7 frames late along the diagonal.
  const late = (c: number, r: number) => (((look.wave > 0 ? c : COLS - 1 - c) + r) / (COLS + ROWS - 2)) * 7;
  const grow = (c: number, r: number) => (t < 0 ? prog(t, -COVER + late(c, r), -COVER + late(c, r) + 6, EASE.decel) : 1 - prog(t, 1 + late(c, r), 1 + late(c, r) + 7, EASE.inOut));
  return <Wall look={look} i={i + 1} f={f} rows={Array.from({ length: ROWS }, (_, r) => r)} grow={grow} own />;
};

export const Stage: React.FC<StageProps<TilesLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const f = useCurrentFrame();
  const i = activeIndex(starts, f);
  const ink = inkOf(look, i);
  const fills = fillsOf(look, i);
  return (
    <AbsoluteFill style={{ background: groundOf(look, i), overflow: "hidden" }}>
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} />
      <Wall look={look} i={i} f={f} rows={FRIEZE} />
      <ChannelLine
        look={look}
        beats={beats}
        starts={starts}
        color={ink}
        Tick={({ state }) => <div style={{ width: 22, height: 22, borderRadius: state === "done" ? 0 : "50%", background: state === "next" ? undefined : state === "now" ? fills[0] : ink, boxShadow: state === "next" ? `inset 0 0 0 4px ${ink}` : undefined }} />}
      />
      <Flood look={look} starts={starts} f={f} />
      {captions}
    </AbsoluteFill>
  );
};
