// styles/terminal/kit.tsx — the console's primitives.
//
// GRID: the screen is a character grid. Rows are RH (52px); body type is set
// so one character is exactly one cell (COL_W / cols); display type comes in
// quarter-row sizes so every line box lands on the grid. Bars, frames, the
// cursor and rules are drawn with divs snapped to that grid — the fonts are
// latin subsets and carry no box-drawing or block glyphs.
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every piece of text goes through
// engine/text.ts and each fitted line is ONE `whiteSpace: nowrap` block.
// Typing slices the string inside that block and lays the untyped remainder
// out transparently, so a word can never split and nothing ever reflows.
import React from "react";
import { rgba } from "../../engine/color";
import { face, faceCss, type Face } from "../../engine/fonts";
import { ICONS } from "../../engine/icons";
import { COLUMN_W, SAFE } from "../../engine/safe";
import { fitLines, fitOneLine, textWidth } from "../../engine/text";
import type { CellStyle, CursorShape, FrameStyle, TermLook, TermPalette } from "./look";

/** Row height and its quarter (the display-size step), px. */
export const RH = 52;
export const Q = RH / 4;
export const COL_X = SAFE.side;
export const COL_W = COLUMN_W;
/** Widest a line of TEXT may be: the column less Instagram's button rail,
 * which covers x > 960 in the lower half. Bars and rules may use COL_W. */
export const TEXT_W = COL_W - 30;
/** Header row (console chrome), top of the scene group, column bottom. */
export const HEADER_Y = 132;
export const GROUP_Y = 314;
export const GROUP_BOTTOM = 1276;
/** Footer row (video progress), below the caption band. */
export const FOOTER_Y = 1470;

export interface Kit {
  look: TermLook;
  pal: TermPalette;
  disp: Face;
  body: Face;
  /** Character columns across the content column, and one cell's width. */
  cols: number;
  cw: number;
  /** Body font size: one character = one cell. */
  B: number;
}

const kits = new WeakMap<TermLook, Kit>();

export function kitOf(look: TermLook): Kit {
  const hit = kits.get(look);
  if (hit) return hit;
  const disp = face(look.display);
  const body = face(look.body);
  const adv = body.m.adv["0"] ?? body.m.def;
  // Narrow faces (VT323) get more columns so their size stays in range.
  const cols = adv < 0.5 ? 38 : 36;
  const cw = COL_W / cols;
  const kit: Kit = { look, pal: look.palette, disp, body, cols, cw, B: cw / adv };
  kits.set(look, kit);
  return kit;
}

// ---------------------------------------------------------------------------
// Glow: phosphor bloom from text-shadow / box-shadow only.
// ---------------------------------------------------------------------------
export const glowText = (color: string, level: 1 | 2 | 3): string =>
  level === 1
    ? `0 0 1px ${rgba(color, 0.7)}, 0 0 10px ${rgba(color, 0.5)}, 0 0 26px ${rgba(color, 0.24)}`
    : level === 2
      ? `0 0 2px ${rgba(color, 0.8)}, 0 0 16px ${rgba(color, 0.55)}, 0 0 42px ${rgba(color, 0.3)}`
      : `0 0 3px ${rgba(color, 0.85)}, 0 0 24px ${rgba(color, 0.6)}, 0 0 70px ${rgba(color, 0.36)}`;

export const glowBox = (color: string, strength = 1): string =>
  `0 0 ${Math.round(14 * strength)}px ${rgba(color, 0.55)}, 0 0 ${Math.round(40 * strength)}px ${rgba(color, 0.28)}`;

/** Bloom colour for a text colour: the tube's glow for its own phosphor,
 * otherwise the colour itself. */
export const bloomOf = (pal: TermPalette, color: string): string => (color === pal.ink || color === pal.hot || color === pal.dim ? pal.glow : color);

// ---------------------------------------------------------------------------
// Fitting
// ---------------------------------------------------------------------------
export interface DFit {
  size: number;
  lines: string[];
  /** Line box height: a whole number of quarter rows. */
  lh: number;
}

/** DOUBLE HEIGHT. A face whose caps are wider than they are tall (Silkscreen)
 * cannot be set large: one long word fills the column while it is still
 * small. Terminals have a mode for exactly this — double-height lines — so
 * such a face is drawn stretched vertically. The stretch is a transform on
 * the printed line: advances, and so every fit, are untouched. 1 = none.
 * No pairing in look.ts triggers it today (Silkscreen-700 was withdrawn for
 * its filled 4 and %); it is keyed on metrics, so a wide face added later
 * gets it without further code. */
