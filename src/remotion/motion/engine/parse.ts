// motion/engine/parse.ts — lead-number parsing for ticker beats.
import type { NumberParts } from "./types";

/** Split "a $2.5B deal" / "40%" / "3 years in 30s" into its lead number. */
export function parseNumber(text: string): NumberParts | null {
  const m = text.match(/^(.*?)([$€£¥]?)(\d[\d,]*(?:\.\d+)?)(\s?(?:%|x|×|k|K|M|B|bn|GB|TB|MB|ms|s|°C|°F)?)(?![\w])(.*)$/);
  if (!m) return null;
  const lead = m[1].trim();
  // "GPT-5", "M4", "Win11": a digit glued to a word is a name, not a stat.
  if (m[1] && !m[2] && /[A-Za-z\-]$/.test(m[1])) return null;
  // A long phrase before the number means the number is not the headline.
  if (lead.split(/\s+/).filter(Boolean).length > 2) return null;
  return { prefix: (lead ? lead + " " : "") + m[2], number: m[3], suffix: m[4].trim(), rest: m[5].trim() };
}

/** The first stat-like number anywhere in a line ("used 1TB of data" -> 1 +
 * TB), for a hook's hero number. Digits glued to a word or a version
 * ("GPT-5", "M4", "v1.2") or a bare number after a capitalised word ("iPhone
 * 17") are names, and a bare year is a date — skipped. So is half of a pair
 * ("24/7", "10:30", "30-50"): alone it says something else. */
export function findNumber(text: string): { sym: string; number: string; suffix: string } | null {
  const re = /(^|[^\w.,$€£¥/:–-])([$€£¥]?)(\d[\d,]*(?:\.\d+)?)(\s?(?:%|x|×|k|K|M|B|bn|GB|TB|MB|ms|°C|°F)?)(?![\w.]\d|[\w]|[/:–-]\d)/g;
  for (const m of text.matchAll(re)) {
    const [, , sym, number, rawSuffix] = m;
    const suffix = rawSuffix.trim();
    if (!sym && !suffix && /^(19|20)\d\d$/.test(number)) continue;
    // "iPhone 17", "Pixel 10", "Postgres 18": a bare number after a
    // capitalised word is the product's name. (Title-cased counts such as
    // "Sold 10 Million" are skipped too: the cost of the rule, no hero.)
    const before = text.slice(0, (m.index ?? 0) + m[1].length).match(/([A-Za-z][\w'’-]*)\s+$/);
    if (!sym && !suffix && before && /^[A-Z]|[a-z][A-Z]/.test(before[1])) continue;
    return { sym, number, suffix };
  }
  return null;
}
