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
import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import type { Beat } from "./types";

export interface SceneWrapProps {
  index: number;
  beat: Beat;
  /** True for the last scene (it has no tail). */
  last: boolean;
  children: React.ReactNode;
}

export const SceneTrack: React.FC<{
  beats: Beat[];
  starts: number[];
  renderScene: (i: number) => React.ReactNode;
  tail?: number;
  Wrap?: React.FC<SceneWrapProps>;
}> = ({ beats, starts, renderScene, tail = 0, Wrap }) => (
  <>
    {beats.map((beat, i) => {
      const last = i === beats.length - 1;
      const scene = <AbsoluteFill>{renderScene(i)}</AbsoluteFill>;
      return (
        <Sequence key={i} from={starts[i]} durationInFrames={beat.dur + (last ? 0 : Math.max(0, tail))} layout="none">
          {Wrap ? (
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
