// styles/terminal/tape.ts — the print schedule. Pure: no React, no Remotion.
//
// A scene describes what the machine prints, in order, on a Tape: typed runs
// (constant characters per frame), whole lines and pauses. If the schedule
// would run past the scene's readability deadline the whole tape is scaled
// down, so long text simply types faster — the rate stays constant, nothing
// eases, and every scene is fully printed in time to be read.
import { BLINK } from "./look";

export interface Span {
  /** First frame anything of this run is on screen. */
  at: number;
  /** Frame at which the run is complete. */
  end: number;
  /** Characters (or cells, steps) in the run. */
  n: number;
  /** The cursor rides this run. */
  caret: boolean;
}

export class Tape {
  private t: number;
  private readonly start: number;
  private readonly spans: Span[] = [];

  constructor(start: number) {
    this.start = start;
    this.t = start;
  }

  /** `n` characters typed over `frames` frames; the cursor rides it. */
  type(n: number, frames: number, caret = true): Span {
    const len = n > 0 ? Math.max(1, frames) : 0;
    const s: Span = { at: this.t, end: this.t + len, n: Math.max(0, n), caret: caret && n > 0 };
    this.spans.push(s);
    this.t += len;
    return s;
  }

  /** Something printed whole (a line, a frame, a tag); then `frames` pass. */
  line(frames: number): Span {
    const s: Span = { at: this.t, end: this.t, n: 1, caret: false };
    this.spans.push(s);
    this.t += Math.max(0, frames);
    return s;
  }

  /** `n` steps, one every `per` frames (bar cells, list rows, counts). */
  steps(n: number, per: number): Span {
    const s: Span = { at: this.t, end: this.t + Math.max(0, n) * per, n: Math.max(0, n), caret: false };
    this.spans.push(s);
    this.t = s.end;
    return s;
  }

  /** A run that starts now and plays ALONGSIDE what follows (the print head
   * does not wait for it). */
  fork(n: number, frames: number): Span {
    const s: Span = { at: this.t, end: this.t + Math.max(0, frames), n: Math.max(0, n), caret: false };
    this.spans.push(s);
    return s;
  }

  wait(frames: number): void {
    this.t += Math.max(0, frames);
  }

  /** Move the print head to an absolute frame (never backwards). */
  jump(frame: number): void {
    this.t = Math.max(this.t, frame);
  }

  get now(): number {
    return this.t;
  }

  /** Scale the whole schedule so it ends by `deadline`. */
  fit(deadline: number): void {
    const total = this.t - this.start;
    const avail = deadline - this.start;
    if (total <= avail || total <= 0 || avail <= 0) return;
    const k = avail / total;
    for (const s of this.spans) {
      s.at = Math.floor(this.start + (s.at - this.start) * k);
      s.end = Math.max(s.at, Math.ceil(this.start + (s.end - this.start) * k));
    }
    this.t = deadline;
  }

  /** The run the cursor is on at frame f: the last caret run that has begun. */
  owner(f: number): Span | null {
    let best: Span | null = null;
    for (const s of this.spans) if (s.caret && s.at <= f) best = s;
    return best;
  }
}

/** A run that was complete before the scene began. */
export const DONE: Span = { at: -9999, end: -9999, n: 0, caret: false };

/** Has this run started? */
export const on = (s: Span, f: number) => f >= s.at;

/** Characters / cells / steps of the run shown at frame f (whole numbers). */
export const shown = (s: Span, f: number, n = s.n): number => {
  if (f < s.at) return 0;
  const len = s.end - s.at;
  if (len <= 0 || f >= s.end - 1) return n;
  return Math.min(n, Math.ceil(((f - s.at + 1) / len) * n));
};

/** 0..1 progress of a run, in whole frame steps. */
export const frac = (s: Span, f: number): number => {
  if (f < s.at) return 0;
  const len = s.end - s.at;
  return len <= 0 ? 1 : Math.min(1, (f - s.at + 1) / len);
};

/** Cursor state for a run: solid while it types, blinking where it rests.
 * A run that finished before frame 0 blinks from frame 0, so the cover
 * always shows the cursor. */
export const caretOn = (tape: Tape, s: Span, f: number): boolean => {
  if (tape.owner(f) !== s) return false;
  if (f < s.end) return true;
  return Math.floor((f - Math.max(s.end, 0)) / BLINK) % 2 === 0;
};

/** Frames a run of `n` characters takes at `cpf`, kept inside [min, max]. */
export const typeFrames = (n: number, cpf: number, min: number, max: number): number =>
  n <= 0 ? 0 : Math.max(min, Math.min(max, Math.ceil(n / cpf)));

// ---------------------------------------------------------------------------
// Numbers. A script number is counted up to, then shown EXACTLY as written.
// ---------------------------------------------------------------------------
const isDigit = (ch: string) => ch >= "0" && ch <= "9";

/** The script's number string mid-count: same shape (separators, decimals,
 * width) with the digits of about `p` x the target. Returns the string and how many
 * leading characters are still padding zeros. At p >= 1 it is the script's
 * string, untouched. */
export function countString(target: string, p: number, jitter = 0): { text: string; pad: number } {
  if (p >= 1) return { text: target, pad: 0 };
  let digits = "";
  for (const ch of target) if (isDigit(ch)) digits += ch;
  if (!digits.length || digits.length > 15) return { text: target, pad: 0 };
  // `jitter` (0..1) holds the value a little below p x target, so a round
  // target does not count through values that look like finished figures.
  const goal = Number(digits);
  const at = Math.floor(goal * Math.max(0, p));
  const value = Math.max(0, Math.min(goal, at - Math.floor(Math.min(at, goal * 0.04) * Math.max(0, Math.min(1, jitter)))));
  const padded = String(value).padStart(digits.length, "0");
  let out = "";
  let di = 0;
  for (const ch of target) out += isDigit(ch) ? padded[di++] : ch;
  // Leading padding: zeros (and the separators between them) before the
  // first significant digit, never past the last integer digit.
  const lead = digits.length - String(value).length;
  let pad = 0;
  let seen = 0;
  for (const ch of out) {
    if (isDigit(ch)) {
      if (seen >= lead) break;
      seen++;
    }
    pad++;
  }
  // Keep at least one digit before a decimal point lit ("0.4", not ".4").
  const dot = out.indexOf(".");
  const lastInt = dot >= 0 ? dot - 1 : out.length - 1;
  return { text: out, pad: Math.min(pad, Math.max(0, lastInt)) };
}

/** A chart value as the script gave it; thousands separators from 10,000 up
 * (grouping only — never rounded, abbreviated or re-united). */
export function formatValue(v: number): string {
  if (!Number.isFinite(v)) return "";
  const raw = String(v);
  if (/e/i.test(raw)) return raw;
  const neg = raw.startsWith("-");
  const [int, dec] = (neg ? raw.slice(1) : raw).split(".");
  const grouped = int.length >= 5 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : int;
  return (neg ? "-" : "") + grouped + (dec ? "." + dec : "");
}

/** Decimal places a number was written with. */
export const decimalsOf = (v: number): number => {
  const raw = String(v);
  if (/e/i.test(raw)) return 0;
  const i = raw.indexOf(".");
  return i < 0 ? 0 : raw.length - i - 1;
};