const TALL = new Map<string, number>();
export function tallOf(f: Face): number {
  const hit = TALL.get(f.key);
  if (hit !== undefined) return hit;
  const caps = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let sum = 0;
  for (let i = 0; i < caps.length; i++) sum += f.m.adv[caps[i]] ?? f.m.def;
  const ratio = sum / caps.length / f.m.cap;
  const tall = ratio > 1.05 ? Math.round((ratio / 0.78) * 10) / 10 : 1;
  TALL.set(f.key, tall);
  return tall;
}

/** Display leading: (stretched) cap height plus a fixed gap — display text
 * is caps. */
export const leadOf = (f: Face) => f.m.cap * tallOf(f) + 0.3;
/** Display size whose line box is k quarter rows. */
export const sizeAt = (f: Face, k: number) => Math.floor((k * Q) / leadOf(f));

/** Cursor width in em for a face (one cell for a mono face). */
export const caretEm = (f: Face) => Math.min(0.62, Math.max(0.38, f.m.adv["0"] ?? 0.55));
const caretRoom = (f: Face, size: number) => (caretEm(f) + 0.1) * size;

/** Width of one fitted line, px (the fitter's own measure). */
export const widthOf = (text: string, f: Face, size: number, tabular = false) => textWidth(text, f.m, size, 0, tabular);

/** Whole-word display fit on the quarter-row ladder: the largest k <= kMax
 * whose lines fit maxW (and, with `caret`, leave room for a resting cursor
 * after the last line). Falls back to a free shrink for words too long for
 * the smallest rung. Always calls engine fitLines. */
export function fitDisplay(
  text: string,
  f: Face,
  o: { maxW: number; kMax: number; kMin?: number; maxLines: number; caret?: boolean; tabular?: boolean; maxH?: number },
): DFit {
  const t = text.trim();
  const kMin = Math.max(2, Math.floor(o.kMin ?? 3));
  const kMax = Math.max(kMin, Math.floor(o.kMax));
  if (!t) return { size: sizeAt(f, kMin), lines: [], lh: kMin * Q };
  const rung = (k: number, maxLines: number): DFit | null => {
    const size = sizeAt(f, k);
    const r = fitLines(t, f.m, { maxW: o.maxW, base: size, min: size, maxLines, tabular: o.tabular });
    if (r.size !== size || r.lines.length > maxLines) return null;
    if (o.maxH !== undefined && r.lines.length * k * Q > o.maxH) return null;
    if (o.caret && widthOf(r.lines[r.lines.length - 1], f, size, o.tabular) + caretRoom(f, size) > o.maxW) return null;
    return { size, lines: r.lines, lh: k * Q };
  };
  for (let k = kMax; k >= kMin; k--) {
    const fit = rung(k, o.maxLines);
    if (!fit) continue;
    // A one- or two-letter line is an orphan: if a slightly smaller rung
    // sets the text in fewer lines, that reads better than the bigger one.
    if (fit.lines.length > 1 && fit.lines.some((l) => l.length <= 2)) {
      for (let j = k - 1; j >= kMin && sizeAt(f, j) >= fit.size * 0.8; j--) {
        const tighter = rung(j, fit.lines.length - 1);
        if (tighter) return tighter;
      }
    }
    return fit;
  }
  // Off the ladder (a word too long for the smallest rung, or a block too
  // tall for its budget): a free shrink. fitLines has no height budget and
  // may exceed maxLines at its floor, so the height is checked here.
  let base = sizeAt(f, kMin);
  for (;;) {
    const r = fitLines(t, f.m, { maxW: o.caret ? o.maxW - caretRoom(f, base) : o.maxW, base, min: 8, maxLines: o.maxLines, tabular: o.tabular });
    const lh = Math.max(Q, Math.ceil((r.size * leadOf(f)) / Q) * Q);
    if (o.maxH === undefined || r.lines.length * lh <= o.maxH || r.size <= 10) return { size: r.size, lines: r.lines, lh };
    base = Math.floor(Math.min(base, r.size) * 0.9);
  }
}

