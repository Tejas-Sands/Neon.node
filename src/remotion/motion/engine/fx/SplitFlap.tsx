// ============================================================================
// engine/fx/SplitFlap.tsx — ported from Poster's ticker (styles/poster/
// scenes.tsx; Poster keeps its own copy). The number on a row of split-flap
// cards: cards count up to the script's digits and lock left to right; the
// settled string is the script's own, formatting included. A currency sign
// and the suffix sit beside the row at half size.
//
// The row only: a non-currency prefix (flapSpec(...).lead) is the caller's
// to set, above the row or wherever its layout wants it.
// ============================================================================
import React from "react";
import { useCurrentFrame } from "remotion";
import { face as loadFace, faceCss, type Face, type FaceKey } from "../fonts";
import { textWidth, WIDTH_MARGIN } from "../text";
import { EASE, prog } from "../timeline";
import type { NumberParts } from "../types";

const emW = (text: string, f: Face) => textWidth(text, f.m, 1) / WIDTH_MARGIN;
const capTop = (f: Face, size: number) => size * (0.5 + (f.m.asc - f.m.desc) / 2 - f.m.cap);
const wipeTop = (p: number): string | undefined => (p >= 1 ? undefined : `inset(0 0 ${((1 - p) * 100).toFixed(3)}% 0)`);

/** One nowrap line in a box exactly as tall as its capitals, sliding up into
 * a mask while p < 1 (Poster's CapLine, single-line subset). */
const CapLine: React.FC<{ text: string; f: Face; size: number; color: string; width: number; align?: "left" | "centre"; p?: number }> = ({
  text,
  f,
  size,
  color,
  width,
  align = "left",
  p = 1,
}) => {
  if (!text) return null;
  const capH = f.m.cap * size;
  const padT = size * 0.34;
  const padB = size * 0.27;
  const padX = Math.ceil(size * 0.08);
  const maskH = capH + padT + padB;
  return (
    <div style={{ position: "relative", width, height: capH, flexShrink: 0 }}>
      <div style={{ position: "absolute", left: -padX, right: -padX, top: -padT, bottom: -padB, overflow: "hidden" }}>
        <div
          style={{
            position: "absolute",
            left: padX,
            top: padT - capTop(f, size),
            width,
            whiteSpace: "nowrap",
            ...faceCss(f),
            fontSize: size,
            lineHeight: 1,
            fontVariantLigatures: "none",
            color,
            textAlign: align === "centre" ? "center" : "left",
            transform: p >= 1 ? undefined : `translateY(${(1 - p) * maskH}px)`,
          }}
        >
          {text}
        </div>
      </div>
    </div>
  );
};

export interface FlapSpec {
  /** Digit font size. */
  size: number;
  cells: { ch: string; digit: boolean; w: number }[];
  /** Card height. */
  ch: number;
  gap: number;
  sym: string;
  suffix: string;
  /** The prefix minus a currency sign: not drawn by SplitFlap. */
  lead: string;
  unit: number;
  unitGap: number;
  width: number;
}

const CURRENCY = /[$€£¥]\s*$/;

/** Card geometry for a number, solved to fit maxW x maxH. */
export function flapSpec(num: NumberParts, f: Face, wide: boolean, maxW: number, maxH: number, upper = true): FlapSpec {
  const up = (s: string) => (upper ? s.toUpperCase() : s);
  const cur = num.prefix.match(CURRENCY);
  const sym = cur ? cur[0].trim() : "";
  const lead = up((cur ? num.prefix.slice(0, cur.index) : num.prefix).trim());
  const suffix = up(num.suffix.trim());
  const toks = (num.number.match(/\d|\D/g) ?? []).map((ch) => ({ ch, digit: /\d/.test(ch) }));
  // Everything in em of the digit size, then solved for the measure.
  const cw = f.m.dig / (wide ? 0.86 : 0.74);
  const widths = toks.map((t) => (t.digit ? cw : Math.max(emW(t.ch, f) * 1.7, cw * 0.34)));
  const gap = cw * 0.07;
  const unitK = 0.5;
  const unitGap = cw * 0.16;
  const unitsEm = (sym ? emW(sym, f) * unitK + unitGap : 0) + (suffix ? emW(suffix, f) * unitK + unitGap : 0);
  const rowEm = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, toks.length - 1) + unitsEm;
  const chEm = Math.max(f.m.cap / 0.64, cw * 1.3);
  const size = Math.max(1, Math.min(maxW / rowEm, maxH / chEm));
  return {
    size,
    cells: toks.map((t, i) => ({ ...t, w: widths[i] * size })),
    ch: chEm * size,
    gap: gap * size,
    sym,
    suffix,
    lead,
    unit: unitK * size,
    unitGap: unitGap * size,
    width: rowEm * size,
  };
}

/** One card of the board. While it flips, the card is split across the
 * middle: the upper half shows this frame's glyph and the lower half the
 * previous frame's, so the halves disagree for a frame (the flap). Once the
 * digit locks the split closes and the card is one solid block. */
