// motion/engine/types.ts — the contract between the engine and a style.
//
// The engine turns script scenes into BEATS (plan.ts) and owns timing, audio
// and caption timing. A style decides only how a beat looks and moves. A
// style never sees a raw scene: everything it may print is in beat.content,
// which the planner fills from the scene's own script fields — so the
// grounding rules (no invented words or numbers on screen) are written once.
import type React from "react";
import type { z } from "zod";
import type { SceneSchema } from "../../../../types/constants";
import type { Entrance, Idle } from "./library/motion";
import type { OrnamentRole } from "./library/ornaments";
import type { Opener } from "./moves/plan";

export type SceneData = z.infer<typeof SceneSchema>;

export const STYLE_IDS = ["instrument", "blueprint", "paper", "poster", "terminal", "glass", "neon", "sketch", "transit", "isometric", "dither", "brutal", "comic", "riso", "chrome", "studio"] as const;
export type StyleId = (typeof STYLE_IDS)[number];

export type BeatKind =
  | "hook" | "ticker" | "dial" | "versus" | "gates" | "options" | "bars" | "icon"
  | "card" | "excerpt" | "slam" | "stamp" | "reveal" | "payoff" | "logo";

export type Word = { text: string; start: number; end: number };
export interface Phrase { words: Word[]; start: number; end: number }
export interface NumberParts { prefix: string; number: string; suffix: string; rest: string }

/** All a scene may show, taken from the scene's own script fields by the
 * planner. "" / [] / null = the script did not supply it. */
export interface BeatContent {
  kicker: string;
  head: string;
  sub: string;
  items: string[];
  data: { label: string; value: number }[];
  left: { label: string; body: string };
  right: { label: string; body: string };
  count: { from: number; to: number; suffix: string } | null;
  num: NumberParts | null;
  badge: string;
  handle: string;
  via: string;
}

/** Library objects a beat may draw (engine/library), each a picture of a
 * thing the scene's own words name. Null = nothing from the library for that
 * slot. Legacy plans: all null. No id repeats within a video. */
export interface BeatObjects {
  /** The beat's subject. Null on logo and reveal beats. */
  main: string | null;
  /** gates/options/bars: one per shown item, in item order; null unless
   * every item names something. Never on ranking bars (it would name the
   * withheld leader). */
  items: string[] | null;
  /** versus: left, right; null unless both sides name something. */
  sides: [string, string] | null;
}

export interface Beat {
  kind: BeatKind;
  index: number;
  total: number;
  dur: number;
  content: BeatContent;
  /** objects.main when the library found one, else a legacy pickIcon name. */
  icon: string;
  objects: BeatObjects;
  risk: boolean;
  tone: "neutral" | "accent" | "alert";
  alert: boolean;
  /** bars: index of the largest |value| in content.data, else -1. */
  leader: number;
  /** bars under data-rankings: content.data[leader].label is already "???";
   * the real label is leaderLabel and may be shown from frame withholdUntil.
   * Otherwise leaderLabel is "" and withholdUntil is -1. */
  leaderLabel: string;
  withholdUntil: number;
  /** reveal under quiz-reveal: "A".."D"; else "". Never set on options. */
  answerLetter: string;
}

export interface SceneCtx<L> {
  beat: Beat;
  look: L;
  /** Scene-local frame at which content may start entering: 0, or the
   * style's hookEnter (negative) on scene 0. Frame 0 is the scene start. */
  enterAt: number;
  beatFrames?: number;
}

export interface StageProps<L> {
  look: L;
  seed: number;
  beats: Beat[];
  /** Scene start frames, length beats.length + 1; the last is the total. */
  starts: number[];
  beatFrames?: number;
  renderScene: (i: number) => React.ReactNode;
  /** Default track: every scene in its own Sequence at starts[i]. */
  track: React.ReactNode;
  /** This style's caption for the current frame, already in the band. */
  captions: React.ReactNode;
}

