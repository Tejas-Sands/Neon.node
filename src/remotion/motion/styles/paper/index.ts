// styles/paper/index.ts — the Paper style: an editorial page assembled by
// hand. Light paper stock, print ink, torn clippings, a highlighter and a
// rubber stamp, everything moved on twos (see look.ts for the motion
// language).
import type { Beat, MotionStyle, SfxCue } from "../../engine/types";
import { art } from "./art";
import { Captions } from "./captions";
import { CHROME_WORDS, contrastPairs, cutInto, deriveLook, type PaperLook } from "./look";
import { HOOK_STAMP_AT, LOGO_SWIPE_AT, SCENES, firstTickAt, revealRingAt, stampLands, startOf, tickerSettle } from "./scenes";
import { Stage } from "./stage";

/** The hook's entrance starts this many frames before the video does, so
 * the front page (nameplate, headline, highlight, deck) is down by frame 0. */
const HOOK_ENTER = -48;

/** Sound lands where the paper does: an impact under the cover, a riser
 * into the first cut, a whoosh as each later sheet is laid, torn or folded,
 * and one accent per scene on its own landing (wheel lock, stamp, tick). */
const sfxFor = (beat: Beat, look: PaperLook): SfxCue[] => {
  const a = startOf(beat, beat.index === 0 ? HOOK_ENTER : 0);
  const cues: SfxCue[] = [];
  if (beat.index === 0) {
    cues.push({ file: "impact", at: 0, volume: 0.42 });
    cues.push({ file: "riser", at: Math.max(0, beat.dur - 18), volume: 0.28 });
  } else {
    cues.push({ file: "whoosh", at: 0, volume: cutInto(look, beat.index) === "tear" ? 0.26 : 0.2 });
  }
  switch (beat.kind) {
    case "hook":
      // The legacy picture stamp lands after the cover; a library object has
      // already landed by frame 0, so it gets no pop.
      if (!beat.objects.main) cues.push({ file: "pop", at: HOOK_STAMP_AT, volume: 0.24 });
      break;
    case "ticker":
      cues.push({ file: "tick", at: tickerSettle(beat, a), volume: 0.3 });
      break;
    case "gates":
      cues.push({ file: "tick", at: firstTickAt(beat, a), volume: 0.24 });
      break;
    case "icon":
      cues.push({ file: "pop", at: a + 2, volume: 0.28 });
      break;
    case "stamp":
      cues.push({ file: "impact", at: stampLands(beat, a), volume: 0.4 });
      break;
    case "reveal":
      cues.push({ file: "pop", at: revealRingAt(a), volume: 0.3 });
      break;
    case "bars":
      if (beat.withholdUntil >= 0) cues.push({ file: "pop", at: beat.withholdUntil, volume: 0.3 });
      break;
    case "logo":
      cues.push({ file: "sting", at: LOGO_SWIPE_AT, volume: 0.4 });
      break;
    default:
      break;
  }
  return cues;
};

export const paper: MotionStyle<PaperLook> = {
  id: "paper",
  deriveLook,
  accentOf: (look) => look.palette.accent,
  kindSalt: (look) => look.kindSalt,
  hookEnter: HOOK_ENTER,
  Stage,
  scenes: SCENES,
  Captions,
  sfxFor,
  chromeWords: CHROME_WORDS,
  contrastPairs,
  art,
};
