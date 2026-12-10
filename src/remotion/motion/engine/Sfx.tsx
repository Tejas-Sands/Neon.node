// motion/engine/Sfx.tsx — sound design track. Lives OUTSIDE every style's
// Stage on purpose: a stage may duplicate its children (glitch layers, tears,
// reflections) and a sound placed inside would double.
import React from "react";
import { Audio, Sequence, staticFile } from "remotion";
import type { Beat, SfxCue } from "./types";

export const SfxTrack: React.FC<{ beats: Beat[]; starts: number[]; cuesFor: (beat: Beat) => SfxCue[] }> = ({ beats, starts, cuesFor }) => (
  <>
    {beats.map((beat, i) => (
      <Sequence key={`sfx${i}`} from={starts[i]} durationInFrames={beat.dur} layout="none">
        {cuesFor(beat)
          .filter((c) => c.at < beat.dur && c.volume > 0)
          .map((c, j) => {
            const at = Math.max(0, Math.round(c.at));
            const audio = <Audio src={staticFile(`sfx/${c.file}.wav`)} volume={c.volume} />;
            return at === 0 ? (
              <React.Fragment key={j}>{audio}</React.Fragment>
            ) : (
              <Sequence key={j} from={at} layout="none">
                {audio}
              </Sequence>
            );
          })}
      </Sequence>
    ))}
  </>
);