/** Body text: as few lines as possible at (nearly) the asked size. */
export function fitBody(text: string, f: Face, o: { maxW: number; size: number; maxLines: number; soft?: number }): DFit {
  const t = text.trim();
  // Leading follows the face's own vertical extent: a face that is small on
  // its em (VT323) would otherwise be set too open.
  const lead = Math.min(1.22, Math.max(1.06, (f.m.asc + f.m.desc) * 1.06));
  const lhOf = (size: number) => Math.max(Q * 2, Math.ceil((size * lead) / Q) * Q);
  if (!t) return { size: o.size, lines: [], lh: lhOf(o.size) };
  const soft = o.soft ?? 0.88;
  for (let n = 1; n <= o.maxLines; n++) {
    const min = Math.floor(o.size * (n === o.maxLines ? 0.66 : soft));
    const r = fitLines(t, f.m, { maxW: o.maxW, base: o.size, min, maxLines: n });
    if (r.lines.length <= n) return { size: r.size, lines: r.lines, lh: lhOf(r.size) };
  }
  const r = fitLines(t, f.m, { maxW: o.maxW, base: o.size, min: 8, maxLines: o.maxLines });
  return { size: r.size, lines: r.lines, lh: lhOf(r.size) };
}

/** The whole-word lines of `text` at exactly `size` (no shrink). */
export const linesAt = (text: string, f: Face, size: number, maxW: number, maxLines: number): string[] => fitLines(text, f.m, { maxW, base: size, min: size, maxLines }).lines;

/** One-line label at body scale; shrinks to fit, never wraps. */
export const fitLabel = (text: string, f: Face, maxW: number, base: number, tabular = false): number => fitOneLine(text, f.m, { maxW, base, tabular });

const chars = (lines: string[]) => lines.reduce((n, l) => n + l.length, 0);
export const charCount = chars;

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------
/** Caps sit a hair off-centre in a line box; this re-centres them (px). */
const capShift = (f: Face, size: number) => Math.round((size * (f.m.cap + f.m.desc - f.m.asc)) / 2);

const lineCss = (f: Face, size: number, h: number, color: string, shadow?: string, tabular = false): React.CSSProperties => ({
  ...faceCss(f),
  fontSize: size,
  height: h,
  lineHeight: `${h}px`,
  whiteSpace: "nowrap",
  color,
  textShadow: shadow,
  fontVariantNumeric: tabular ? "tabular-nums" : undefined,
  fontVariantLigatures: "none",
  position: "relative",
});

/** DRAWN FULL STOP. Doto-900 draws "." as a five-dot cross, which between
 * digits reads as a plus sign ("8+6"). For a face listed here the full stop
 * is drawn instead — one dot of the face's own matrix on the baseline, in
 * the glyph's own advance, so no measure changes. Value: the dot's side, em. */
const DRAWN_STOP: Record<string, number> = { "Doto-900": 0.1 };

/** `text` as printable nodes for a face (a plain string for most faces). */
export function ink(f: Face, text: string): React.ReactNode {
  const dot = DRAWN_STOP[f.key];
  if (dot === undefined || text.indexOf(".") < 0) return text;
  const adv = f.m.adv["."] ?? f.m.def;
  const parts = text.split(".");
  return parts.map((part, i) => (
    <React.Fragment key={i}>
      {part}
      {i < parts.length - 1 && (
        <span style={{ display: "inline-block", width: `${adv}em`, height: 0, position: "relative" }}>
          <span style={{ position: "absolute", left: `${(adv - dot) / 2}em`, bottom: 0, width: `${dot}em`, height: `${dot}em`, background: "currentColor", boxShadow: "0 0 0.1em currentColor" }} />
        </span>
      )}
    </React.Fragment>
  ));
}

/** The glyph run inside a line box: re-centred on its caps and, for a
 * double-height face, stretched about that centre. */
const runCss = (f: Face, size: number): React.CSSProperties => {
  const shift = capShift(f, size);
  const tall = tallOf(f);
  return tall === 1
    ? { position: "relative", top: shift }
    : { position: "relative", top: shift, display: "inline-block", transform: `scaleY(${tall})`, transformOrigin: `0 calc(50% - ${shift}px)` };
};

/** One nowrap line box with free-form inline children (a count with a dimmed
 * pad, a number with a small unit). */
export const Line: React.FC<{ face: Face; size: number; h: number; color: string; shadow?: string; tabular?: boolean; style?: React.CSSProperties; children?: React.ReactNode }> = ({ face: f, size, h, color, shadow, tabular, style, children }) => (
  <div style={{ ...lineCss(f, size, h, color, shadow, tabular), ...style }}>
    <span style={runCss(f, size)}>{children}</span>
  </div>
);

