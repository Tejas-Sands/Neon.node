// styles/papercut/stage.tsx — the light box: the scenes lie on the deepest
// sheet, and at a cut the sheets in front close over them and open again.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import { SceneTrack } from "../../engine/SceneTrack";
import { activeIndex, prog } from "../../engine/timeline";
import type { StageProps } from "../../engine/types";
import { ChannelLine, useCut } from "../../engine/world";
import type { PapercutLook } from "./look";
import { Sheets } from "./sheets";
import { SOFT } from "./world";

/** Frames before and after a cut the sheets move for. */
const SHUT = 11;
const OPEN = 15;
const smooth = (t: number) => t * t * (3 - 2 * t);
const LAST = 4;

export const Stage: React.FC<StageProps<PapercutLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const f = useCurrentFrame();
  const cut = useCut(starts, SHUT, OPEN);
  const { palette: p } = look;
  // The deepest sheet closes first and the front one last; then the front
  // one opens first.
  const open = (k: number) => {
    if (!cut) return 1;
    if (cut.t < 0) return 1 - prog(cut.t, -SHUT + k, -SHUT + k + 7, (x) => x * x);
    return prog(cut.t, LAST - k, LAST - k + 11, smooth);
  };
  return (
    <AbsoluteFill style={{ background: p.ground, overflow: "hidden" }}>
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} />
      <Sheets look={look} scene={activeIndex(starts, f)} t={f / 30} open={open} />
      <ChannelLine
        look={look}
        beats={beats}
        starts={starts}
        color={p.onPanel}
        css={{ left: 62, right: 62, padding: "0 28px", background: p.panel, borderRadius: 14, boxShadow: SOFT }}
        Tick={({ state }) => <div style={{ width: state === "now" ? 24 : 18, height: state === "now" ? 24 : 18, borderRadius: "50%", background: state === "next" ? rgba(p.onPanel, 0.2) : state === "now" ? p.accent : p.sheets[3], boxShadow: state === "next" ? undefined : "0 3px 4px rgba(0,0,0,0.25)" }} />}
      />
      {captions}
    </AbsoluteFill>
  );
};
