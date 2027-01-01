// motion/engine/world/type.tsx — fitted type for the world styles.
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every string goes through the
// engine's whole-word fitter and each returned line is ONE nowrap block, so a
// word can never split.
import React from "react";
import type { FaceKey } from "../faces";
import { face, faceCss } from "../fonts";
import { COLUMN_W, SAFE } from "../safe";
import { fitLines, fitOneLine, textWidth, type Fit } from "../text";

export type Role = "display" | "copy" | "label" | "num";
export interface TypeSpec {
  face: FaceKey;
  /** CSS letter-spacing, em. */
  track: number;
  /** Line height, em. */
  lh: number;
  upper?: boolean;
}
export interface TypeLook {
  type: Record<Role, TypeSpec>;
}

/** The content column, px. */
export const COL = {
  x: SAFE.side,
  w: COLUMN_W,
  top: Math.round(SAFE.H * SAFE.top),
  h: Math.round(SAFE.H * (1 - SAFE.bottom)) - Math.round(SAFE.H * SAFE.top),
} as const;

export interface FitOpts {
  maxW: number;
  base: number;
  min?: number;
  maxLines: number;
}
export interface Fitted extends Fit {
  spec: TypeSpec;
  role: Role;
  width: number;
  height: number;
}

const setting = (look: TypeLook, role: Role, text: string) => {
  const spec = look.type[role];
  return { spec, m: face(spec.face).m, str: spec.upper ? text.toUpperCase() : text, tabular: role === "num" };
};

/** `text` in a role, whole words, balanced; with `maxH` the size steps down
 * until the block is no taller. */
export function fit(look: TypeLook, role: Role, text: string, o: FitOpts, maxH = Infinity): Fitted {
  const { spec, m, str, tabular } = setting(look, role, text);
  const floor = o.min ?? 1;
  let base = o.base;
  for (let i = 0; ; i++) {
    const r = fitLines(str, m, { ...o, base, trackingEm: spec.track, tabular });
    const height = r.lines.length * r.size * spec.lh;
    if (height <= maxH || i >= 12 || r.size <= floor) {
      const width = Math.max(0, ...r.lines.map((ln) => textWidth(ln, m, r.size, spec.track, tabular)));
      return { ...r, spec, role, width, height };
    }
    base = Math.max(floor, Math.floor(r.size * Math.min(0.94, maxH / height)));
  }
}

/** One line in a role, as large as `base` allows. */
export function fitOne(look: TypeLook, role: Role, text: string, maxW: number, base: number): Fitted {
  const { spec, m, str, tabular } = setting(look, role, text);
  const line = str.trim().split(/\s+/).filter(Boolean).join(" ");
  const size = fitOneLine(line, m, { maxW, base, trackingEm: spec.track, tabular });
  return { size, lines: line ? [line] : [], spec, role, width: textWidth(line, m, size, spec.track, tabular), height: line ? size * spec.lh : 0 };
}

export const typeCss = (spec: TypeSpec, size: number, role: Role = "display"): React.CSSProperties => ({
  ...faceCss(face(spec.face)),
  fontSize: size,
  lineHeight: `${(size * spec.lh).toFixed(1)}px`,
  letterSpacing: spec.track ? `${spec.track}em` : undefined,
  fontVariantNumeric: role === "num" ? "tabular-nums" : undefined,
  whiteSpace: "nowrap",
});

/** The key word of a statement, by a fixed rule (never by meaning): the first
 * token holding a digit, else the longest word (first on a tie). */
export function keyWordIndex(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const num = words.findIndex((w) => /\d/.test(w));
  if (num >= 0) return num;
  const len = words.map((w) => w.replace(/[^\p{L}\p{N}]/gu, "").length);
  return len.indexOf(Math.max(...len));
}

export interface LinesProps {
  fit: Fitted;
  color: string;
  align?: "left" | "center";
  /** CSS of line i: its arrival. */
  line?: (i: number) => React.CSSProperties;
  /** Word index (among all words) set in `keyCss`, which may paint but never
   * change the word's width. */
  keyWord?: number;
  keyCss?: React.CSSProperties;
  css?: React.CSSProperties;
}

/** Fitted lines, each one whole. */
export const Lines: React.FC<LinesProps> = ({ fit: ft, color, align = "left", line, keyWord = -1, keyCss, css }) => {
  let seen = 0;
  return (
    <div style={{ isolation: "isolate", display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : "flex-start", ...typeCss(ft.spec, ft.size, ft.role), color, ...css }}>
      {ft.lines.map((text, li) => {
        const words = text.split(" ");
        const hit = keyWord - seen;
        seen += words.length;
        const keyed = keyCss && hit >= 0 && hit < words.length;
        return (
          // A key word's block lies under the lines around it.
          <div key={li} style={{ position: "relative", zIndex: keyed ? 0 : 1, ...line?.(li) }}>
            {keyed ? (
              <>
                {words.slice(0, hit).map((w) => `${w} `).join("")}
                <span style={{ display: "inline-block", position: "relative", ...keyCss }}>{words[hit]}</span>
                {words.slice(hit + 1).map((w) => ` ${w}`).join("")}
              </>
            ) : (
              text
            )}
          </div>
        );
      })}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------
const group = (int: string) => int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** A chart value, whole, in the script's own precision. */
export function formatValue(v: number, decimals?: number): string {
  const s = decimals === undefined ? String(Math.abs(v)) : Math.abs(v).toFixed(decimals);
  if (/e/i.test(s)) return String(v);
  const [int, dec] = s.split(".");
  return `${v < 0 ? "-" : ""}${group(int)}${dec ? `.${dec}` : ""}`;
}
export const decimalsOf = (v: number) => (String(Math.abs(v)).split(".")[1] ?? "").replace(/e.*/i, "").length;

/** A meter's share: a percentage or an "/ max" rating reads on its own scale;
 * any other number has no meter (null). */
export function meterShare(number: string, suffix: string): number | null {
  const value = parseFloat(number.replace(/,/g, ""));
  if (suffix === "%" && value >= 0 && value <= 100) return value / 100;
  const max = parseFloat(suffix.match(/^\/\s*(\d[\d,]*(?:\.\d+)?)$/)?.[1].replace(/,/g, "") ?? "");
  return max > 0 && value >= 0 && value <= max ? value / max : null;
}