/** The cursor: a grid cell on the baseline. Zero layout width, so showing or
 * moving it never shifts a glyph. */
export const Caret: React.FC<{ shape: CursorShape; color: string; face: Face; visible: boolean }> = ({ shape, color, face: f, visible }) => {
  const w = caretEm(f);
  const cap = f.m.cap;
  const box: React.CSSProperties =
    shape === "under"
      ? { left: "0.08em", bottom: "-0.16em", width: `${w}em`, height: "0.12em" }
      : shape === "bar"
        ? { left: "0.1em", bottom: "-0.12em", width: "0.13em", height: `${cap + 0.24}em` }
        : { left: "0.08em", bottom: "-0.1em", width: `${w}em`, height: `${cap + 0.2}em` };
  return (
    <span style={{ display: "inline-block", width: 0, height: 0, position: "relative", verticalAlign: "baseline" }}>
      {visible && <span style={{ position: "absolute", background: color, boxShadow: glowBox(color, 0.8), ...box }} />}
    </span>
  );
};

export interface TypedProps {
  lines: string[];
  face: Face;
  size: number;
  lh: number;
  color: string;
  shadow?: string;
  /** Characters printed so far across the block (default: all). */
  n?: number;
  /** Cursor visible now, at the print position. */
  caret?: boolean;
  caretShape?: CursorShape;
  caretColor?: string;
  /** The first `inv` lines are in inverse video. */
  inv?: number;
  invBg?: string;
  invFg?: string;
  tabular?: boolean;
  /** Leading characters of the first line painted in `padColor` (count padding). */
  pad?: number;
  padColor?: string;
}

/** A block of fitted lines, printed character by character. Each line is one
 * nowrap block; unprinted characters are laid out transparently. */
export const Typed: React.FC<TypedProps> = ({ lines, face: f, size, lh, color, shadow, n, caret = false, caretShape = "block", caretColor, inv = 0, invBg, invFg, tabular = false, pad = 0, padColor }) => {
  const total = chars(lines);
  const count = n === undefined ? total : Math.max(0, Math.min(total, n));
  // The line the print head is on.
  let head = lines.length - 1;
  if (count < total) {
    let cum = 0;
    for (let i = 0; i < lines.length; i++) {
      if (count < cum + lines[i].length) {
        head = i;
        break;
      }
      cum += lines[i].length;
    }
  }
  const run = runCss(f, size);
  let before = 0;
  return (
    <>
      {lines.map((line, i) => {
        const typed = Math.max(0, Math.min(line.length, count - before));
        before += line.length;
        const inverse = i < inv && typed > 0;
        const fg = inverse ? invFg ?? "#000" : color;
        const done = line.slice(0, typed);
        const rest = line.slice(typed);
        const lead = i === 0 && pad > 0 ? Math.min(pad, typed) : 0;
        return (
          <div key={i} style={{ ...lineCss(f, size, lh, fg, inverse ? undefined : shadow, tabular), width: "fit-content" }}>
            {inverse && <span style={{ position: "absolute", left: -Math.round(size * 0.1), right: -Math.round(size * 0.1), top: 2, bottom: 2, background: invBg ?? color, boxShadow: glowBox(invBg ?? color, 0.9) }} />}
            <span style={run}>
              {lead > 0 && <span style={{ color: padColor, textShadow: "none" }}>{ink(f, done.slice(0, lead))}</span>}
              {ink(f, done.slice(lead))}
              {i === head && <Caret shape={caretShape} color={caretColor ?? color} face={f} visible={caret} />}
              {rest && <span style={{ color: "transparent", textShadow: "none" }}>{ink(f, rest)}</span>}
            </span>
          </div>
        );
      })}
    </>
  );
};

/** One static nowrap line. */
export const Txt: React.FC<{ text: string; face: Face; size: number; h: number; color: string; shadow?: string; tabular?: boolean; style?: React.CSSProperties }> = ({ text, face: f, size, h, color, shadow, tabular, style }) => (
  <div style={{ ...lineCss(f, size, h, color, shadow, tabular), ...style }}>
    <span style={runCss(f, size)}>{ink(f, text)}</span>
  </div>
);

/** Inverse-video label: a lit block with glass-coloured text, cell-aligned
 * (text width plus half a cell either side). */
