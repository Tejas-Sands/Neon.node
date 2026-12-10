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
