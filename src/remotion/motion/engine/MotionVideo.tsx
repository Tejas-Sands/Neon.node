// ============================================================================
// MotionVideo — the motion engine's composition.
// ----------------------------------------------------------------------------
// Same props contract as Main (scenes with post-TTS durations, word-timed
// subtitles, one voiceover track), rendered as pure motion graphics in one of
// the styles under ../styles. The engine owns what must be identical in
// every style — the scene plan, timing, audio, caption timing — and a style
// owns only how it looks and moves (see types.ts).
//
// Cover rule (AI_CONTEXT §4.19): frame 0 is the reel cover. Scene 0 enters
// at the style's negative hookEnter, so the hook has landed by frame 0.
// ============================================================================
import React from "react";
import { AbsoluteFill, Audio, useCurrentFrame, useVideoConfig } from "remotion";
import { activePhrase, buildPhrases } from "./captions";
import { VoiceProvider } from "./fx/voice";
import { CutStage } from "./moves/Cuts";
import { Moves } from "./moves/Moves";
import { face } from "./fonts";
import { actCues, cutCues, planMoves } from "./moves/acts";
import { moveCues } from "./moves/plan";
import { planBeats } from "./plan";
import { SAFE } from "./safe";
import { BigCutsContext, CurrentPlanContext, SceneTrack } from "./SceneTrack";
import { SfxTrack } from "./Sfx";
import { buildStarts } from "./timeline";
import type { MotionStyle, SceneData, Word } from "./types";

export interface MotionVideoProps {
  style: MotionStyle;
  scenes: SceneData[];
  subtitles?: Word[];
  voiceoverSrc?: string;
  musicSrc?: string;
  seed: number;
  formatPack?: string;
  /** Plan with the pre-engine rules (props without theme.motionStyle). */
  legacyPlan?: boolean;
  /** Frames per music beat, when the track's BPM is known. */
  beatFrames?: number;
  /** Chips (series / follow) rendered by Main — the single follow-ask lives there. */
  overlay?: React.ReactNode;
  /** false = no <Audio> at all (dev stills and filmstrips). */
  audio?: boolean;
}

export const MotionVideo: React.FC<MotionVideoProps> = ({
  style,
  scenes,
  subtitles,
  voiceoverSrc,
  musicSrc,
  seed,
  formatPack,
  legacyPlan,
  beatFrames,
  overlay,
  audio = true,
}) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const look = React.useMemo(() => style.deriveLook(seed >>> 0), [style, seed]);
  const beats = React.useMemo(
    () => planBeats(scenes, { salt: style.kindSalt(look), formatPack, legacy: legacyPlan }),
    [scenes, style, look, formatPack, legacyPlan],
  );
  const starts = React.useMemo(() => buildStarts(beats.map((b) => b.dur)), [beats]);
  const phrases = React.useMemo(() => buildPhrases(subtitles ?? []), [subtitles]);

  // Big moves: never on a legacy plan (its renders are a frozen baseline).
  const paint = legacyPlan ? undefined : style.moves;
  const moves = React.useMemo(
    () =>
      paint &&
      planMoves(beats, starts, subtitles ?? [], fps, style.kindSalt(look), { openers: paint.openers, cuts: paint.cuts, flex: face(paint.type(look, 0, 100).face).range !== null }),
    [paint, beats, starts, style, look, subtitles, fps],
  );

  const bigCuts = React.useMemo(() => new Set((moves ?? []).flatMap((m, i) => (m.cut ? [i] : []))), [moves]);

  const t = f / fps;
  const phrase = activePhrase(phrases, t);
  const Captions = style.Captions;
  const Stage = style.Stage;

  const renderScene = (i: number) => {
    const Scene = style.scenes[beats[i].kind];
    const scene = <Scene beat={beats[i]} look={look} enterAt={i === 0 ? style.hookEnter : 0} beatFrames={beatFrames} />;
    if (!moves) return scene;
    return (
      <Moves style={style} look={look} beat={beats[i]} opener={moves[i].opener} act={moves[i].act} hit={moves[i].hit}>
        {scene}
      </Moves>
    );
  };

  const captions = phrase ? (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: `${SAFE.captionBottom * 100}%`,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 60,
      }}
    >
      <Captions look={look} phrase={phrase} t={t} />
    </div>
  ) : null;

  const stage = (words: React.ReactNode) => (
    <Stage
      look={look}
      seed={seed}
      beats={beats}
      starts={starts}
      beatFrames={beatFrames}
      renderScene={renderScene}
      track={<SceneTrack beats={beats} starts={starts} renderScene={renderScene} />}
      captions={words}
    />
  );

  return (
    <AbsoluteFill>
      {audio && voiceoverSrc && <Audio src={voiceoverSrc} volume={1} />}
      {audio && musicSrc && <Audio src={musicSrc} volume={0.18} loop />}
      {audio && <SfxTrack beats={beats} starts={starts} cuesFor={(b) => [...style.sfxFor(b, look), ...(moves ? [...moveCues(moves[b.index].opener, moves[b.index].hit), ...actCues(moves[b.index].act), ...cutCues(moves[b.index - 1]?.cut ?? null, moves[b.index].cut, b.dur)] : [])]} />}

      <CurrentPlanContext.Provider value={!legacyPlan}>
      <BigCutsContext.Provider value={bigCuts}>
      <VoiceProvider src={style.usesVoice && audio ? voiceoverSrc : undefined}>
        {paint && moves ? (
          <CutStage paint={paint} look={look} beats={beats} starts={starts} moves={moves} kindSalt={style.kindSalt(look)} stage={stage} captions={captions} />
        ) : (
          stage(captions)
        )}
      </VoiceProvider>
      </BigCutsContext.Provider>
      </CurrentPlanContext.Provider>

      {overlay}
    </AbsoluteFill>
  );
};