export const Tag: React.FC<{ k: Kit; text: string; bg: string; fg?: string; size?: number; h?: number; face?: Face; glow?: boolean }> = ({ k, text, bg, fg, size, h = RH - 8, face: f, glow = true }) => {
  const ff = f ?? k.body;
  const s = size ?? k.B;
  return (
    <div style={{ ...lineCss(ff, s, h, fg ?? k.pal.glass), display: "inline-block", padding: `0 ${(k.cw * s) / k.B / 2}px`, background: bg, boxShadow: glow ? glowBox(bg, 0.7) : undefined, flexShrink: 0 }}>
      <span style={{ position: "relative", top: capShift(ff, s) }}>{text}</span>
    </div>
  );
};

/** Fixed-height block: the unit every scene stacks. */
export const Row: React.FC<{ h?: number; children?: React.ReactNode; style?: React.CSSProperties; show?: boolean }> = ({ h = RH, children, style, show = true }) => (
  <div style={{ height: h, flexShrink: 0, position: "relative", display: "flex", alignItems: "center", visibility: show ? undefined : "hidden", ...style }}>{children}</div>
);

export const Gap: React.FC<{ rows?: number }> = ({ rows = 0.5 }) => <div style={{ height: rows * RH, flexShrink: 0 }} />;

// ---------------------------------------------------------------------------
// Furniture
// ---------------------------------------------------------------------------
/** A horizontal rule in a half-row block. */
export const Rule: React.FC<{ kind: "single" | "double" | "dash"; color: string; cw: number; h?: number; glow?: string; cells?: number }> = ({ kind, color, cw, h = RH / 2, glow, cells }) => {
  const width = cells === undefined ? "100%" : cells * cw;
  const shadow = glow ? `0 0 10px ${rgba(glow, 0.45)}` : undefined;
  return (
    <div style={{ height: h, flexShrink: 0, position: "relative", width }}>
      {kind === "double" ? (
        <>
          <div style={{ position: "absolute", left: 0, right: 0, top: h / 2 - 6, height: 3, background: color, boxShadow: shadow }} />
          <div style={{ position: "absolute", left: 0, right: 0, top: h / 2 + 3, height: 3, background: color, boxShadow: shadow }} />
        </>
      ) : kind === "dash" ? (
        <div style={{ position: "absolute", left: 0, right: 0, top: h / 2 - 2, height: 4, background: `repeating-linear-gradient(90deg, ${color} 0 ${cw * 0.6}px, transparent ${cw * 0.6}px ${cw}px)` }} />
      ) : (
        <div style={{ position: "absolute", left: 0, right: 0, top: h / 2 - 2, height: 3, background: color, boxShadow: shadow }} />
      )}
    </div>
  );
};

/** A run of grid cells: `filled` lit, the rest an empty track. */
export const Cells: React.FC<{ n: number; filled: number; cw: number; h: number; color: string; track: string; kind: CellStyle; glow?: string }> = ({ n, filled, cw, h, color, track, kind, glow }) => {
  const gap = kind === "slim" ? Math.round(cw * 0.5) : Math.max(4, Math.round(cw * 0.22));
  const on = cw - gap;
  const cells = (c: string) => `repeating-linear-gradient(90deg, ${c} 0 ${on}px, transparent ${on}px ${cw}px)`;
  const lit = Math.max(0, Math.min(n, Math.round(filled)));
  return (
    <div style={{ position: "relative", width: n * cw, height: h, flexShrink: 0 }}>
      <div style={{ position: "absolute", inset: 0, background: cells(track) }} />
      {lit > 0 && (
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: lit * cw - gap,
            background: kind === "solid" ? color : cells(color),
            boxShadow: kind === "solid" && glow ? glowBox(glow, 0.7) : undefined,
            filter: kind !== "solid" && glow ? `drop-shadow(0 0 8px ${rgba(glow, 0.6)})` : undefined,
          }}
        />
      )}
    </div>
  );
};

/** A box-drawing frame made of grid lines (they run through the middle of
 * the border cells, as box-drawing characters do). Content is inset two
 * cells; `title` and `foot` are inverse tags sitting on the border. */
