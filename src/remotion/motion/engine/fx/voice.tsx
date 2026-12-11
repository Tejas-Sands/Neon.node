// engine/fx/voice.tsx — the narrator's loudness, 0..1 per frame, for
// voice-reactive shapes. MotionVideo wraps its stage in <VoiceProvider>;
// anything inside reads useVoiceLevel().
//
// The provider sits outside every scene Sequence, so its frame is the
// video's absolute frame: it computes the level once per frame and hands the
// number down. Scenes need no offset.
//
// The level comes from the voiceover file itself (useAudioData +
// visualizeAudio), so it is a pure function of (frame, file). With no file,
// while the file is still decoding, or with no provider, the level is 0, and
// the provider adds no delayRender of its own: a render never waits on it.
import { useAudioData, visualizeAudio } from "@remotion/media-utils";
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { smoothLevels } from "./levels";

const SMOOTH = 3;
const BINS = 16;

const VoiceLevelContext = React.createContext(0);

/** Loudness of one frame: mean of the low half of the spectrum (where speech
 * energy sits). Unscaled; normalised per file below. */
const frameLevel = (audioData: NonNullable<ReturnType<typeof useAudioData>>, fps: number, frame: number): number => {
  const bins = visualizeAudio({ fps, frame, audioData, numberOfSamples: BINS });
  let sum = 0;
  for (let i = 0; i < BINS / 2; i++) sum += bins[i];
  return sum / (BINS / 2);
};

/** Every frame's level, once per file: raw loudness divided by the file's
 * 95th percentile (so any voice and any TTS volume spans the full range),
 * then smoothed over SMOOTH frames. */
const levelTrack = (audioData: NonNullable<ReturnType<typeof useAudioData>>, fps: number, frames: number): number[] => {
  const raw: number[] = [];
  for (let f = 0; f < frames; f++) raw.push(frameLevel(audioData, fps, f));
  const sorted = [...raw].sort((a, b) => a - b);
  const p95 = sorted[Math.floor(0.95 * (sorted.length - 1))] || 1;
  return smoothLevels(raw.map((v) => v / p95), SMOOTH);
};

const WithAudio: React.FC<{ src: string; children: React.ReactNode }> = ({ src, children }) => {
  const f = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const audioData = useAudioData(src);
  const track = React.useMemo(
    () => (audioData ? levelTrack(audioData, fps, Math.min(durationInFrames, Math.ceil(audioData.durationInSeconds * fps))) : []),
    [audioData, fps, durationInFrames],
  );
  return <VoiceLevelContext.Provider value={track[f] ?? 0}>{children}</VoiceLevelContext.Provider>;
};

export const VoiceProvider: React.FC<{ src?: string; children: React.ReactNode }> = ({ src, children }) =>
  src ? <WithAudio src={src}>{children}</WithAudio> : <>{children}</>;

/** The narrator's level at the current video frame, in [0, 1]. */
export const useVoiceLevel = (): number => React.useContext(VoiceLevelContext);
