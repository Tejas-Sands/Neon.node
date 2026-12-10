// explainer/kit.tsx — typographic + UI primitives for the motion-explainer.
//
// TEXT SAFETY (Pain Point 6): display text is never left to CSS wrapping.
// fitLines() packs WHOLE words into explicit lines and shrinks the size until
// the longest word and every line fit; each line renders as one
// `whiteSpace: nowrap` block. A word can therefore never split, by
// construction. Mono body text wraps only between words (normal CSS, no
// break-word) and its untyped remainder is laid out transparently, so typing
// never reflows lines.
import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import type { DisplayFont, MonoFont } from "./fonts";
import { clamp, hash, type EntranceStyle, type ExplainerPalette, type HudStyle } from "./look";
import { ICONS } from "../motion/engine/icons";
import type { NumberParts } from "../motion/engine/types";

export { ICONS, RISK_RE, pickIcon } from "../motion/engine/icons";
export { parseNumber } from "../motion/engine/parse";
export type { NumberParts } from "../motion/engine/types";

export const prog = (f: number, a: number, b: number, ease = Easing.bezier(0.16, 1, 0.3, 1)) =>
  interpolate(f, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
export const backOut = Easing.bezier(0.34, 1.56, 0.64, 1);

/** Decay envelope after the most recent hit. */
export const hitEnv = (f: number, hits: number[], k = 0.16) => {
  let best = Infinity;
  for (const h of hits) if (f >= h) best = Math.min(best, f - h);
  return best === Infinity ? 0 : Math.exp(-best * k);
};

const DIGIT_RE = /\d/;

export interface FitResult {
  size: number;
  lines: string[][];
}

/** Greedy whole-word line packing with shrink-to-fit. */
export function fitLines(text: string, maxW: number, base: number, maxLines: number, charW: number, min = 40): FitResult {
  const first = packLines(text, maxW, base, maxLines, charW, min);
  // Balance: the narrowest measure that keeps the same size and line count
  // (kills orphans like "ANYONE CAN LOG / IN" -> "ANYONE CAN / LOG IN").
  if (first.lines.length < 2) return first;
  let best = first;
  for (let w = maxW * 0.95; w > maxW * 0.45; w *= 0.95) {
    const r = packLines(text, w, first.size, first.lines.length, charW, first.size);
    if (r.size !== first.size || r.lines.length !== first.lines.length) break;
    best = r;
  }
  return best;
}

function packLines(text: string, maxW: number, base: number, maxLines: number, charW: number, min: number): FitResult {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return { size: base, lines: [] };
  const space = 0.32;
  for (let size = base; ; size = Math.floor(size * 0.94)) {
    const wpx = (w: string) => w.length * charW * size;
    const lines: string[][] = [];
    let cur: string[] = [];
    let curW = 0;
    let ok = true;
    for (const w of words) {
      const ww = wpx(w);
      if (ww > maxW) {
        ok = false;
        break;
      }
      const add = cur.length ? space * size + ww : ww;
      if (cur.length && curW + add > maxW) {
        lines.push(cur);
        cur = [w];
        curW = ww;
      } else {
        cur.push(w);
        curW += add;
      }
    }
    if (cur.length) lines.push(cur);
    if ((ok && lines.length <= maxLines) || size <= min) {
      return { size: Math.max(size, min), lines: ok ? lines : words.map((w) => [w]) };
    }
  }
}

/** Big display text that slams in at `at`. Digit tokens take the accent. */
export const Slam: React.FC<{
  text: string;
  at: number;
  font: DisplayFont;
  pal: ExplainerPalette;
  entrance: EntranceStyle;
  maxW?: number;
  base?: number;
  maxLines?: number;
  color?: string;
  align?: "center" | "left";
  /** Words (case-insensitive) to paint in the accent color. */
  accentWords?: string[];
}> = ({ text, at, font, pal, entrance, maxW = 860, base = 170, maxLines = 3, color, align = "center", accentWords = [] }) => {
  const f = useCurrentFrame();
  const upper = text.toUpperCase();
  const fit = fitLines(upper, maxW, base, maxLines, font.charW);
  const acc = new Set(accentWords.map((w) => w.toUpperCase()));
  const p = prog(f, at, at + 10, backOut);
  const ink = color ?? pal.ink;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : "flex-start" }}>
      {fit.lines.map((line, li) => {
        const lp = entrance === "rise" || entrance === "drop" ? prog(f, at + li * 3, at + li * 3 + 10, backOut) : p;
        let transform = "none";
        let blur = 0;
        if (entrance === "scale") {
          transform = `scale(${interpolate(lp, [0, 1], [2.2, 1])})`;
          blur = (1 - clamp(lp)) * 16;
        } else if (entrance === "drop") {
          transform = `translateY(${interpolate(lp, [0, 1], [-120, 0])}px)`;
          blur = (1 - clamp(lp)) * 10;
        } else if (entrance === "stretch") {
          transform = `scale(${interpolate(lp, [0, 1], [1.7, 1])}, ${interpolate(lp, [0, 1], [0.6, 1])})`;
          blur = (1 - clamp(lp)) * 12;
        }
        const lineEl = (
          <div
            style={{
              whiteSpace: "nowrap",
              fontFamily: font.family,
              fontWeight: font.weight,
              fontSize: fit.size,
              lineHeight: font.lineHeight,
              letterSpacing: font.tracking,
              color: ink,
              transform: entrance === "rise" ? `translateY(${interpolate(lp, [0, 1], [105, 0])}%)` : transform,
              filter: blur > 0.3 ? `blur(${blur}px)` : undefined,
              opacity: entrance === "rise" ? 1 : clamp(lp * 3),
              textShadow: `0 0 40px ${pal.bg}`,
            }}
          >
            {line.map((w, wi) => (
              <React.Fragment key={wi}>
                {wi > 0 ? " " : ""}
                <span style={{ color: DIGIT_RE.test(w) || acc.has(w.replace(/[^\w%$]/g, "")) ? pal.accent : undefined }}>{w}</span>
              </React.Fragment>
            ))}
          </div>
        );
        return entrance === "rise" ? (
          <div key={li} style={{ overflow: "hidden", paddingBottom: fit.size * 0.06 }}>
            {lineEl}
          </div>
        ) : (
          <React.Fragment key={li}>{lineEl}</React.Fragment>
        );
      })}
    </div>
  );
};