export const Frame: React.FC<{
  k: Kit;
  variant: FrameStyle;
  color: string;
  title?: React.ReactNode;
  foot?: React.ReactNode;
  /** 0..1, stepped: how much of the frame has printed, top to bottom. */
  reveal?: number;
  width?: number;
  children?: React.ReactNode;
}> = ({ k, variant, color, title, foot, reveal = 1, width = COL_W, children }) => {
  const topBand = title ? RH : RH / 2;
  const botBand = foot ? RH : RH / 2;
  const t = variant === "double" ? 9 : variant === "corner" ? 5 : 3;
  const inset: React.CSSProperties = { position: "absolute", left: k.cw / 2 - t / 2, right: k.cw / 2 - t / 2, top: topBand / 2 - t / 2, bottom: botBand / 2 - t / 2 };
  const shadow = `0 0 12px ${rgba(bloomOf(k.pal, color), 0.4)}`;
  const corner = (pos: React.CSSProperties, a: "Top" | "Bottom", b: "Left" | "Right") => (
    <div style={{ position: "absolute", width: k.cw * 2.5, height: RH, ...pos, [`border${a}`]: `${t}px solid ${color}`, [`border${b}`]: `${t}px solid ${color}`, boxShadow: undefined }} />
  );
  return (
    <div style={{ position: "relative", width, flexShrink: 0, visibility: reveal <= 0 ? "hidden" : undefined, clipPath: reveal < 1 ? `inset(-80px -80px ${(1 - reveal) * 100}% -80px)` : undefined }}>
      {variant === "corner" ? (
        <div style={{ ...inset, filter: `drop-shadow(0 0 8px ${rgba(bloomOf(k.pal, color), 0.45)})` }}>
          {corner({ left: 0, top: 0 }, "Top", "Left")}
          {corner({ right: 0, top: 0 }, "Top", "Right")}
          {corner({ left: 0, bottom: 0 }, "Bottom", "Left")}
          {corner({ right: 0, bottom: 0 }, "Bottom", "Right")}
        </div>
      ) : (
        <div style={{ ...inset, border: `${t}px ${variant === "double" ? "double" : "solid"} ${color}`, boxShadow: `${shadow}, inset ${shadow}` }} />
      )}
      {title && <div style={{ position: "absolute", left: k.cw * 2, top: (topBand - (RH - 8)) / 2, display: "flex" }}>{title}</div>}
      {foot && <div style={{ position: "absolute", right: k.cw * 2, bottom: (botBand - (RH - 8)) / 2, display: "flex" }}>{foot}</div>}
      <div style={{ position: "relative", padding: `${topBand + Q}px ${k.cw * 2}px ${botBand + Q}px` }}>{children}</div>
    </div>
  );
};

/** Inner width of a Frame's content area. */
export const frameInner = (k: Kit, width = COL_W) => width - k.cw * 4;

/** A list set at ONE size: every item fitted to the width left of a prefix
 * (a drawn checkbox, "A)"), the largest rung at which all of them fit the
 * height. */
export interface ListFit {
  size: number;
  lh: number;
  /** Width of the prefix column, px. */
  indent: number;
  items: string[][];
}

export function fitList(items: string[], f: Face, o: { maxW: number; kMax: number; kMin?: number; maxLines: number; maxH: number; prefix?: string; indentEm?: number; gap: number }): ListFit {
  const kMin = Math.max(2, Math.floor(o.kMin ?? 3));
  const kMax = Math.max(kMin, Math.floor(o.kMax));
  const indentAt = (size: number) => (o.indentEm !== undefined ? Math.ceil(size * o.indentEm) : Math.ceil(widthOf(o.prefix ?? "", f, size) + size * 0.32));
  const heightOf = (fits: DFit[]) => fits.reduce((h, r) => h + r.lines.length * r.lh, 0) + Math.max(0, fits.length - 1) * o.gap;
  for (let k = kMax; k >= kMin; k--) {
    const size = sizeAt(f, k);
    const indent = indentAt(size);
    const fits = items.map((it) => fitDisplay(it, f, { maxW: o.maxW - indent, kMax: k, kMin: k, maxLines: o.maxLines }));
    if (fits.some((r) => r.size !== size || r.lines.length > o.maxLines)) continue;
    if (heightOf(fits) > o.maxH) continue;
    // A list reads best as even one-line rows: if a slightly smaller rung
    // sets every item on one line, take it over a bigger, ragged one.
    if (fits.some((r) => r.lines.length > 1)) {
      for (let j = k - 1; j >= kMin && j >= k * 0.8; j--) {
        const sj = sizeAt(f, j);
        const ij = indentAt(sj);
        const even = items.map((it) => fitDisplay(it, f, { maxW: o.maxW - ij, kMax: j, kMin: j, maxLines: 1 }));
        if (even.every((r) => r.size === sj && r.lines.length <= 1)) return { size: sj, lh: j * Q, indent: ij, items: even.map((r) => r.lines) };
      }
    }
    return { size, lh: k * Q, indent, items: fits.map((r) => r.lines) };
  }
  // Nothing on the ladder: shrink every item to the smallest size any needs.
  let size = sizeAt(f, kMin);
  for (let pass = 0; pass < 6; pass++) {
    const indent = indentAt(size);
    const fits = items.map((it) => fitLines(it, f.m, { maxW: o.maxW - indent, base: size, min: 8, maxLines: o.maxLines }));
    const smallest = Math.min(size, ...fits.map((r) => r.size));
    const lh = Math.max(Q, Math.ceil((smallest * leadOf(f)) / Q) * Q);
    const total = fits.reduce((h, r) => h + r.lines.length * lh, 0) + Math.max(0, fits.length - 1) * o.gap;
    if (smallest === size && (total <= o.maxH || size <= 12)) return { size, lh, indent, items: fits.map((r) => r.lines) };
    size = smallest === size ? Math.floor(size * 0.9) : smallest;
  }
  const indent = indentAt(size);
  const fits = items.map((it) => fitLines(it, f.m, { maxW: o.maxW - indent, base: size, min: size, maxLines: 99 }));
  return { size, lh: Math.max(Q, Math.ceil((size * leadOf(f)) / Q) * Q), indent, items: fits.map((r) => r.lines) };
}

