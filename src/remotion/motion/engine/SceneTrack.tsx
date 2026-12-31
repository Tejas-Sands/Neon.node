// motion/engine/SceneTrack.tsx — the scene track: each scene in its own
// Sequence at its start frame, so useCurrentFrame() inside a scene is
// scene-local (0 at the scene's first frame).
//
// The engine hands every Stage a default track (hard cuts). A style whose
// cuts are not hard builds its own:
//
//   <SceneTrack beats={beats} starts={starts} renderScene={renderScene}
//               tail={12} Wrap={MyWrap} />
//
// `tail` keeps a scene mounted that many frames past its end (the last scene
// excepted), so the outgoing and incoming scenes are on screen together.
// `Wrap` is rendered inside each scene's Sequence around the scene; it can
// call useCurrentFrame() (scene-local; past beat.dur during the tail) to
// fade, slide or blur the scene out. Scenes must simply hold once settled.
//
// The hook (scene 0) gets a slow camera push from frame 0 when the plan uses
// the current rules (CurrentPlanContext): frame 0 — the reel's cover — is the exact
// layout, and the frame is visibly moving by the time a viewer decides to
// stay (most skips happen in the first seconds; a still hook read as a
// still image). Legacy-plan renders keep it off: their baseline is frozen.
import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import type { Beat } from "./types";

/** True when the beats come from the current planner rules, false for a
 * legacy plan. MotionVideo provides it. Scene 0 pushes in only when it is
 * on, and a style's object library swaps its kit ornaments in for the old
 * marks only when it is on: legacy-plan renders are a frozen baseline. */
export const CurrentPlanContext = React.createContext(false);

/** Scenes whose way out is a big cut (engine/moves/Cuts). The track then keeps
 * no tail and drops the style's own cut on both sides of that boundary: the
 * engine lays the old frame over the new one itself. */
export const BigCutsContext = React.createContext<ReadonlySet<number>>(new Set());

/** Scale the push reaches. 4% moves an edge ~18 px at the column side:
 * visible, and still inside the side and rail margins. */
export const HOOK_PUSH = 0.04;

/** The push's scale at scene-local frame `f` of a hook `dur` frames long:
 * exactly 1 at frame 0, ease-out, full by 1.5-2.5 s, then held. */
export const hookPushScale = (f: number, dur: number) => {
  const p = Math.min(1, Math.max(0, f / Math.min(75, Math.max(45, dur))));
  return 1 + HOOK_PUSH * (1 - (1 - p) * (1 - p));
};

const HookPush: React.FC<{ dur: number; children: React.ReactNode }> = ({ dur, children }) => {
  const f = useCurrentFrame();
  // Origin at the content column's centre (15%..67% of the height).
  return <AbsoluteFill style={{ transform: `scale(${hookPushScale(f, dur).toFixed(5)})`, transformOrigin: "50% 41%" }}>{children}</AbsoluteFill>;
};

export interface SceneWrapProps {
  index: number;
  beat: Beat;
  /** True for the last scene (it has no tail). */
  last: boolean;
  children: React.ReactNode;
}

/** The style's Wrap, except in the half of the scene next to a big cut. */
const HalfWrap: React.FC<SceneWrapProps & { Wrap: React.FC<SceneWrapProps>; bareIn: boolean; bareOut: boolean }> = ({ Wrap, bareIn, bareOut, ...props }) => {
  const f = useCurrentFrame();
  return (f < props.beat.dur / 2 ? bareIn : bareOut) ? <>{props.children}</> : <Wrap {...props} />;
};

export const SceneTrack: React.FC<{
  beats: Beat[];
  starts: number[];
  renderScene: (i: number) => React.ReactNode;
  tail?: number;
  Wrap?: React.FC<SceneWrapProps>;
}> = ({ beats, starts, renderScene, tail = 0, Wrap }) => {
  const push = React.useContext(CurrentPlanContext);
  const big = React.useContext(BigCutsContext);
  return (
  <>
    {beats.map((beat, i) => {
      const last = i === beats.length - 1;
      const scene = push && i === 0 ? <HookPush dur={beat.dur}>{renderScene(i)}</HookPush> : <AbsoluteFill>{renderScene(i)}</AbsoluteFill>;
      return (
        <Sequence key={i} from={starts[i]} durationInFrames={beat.dur + (last || big.has(i) ? 0 : Math.max(0, tail))} layout="none">
          {Wrap && (big.has(i - 1) || big.has(i)) ? (
            <HalfWrap Wrap={Wrap} bareIn={big.has(i - 1)} bareOut={big.has(i)} index={i} beat={beat} last={last}>
              {scene}
            </HalfWrap>
          ) : Wrap ? (
            <Wrap index={i} beat={beat} last={last}>
              {scene}
            </Wrap>
          ) : (
            scene
          )}
        </Sequence>
      );
    })}
  </>
  );
};
