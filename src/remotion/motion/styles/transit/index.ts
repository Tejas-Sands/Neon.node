// styles/transit/index.ts — the Transit style: a metro diagram. The route
// line runs down every scene's gutter; lists are stations, versus is a fork,
// numbers ride line badges; the camera travels the line to the next station
// behind a train dot.
import { clamp } from "../../engine/rng";
import type { Beat, MotionStyle, SfxCue } from "../../engine/types";
import { art } from "./art";
import { Captions } from "./captions";
import { U } from "./kit";
import { CHROME_WORDS, contrastPairs, deriveLook, type TransitLook } from "./look";
import { SCENES, dialPace, gatesPace, logoName, revealLand, stampLand, tickerSettle, versusSecond } from "./scenes";
import { Stage } from "./stage";

/** Scene 0 starts this many frames before the video: the hook has arrived
 * and settled by frame 0 (the cover). */
const HOOK_ENTER = -40;

/** Scenes after the hook start entering two frames in (see scenes.tsx). */
const AT = 2;

/** Sound design: a low hit under the hook and a riser into the first
 * travel; after that a whoosh under each travel and one cue on the scene's
 * own landing (the number locking, the branch reaching the second side, the
 * last stop, the withheld name, the board turning, the sign, the terminus). */
const sfxFor = (beat: Beat, _look: TransitLook): SfxCue[] => {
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
      if ((c.left.label || c.left.body) && (c.right.label || c.right.body)) add("pop", versusSecond(beat.dur, AT), 0.2);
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
      else add("tick", AT + 13 + clamp(Math.round(beat.dur * 0.3), U * 2, U * 3), 0.16);
      break;
    case "icon":
      add("pop", AT + U, 0.17);
      break;
    case "slam":
      add("impact", AT + 8, 0.24);
      break;
    case "stamp":
      if (c.badge) add("pop", stampLand(AT, Boolean(c.head || c.sub)), 0.26);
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

export const transit: MotionStyle<TransitLook> = {
  id: "transit",
  deriveLook,
  accentOf: (look) => look.route.line,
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
