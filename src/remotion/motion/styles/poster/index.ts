// styles/poster/index.ts — the Poster style: flat colour fields, type as the
// image, colour-block wipes. See look.ts for the motion language.
import type { Beat, MotionStyle, SfxCue } from "../../engine/types";
import { art } from "./art";
import { Captions } from "./captions";
import { CHROME_WORDS, HOOK_ENTER, STAG, contrastPairs, deriveLook, dialSteps, invertsAt, schemeFor, type PosterLook } from "./look";
import { moves } from "./moves";
import { LOGO_AT, SCENES, SEAL_AT, tickerLockAt } from "./scenes";
import { Stage } from "./stage";

/** Sound design, timed to this style's own landings: an impact under the
 * settled hook and a riser into the first cut; a whoosh under every later
 * wipe; a tick when a number locks or a count ends; an impact when the frame
 * inverts or a label slaps down; a pop when the seal lands or a withheld
 * name flips; a sting on the logo. One to three cues per scene. */
const sfxFor = (beat: Beat): SfxCue[] => {
  const cues: SfxCue[] =
    beat.index === 0
      ? [
          { file: "impact", at: 0, volume: 0.45 },
          { file: "riser", at: Math.max(0, beat.dur - 18), volume: 0.3 },
        ]
      : [{ file: "whoosh", at: 0, volume: 0.22 }];
  const inv = invertsAt(beat);
  if (inv >= 0) cues.push({ file: "impact", at: inv, volume: 0.35 });
  switch (beat.kind) {
    case "ticker":
      if (beat.content.num) cues.push({ file: "tick", at: tickerLockAt(beat.dur, beat.content.num.number), volume: 0.3 });
      break;
    case "dial": {
      const steps = dialSteps(beat);
      if (steps.length > 1) cues.push({ file: "tick", at: steps[steps.length - 1].at, volume: 0.3 });
      break;
    }
    case "bars":
      if (beat.withholdUntil >= 0) cues.push({ file: "pop", at: beat.withholdUntil, volume: 0.32 });
      break;
    case "card":
    case "excerpt":
      cues.push({ file: "impact", at: STAG, volume: 0.26 });
      break;
    case "stamp":
      if (beat.content.badge) cues.push({ file: "pop", at: SEAL_AT, volume: 0.35 });
      break;
    case "logo":
      cues.push({ file: "sting", at: LOGO_AT, volume: 0.4 });
      break;
    default:
      break;
  }
  return cues;
};

export const poster: MotionStyle<PosterLook> = {
  id: "poster",
  deriveLook,
  accentOf: (look) => schemeFor(look, 0).accent,
  kindSalt: (look) => look.kindSalt,
  hookEnter: HOOK_ENTER,
  art,
  moves,
  Stage,
  scenes: SCENES,
  Captions,
  sfxFor,
  chromeWords: CHROME_WORDS,
  contrastPairs,
};