const FlapCard: React.FC<{ top: string; bottom: string; f: Face; size: number; w: number; h: number; bg: string; fg: string; ground: string; p: number; open: boolean }> = ({
  top,
  bottom,
  f,
  size,
  w,
  h,
  bg,
  fg,
  ground,
  p,
  open,
}) => {
  const capH = f.m.cap * size;
  const y = (h - capH) / 2;
  const split = open ? Math.max(3, Math.round(h * 0.022)) : 0;
  const half = (h - split) / 2;
  const glyph = (ch: string, shift: number) => (
    <div style={{ position: "absolute", left: 0, top: y - shift }}>
      <CapLine text={ch} f={f} size={size} color={fg} width={w} align="centre" />
    </div>
  );
  const notch = Math.max(4, Math.round(w * 0.05));
  return (
    <div style={{ position: "relative", width: w, height: h, flexShrink: 0, clipPath: wipeTop(p) }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: w, height: half + (open ? 0 : 1), background: bg, overflow: "hidden" }}>{glyph(top, 0)}</div>
      <div style={{ position: "absolute", left: 0, top: half + split, width: w, height: half, background: bg, overflow: "hidden" }}>{glyph(bottom, half + split)}</div>
      {open && <div style={{ position: "absolute", left: 0, top: half - notch, width: notch, height: split + 2 * notch, background: ground }} />}
      {open && <div style={{ position: "absolute", right: 0, top: half - notch, width: notch, height: split + 2 * notch, background: ground }} />}
    </div>
  );
};

export interface SplitFlapProps {
  num: NumberParts;
  face: FaceKey;
  maxW: number;
  maxH: number;
  /** Wide cards (Poster: look.width === "wide"). */
  wide?: boolean;
  /** Card, glyph, and the ground showing through the hinge notches. */
  bg: string;
  fg: string;
  ground: string;
  /** Currency sign and suffix colour. */
  unitColor: string;
  /** Scene enter frame, and the scene's length (the last card locks by 40% of it). */
  at: number;
  dur: number;
  /** Card-to-card entrance stagger (Poster: 2) and the entrance unit (Poster: 8). */
  stag?: number;
  u?: number;
  /** First lock after `at` (Poster: 12) and frames between locks (Poster: 3). */
  firstLock?: number;
  lockStep?: number;
  /** Upper-case the sign, suffix and lead (Poster: true). */
  upper?: boolean;
}

/** Frame (scene-local) the last card locks, for a sound cue. */
export const splitFlapLockAt = (dur: number, number: string, firstLock = 12, lockStep = 3): number => {
  const digits = (number.match(/\d/g) ?? []).length;
  return Math.max(firstLock, Math.min(firstLock + (digits - 1) * lockStep, Math.round(dur * 0.4) - 8));
};

export const SplitFlap: React.FC<SplitFlapProps> = ({ num, face, maxW, maxH, wide = false, bg, fg, ground, unitColor, at, dur, stag = 2, u = 8, firstLock = 12, lockStep = 3, upper = true }) => {
  const frame = useCurrentFrame();
  const f = loadFace(face);
  const flap = React.useMemo(() => flapSpec(num, f, wide, maxW, maxH, upper), [num, f, wide, maxW, maxH, upper]);
  const inU = (at0: number) => prog(frame, at0, at0 + u, EASE.out);
  const digits = flap.cells.filter((x) => x.digit).length;
  // Cards lock left to right; the last by about 40% of the scene.
  const first = at + firstLock;
  const last = Math.max(first, Math.min(first + (digits - 1) * lockStep, at + Math.round(dur * 0.4) - 8));
  const settleOf = (j: number) => (digits <= 1 ? first : Math.round(first + ((last - first) * j) / (digits - 1)));
  const shown = (target: number, settle: number, fr: number) => {
    if (fr >= settle) return target;
    const left = Math.ceil((settle - fr) / 2);
    return (((target - left) % 10) + 10) % 10;
  };
  let d = -1;
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", alignItems: "flex-start", height: flap.ch, flexShrink: 0 }}>
      {flap.sym && (
        <div style={{ marginRight: flap.unitGap }}>
          <CapLine text={flap.sym} f={f} size={flap.unit} color={unitColor} width={Math.ceil(emW(flap.sym, f) * flap.unit) + 2} p={inU(at + stag)} />
        </div>
      )}
      {flap.cells.map((cell, i) => {
        const p = inU(at + stag + i * stag);
        const common = { f, size: flap.size, w: cell.w, h: flap.ch, bg, fg, ground, p };
        if (!cell.digit)
          return (
            <div key={i} style={{ marginLeft: i ? flap.gap : 0 }}>
              <FlapCard top={cell.ch} bottom={cell.ch} open={frame < last + 2} {...common} />
            </div>
          );
        d++;
        const settle = settleOf(d);
        const target = Number(cell.ch);
        return (
          <div key={i} style={{ marginLeft: i ? flap.gap : 0 }}>
            <FlapCard top={String(shown(target, settle, frame))} bottom={String(shown(target, settle, frame - 1))} open={frame < settle + 2} {...common} />
          </div>
        );
      })}
      {flap.suffix && (
        <div style={{ marginLeft: flap.unitGap }}>
          <CapLine text={flap.suffix} f={f} size={flap.unit} color={unitColor} width={Math.ceil(emW(flap.suffix, f) * flap.unit) + 2} p={inU(at + u)} />
        </div>
      )}
    </div>
  );
};