export interface CaptionProps<L> { look: L; phrase: Phrase; /** seconds */ t: number }
export interface SfxCue { file: "impact" | "pop" | "riser" | "sting" | "tick" | "whoosh"; at: number; volume: number }
export interface ContrastPair { fg: string; bg: string; min: number; what: string }

/** One library object (engine/library, beat.objects) in a size x size box. */
export interface ObjectArtProps<L> {
  look: L;
  /** An ICONS name: a library object or a legacy icon. */
  id: string;
  size: number;
  /** Treatment index into art.treatments; scenes pick hash(salt, 1). */
  variant: number;
  /** Frame (scene-local) the entrance starts. */
  at: number;
  /** Seeds the entrance (hash(salt, 2)) and idle (hash(salt, 3)) picks. */
  salt: number;
  /** The beat reads as harm (RISK_RE): the style may ink it in its alarm colour. */
  risk?: boolean;
}

/** One ornament in a w x h box. Ornaments point at, circle, underline,
 * accent or frame words; they never carry words or verdict marks. */
export interface OrnamentArtProps<L> {
  look: L;
  role: OrnamentRole;
  w: number;
  h: number;
  /** Index below art.ornaments[role]; scenes pick hash(salt, 4). */
  variant: number;
  at: number;
  salt: number;
}

/** A style's object library: how it draws library objects and ornaments,
 * and which shared entrances and idles they move with. Optional while the
 * styles adopt it one by one (check-motion ADOPTED). */
export interface StyleArt<L> {
  treatments: readonly string[];
  ornaments: Readonly<Record<OrnamentRole, number>>;
  entrances: readonly Entrance[];
  idles: readonly Idle[];
  /** Frames an object's entrance takes; enterDur + 2 <= -hookEnter. */
  enterDur: number;
  /** The CSS background objects are reviewed on (Gallery). */
  ground: (look: L) => string;
  Object: React.FC<ObjectArtProps<L>>;
  Ornament: React.FC<OrnamentArtProps<L>>;
}

/** A style's paint for the engine's big moves (engine/moves). */
export interface StyleMoves<L> {
  /** Hook openers this style may draw. */
  openers: readonly Opener[];
  /** A broken-off piece of the scene: its opaque body and its edge, over an
   * offset copy (a hard shadow) or wider soft strokes (a glow). */
  shard: (look: L) => { fill: string; edge: string; width: number; drop?: { dx: number; dy: number; color: string }; halo?: { color: string; width: number }[] };
  /** What shows through the gaps; absent = the stage. */
  behind?: (look: L) => string;
  /** One piece of debris in a size x size box, pointing right. Never words. */
  Bit: React.FC<{ look: L; i: number; size: number }>;
  /** The hook's number (one or two lines) over the whole frame and a margin
   * round it. `pops`: each line's scale as it lands (0 = not yet). */
  Giant: React.FC<{ look: L; lines: string[]; pops: number[] }>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface MotionStyle<L = any> {
  id: StyleId;
  deriveLook: (seed: number) => L;
  accentOf: (look: L) => string;
  kindSalt: (look: L) => number;
  /** Negative frame count; the hook must be settled by frame 0. */
  hookEnter: number;
  Stage: React.FC<StageProps<L>>;
  scenes: Record<BeatKind, React.FC<SceneCtx<L>>>;
  Captions: React.FC<CaptionProps<L>>;
  sfxFor: (beat: Beat, look: L) => SfxCue[];
  chromeWords: readonly string[];
  contrastPairs: (look: L) => ContrastPair[];
  /** True when a scene reads fx useVoiceLevel(). Only then does the engine
   * decode the voiceover for levels, so styles that don't use it keep the
   * exact render path they had. */
  usesVoice?: boolean;
  /** The style's object library; absent until the style adopts it. */
  art?: StyleArt<L>;
  /** Paint for the big moves; absent = the style never plays one. */
  moves?: StyleMoves<L>;
}
