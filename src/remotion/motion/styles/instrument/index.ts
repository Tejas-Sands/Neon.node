// styles/instrument/index.ts — the Instrument style ("Quorath"): the
// original motion-explainer film, unchanged in look. Keeps its own fonts,
// fitter and RNG stream; only its wiring moved onto the engine contract.
import type { Beat, MotionStyle, SfxCue } from "../../engine/types";
import { art } from "./art";
import { Captions } from "./captions";
import { CHROME_WORDS, contrastPairs, deriveExplainerLook, type ExplainerLook } from "./look";
import { SCENES } from "./scenes";
import { Stage } from "./stage";

/** Sound design: impact under the hook, riser into the first cut, a whoosh
 * under every later cut, a tick when tickers lock, a pop when a stamp lands,
 * a sting on the logo. */
const sfxFor = (beat: Beat): SfxCue[] => {
  const cues: SfxCue[] =
    beat.index === 0
      ? [
          { file: "impact", at: 0, volume: 0.5 },
          { file: "riser", at: Math.max(0, beat.dur - 18), volume: 0.35 },
        ]
      : [{ file: "whoosh", at: 0, volume: 0.22 }];
  if (beat.kind === "ticker") cues.push({ file: "tick", at: Math.min(Math.round(beat.dur * 0.35), 42) + 6, volume: 0.3 });
  if (beat.kind === "stamp") cues.push({ file: "pop", at: 12, volume: 0.35 });
  if (beat.kind === "logo") cues.push({ file: "sting", at: 16, volume: 0.4 });
  return cues;
};

export const instrument: MotionStyle<ExplainerLook> = {
  id: "instrument",
  deriveLook: deriveExplainerLook,
  accentOf: (look) => look.palette.accent,
  kindSalt: (look) => look.kindSalt,
  hookEnter: -9,
  art,
  Stage,
  scenes: SCENES,
  Captions,
  sfxFor,
  chromeWords: CHROME_WORDS,
  contrastPairs,
};