/** Small uppercase mono label. */
export const Kicker: React.FC<{ children: React.ReactNode; mono: MonoFont; color: string; size?: number; style?: React.CSSProperties }> = ({
  children,
  mono,
  color,
  size = 26,
  style,
}) => (
  <div
    style={{
      fontFamily: mono.family,
      fontWeight: mono.weight,
      fontSize: size,
      letterSpacing: "0.18em",
      textTransform: "uppercase",
      color,
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {children}
  </div>
);

/** Typewriter with a scrambling leading edge; layout is fixed from frame 0. */
export const Typer: React.FC<{
  text: string;
  at: number;
  mono: MonoFont;
  pal: ExplainerPalette;
  cps?: number;
  size?: number;
  maxW?: number;
  align?: "center" | "left";
}> = ({ text, at, mono, pal, cps = 1.6, size = 30, maxW = 820, align = "center" }) => {
  const f = useCurrentFrame();
  if (f < at || !text) return null;
  const n = Math.floor((f - at) * cps);
  const glyphs = "01ABCDEF#%&*<>/";
  const shown = text.slice(0, n);
  const tailLen = n < text.length ? Math.min(3, text.length - n) : 0;
  const tail = Array.from({ length: tailLen }, (_, i) => glyphs[Math.floor(hash(f, i) * glyphs.length)]).join("");
  const rest = text.slice(n + tailLen);
  return (
    <div
      style={{
        fontFamily: mono.family,
        fontWeight: mono.weight,
        fontSize: size,
        lineHeight: 1.35,
        letterSpacing: "0.06em",
        color: pal.mute,
        maxWidth: maxW,
        textAlign: align,
        whiteSpace: "normal",
        overflowWrap: "normal",
        wordBreak: "keep-all",
        textTransform: "uppercase",
      }}
    >
      {shown}
      <span style={{ color: pal.accent }}>{tail}</span>
      <span style={{ color: "transparent" }}>{rest}</span>
    </div>
  );
};

/** Slot-machine number: digits scramble, then lock left to right. */
export const Ticker: React.FC<{
  parts: NumberParts;
  at: number;
  settle: number;
  font: DisplayFont;
  pal: ExplainerPalette;
  size?: number;
  maxW?: number;
}> = ({ parts, at, settle, font, pal, size = 300, maxW = 880 }) => {
  const f = useCurrentFrame();
  // Scramble digit-by-digit inside ONE string (rendered as one nowrap span).
  let di = 0;
  const shown = parts.number.replace(/\d/g, (ch) => {
    const lockAt = settle + di * 3;
    di++;
    if (f >= lockAt) return ch;
    return String(Math.floor(hash(Math.floor(f / 2), di * 13) * 10));
  });
  const full = parts.prefix + parts.number;
  const fitSize = Math.min(size, Math.floor(maxW / Math.max(1, (full.length + parts.suffix.length * 0.5) * font.charW)));
  const p = prog(f, at, at + 9, backOut);
  const locked = f >= settle + di * 3;
  const flash = locked ? hitEnv(f, [settle + di * 3], 0.2) : 0;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        justifyContent: "center",
        whiteSpace: "nowrap",
        fontFamily: font.family,
        fontWeight: font.weight,
        letterSpacing: font.tracking,
        lineHeight: 1,
        transform: `scale(${interpolate(p, [0, 1], [1.6, 1]) * (1 + flash * 0.05)})`,
        opacity: clamp(p * 3),
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {parts.prefix && <span style={{ fontSize: fitSize * 0.55, color: pal.ink, marginRight: fitSize * 0.05 }}>{parts.prefix}</span>}
      <span style={{ fontSize: fitSize, color: locked ? pal.accent : pal.ink, textShadow: `0 0 ${40 + flash * 60}px ${pal.accent}66` }}>{shown}</span>
      {parts.suffix && <span style={{ fontSize: fitSize * 0.45, color: pal.ink, marginLeft: fitSize * 0.04 }}>{parts.suffix}</span>}
    </div>
  );
};

/** Rubber-stamp badge landing at `at`. Single unbroken line. */
export const Stamp: React.FC<{ at: number; text: string; font: DisplayFont; color: string; bg: string; size?: number; rotate: number }> = ({
  at,
  text,
  font,
  color,
  bg,
  size = 110,
  rotate,
}) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const p = prog(f, at, at + 8, backOut);
  const fit = Math.min(size, Math.floor(760 / Math.max(1, text.length * font.charW)));
  return (
    <div
      style={{
        whiteSpace: "nowrap",
        fontFamily: font.family,
        fontWeight: font.weight,
        fontSize: fit,
        lineHeight: 1,
        letterSpacing: font.tracking,
        color,
        border: `${Math.max(6, fit * 0.08)}px solid ${color}`,
        borderRadius: 22,
        padding: `${fit * 0.12}px ${fit * 0.32}px ${fit * 0.16}px`,
        transform: `rotate(${rotate}deg) scale(${interpolate(p, [0, 1], [2.8, 1])})`,
        opacity: clamp(p * 2),
        boxShadow: `0 0 60px ${color}55, inset 0 0 40px ${color}33`,
        textShadow: `0 0 26px ${color}`,
        background: `${bg}cc`,
        textTransform: "uppercase",
      }}
    >
      {text}
    </div>
  );
};

