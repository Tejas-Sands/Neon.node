// styles/comic/index.ts — the Comic style: every scene a comic page of
// panels (thick borders, pale tints, Ben-Day dots) on a white page; key
// numbers slam in with focus lines; labels and narration sit in narration
// boxes; each page slams in over the last with an overshoot and a 2-frame
// impact hold.
import { clamp } from "../../engine/rng";
import type { Beat, MotionStyle, SfxCue } from "../../engine/types";
import { art } from "./art";
import { Captions } from "./captions";
import { STAG, U, popHit } from "./kit";
import { CHROME_WORDS, contrastPairs, deriveLook, type ComicLook } from "./look";
import { moves } from "./moves";
import { SCENES, dialPace, gatesPace, logoName, revealLand, stampLand, tickerHit, versusSecond } from "./scenes";
import { Stage } from "./stage";

/** Scene 0 starts this many frames before the video: the hook has arrived
 * by frame 0 (the cover). */
const HOOK_ENTER = -40;

/** Scenes after the hook start entering two frames in (see scenes.tsx). */
const AT = 2;

/** Sound design: a low hit under the hook and a riser into the first cut;
 * after that a whoosh under each page slam and one cue on the scene's own
 * landing (the number, the second panel, the last panel, the withheld
 * name, the letter, the button, the name). */
const sfxFor = (beat: Beat, _look: ComicLook): SfxCue[] => {
  if (beat.index === 0) {
    const cues: SfxCue[] = [{ file: "impact", at: 0, volume: 0.32 }];
    if (beat.total > 1) cues.push({ file: "riser", at: Math.max(0, beat.dur - 18), volume: 0.22 });
    return cues;
  }
  const c = beat.content;
  const cues: SfxCue[] = [{ file: "whoosh", at: 0, volume: 0.16 }];
  const add = (file: SfxCue["file"], at: number, volume: number) => {
    const frame = Math.round(at);
    if (frame > 0 && frame < beat.dur - 4) cues.push({ file, at: frame, volume });
  };
  switch (beat.kind) {
    case "ticker":
      add("impact", tickerHit(AT), 0.24);
      break;
    case "dial": {
      const n = Math.abs(Math.round(c.count?.to ?? 0) - Math.round(c.count?.from ?? 0)) + 1;
      const pace = dialPace(beat.dur, AT, n);
      if (pace.segmented && n > 2) add("tick", pace.t0 + pace.stepLen, 0.18);
      add("tick", pace.lastAt, 0.24);
      break;
    }
    case "versus":
      if ((c.left.label || c.left.body) && (c.right.label || c.right.body)) add("pop", popHit(versusSecond(beat.dur, AT)), 0.22);
      break;
    case "gates": {
      const n = c.items.length;
      const { first, step } = gatesPace(beat.dur, AT, n);
      if (n > 1) add("pop", popHit(first + step), 0.18);
      if (n > 2) add("pop", popHit(first + (n - 1) * step), 0.22);
      break;
    }
    case "options":
      add("tick", popHit(AT + U), 0.16);
      break;
    case "bars":
      if (beat.withholdUntil >= 0) add("pop", beat.withholdUntil, 0.3);
      else add("tick", AT + U + clamp(Math.round(beat.dur * 0.3), U * 3, U * 5), 0.16);
      break;
    case "icon":
      add("pop", popHit(AT + STAG), 0.17);
      break;
    case "slam":
      add("impact", popHit(AT + U + STAG), 0.26);
      break;
    case "stamp":
      if (c.badge) add("impact", stampLand(AT, Boolean(c.head || c.sub)), 0.26);
      break;
    case "reveal":
      add("impact", revealLand(AT, Boolean(beat.answerLetter)), 0.28);
      break;
    case "payoff":
      add("pop", popHit(AT + U), 0.2);
      break;
    case "logo":
      add("sting", logoName(AT), 0.4);
      break;
    default:
      break;
  }
  return cues;
};

export const comic: MotionStyle<ComicLook> = {
  id: "comic",
  deriveLook,
  accentOf: (look) => look.accent,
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
