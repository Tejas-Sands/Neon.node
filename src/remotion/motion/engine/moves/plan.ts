// motion/engine/moves/plan.ts — the big moves: which one fits a beat, when it
// plays, and its geometry. Moves.tsx draws them; a style supplies only paint
// (StyleMoves in types.ts).
//
// Fit before random: an opener is drawn only from those the hook's own
// content can carry. GROUNDING: heroNumber returns the script's characters.
//
// Pure: no React, no DOM, no randomness beyond hash(). Loaded by Node scripts.
import { rankCounterGlyphs } from "../fx/counter";
import { findNumber } from "../parse";
import { clamp, hash } from "../rng";
import { SAFE } from "../safe";
import { EASE, prog } from "../timeline";
import type { Beat, SfxCue, Word } from "../types";

/** shatter: the scene breaks into shards, hangs, and snaps back together.
 *  burst: the story's object flies out through the type, which parts for it.
 *  crash: the camera dives into a letter and crashes back out.
 *  slam: the hook's number slams over the frame, then drops into the type. */
export type Opener = "shatter" | "burst" | "crash" | "slam";
export const OPENERS: readonly Opener[] = ["shatter", "burst", "crash", "slam"];

/** Frames 0..OPEN_AT-1 are the cover, untouched (AI_CONTEXT 4.19). */
export const OPEN_AT = 5;
/** Every opener is over by this frame... */
export const OPEN_END = 40;
/** ...and leaves at least this many to read the headline. Live hooks run 60 to
 * 119 frames (median 95, 36 posts to 2026-12-30): 94% are long enough. */
export const READ_MIN = 30;
/** The frame the slammed number starts to drop into the type, and how far
 * past open every opener has drifted by the time it closes. */
export const SLAM_DROP = 26;
export const HANG = 0.16;
/** The frame each opener's scene is whole again (its landing kick). */
export const OPEN_LAND: Readonly<Record<Opener, number>> = { shatter: 37, burst: 31, crash: 33, slam: 35 };

const SCALE_WORD = /^\s*(hundred|thousand|million|billion|trillion)\b/i;

/** The hook's number as one or two lines ("9", "million"), whole and in the
 * script's own characters; null when it has none that means something alone
 * (names, versions and years are not stats; a bare digit says nothing). */
export function heroNumber(beat: Beat): string[] | null {
  for (const text of [beat.content.head, beat.content.sub]) {
    const n = findNumber(text);
    if (!n) continue;
    const bare = n.sym + n.number;
    const after = text.slice(text.indexOf(bare) + bare.length);
    const word = n.suffix ? null : after.match(SCALE_WORD);
    if (word) return [bare, word[1]];
    if (n.sym || n.suffix || n.number.replace(/\D/g, "").length > 1) return [bare + n.suffix];
  }
  return null;
}

/** The openers this beat can carry, in vocabulary order. */
export function openersFor(beat: Beat): Opener[] {
  if (beat.kind !== "hook" || beat.dur < OPEN_END + READ_MIN) return [];
  const fits: Record<Opener, boolean> = {
    shatter: true,
    burst: beat.objects.main !== null,
    crash: rankCounterGlyphs([beat.content.head]).length > 0,
    slam: heroNumber(beat) !== null,
  };
  return OPENERS.filter((k) => fits[k]);
}

export function pickOpener(beat: Beat, salt: number, allowed: readonly Opener[]): Opener | null {
  const list = openersFor(beat).filter((k) => allowed.includes(k));
  return list.length ? list[Math.min(list.length - 1, Math.floor(hash(salt, 9001) * list.length))] : null;
}

// Gentler than EASE.out/in, whose moves are over in two frames: a big move
// has to be seen moving.
const cubicOut = (t: number) => 1 - (1 - t) ** 3;
const squareIn = (t: number) => t * t;

/** How far an opener is from rest at frame f: 0 at rest, 1 fully open, a
 * little past 1 while it hangs. */
export function partAt(kind: Opener, f: number): number {
  const land = OPEN_LAND[kind];
  if (f < OPEN_AT || f >= land) return 0;
  // [frames to open, frame it starts to close]
  const [open, close] = { shatter: [7, 22], burst: [7, 22], crash: [9, 15], slam: [5, SLAM_DROP] }[kind];
  const out = prog(f, OPEN_AT - 1, OPEN_AT - 1 + open, kind === "crash" || kind === "slam" ? EASE.in : cubicOut);
  const hang = HANG * prog(f, OPEN_AT + open, close, EASE.linear);
  const back = 1 - prog(f, close, land, kind === "crash" ? cubicOut : squareIn);
  return (out + (kind === "crash" ? 0 : hang)) * back;
}

// ---------------------------------------------------------------------------
// The spoken hit
// ---------------------------------------------------------------------------
/** Frames a kick lasts. */
export const KICK = 14;
/** A scene has arrived by this frame; a hit never lands in the last CUT. */
const ARRIVED = 18;
const CUT = 18;

/** 1 on the hit, 0 before it and from KICK frames after it. */
export const kickAt = (f: number, hit: number): number => (hit < 0 || f < hit ? 0 : (1 - clamp((f - hit) / KICK)) ** 3);

const bareWord = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Every moment the narrator says a word this beat shows (4 letters or more):
 * its scene-local frame and the word as spoken, bare of punctuation. The
 * script's own key word first, then the longest. */
