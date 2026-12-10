// motion/engine/captions.ts — caption TIMING, shared by every style.
// One phrase at a time: words are packed by a character budget so a phrase
// always fits one line (the style shrinks the font to fit; it never wraps,
// and no word can split — AI_CONTEXT Pain Point 6). How a phrase LOOKS is the
// style's Captions component.
import type { Phrase, Word } from "./types";

export const PHRASE_MAX_CHARS = 24;

export function buildPhrases(words: Word[]): Phrase[] {
  const out: Phrase[] = [];
  let cur: Word[] = [];
  let chars = 0;
  const flush = () => {
    if (cur.length) out.push({ words: cur, start: cur[0].start, end: cur[cur.length - 1].end });
    cur = [];
    chars = 0;
  };
  for (const w of words) {
    const t = w.text.trim();
    if (!t) continue;
    const prev = cur[cur.length - 1];
    const gap = prev ? w.start - prev.end : 0;
    if (cur.length && (chars + 1 + t.length > PHRASE_MAX_CHARS || gap > 0.6)) flush();
    cur.push({ ...w, text: t });
    chars += (cur.length > 1 ? 1 : 0) + t.length;
    if (/[.!?]$/.test(t)) flush();
  }
  flush();
  return out;
}

/** The phrase on screen at time t (seconds), or undefined between phrases. */
export const activePhrase = (phrases: Phrase[], t: number): Phrase | undefined =>
  phrases.find((p, i) => t >= p.start - 0.05 && t < Math.min(p.end + 0.35, phrases[i + 1]?.start ?? Infinity));

/** Word state inside the active phrase. */
export const wordState = (w: Word, t: number): "active" | "spoken" | "ahead" =>
  t >= w.start && t < w.end + 0.08 ? "active" : t >= w.start ? "spoken" : "ahead";
