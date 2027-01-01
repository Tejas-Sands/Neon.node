// styles/deco/stage.tsx — the hall: a sunburst that turns a notch at every
// scene, fans along the floor, and the lift doors that are this style's cut.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import { SceneTrack } from "../../engine/SceneTrack";
import { EASE, prog } from "../../engine/timeline";
import type { StageProps } from "../../engine/types";
import { ChannelLine, useCut } from "../../engine/world";
import { Burst, Doors, Fans, Frame } from "./gilt";
import type { DecoLook } from "./look";

const SHUT = 11;
const PART = 17;
/** Where the fans begin and the sun sits. */
const FLOOR = 1500;

export const Stage: React.FC<StageProps<DecoLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const f = useCurrentFrame();
  const cut = useCut(starts, SHUT, PART);
  const { palette: p } = look;
  const notch = 360 / look.rays;
  const turn = starts.slice(1).reduce((a, s) => a + notch * prog(f, s - 4, s + 26, EASE.inOut), 0);
  const k = !cut ? 0 : cut.t < 0 ? prog(cut.t, -SHUT, -1, (x) => x * x) : 1 - prog(cut.t, 2, PART, EASE.inOut);
  return (
    <AbsoluteFill style={{ background: p.ground, overflow: "hidden" }}>
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <Burst look={look} cx={540} cy={FLOOR + 60} r={1750} deg={look.spin * (f * 0.05 + turn) - 90} fill={p.ray} />
      </svg>
      <Fans look={look} t={f / 30} top={FLOOR} />
      <div style={{ position: "absolute", left: 30, top: 30, width: 1020, height: 1860 }}><Frame look={look} w={1020} h={1860} s={26} k={1} /></div>
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} />
      <ChannelLine look={look} beats={beats} starts={starts} color={p.gold} Tick={({ state }) => <div style={{ width: state === "now" ? 17 : 12, height: state === "now" ? 17 : 12, transform: "rotate(45deg)", background: state === "next" ? undefined : state === "now" ? p.goldHi : p.gold, boxShadow: state === "next" ? `inset 0 0 0 2px ${rgba(p.gold, 0.7)}` : undefined }} />} />
      <Doors look={look} k={k} />
      {captions}
    </AbsoluteFill>
  );
};
