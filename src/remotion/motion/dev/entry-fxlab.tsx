// Dev entry for the shared-effects gallery — see FxLab.tsx. Registers the
// composition id motion-shots.mjs expects ("MotionDev"); props are a
// fixture file ({ scenes, theme, subtitles }).
import React from "react";
import { Composition, registerRoot } from "remotion";
import type { SceneData, Word } from "../engine/types";
import { FxLab, SLOT, SLOTS } from "./FxLab";

type Props = { scenes: SceneData[]; theme?: { seed?: number; formatPack?: string }; subtitles?: Word[]; voiceoverSrc?: string };

const Lab: React.FC<Props> = ({ scenes, theme, subtitles, voiceoverSrc }) => (
  <FxLab scenes={scenes ?? []} seed={(theme?.seed ?? 0) >>> 0} formatPack={theme?.formatPack} subtitles={subtitles ?? []} voiceoverSrc={voiceoverSrc} />
);

registerRoot(() => (
  <Composition
    id="MotionDev"
    component={Lab}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={SLOT * SLOTS.length}
    defaultProps={{ scenes: [] } as Props}
    calculateMetadata={() => ({ durationInFrames: SLOT * SLOTS.length })}
  />
));
