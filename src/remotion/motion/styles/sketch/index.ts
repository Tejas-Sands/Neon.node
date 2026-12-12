// styles/sketch/index.ts — the Sketch style: marker on a notebook page or a
// whiteboard. Text is written on, marks are drawn on and boil, the camera
// slides over one big page, and an eraser wipes it clean between thoughts.
import { clamp } from "../../engine/rng";
import type { Beat, MotionStyle, SfxCue } from "../../engine/types";
import { art } from "./art";
import { Captions } from "./captions";
import { CHROME_WORDS, contrastPairs, deriveLook, type SketchLook } from "./look";
import { U } from "./kit";
import { SCENES, dialPace, gatesPace, logoName, revealLand, stampLand, tickerSettle, versusSecond } from "./scenes";
import { ERASE, Stage, cutInto } from "./stage";

/** Scene 0 starts this many frames before the video: the hook is written,
 * marked and settled by frame 0 (the cover). */
const HOOK_ENTER = -56;

/** Scenes after the hook start entering two frames in (see scenes.tsx). */
const AT = 2;

/** Sound design: a low hit under the hook and a riser into the first cut;
 * after that a soft whoosh under each camera slide (or the eraser), and one
 * cue on the scene's own landing (the count settling, the second side, the
 * last row, the withheld name, the strike-out, the box, the name). */
const sfxFor = (beat: Beat, look: SketchLook): SfxCue[] => {
  const last = beat.index === beat.total - 1;
  const eraseOut = !last && cutInto(look, beat.index + 1) === "erase";
  if (beat.index === 0) {
    const cues: SfxCue[] = [{ file: "impact", at: 0, volume: 0.32 }];
    if (eraseOut) cues.push({ file: "whoosh", at: Math.max(0, beat.dur - ERASE), volume: 0.14 });
    else cues.push({ file: "riser", at: Math.max(0, beat.dur - 18), volume: 0.22 });
    return cues;
  }
  const c = beat.content;
  const cues: SfxCue[] = [];
  if (cutInto(look, beat.index) === "slide") cues.push({ file: "whoosh", at: 0, volume: 0.15 });
  const add = (file: SfxCue["file"], at: number, volume: number) => {
    const frame = Math.round(at);
    if (frame > 0 && frame < beat.dur - 4) cues.push({ file, at: frame, volume });
  };
  if (eraseOut) add("whoosh", beat.dur - ERASE, 0.14);
  switch (beat.kind) {
    case "ticker":
      add("tick", tickerSettle(beat.dur, AT), 0.24);
      break;
    case "dial": {
      const n = Math.abs(Math.round(c.count?.to ?? 0) - Math.round(c.count?.from ?? 0)) + 1;
      const pace = dialPace(beat.dur, AT, n);
      if (pace.segmented && n > 2) add("tick", pace.t0 + pace.stepLen, 0.18);
      add("tick", pace.lastAt, 0.24);
      break;
    }
    case "versus":
      if ((c.left.label || c.left.body) && (c.right.label || c.right.body)) add("pop", versusSecond(beat.dur, AT) + 2, 0.2);
      break;
    case "gates": {
      const n = c.items.length;
      const { first, step } = gatesPace(beat.dur, AT, n, Boolean(c.kicker));
      add("pop", first + 4, 0.18);
      if (n > 1) add("pop", first + (n - 1) * step + 4, 0.22);
      break;
    }
    case "options":
      add("tick", AT + 12, 0.16);
      break;
    case "bars":
      if (beat.withholdUntil >= 0) add("pop", beat.withholdUntil, 0.3);
      else add("tick", AT + 16 + clamp(Math.round(beat.dur * 0.3), U * 2, U * 3), 0.16);
      break;
    case "icon":
      add("pop", AT + U + 4, 0.17);
      break;
    case "slam":
      add("impact", AT + 8, 0.24);
      break;
    case "stamp":
      if (c.badge) add("pop", stampLand(AT, Boolean(c.head || c.sub)) + U * 2, 0.26);
      break;
    case "reveal":
      add("impact", revealLand(AT, Boolean(beat.answerLetter)), 0.28);
      break;
    case "payoff":
      add("impact", AT + 8, 0.22);
      break;
    case "logo":
      add("sting", logoName(AT), 0.4);
      break;
    default:
      break;
  }
  return cues;
};

export const sketch: MotionStyle<SketchLook> = {
  id: "sketch",
  deriveLook,
  accentOf: (look) => look.accent,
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
