// styles/blueprint/index.ts — the Blueprint style: one large drafting sheet,
// everything draws itself, dimension lines measure things, and the camera
// travels across the sheet at each cut. See look.ts for the motion language.
import type { Beat, MotionStyle, SfxCue } from "../../engine/types";
import { art } from "./art";
import { Captions } from "./captions";
import { CHROME_WORDS, contrastPairs, deriveLook, type BlueprintLook } from "./look";
import { ARRIVE, BARS_GROW, LOGO_AT, REVEAL_AT, SCENES, STAMP_AT, TICKER_COUNT, dialTiming } from "./scenes";
import { Stage } from "./stage";

/** The hook's whole construction (box, dimension, headline) starts this many
 * frames before the video does, so frame 0 — the cover — is a finished sheet. */
const HOOK_ENTER = -48;

/** Sound: an impact under the cover, a riser into the first camera move, a
 * whoosh under every later move, and one landing cue per beat timed to that
 * beat's own lock (see scenes.tsx). */
const sfxFor = (beat: Beat): SfxCue[] => {
  const cues: SfxCue[] =
    beat.index === 0
      ? [
          { file: "impact", at: 0, volume: 0.42 },
          { file: "riser", at: Math.max(0, beat.dur - 20), volume: 0.3 },
        ]
      : [{ file: "whoosh", at: 0, volume: 0.2 }];
  switch (beat.kind) {
    case "ticker":
      // the number locks as its dimension line closes
      cues.push({ file: "tick", at: ARRIVE + 10 + TICKER_COUNT - 4, volume: 0.3 });
      break;
    case "dial": {
      // a click per step on a short countdown, else one when the pointer lands
      const d = dialTiming(beat);
      if (d.stepped && d.steps <= 2) {
        const per = (d.end - d.start) / (d.steps + 1);
        for (let i = 1; i <= d.steps; i++) cues.push({ file: "tick", at: Math.round(d.start + i * per), volume: 0.28 });
      } else cues.push({ file: "tick", at: d.end, volume: 0.28 });
      break;
    }
    case "gates":
    case "options":
      cues.push({ file: "tick", at: ARRIVE + 12, volume: 0.2 });
      break;
    case "bars":
      if (beat.withholdUntil >= 0) cues.push({ file: "pop", at: beat.withholdUntil, volume: 0.32 });
      else cues.push({ file: "tick", at: ARRIVE + 8 + BARS_GROW, volume: 0.24 });
      break;
    case "stamp":
      cues.push({ file: "impact", at: ARRIVE + STAMP_AT + 2, volume: 0.32 });
      break;
    case "reveal":
      cues.push({ file: "pop", at: ARRIVE + REVEAL_AT + 2, volume: 0.32 });
      break;
    case "logo":
      cues.push({ file: "sting", at: ARRIVE + LOGO_AT, volume: 0.4 });
      break;
    default:
      break;
  }
  return cues;
};

export const blueprint: MotionStyle<BlueprintLook> = {
  id: "blueprint",
  deriveLook,
  accentOf: (look) => look.palette.accent,
  kindSalt: (look) => look.kindSalt,
  hookEnter: HOOK_ENTER,
  art,
  Stage,
  scenes: SCENES,
  Captions,
  sfxFor,
  chromeWords: CHROME_WORDS,
  contrastPairs,
};
