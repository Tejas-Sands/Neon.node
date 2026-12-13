// styles/terminal/index.ts — the Terminal style: a CRT console that prints
// every beat. See look.ts for the motion language.
import type { Beat, MotionStyle, SfxCue } from "../../engine/types";
import { art } from "./art";
import { Captions } from "./captions";
import { CHROME_WORDS, HOOK_ENTER, contrastPairs, cutOf, deadlineOf, deriveLook, introOf, type TermLook } from "./look";
import { SCENES } from "./scenes";
import { Stage } from "./stage";

/** Sound design, timed to the print-out: a low hit under the cover and a
 * riser into the first cut; after that each scene gets a whoosh when the
 * raster scrolls or rolls (a clear is silent — it is a cut) and one cue on
 * its own landing. */
const sfxFor = (beat: Beat, look: TermLook): SfxCue[] => {
  const cues: SfxCue[] = [];
  const start = introOf(look, beat.index);
  const printed = start + deadlineOf(beat.dur);
  if (beat.index === 0) {
    cues.push({ file: "impact", at: 0, volume: 0.45 });
    if (beat.kind === "hook" && beat.dur > 40) cues.push({ file: "riser", at: Math.max(0, beat.dur - 18), volume: 0.3 });
  } else if (cutOf(look, beat.index) !== "clear") {
    cues.push({ file: "whoosh", at: 0, volume: 0.2 });
  }
  switch (beat.kind) {
    case "ticker":
    case "dial":
    case "bars":
    case "gates":
      cues.push({ file: "tick", at: Math.min(beat.dur - 4, printed), volume: 0.3 });
      // A withheld ranking leader is named on the engine's frame: mark it.
      if (beat.kind === "bars" && beat.withholdUntil >= 0 && beat.withholdUntil < beat.dur) cues.push({ file: "pop", at: beat.withholdUntil, volume: 0.32 });
      break;
    case "stamp":
    case "reveal":
    case "slam":
      cues.push({ file: "pop", at: Math.min(beat.dur - 4, Math.round(printed * 0.7)), volume: 0.32 });
      break;
    case "logo":
      cues.push({ file: "sting", at: Math.min(beat.dur - 4, start + 10), volume: 0.4 });
      break;
    default:
      if (beat.index > 0) cues.push({ file: "tick", at: start, volume: 0.16 });
  }
  return cues;
};

export const terminal: MotionStyle<TermLook> = {
  id: "terminal",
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