/** Em width of a checklist's box column for a face: the box is one cap
 * high and square, plus a gap. */
export const checkEm = (f: Face) => f.m.cap * tallOf(f) + 0.42;

/** A checklist box drawn on the grid (never a glyph: the pixel faces draw
 * brackets too differently): an outlined square one cap high. Ticked, it
 * holds a lit block; `flash` is the two-frame inverse on the tick. */
export const Check: React.FC<{ face: Face; size: number; lh: number; ticked: boolean; flash: boolean; color: string; lit: string }> = ({ face: f, size, lh, ticked, flash, color, lit }) => {
  const side = Math.round(size * f.m.cap * tallOf(f));
  const t = Math.max(4, Math.round(side * 0.11));
  const c = ticked ? lit : color;
  return (
    <div style={{ height: lh, display: "flex", alignItems: "center" }}>
      <div style={{ width: side, height: side, boxSizing: "border-box", border: `${t}px solid ${c}`, background: flash ? lit : undefined, boxShadow: ticked ? glowBox(lit, 0.6) : undefined, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {ticked && !flash && <div style={{ width: side - t * 4, height: side - t * 4, background: lit }} />}
      </div>
    </div>
  );
};

/** A window: a lit title bar across the full width, then side and bottom
 * lines. The result panel (reveal, payoff). */
export const Window: React.FC<{ k: Kit; color: string; title?: string; reveal?: number; children?: React.ReactNode }> = ({ k, color, title, reveal = 1, children }) => {
  const t = 3;
  const label = (title ?? "").toUpperCase();
  const size = label ? fitOneLine(label, k.body.m, { maxW: COL_W - k.cw * 4, base: k.B }) : k.B;
  const shadow = `0 0 12px ${rgba(bloomOf(k.pal, color), 0.4)}`;
  return (
    <div style={{ position: "relative", width: COL_W, flexShrink: 0, visibility: reveal <= 0 ? "hidden" : undefined, clipPath: reveal < 1 ? `inset(-80px -80px ${(1 - reveal) * 100}% -80px)` : undefined }}>
      <div style={{ position: "absolute", left: k.cw / 2 - t / 2, right: k.cw / 2 - t / 2, top: RH / 2, bottom: RH / 4 - t / 2, borderLeft: `${t}px solid ${color}`, borderRight: `${t}px solid ${color}`, borderBottom: `${t}px solid ${color}`, boxShadow: shadow }} />
      <div style={{ ...lineCss(k.body, size, RH, k.pal.glass), background: color, boxShadow: glowBox(bloomOf(k.pal, color), 0.8), padding: `0 ${k.cw * 2}px`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ position: "relative", top: capShift(k.body, size) }}>{label}</span>
        {/* Window furniture: three cells, not text. */}
        <span style={{ display: "flex", gap: Math.round(k.cw * 0.4) }}>
          {[0, 1, 2].map((i) => (
            <span key={i} style={{ width: Math.round(k.cw * 0.7), height: Math.round(k.cw * 0.7), background: k.pal.glass, opacity: i === 2 ? 1 : 0.55 }} />
          ))}
        </span>
      </div>
      <div style={{ position: "relative", padding: `${Q * 2}px ${k.cw * 2}px ${RH / 2 + Q}px` }}>{children}</div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Marquee: a rectangle of cells around the dial. `lit` cells are on, the
// `head` cell (and two behind it) run hot.
// ---------------------------------------------------------------------------
export const Marquee: React.FC<{ w: number; h: number; nx: number; ny: number; lit: number; head: number; color: string; hot: string; track: string; glow: string; children?: React.ReactNode }> = ({ w, h, nx, ny, lit, head, color, hot, track, glow, children }) => {
  const cw = w / nx;
  const ch = h / ny;
  const cells: { x: number; y: number }[] = [];
  for (let i = 0; i < nx; i++) cells.push({ x: i, y: 0 });
  for (let j = 1; j < ny - 1; j++) cells.push({ x: nx - 1, y: j });
  for (let i = nx - 1; i >= 0; i--) cells.push({ x: i, y: ny - 1 });
  for (let j = ny - 2; j >= 1; j--) cells.push({ x: 0, y: j });
  const total = cells.length;
  const gx = Math.max(4, Math.round(cw * 0.22));
  const gy = Math.max(4, Math.round(ch * 0.22));
  const hd = ((head % total) + total) % total;
  return (
    <div style={{ position: "relative", width: w, height: h, flexShrink: 0 }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", inset: 0, overflow: "visible", filter: `drop-shadow(0 0 9px ${rgba(glow, 0.5)})` }}>
        {cells.map((c, i) => {
          const back = (hd - i + total) % total;
          const isHead = head >= 0 && back < 3;
          return <rect key={i} x={c.x * cw + gx / 2} y={c.y * ch + gy / 2} width={cw - gx} height={ch - gy} fill={isHead ? hot : i < lit ? color : track} />;
        })}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>{children}</div>
    </div>
  );
};

export const marqueeCells = (nx: number, ny: number) => 2 * (nx + ny) - 4;

// ---------------------------------------------------------------------------
// Pixel icon: an engine line icon rasterised onto an n x n cell grid (once,
// cached) and drawn as cells. `rows` prints it top to bottom.
// ---------------------------------------------------------------------------
const ICON_CACHE = new Map<string, string[]>();

function iconRows(name: string, n: number): string[] {
  const key = `${name}:${n}`;
  const hit = ICON_CACHE.get(key);
  if (hit) return hit;
  if (typeof document === "undefined") return [];
  const SS = 6;
  const px = n * SS;
  const canvas = document.createElement("canvas");
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  const pad = 1.2;
  const s = px / (24 + pad * 2);
  ctx.setTransform(s, 0, 0, s, pad * s, pad * s);
  ctx.lineWidth = (24 + pad * 2) / n;
  ctx.lineCap = "square";
  ctx.lineJoin = "miter";
  ctx.strokeStyle = "#fff";
  for (const d of ICONS[name] ?? ICONS.node) ctx.stroke(new Path2D(d));
  const data = ctx.getImageData(0, 0, px, px).data;
  const rows: string[] = [];
  for (let y = 0; y < n; y++) {
    let d = "";
    let run = -1;
    for (let x = 0; x <= n; x++) {
      let cov = 0;
      if (x < n) for (let yy = 0; yy < SS; yy++) for (let xx = 0; xx < SS; xx++) cov += data[((y * SS + yy) * px + x * SS + xx) * 4 + 3];
      const lit = x < n && cov / (SS * SS * 255) >= 0.4;
      if (lit && run < 0) run = x;
      if (!lit && run >= 0) {
        for (let c = run; c < x; c++) d += `M${c + 0.08} ${y + 0.08}h0.84v0.84h-0.84z`;
        run = -1;
      }
    }
    rows.push(d);
  }
  ICON_CACHE.set(key, rows);
  return rows;
}

export const PixelIcon: React.FC<{ name: string; n?: number; size: number; color: string; glow: string; rows?: number }> = ({ name, n = 26, size, color, glow, rows }) => {
  const all = iconRows(name, n);
  const upto = rows === undefined ? n : Math.max(0, Math.min(n, Math.round(rows)));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} style={{ display: "block", flexShrink: 0, overflow: "visible", filter: `drop-shadow(0 0 10px ${rgba(glow, 0.55)})` }}>
      <path d={all.slice(0, upto).join("") || "M0 0"} fill={color} />
    </svg>
  );
};