/** Instrument-panel card. */
export const Card: React.FC<{
  pal: ExplainerPalette;
  tone?: "accent" | "alert" | "quiet";
  dim?: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ pal, tone = "quiet", dim = 0, children, style }) => {
  const col = tone === "accent" ? pal.accent : tone === "alert" ? pal.alert : pal.hud;
  return (
    <div
      style={{
        width: 840,
        padding: "30px 40px",
        borderRadius: 28,
        background: `linear-gradient(160deg, ${pal.panel}f2, ${pal.bg}f2)`,
        border: `2px solid ${col}`,
        boxShadow: `0 0 80px ${col}${tone === "quiet" ? "22" : "40"}, 0 30px 80px rgba(0,0,0,.6)`,
        opacity: 1 - dim * 0.55,
        filter: dim > 0.01 ? `saturate(${1 - dim * 0.6})` : undefined,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

export const Check: React.FC<{ size?: number; color: string; draw?: number; stroke?: number }> = ({ size = 80, color, draw = 1, stroke = 2.4 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="m4 12.5 5 5L20 6" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - clamp(draw)} />
  </svg>
);

/** Line icon that draws itself on; optional alert-colored crack after `crackAt`. */
export const DrawIcon: React.FC<{ name: string; size?: number; color: string; alert: string; draw: number; crack?: number; glow?: number }> = ({
  name,
  size = 300,
  color,
  alert,
  draw,
  crack = 0,
  glow = 1,
}) => {
  const paths = ICONS[name] ?? ICONS.node;
  const d = clamp(draw);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ overflow: "visible", filter: `drop-shadow(0 0 ${14 * glow}px ${color})` }}>
      {paths.map((p, i) => {
        const seg = clamp(d * paths.length - i * 0.6);
        return <path key={i} d={p} stroke={color} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - seg} />;
      })}
      {crack > 0 && (
        <path d="M13.5 3.5l-2 4 2.2 2.5-2.6 3.6 1.9 2.4-1.6 3.5" stroke={alert} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - clamp(crack)} style={{ filter: `drop-shadow(0 0 6px ${alert})` }} />
      )}
    </svg>
  );
};

