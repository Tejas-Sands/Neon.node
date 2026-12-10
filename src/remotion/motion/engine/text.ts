// motion/engine/text.ts — the line fitter shared by every new style.
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): display text is never left to CSS
// wrapping. fitLines() packs WHOLE words into explicit lines and shrinks the
// size until every line fits; a style renders each returned line as one
// `whiteSpace: "nowrap"` block. A word can therefore never split, by
// construction.
//
// Widths come from measured glyph advances (fontMetrics.ts, generated from
// the real font files), not from an average-letter guess — which is what
// lets condensed, wide, serif, mono and script faces share one fitter. Sums
// ignore kerning (it only tightens) and carry a 3% margin.
//
// Pure: no React, no DOM.
import { CHARSET, FONT_METRICS } from "./fontMetrics";

export interface FaceMetrics {
  /** Advance per character, em. */
  adv: Record<string, number>;
  /** Advance assumed for an unmeasured character, em. */
  def: number;
  /** Width of a digit under tabular-nums, em. */
  dig: number;
  cap: number;
  xh: number;
  asc: number;
  desc: number;
}

/** Safety margin on every measured width. */
export const WIDTH_MARGIN = 1.03;

const cache = new Map<string, FaceMetrics>();

/** Metrics for a face key from faces.ts. Throws on an unmeasured face — run
 * scripts/measure-fonts.py after adding one. */
export function metricsOf(key: string): FaceMetrics {
  const hit = cache.get(key);
  if (hit) return hit;
  const raw = FONT_METRICS[key];
  if (!raw) throw new Error(`no font metrics for "${key}" — run scripts/measure-fonts.py`);
  const adv: Record<string, number> = {};
  const chars = Array.from(CHARSET);
  chars.forEach((ch, i) => {
    if (raw.a[i] >= 0) adv[ch] = raw.a[i] / 1000;
  });
  const m: FaceMetrics = { adv, def: raw.def, dig: raw.dig, cap: raw.cap, xh: raw.xh, asc: raw.asc, desc: raw.desc };
  cache.set(key, m);
  return m;
}

const isDigit = (ch: string) => ch >= "0" && ch <= "9";

/** Width of `text` at 1px font size (em units), tracking included, no margin. */
function emWidth(text: string, m: FaceMetrics, trackingEm: number, tabular: boolean): number {
  let w = 0;
  let n = 0;
  for (const ch of text) {
    const a = tabular && isDigit(ch) ? m.dig : m.adv[ch];
    w += a === undefined ? m.def : a;
    n++;
  }
  // CSS letter-spacing is added after every character, the last included.
  return w + n * trackingEm;
}

/** Rendered width in px of one unbroken run, with the safety margin. */
export function textWidth(text: string, m: FaceMetrics, sizePx: number, trackingEm = 0, tabular = false): number {
  return emWidth(text, m, trackingEm, tabular) * sizePx * WIDTH_MARGIN;
}

export interface FitOptions {
  /** Width the block must fit, px. */
  maxW: number;
  /** Preferred (largest) font size, px. */
  base: number;
  /** Smallest size to try before allowing extra lines. Default 40% of base.
   * A single word wider than maxW at `min` still shrinks further: fitting
   * always wins over the floor. */
  min?: number;
  maxLines: number;
  /** CSS letter-spacing in em. */
  trackingEm?: number;
  /** Even out line lengths (no orphan last word). Default true. */
  balance?: boolean;
  /** Digits are rendered with tabular-nums. */
  tabular?: boolean;
}

export interface Fit {
  size: number;
  /** Whole-word lines; render each as one nowrap block. */
  lines: string[];
}

const splitWords = (text: string) => text.trim().split(/\s+/).filter(Boolean);

/** Greedy pack of whole words at a size; null when a word alone is too wide. */
function pack(words: string[], wordEm: number[], spaceEm: number, size: number, maxW: number): string[] | null {
  const k = size * WIDTH_MARGIN;
  const lines: string[] = [];
  let cur: string[] = [];
  let curW = 0;
  for (let i = 0; i < words.length; i++) {
    const ww = wordEm[i] * k;
    if (ww > maxW) return null;
    const add = cur.length ? spaceEm * k + ww : ww;
    if (cur.length && curW + add > maxW) {
      lines.push(cur.join(" "));
      cur = [words[i]];
      curW = ww;
    } else {
      cur.push(words[i]);
      curW += add;
    }
  }
  if (cur.length) lines.push(cur.join(" "));
  return lines;
}

/** Whole-word line packing with shrink-to-fit. Never splits a word and never
 * returns a line wider than maxW. */
export function fitLines(text: string, m: FaceMetrics, opts: FitOptions): Fit {
  const words = splitWords(text);
  const base = Math.max(1, Math.floor(opts.base));
  if (!words.length) return { size: base, lines: [] };
  const tracking = opts.trackingEm ?? 0;
  const tabular = opts.tabular === true;
  const maxLines = Math.max(1, Math.floor(opts.maxLines));
  const min = Math.max(1, Math.min(base, Math.floor(opts.min ?? base * 0.4)));
  const wordEm = words.map((w) => emWidth(w, m, tracking, tabular));
  const spaceEm = emWidth(" ", m, tracking, tabular);
  const widest = Math.max(...wordEm);

  let size = base;
  let lines: string[] | null = null;
  for (;;) {
    lines = pack(words, wordEm, spaceEm, size, opts.maxW);
    if (lines && lines.length <= maxLines) break;
    if (size <= min) break;
    size = Math.max(min, Math.floor(size * 0.95));
  }
  if (!lines) {
    // A single word is too wide even at `min`: shrink until it fits.
    size = Math.max(1, Math.floor(opts.maxW / (widest * WIDTH_MARGIN)));
    while (size > 1 && widest * size * WIDTH_MARGIN > opts.maxW) size--;
    lines = pack(words, wordEm, spaceEm, size, opts.maxW) ?? words.slice();
  }

  if (opts.balance !== false && lines.length > 1) {
    // The narrowest measure that keeps this size and line count.
    let best = lines;
    for (let w = opts.maxW * 0.96; w > opts.maxW * 0.4; w *= 0.96) {
      const r = pack(words, wordEm, spaceEm, size, w);
      if (!r || r.length !== lines.length) break;
      best = r;
    }
    lines = best;
  }
  return { size, lines };
}

/** Largest size <= base at which `text` fits maxW on ONE line. `min` is the
 * size below which a caller should consider the text unusable; the returned
 * size may be smaller than it, because fitting always wins. */
export function fitOneLine(
  text: string,
  m: FaceMetrics,
  opts: { maxW: number; base: number; min?: number; trackingEm?: number; tabular?: boolean },
): number {
  const line = splitWords(text).join(" ");
  const base = Math.max(1, Math.floor(opts.base));
  if (!line) return base;
  const em = emWidth(line, m, opts.trackingEm ?? 0, opts.tabular === true) * WIDTH_MARGIN;
  let size = Math.min(base, Math.floor(opts.maxW / em));
  while (size > 1 && em * size > opts.maxW) size--;
  return Math.max(1, size);
}
