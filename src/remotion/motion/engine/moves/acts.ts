// motion/engine/moves/acts.ts — what happens after the hook: one big move (an
// act) inside each scene, and the cuts between scenes. This file decides
// which fits, and when; Acts.tsx and Cuts.tsx draw them.
//
// Fit before random: a move is drawn only from those the scene's own content
// can carry, and none repeats within a video. GROUNDING: every word and number
// returned here is the script's own.
//
// Pure: no React, no DOM, no randomness beyond hash(). Loaded by Node scripts.
import { ICONS } from "../icons";
import { clamp, hash } from "../rng";
import type { Beat, BeatKind, SfxCue, Word } from "../types";
import { KICK, heroNumber, pickOpener, spokenHit, spokenKeys, type Opener } from "./plan";

/** Type acts: the scene's own words, huge. */
export const TYPE = ["heavy", "cylinder", "echo", "texture"] as const;
/** Fact acts: the scene's own number or values, drawn. */
export const FACT = ["crowd", "scale", "fill"] as const;
/** Object acts: the thing the scene is about. */
export const OBJECT = ["assemble", "exploded", "swarm"] as const;
/** Camera acts: the scene itself moves and stays readable. */
export const CAMERA = ["depth", "orbit"] as const;
export type Act = (typeof TYPE)[number] | (typeof FACT)[number] | (typeof OBJECT)[number] | (typeof CAMERA)[number];
export const ACTS: readonly Act[] = [...TYPE, ...FACT, ...OBJECT, ...CAMERA];

export type Cut = "grow" | "morph" | "whip" | "world" | "match" | "flood" | "curl" | "burn";
export const CUTS: readonly Cut[] = ["grow", "morph", "whip", "world", "match", "flood", "curl", "burn"];

/** The script's one-word hint per scene (script_form.py ACTIONS) and the moves
 * it leans toward. It only weights moves that already fit; an unknown or
 * missing word leaves the seeded pick alone. */
export const HINTS: Readonly<Record<string, readonly (Act | Cut | Opener)[]>> = {
  explode: ["exploded", "swarm", "shatter", "burst", "burn"],
  grow: ["crowd", "fill", "scale", "heavy", "slam", "grow", "flood"],
  reveal: ["assemble", "texture", "burst", "crash", "curl", "morph"],
  compare: ["scale", "cylinder", "orbit", "match", "whip"],
  collapse: ["exploded", "heavy", "shatter", "crash", "burn", "world"],
  calm: ["depth", "orbit"],
};
const HINT_WEIGHT = 5;
/** How often a hinted opener wins outright. */
const HINT_SHARE = 0.75;
const hintsOf = (beat: Beat): readonly (Act | Cut | Opener)[] => (beat.hint && Object.hasOwn(HINTS, beat.hint) ? HINTS[beat.hint] : []);

const familyOf = (a: Act): readonly Act[] => [TYPE, FACT, OBJECT, CAMERA].find((f) => (f as readonly Act[]).includes(a))!;
const isCamera = (a: Act) => (CAMERA as readonly Act[]).includes(a);

/** Frames an act takes; a covering one hides the scene, a camera one does not. */
export const lenOf = (a: Act): number => (isCamera(a) ? 36 : 34);
/** [first frame it may start, frames it leaves after it]. A covering act waits
 * until the scene has arrived (18) and been read (30). */
const windowOf = (a: Act): [number, number] => (isCamera(a) ? [26, 16] : [48, 24]);
/** Scenes that fill in over their first half are covered only after it. */
const FILLS: readonly BeatKind[] = ["versus", "gates", "bars"];
/** Never touched: the hook has its opener; a quiz's options, countdown and
 * answer and the closing logo must stay on screen. */
const QUIET: readonly BeatKind[] = ["hook", "options", "reveal", "dial", "logo"];

/** What a style can take. */
export interface Allow {
  openers: readonly Opener[];
  cuts: readonly Cut[];
  /** Its headline face stretches over more than one weight. */
  flex: boolean;
}

/** The scene's number as one or two lines, in the script's own characters. */
export function statOf(beat: Beat): string[] | null {
  const n = beat.content.num;
  if (n) {
    const main = n.prefix.replace(/^.*\s/, "") + n.number + n.suffix;
    const rest = n.rest.split(/\s+/).filter(Boolean);
    return rest.length && rest.length <= 2 && n.rest.length <= 14 ? [main, n.rest] : [main];
  }
  return heroNumber(beat);
}