/** Instrument frame: corners/ticks/rails + channel label + timecode. */
export const Hud: React.FC<{ label: string; channel: string; style: HudStyle; pal: ExplainerPalette; mono: MonoFont; fps: number; pulse: number }> = ({
  label,
  channel,
  style,
  pal,
  mono,
  fps,
  pulse,
}) => {
  const f = useCurrentFrame();
  const sec = (f / fps).toFixed(2).padStart(5, "0");
  const color = pal.hud;
  const op = 0.62 + pulse * 0.2;
  const text: React.CSSProperties = {
    position: "absolute",
    top: 62,
    fontFamily: mono.family,
    fontWeight: mono.weight,
    fontSize: 21,
    letterSpacing: "0.2em",
    color,
    opacity: 0.85,
    whiteSpace: "nowrap",
  };
  const corner = (s: React.CSSProperties, key: string) => (
    <div key={key} style={{ position: "absolute", width: 64, height: 64, borderColor: color, borderStyle: "solid", opacity: op, ...s }} />
  );
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {style === "corners" && [
        corner({ left: 44, top: 44, borderWidth: "3px 0 0 3px" }, "a"),
        corner({ right: 44, top: 44, borderWidth: "3px 3px 0 0" }, "b"),
        corner({ left: 44, bottom: 44, borderWidth: "0 0 3px 3px" }, "c"),
        corner({ right: 44, bottom: 44, borderWidth: "0 3px 3px 0" }, "d"),
      ]}
      {style === "ticks" && (
        <>
          <div style={{ position: "absolute", left: 44, right: 44, top: 44, bottom: 44, border: `1.5px solid ${color}`, opacity: op * 0.45, borderRadius: 18 }} />
          {Array.from({ length: 11 }, (_, i) => (
            <div key={i} style={{ position: "absolute", left: 44, top: 140 + i * 160, width: i % 5 === 0 ? 28 : 14, height: 2, background: color, opacity: op }} />
          ))}
        </>
      )}
      {style === "rails" && (
        <>
          <div style={{ position: "absolute", left: 44, top: 110, bottom: 110, width: 2, background: `linear-gradient(${color}00, ${color}, ${color}00)`, opacity: op }} />
          <div style={{ position: "absolute", left: 38, top: 110 + ((f * 3) % 1700), width: 14, height: 14, borderRadius: 7, background: pal.accent, opacity: 0.8 }} />
        </>
      )}
      <div style={{ ...text, left: 128 }}>
        {channel} <span style={{ color: pal.accent }}>{"//"}</span> {label}
      </div>
      <div style={{ ...text, right: 128 }}>T+{sec}</div>
    </div>
  );
};