export function spokenKeys(beat: Beat, words: Word[], startFrame: number, fps: number): { f: number; word: string }[] {
  const c = beat.content;
  const shown = [c.head, c.badge, c.num?.rest, ...c.items, c.left.body, c.right.body, ...c.data.map((d) => d.label), c.sub, c.kicker];
  const keys = [...new Set(shown.flatMap((s) => (s ?? "").split(/\s+/)).map(bareWord))].filter((w) => w.length >= 4).sort((a, b) => b.length - a.length);
  const lead = bareWord(beat.keyWord ?? "");
  if (lead) keys.unshift(...(keys.includes(lead) ? keys.splice(keys.indexOf(lead), 1) : [lead]));
  return keys.flatMap((key) =>
    words.filter((w) => bareWord(w.text) === key).map((w) => ({ f: Math.round(w.start * fps) - startFrame, word: w.text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "") })),
  );
}

/** The scene-local frame the narrator says the beat's key word: the longest
 * word the beat shows that is spoken once the scene has arrived, outside
 * [busy[0], busy[1]). -1 = none. */
export function spokenHit(beat: Beat, words: Word[], startFrame: number, fps: number, busy: [number, number] = [0, 0]): number {
  // The hook waits until its opener and the landing kick are over.
  const from = beat.kind === "hook" ? OPEN_END + KICK : ARRIVED;
  const key = spokenKeys(beat, words, startFrame, fps).find(({ f }) => f >= from && f <= beat.dur - CUT && (f < busy[0] || f >= busy[1]));
  return key ? key.f : -1;
}

const CUES: Readonly<Record<Opener, SfxCue[]>> = {
  shatter: [{ file: "impact", at: OPEN_AT, volume: 0.36 }, { file: "whoosh", at: 25, volume: 0.24 }, { file: "impact", at: OPEN_LAND.shatter, volume: 0.28 }],
  burst: [{ file: "whoosh", at: OPEN_AT, volume: 0.3 }, { file: "pop", at: OPEN_AT + 4, volume: 0.26 }, { file: "impact", at: OPEN_LAND.burst, volume: 0.28 }],
  crash: [{ file: "whoosh", at: OPEN_AT, volume: 0.3 }, { file: "impact", at: 15, volume: 0.34 }],
  slam: [{ file: "impact", at: OPEN_AT + 4, volume: 0.42 }, { file: "pop", at: OPEN_LAND.slam, volume: 0.26 }],
};

/** The moves' sounds for one beat, on top of the style's own. */
export const moveCues = (opener: Opener | null, hit: number): SfxCue[] => [...(opener ? CUES[opener] : []), ...(hit >= 0 ? [{ file: "tick" as const, at: hit, volume: 0.16 }] : [])];

// ---------------------------------------------------------------------------
// Shards
// ---------------------------------------------------------------------------
export interface Shard {
  /** Convex polygon, stage px. */
  pts: [number, number][];
  /** Its centre: the pivot it turns about. */
  cx: number;
  cy: number;
  /** Where it hangs, px from home, and how it has turned, degrees. */
  dx: number;
  dy: number;
  rot: number;
  rx: number;
  ry: number;
  scale: number;
  /** Degrees a frame it keeps turning while it hangs. */
  spin: number;
  /** Frames it leaves after the first shard, and is home before the last. */
  lag: number;
  lead: number;
}

const COUNT = 20;

/** The frame broken about (cx, cy): Voronoi cells of seeded points, denser
 * near the break, thrown outward from it. The cells tile the frame. */
export function shards(salt: number, cx: number, cy: number): Shard[] {
  const { W, H } = SAFE;
  const seeds = Array.from({ length: COUNT }, (_, i): [number, number] => {
    // Golden-angle spiral with jitter: even spread, never two alike.
    const a = i * 2.39996 + hash(salt, i) * 0.9;
    const r = 70 + 1080 * ((i + 0.5) / COUNT) ** 1.25;
    return [clamp(cx + Math.cos(a) * r * 0.72, 10, W - 10) + hash(salt, i + 50), clamp(cy + Math.sin(a) * r, 10, H - 10) + hash(salt, i + 90)];
  });
  const out: Shard[] = [];
  seeds.forEach(([sx, sy], i) => {
    let poly: [number, number][] = [[0, 0], [W, 0], [W, H], [0, H]];
    seeds.forEach(([ox, oy], j) => {
      if (j === i) return;
      // Keep the side of the bisector nearer to seed i.
      const side = ([x, y]: [number, number]) => (x - ox) ** 2 + (y - oy) ** 2 - (x - sx) ** 2 - (y - sy) ** 2;
      poly = poly.flatMap((p, k): [number, number][] => {
        const q = poly[(k + 1) % poly.length];
        const a = side(p);
        const b = side(q);
        const cut: [number, number][] = a >= 0 !== b >= 0 ? [[p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]] : [];
        return a >= 0 ? [p, ...cut] : cut;
      });
    });
    if (poly.length < 3) return;
    const mx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
    const my = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    const d = Math.max(1, Math.hypot(mx - cx, my - cy));
    const push = 50 + 130 * hash(salt, i + 130) + d * 0.12;
    const turn = (k: number, deg: number) => (hash(salt, i + k) - 0.5) * 2 * deg;
    out.push({ pts: poly, cx: mx, cy: my, dx: ((mx - cx) / d) * push, dy: ((my - cy) / d) * push, rot: turn(170, 15), rx: turn(210, 42), ry: turn(250, 42), scale: 0.92 + 0.3 * hash(salt, i + 290), spin: turn(330, 1.1), lag: Math.min(3, Math.floor(d / 330)), lead: Math.floor(hash(salt, i + 370) * 7) });
  });
  return out;
}