/** "40% faster" and "up 40%" are changes, not 40 parts of 100. */
const CHANGE_RE = /\b(more|less|fewer|extra|faster|slower|quicker|cheaper|pricier|higher|lower|bigger|smaller|larger|longer|shorter|better|worse|stronger|weaker|lighter|up|down|over|above|below|ris\w*|rose|jump\w*|gr[eo]w\w*|growth|gain\w*|increas\w*|decreas\w*|drop\w*|fell|fall\w*|cut\w*|sav\w*|discount\w*|off|boost\w*|surg\w*|soar\w*|shr[aiu]nk\w*|improv\w*|than|return\w*|interest|inflation)\b/i;

/** N when the scene's number is N% of a whole, else null. */
export function shareOf(beat: Beat): number | null {
  const stat = statOf(beat);
  const m = stat?.[0].match(/^(\d+(?:\.\d+)?)%$/);
  if (!m) return null;
  const n = Number(m[1]);
  const c = beat.content;
  const said = [c.num?.prefix, c.num?.rest, c.head, c.sub, c.kicker].join(" ");
  return n > 0 && n <= 100 && !CHANGE_RE.test(said) ? n : null;
}

/** The two values worth comparing in size, small then big, else null. */
export function pairOf(beat: Beat): [{ label: string; value: number }, { label: string; value: number }] | null {
  if (beat.withholdUntil >= 0 || beat.leaderLabel) return null;
  const rows = beat.content.data.filter((d) => d.label && d.value > 0).sort((a, b) => a.value - b.value);
  if (rows.length < 2 || rows.length !== beat.content.data.length) return null;
  const small = rows[0];
  const big = rows[rows.length - 1];
  return big.value / small.value >= 1.5 ? [small, big] : null;
}

/** Longest line that still reads on the drum. */
const DRUM_MAX = 30;

/** The scene's own short lines, each once, for the drum. */
export function drumLines(beat: Beat): string[] {
  const c = beat.content;
  const all = [c.head, ...c.items, c.left.body, c.right.body, c.sub, ...c.data.map((d) => d.label), c.left.label, c.right.label, c.kicker];
  return [...new Set(all.map((s) => s.trim()).filter((s) => s.length > 1 && s.length <= DRUM_MAX && s !== "???"))].slice(0, 6);
}

/** The acts this scene can carry, timing aside, in vocabulary order. */
export function actsFor(beat: Beat, allow: Allow): Act[] {
  if (QUIET.includes(beat.kind) || beat.withholdUntil >= 0 || beat.leaderLabel) return [];
  const main = beat.objects.main;
  const fits: Record<Act, boolean> = {
    heavy: allow.flex,
    cylinder: drumLines(beat).length >= 3,
    echo: true,
    texture: true,
    crowd: statOf(beat) !== null,
    scale: pairOf(beat) !== null,
    fill: shareOf(beat) !== null,
    assemble: main !== null,
    exploded: main !== null && (ICONS[main]?.length ?? 0) >= 3,
    swarm: main !== null,
    depth: true,
    orbit: true,
  };
  return ACTS.filter((a) => fits[a]);
}

/** The cuts that fit between two scenes, in vocabulary order. */
export function cutsFor(from: Beat, to: Beat, allow: Allow): Cut[] {
  const quiz: readonly BeatKind[] = ["options", "dial", "reveal"];
  // An answer is never pre-empted, and a scene must outlast its own cut.
  if (quiz.includes(from.kind) || quiz.includes(to.kind) || to.dur < 50) return [];
  const a = from.objects.main;
  const b = to.objects.main;
  const open = from.withholdUntil < 0 && !from.leaderLabel;
  const fits = (c: Cut) => (c === "grow" ? from.kind === "bars" && open && from.content.data.length >= 2 && from.content.data.every((d) => d.value >= 0) : c === "morph" ? a !== null && b !== null && a !== b : true);
  return CUTS.filter((c) => allow.cuts.includes(c) && fits(c));
}

export interface ActPlan {
  kind: Act;
  /** Scene-local frame it starts. */
  at: number;
  /** Type acts: the word shown, as the narrator says it. Else "". */
  word: string;
}
export interface BeatMoves {
  opener: Opener | null;
  act: ActPlan | null;
  /** Scene-local frame of the small spoken hit, -1 for none. */
  hit: number;
  /** The cut out of this scene, null = the style's own. */
  cut: Cut | null;
}

/** A word needs this many frames to fly in, so it lands as it is spoken. */
export const LEAD = 5;

/** When an act can play in this scene, null when it cannot. */
function timeAct(kind: Act, beat: Beat, keys: { f: number; word: string }[], r: number): ActPlan | null {
  const [first, after] = windowOf(kind);
  const from = isCamera(kind) || !FILLS.includes(beat.kind) ? first : Math.max(first, Math.round(beat.dur * 0.5));
  const to = beat.dur - after - lenOf(kind);
  if (to < from) return null;
  const spoken = keys.find((k) => k.f - LEAD >= from && k.f - LEAD <= to);
  if ((TYPE as readonly Act[]).includes(kind) && kind !== "cylinder") return spoken ? { kind, at: spoken.f - LEAD, word: spoken.word } : null;
  return { kind, at: spoken ? spoken.f - LEAD : from + Math.round((to - from) * (0.25 + 0.4 * r)), word: "" };
}

