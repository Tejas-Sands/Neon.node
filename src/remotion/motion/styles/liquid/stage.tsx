// styles/liquid/stage.tsx — the lamp under everything, and the wave that is
// this style's cut: it climbs the frame, and the next scene is under it.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { EASE, prog } from "../../engine/timeline";
import type { StageProps } from "../../engine/types";
import { ChannelLine, useCut } from "../../engine/world";
import { Lamp } from "./lamp";
import type { LiquidLook } from "./look";
import { Drop } from "./world";

const W = 1080;
const H = 1920;
/** Frames the wave takes, from the cut. */
const RISE = 20;
/** Liquid between the two scenes, px. */
const THICK = 420;

/** The wave's line at t frames into the cut; `lag` px below the front. */
const crest = (look: LiquidLook, t: number, lag: number): [number, number][] => {
  const y = H + 130 - (H + THICK + 420) * prog(t, 0, RISE, EASE.inOut) + lag;
  return Array.from({ length: 28 }, (_, i) => {
    const x = (i * W) / 27;
    return [x, y + look.lean * (x - W / 2) * 0.16 + Math.sin(x / 150 + t * 0.34 + lag / 60) * 52 + Math.sin(x / 64 - t * 0.27 + lag / 40) * 17];
  });
};
const poly = (pts: [number, number][]) => pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(", ");

const makeWrap = (look: LiquidLook): React.FC<SceneWrapProps> =>
  function Wrap({ index, beat, last, children }) {
    const f = useCurrentFrame();
    let clipPath: string | undefined;
    if (index > 0 && f < RISE) clipPath = `polygon(${poly(crest(look, f, THICK / 2))}, ${W}px ${H + 400}px, 0px ${H + 400}px)`;
    else if (!last && f >= beat.dur) clipPath = `polygon(0px -400px, ${W}px -400px, ${poly(crest(look, f - beat.dur, THICK / 2).reverse())})`;
    return <AbsoluteFill style={{ clipPath }}>{children}</AbsoluteFill>;
  };

const Wave: React.FC<{ look: LiquidLook; starts: number[] }> = ({ look, starts }) => {
  const cut = useCut(starts, 0, RISE);
  if (!cut) return null;
  const { accent, accent2, liquids } = look.palette;
  const band = (from: number, to: number, fill: string) => <path d={`M${[...crest(look, cut.t, from), ...crest(look, cut.t, to).reverse()].map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`} fill={fill} />;
  return (
    <svg width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      {band(-10, THICK * 0.4, accent2)}
      {band(80, THICK * 0.72, accent)}
      {band(210, THICK, liquids[cut.i % 3])}
      <path d={`M${crest(look, cut.t, 100).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`} fill="none" stroke={rgba("#ffffff", 0.55)} strokeWidth={10} strokeLinecap="round" />
    </svg>
  );
};

export const Stage: React.FC<StageProps<LiquidLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const Wrap = React.useMemo(() => makeWrap(look), [look]);
  const { ink, accent, ground } = look.palette;
  return (
    <AbsoluteFill style={{ background: ground, overflow: "hidden" }}>
      <Lamp look={look} />
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={RISE} Wrap={Wrap} />
      <ChannelLine look={look} beats={beats} starts={starts} color={ink} Tick={({ state }) => <Drop size={state === "now" ? 30 : 20} color={state === "next" ? rgba(ink, 0.35) : state === "now" ? accent : ink} />} />
      <Wave look={look} starts={starts} />
      {captions}
    </AbsoluteFill>
  );
};