const weighted = <T,>(list: readonly T[], weight: (t: T) => number, r: number): T | null => {
  const total = list.reduce((s, t) => s + weight(t), 0);
  let left = r * total;
  for (const t of list) {
    left -= weight(t);
    if (left < 0) return t;
  }
  return list.length ? list[list.length - 1] : null;
};

/** Share of scene changes that get a big cut; the rest keep the style's own. */
const CUT_SHARE = 0.7;

/** The whole video's moves. A move that few scenes can carry (a fact, a cut
 * on a shared object) is preferred where it fits. */
export function planMoves(beats: Beat[], starts: number[], words: Word[], fps: number, salt: number, allow: Allow): BeatMoves[] {
  const used = new Set<Act | Cut>();
  let last: Act | null = null;
  return beats.map((beat, i) => {
    const r = (k: number) => hash(salt, 9100 + i * 10 + k);
    const keys = spokenKeys(beat, words, starts[i], fps);
    const hinted = hintsOf(beat);
    const lean = (m: Act | Cut) => (hinted.includes(m) ? HINT_WEIGHT : 1);
    const options = actsFor(beat, allow)
      .filter((a) => !used.has(a) && (beat.hint !== "calm" || isCamera(a)))
      .flatMap((a) => timeAct(a, beat, keys, r(1)) ?? []);
    const worth = (p: ActPlan) => ((FACT as readonly Act[]).includes(p.kind) ? 6 : isCamera(p.kind) ? 0.6 : 1) * (last && familyOf(last).includes(p.kind) ? 0.2 : 1) * lean(p.kind);
    const act = weighted(options, worth, r(0));
    if (act) used.add((last = act.kind));
    const next = beats[i + 1];
    const cuts = next && r(2) < CUT_SHARE ? cutsFor(beat, next, allow).filter((c) => !used.has(c)) : [];
    const cut = weighted(cuts, (c) => (c === "grow" ? 8 : c === "morph" ? 2 : 1) * lean(c), r(3));
    if (cut) used.add(cut);
    const wanted = allow.openers.filter((o) => hinted.includes(o));
    return {
      opener: (hash(salt, 9002) < HINT_SHARE ? pickOpener(beat, salt, wanted) : null) ?? pickOpener(beat, salt, allow.openers),
      act,
      hit: spokenHit(beat, words, starts[i], fps, act ? [act.at - KICK, act.at + lenOf(act.kind) + KICK] : undefined),
      cut,
    };
  });
}

/** Each cut's window, in frames from the scene change. Those that start before
 * it cover the frame by 0 and uncover it after. */
export const CUT_SPAN: Readonly<Record<Cut, [number, number]>> = { grow: [-14, 13], morph: [-9, 17], whip: [0, 11], world: [0, 21], match: [0, 14], flood: [-8, 14], curl: [0, 15], burn: [0, 17] };

/** The sounds of the cuts into and out of a scene, scene-local. The style's own
 * whoosh already marks the change: these add the paint arriving, and the
 * landing. */
export const cutCues = (into: Cut | null, out: Cut | null, dur: number): SfxCue[] => [
  ...(into ? [{ file: into === "morph" ? ("pop" as const) : ("impact" as const), at: CUT_SPAN[into][1] - 5, volume: 0.2 }] : []),
  ...(out && CUT_SPAN[out][0] < 0 ? [{ file: "whoosh" as const, at: dur + CUT_SPAN[out][0], volume: 0.24 }] : []),
];

/** How far an act is in at scene frame f: 0 outside its window, 1 through its
 * middle, with `edge` frames each way. */
export const actAt = (at: number, len: number, f: number, edge = 7): number => clamp(Math.min(f - at, at + len - 1 - f) / edge);

const ACT_CUE: Readonly<Partial<Record<Act, SfxCue["file"]>>> = { depth: "whoosh", orbit: "whoosh", swarm: "pop", assemble: "pop", exploded: "pop" };

/** The sounds of a scene's act, scene-local. */
export const actCues = (act: ActPlan | null): SfxCue[] => (act ? [{ file: "whoosh", at: act.at, volume: 0.24 }, ...(isCamera(act.kind) ? [] : [{ file: ACT_CUE[act.kind] ?? "impact", at: act.at + LEAD, volume: 0.28 }])] : []);
