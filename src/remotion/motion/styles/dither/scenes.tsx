// styles/dither/scenes.tsx — one renderer per beat kind for Dither.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, the answer letter (the engine's WITHHELD mark until the
// reveal), list ordinals, option letters, the channel name, the engine's
// alert label and this style's two chrome words (VIA, VS). It chooses only
// HOW to show them — never copy, numbers or verdicts. Spheres, cylinders,
// ramps, arrows and squares are shapes, never words.
//
// LAYOUT: a left-aligned column on the paper. Type is never set on a dither:
// it sits on the paper (ink) or on solid ink (paper, inverted).
//
// OBJECTS (art.tsx), current plans only: the hook's hero (in place of the
// look's primitive, or under a plain/band hook when the column leaves room);
// the icon beat's tile becomes the object; list rows (gates, options) and
// versus sides carry their objects at the right end, only when the words keep
// their size and line count beside them. Ornaments, one per scene: a pixel
// underline under a slam's headline, a pixel star at the right of a card's
// label row.
import React from "react";
import { Freeze } from "remotion";
import { IconMorph, Scramble } from "../../engine/fx";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import { WITHHELD, barLabelAt } from "../../engine/plan";
import { hash } from "../../engine/rng";
import { ALERT_LABEL, CHANNEL_NAME, SAFE } from "../../engine/safe";
import { textWidth } from "../../engine/text";
import type { Beat, BeatKind, SceneCtx as EngineCtx } from "../../engine/types";
import {
  Block,
  CELL,
  COL,
  Column,
  DitherIn,
  Dithered,
  Kicker,
  Lines,
  PixelArrow,
  PixelShape,
  QUOTE,
  STAG,
  U,
  clamp,
  decimalsOf,
  ditherFill,
  ditherIn,
  ditherMask,
  fitBlock,
  fitOne,
  fitRole,
  formatLike,
  formatValue,
  inverted,
  keyWordIndex,
  numShape,
  roleOf,
  stepP,
  two,
  typeCss,
  useKit,
  type Fitted,
  type Kit,
  type PrimKind,
} from "./kit";
import { DitherObject, DitherOrnament, art } from "./art";
import type { DitherLook } from "./look";

type Ctx = EngineCtx<DitherLook>;

const LETTERS = "ABCD";

// --- The object library ---------------------------------------------------------
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
/** A right-end object's margin from the column's right edge to the rail. */
const RAIL_GAP = COL.x + COL.w - RIGHT;
const saltFor = (look: DitherLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);

/** A library object in a size x size box. */
const Thing: React.FC<{ look: DitherLook; beat: Beat; id: string; size: number; at: number; slot: number; variant?: number; salt?: number; style?: React.CSSProperties }> = ({ look, beat, id, size, at, slot, variant, salt, style }) => {
  const sl = salt ?? saltFor(look, beat, slot);
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0, pointerEvents: "none", ...style }}>
      <DitherObject look={look} id={id} size={size} variant={variant ?? treatmentPick(sl, art.treatments.length)} at={at} salt={sl} risk={beat.risk} />
    </div>
  );
};

/** The scene's one library ornament in a w x h box. */
const Orn: React.FC<{ look: DitherLook; beat: Beat; role: OrnamentRole; w: number; h: number; at: number; tone?: "on"; style?: React.CSSProperties }> = ({ look, beat, role, w, h, at, tone, style }) => {
  const sl = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <div style={{ position: "relative", width: w, height: h, flexShrink: 0, pointerEvents: "none", ...style }}>
      <DitherOrnament look={look} role={role} w={w} h={h} variant={variantPick(sl, art.ornaments[role])} at={at} salt={sl} tone={tone} />
    </div>
  );
};

// Landing times, scene-local, shared with the sound cues (index.ts). `at` is
// the scene's first frame of entrance (enterAt + 2).
const digitsOf = (s: string) => (s.match(/\d/g) ?? []).length;
/** ticker: the frame the number's last digit locks. */
export const tickerSettle = (at: number, number: string) => at + 8 + Math.max(0, digitsOf(number) - 1) * 3;
/** versus: the frame the second side arrives. */
export const versusSecond = (dur: number, at: number) => at + clamp(Math.round(dur * 0.22), U + 4, U * 5);
/** gates: first item and the gap between items (the last lands by ~40%). */
export const gatesPace = (dur: number, at: number, n: number, kicker: boolean) => {
  const first = at + (kicker ? STAG * 2 : 0);
  const step = n > 1 ? two(clamp(Math.floor((dur * 0.42 - U - first) / (n - 1)), STAG * 4, U * 3)) : 0;
  return { first, step };
};
/** dial: when the count starts and ends, and the frame of the last value. */
export const dialPace = (dur: number, at: number, n: number) => {
  const t0 = at + 8;
  const t1 = Math.max(t0 + n * 4, dur - 14);
  const stepLen = (t1 - t0) / n;
  const segmented = n >= 2 && n <= 13;
  return { t0, t1, stepLen, segmented, lastAt: segmented ? t0 + (n - 1) * stepLen : t1 };
};
/** stamp: the frame the button arrives. */
export const stampLand = (at: number, hasCard: boolean) => (hasCard ? at + U + STAG * 3 : at + STAG);
/** reveal: the frame the answer letter starts to dither in. */
export const revealLand = (at: number, letter: boolean) => (letter ? at + U * 3 : at + STAG);
/** logo: the frame the channel name arrives. */
export const logoName = (at: number) => at + U;

/** A meter's share: a percentage or an "n / max" rating reads on its own
 * scale; any other number has no meter. */
function meterShare(value: number, suffix: string): number {
  if (suffix === "%" && value >= 0 && value <= 100) return value / 100;
  const m = suffix.match(/^\/\s*(\d[\d,]*(?:\.\d+)?)$/);
  if (m) {
    const max = parseFloat(m[1].replace(/,/g, ""));
    if (max > 0 && value >= 0 && value <= max) return value / max;
  }
  return 1;
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------
const BORDER = CELL;
const SHADOW = CELL * 4;
const KICK_H = 58;

/** The deck: copy in ink. */
const Deck: React.FC<{ k: Kit; text: string; at: number; maxW?: number; style?: React.CSSProperties }> = ({ k, text, at, maxW = COL.w, style }) => {
  if (!text) return null;
  const fit = fitRole(k, "copy", text, { maxW, base: 44, min: 30, maxLines: 3 });
  return <Lines k={k} fit={fit} color={k.ink} at={at} style={style} />;
};

/** A plate: paper with an ink outline, and either a dithered drop shadow or
 * (with a label) an inverted header bar carrying the label. */
const Plate: React.FC<{ k: Kit; W: number; at: number; label?: string; labelAt?: number; mark?: (onInk: boolean) => React.ReactNode; children?: React.ReactNode; style?: React.CSSProperties }> = ({ k, W, at, label, labelAt, mark, children, style }) => {
  const header = k.look.plate === "header" && Boolean(label);
  if (mark && label) {
    // The label row with a mark at its right end (current plans only).
    return (
      <div style={{ position: "relative", width: W, marginRight: SHADOW, marginBottom: SHADOW, ...ditherIn(k, at), ...style }}>
        {k.look.plate === "shadow" && <div style={{ position: "absolute", left: SHADOW, top: SHADOW, right: -SHADOW, bottom: -SHADOW, ...ditherFill(0.5, k.n, k.ink) }} />}
        <div style={{ position: "relative", background: k.paper, border: `${BORDER}px solid ${k.ink}` }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", ...(header ? { background: k.ink, padding: "12px 28px" } : { margin: "26px 32px 0" }) }}>
            <Kicker k={k} text={label} at={labelAt ?? at} color={header ? k.paper : undefined} maxW={W - 60} />
            {mark(header)}
          </div>
          {children}
        </div>
      </div>
    );
  }
  return (
    <div style={{ position: "relative", width: W, marginRight: SHADOW, marginBottom: SHADOW, ...ditherIn(k, at), ...style }}>
      {k.look.plate === "shadow" && <div style={{ position: "absolute", left: SHADOW, top: SHADOW, right: -SHADOW, bottom: -SHADOW, ...ditherFill(0.5, k.n, k.ink) }} />}
      <div style={{ position: "relative", background: k.paper, border: `${BORDER}px solid ${k.ink}` }}>
        {header && (
          <div style={{ background: k.ink, padding: "12px 28px" }}>
            <Kicker k={k} text={label!} at={labelAt ?? at} color={k.paper} maxW={W - 60} />
          </div>
        )}
        {!header && label && <Kicker k={k} text={label} at={labelAt ?? at} maxW={W - 60} style={{ margin: "26px 32px 0" }} />}
        {children}
      </div>
    </div>
  );
};

/** The look's primitive as a hero object in a D x D box. */
const Hero: React.FC<{ k: Kit; D: number; at: number; kind?: PrimKind }> = ({ k, D, at, kind }) => {
  const prim = kind ?? (k.look.prim === "cylinder" ? "column" : k.look.prim === "gradient" ? "ramp" : "sphere");
  const W = prim === "ramp" ? COL.w - SHADOW : prim === "column" ? Math.round(D * 0.62) : D;
  const H = prim === "ramp" ? Math.round(D * 0.4) : D;
  const grow = prim === "sphere" ? 1 : stepP(k.f, at, U * 2);
  return (
    <div style={{ ...ditherIn(k, at) }}>
      <Dithered k={k} kind={prim} W={W} H={H} grow={grow} />
    </div>
  );
};

// ---------------------------------------------------------------------------
// hook / slam / card / payoff
// ---------------------------------------------------------------------------
const SignScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const kind = beat.kind;
  const at = enterAt + 2;
  const label = kind === "hook" ? (beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "") : c.kicker;
  const alertish = (kind === "hook" && beat.alert) || (kind === "card" && beat.tone === "alert");
  const base = Math.round({ hook: 120, slam: 140, card: 84, payoff: 104 }[kind as "hook" | "slam" | "card" | "payoff"] * look.typeScale);

  if (kind === "card") {
    const W = COL.w - SHADOW;
    const padX = 32;
    const innerW = W - padX * 2 - BORDER * 2;
    const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: innerW, base: 42, min: 28, maxLines: 3 }) : null;
    const headMaxH = COL.h - (label ? KICK_H + 30 : 0) - (sub ? sub.height + 24 : 0) - 80 - SHADOW;
    const head = fitBlock(k, "display", c.head, { maxW: innerW, base, min: 40, maxLines: 5 }, headMaxH);
    // A pixel star at the right of the label row, when the label leaves room.
    const MARK = 40;
    const markOn = React.useContext(CurrentPlanContext) && !alertish && Boolean(label) && fitOne(k, "kicker", label, W - 60, 32).width + MARK + 40 <= W - 64;
    const mark = markOn ? (onInk: boolean) => <Orn look={look} beat={beat} role="accent" w={MARK} h={MARK} at={at + U} tone={onInk ? "on" : undefined} /> : undefined;
    return (
      <Column>
        {alertish && <Kicker k={k} text={label} at={at} invert />}
        <Plate k={k} W={W} at={at} label={alertish ? "" : label} labelAt={at + STAG} mark={mark}>
          <div style={{ padding: `26px ${padX}px 32px` }}>
            <Lines k={k} fit={head} color={k.ink} at={at + STAG * 2} />
            {sub && <Lines k={k} fit={sub} color={k.ink} at={at + STAG * 2 + head.lines.length * STAG + 4} style={{ marginTop: 20 }} />}
          </div>
        </Plate>
      </Column>
    );
  }

  const band = kind === "hook" && look.hook === "band";
  const prim = kind === "hook" && look.hook === "prim";
  const padB = band ? 28 : 0;
  const innerW = COL.w - padB * 2;
  const arrow = kind === "payoff" ? 9 * 12 + 30 : 0;
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w - arrow, base: 46, min: 30, maxLines: 3 }) : null;
  const labelH = label ? KICK_H + 24 : 0;
  const subH = sub ? Math.max(sub.height, arrow ? 84 : 0) + 36 : arrow ? 120 : 0;
  const headMaxH = COL.h - labelH - subH - padB * 2 - (prim ? 200 : 0);
  const head = fitBlock(k, "display", c.head, { maxW: innerW, base, min: 40, maxLines: 5 }, headMaxH);
  const key = kind === "slam" ? keyWordIndex(c.head) : -1;
  const headAt = at + (label ? STAG * 2 : 0);
  const deckAt = headAt + head.lines.length * STAG + 4;
  const used = labelH + head.height + padB * 2 + subH;
  const heroD = prim ? Math.min(380, Math.floor((COL.h - used - 40) / CELL) * CELL) : 0;
  const current = React.useContext(CurrentPlanContext);
  // H: the hook's hero — in the primitive's place, or under a plain/band
  // hook when the column leaves room.
  const heroId = current && kind === "hook" ? beat.objects.main : null;
  const heroS = heroId ? (prim ? heroD : Math.min(340, Math.floor((COL.h - used - 40) / CELL) * CELL)) : 0;
  const heroObj = heroId && heroS >= 150;
  // Slam: a pixel underline under the headline when the column has room.
  const underW = Math.floor(Math.min(head.width, 560) / 8) * 8;
  const under = current && kind === "slam" && COL.h - used >= 26 + 24 + 40 && underW >= 200;

  return (
    <Column gap={0}>
      {label && <Kicker k={k} text={label} at={at} invert={Boolean(alertish)} style={{ marginBottom: 24 }} />}
      {band ? (
        <div style={{ background: k.ink, padding: padB, alignSelf: "stretch", ...ditherIn(k, headAt - 2) }}>
          <Lines k={k} fit={head} color={k.paper} at={headAt} />
        </div>
      ) : (
        <Lines k={k} fit={head} color={k.ink} at={headAt} keyWord={key} />
      )}
      {under && <Orn look={look} beat={beat} role="underline" w={underW} h={24} at={deckAt} style={{ marginTop: 26 }} />}
      {kind === "payoff" ? (
        <div style={{ display: "flex", alignItems: "center", gap: 30, marginTop: 36 }}>
          <DitherIn k={k} at={deckAt}>
            <PixelArrow cell={12} color={k.ink} />
          </DitherIn>
          {sub && <Lines k={k} fit={sub} color={k.ink} at={deckAt + STAG * 2} />}
        </div>
      ) : (
        sub && <Lines k={k} fit={sub} color={k.ink} at={deckAt} style={{ marginTop: 36 }} />
      )}
      {heroObj ? (
        <Thing look={look} beat={beat} id={heroId} size={heroS} at={enterAt + 2} slot={SLOT_MAIN} style={{ marginTop: 40 }} />
      ) : (
        heroD >= 160 && (
          <div style={{ marginTop: 40 }}>
            <Hero k={k} D={heroD} at={deckAt} />
          </div>
        )
      )}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// ticker — the number scrambling into the script's figure, digit by digit;
// a dithered bar fills for a share.
// ---------------------------------------------------------------------------
const NO_GLOW = ".dither-num span{text-shadow:none!important}";

const Ticker: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  const at = enterAt + 2;
  const settle = tickerSettle(at, num.number);
  const shape = numShape(num.number);
  const share = shape ? meterShare(shape.value, num.suffix) : 1;
  const spec = roleOf(k, "num");
  const maxW = COL.w;
  // Scramble's own fit, reproduced for the layout (number 1, prefix .55,
  // suffix .45 of the size).
  const em =
    textWidth(num.number, spec.face.m, 1, 0, true) + (num.prefix ? textWidth(num.prefix, spec.face.m, 0.55) + 0.05 : 0) + (num.suffix ? textWidth(num.suffix, spec.face.m, 0.45) + 0.04 : 0);
  const size = Math.min(Math.round(260 * look.typeScale), Math.floor(maxW / Math.max(0.01, em)));
  const meterW = COL.w - 20;
  const meterH = 56;
  return (
    <Column gap={34}>
      <Kicker k={k} text={c.kicker} at={at} />
      <div className="dither-num" style={{ height: size, ...ditherIn(k, at) }}>
        <style>{NO_GLOW}</style>
        <Freeze frame={two(f)}>
          <Scramble parts={num} at={at} settle={at + 8} face={spec.face.key} ink={k.ink} accent={k.ink} size={size} maxW={maxW} lockStep={3} rate={2} enter={1} />
        </Freeze>
      </div>
      {share < 1 && (
        <div style={{ position: "relative", width: meterW, height: meterH, border: `${BORDER}px solid ${k.ink}`, ...ditherIn(k, at + 4) }}>
          <div style={{ position: "absolute", left: CELL, top: CELL }}>
            <Dithered k={k} kind="bar" W={meterW - BORDER * 2 - CELL * 2} H={meterH - BORDER * 2 - CELL * 2} grow={share * stepP(f, at + 8, settle - at - 8)} dark={0.25} />
          </div>
        </div>
      )}
      <Block k={k} text={c.head} at={at + STAG * 3} maxW={COL.w} base={Math.round(68 * look.typeScale)} min={36} maxLines={2} color={k.ink} />
      <Deck k={k} text={c.sub} at={at + STAG * 5} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// dial — a count as pixel squares: the number steps through each value and
// a square fills as each lands.
// ---------------------------------------------------------------------------
const Dial: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const from = Math.round(c.count?.from ?? 0);
  const to = Math.round(c.count?.to ?? 0);
  const suffix = c.count?.suffix ?? "";
  const n = Math.abs(to - from) + 1;
  const dir = to >= from ? 1 : -1;
  const { t0, t1, stepLen, segmented } = dialPace(beat.dur, at, n);
  const F = two(f);
  const idx = F < t0 ? 0 : Math.min(n - 1, Math.floor((F - t0) / stepLen));
  const t = clamp((F - t0) / Math.max(1, t1 - t0));
  const val = segmented ? from + dir * idx : Math.round(from + (to - from) * t);
  const widest = [String(from), String(to)].sort((a, b) => b.length - a.length)[0];
  const spec = roleOf(k, "num");
  const sufSize = 72;
  const sufW = suffix ? textWidth(suffix, spec.face.m, sufSize, spec.track) + 20 : 0;
  const one = fitOne(k, "num", widest, COL.w - sufW, Math.round(280 * look.typeScale));
  const Q = segmented ? Math.min(56, Math.floor((COL.w - (n - 1) * 12) / n / CELL) * CELL) : 0;
  return (
    <Column gap={40}>
      <Kicker k={k} text={c.kicker} at={at} />
      <div style={{ display: "flex", alignItems: "baseline", ...ditherIn(k, at + 2) }}>
        <div style={{ ...typeCss(spec, one.size), color: k.ink }}>{val}</div>
        {suffix && <div style={{ ...typeCss(spec, sufSize), color: k.ink, marginLeft: 20 }}>{suffix}</div>}
      </div>
      {segmented ? (
        <div style={{ display: "flex", gap: 12, ...ditherIn(k, at + 4) }}>
          {Array.from({ length: n }, (_, j) => {
            const on = F >= t0 && j <= idx;
            return <div key={j} style={{ width: Q, height: Q, border: `${BORDER}px solid ${k.ink}`, background: on ? k.ink : undefined, boxSizing: "border-box" }} />;
          })}
        </div>
      ) : (
        <div style={{ ...ditherIn(k, at + 4) }}>
          <Dithered k={k} kind="ramp" W={COL.w - 20} H={56} grow={t} />
        </div>
      )}
      {c.head && <Deck k={k} text={c.head} at={at + STAG * 3} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// versus — two sides, a VS block between them on a dithered rule; the
// second side arrives after the first.
// ---------------------------------------------------------------------------
const Versus: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const hasA = Boolean(c.left.label || c.left.body);
  const hasB = Boolean(c.right.label || c.right.body);
  const both = hasA && hasB;
  const bAt = both ? versusSecond(beat.dur, at) : at;
  const vsH = both ? 130 : 0;
  const sideMaxH = both ? Math.floor((COL.h - (c.kicker ? KICK_H + 20 : 0) - vsH) / 2) - KICK_H : COL.h - (c.kicker ? KICK_H + 20 : 0) - KICK_H - 40;
  const fitSide = (s: { label: string; body: string }, w = COL.w) => (s.body ? fitBlock(k, "display", s.body, { maxW: w, base: Math.round(84 * look.typeScale), min: 36, maxLines: 4 }, sideMaxH) : null);
  // V: each side's object at its right end (left of the rail), when both
  // sides keep their size and line count beside it; one size, one treatment.
  const sideIds = React.useContext(CurrentPlanContext) && both ? beat.objects.sides : null;
  const fa0 = fitSide(c.left);
  const fb0 = fitSide(c.right);
  const hOf = (sd: { label: string }, ft: Fitted | null) => (sd.label ? KICK_H : 0) + (sd.label && ft ? 14 : 0) + (ft?.height ?? 0);
  const vsS = sideIds ? Math.floor(Math.min(170, hOf(c.left, fa0), hOf(c.right, fb0)) / CELL) * CELL : 0;
  const sideW = RIGHT - COL.x - vsS - 24;
  const keeps = (a: Fitted | null, b: Fitted | null) => (!a && !b) || (a !== null && b !== null && a.size === b.size && a.lines.length === b.lines.length);
  const labelFits = (sd: { label: string }) => !sd.label || fitOne(k, "kicker", sd.label, COL.w, 32).width <= sideW;
  const fa1 = vsS >= 100 ? fitSide(c.left, sideW) : null;
  const fb1 = vsS >= 100 ? fitSide(c.right, sideW) : null;
  const vsObj = vsS >= 100 && keeps(fa0, fa1) && keeps(fb0, fb1) && labelFits(c.left) && labelFits(c.right) ? sideIds : null;
  const sideTreat = treatmentPick(saltFor(look, beat, slotItem(0)), art.treatments.length);
  const side = (s: { label: string; body: string }, fit: Fitted | null, t0: number, j: 0 | 1) => (
    <div style={{ position: "relative", alignSelf: vsObj ? "stretch" : undefined, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 14 }}>
      {s.label && <Kicker k={k} text={s.label} at={t0} />}
      {fit && <Lines k={k} fit={fit} color={k.ink} at={t0 + STAG} />}
      {vsObj && <Thing look={look} beat={beat} id={vsObj[j]} size={vsS} at={t0 + U} slot={slotItem(j)} variant={sideTreat} style={{ position: "absolute", right: RAIL_GAP, top: (hOf(s, fit) - vsS) / 2 }} />}
    </div>
  );
  const vs = fitOne(k, "kicker", "VS", 200, 40);
  return (
    <Column gap={0}>
      {c.kicker && <Kicker k={k} text={c.kicker} at={at} style={{ marginBottom: 24 }} />}
      {hasA && side(c.left, vsObj ? fa1 : fa0, at + 2, 0)}
      {both && (
        <div style={{ height: vsH, alignSelf: "stretch", display: "flex", alignItems: "center", gap: 20, ...ditherIn(k, bAt - 6) }}>
          <div style={{ flex: 1, height: CELL * 3, ...ditherFill(0.5, k.n, k.ink) }} />
          <div style={{ ...typeCss(vs.spec, vs.size), ...inverted(k, 0), padding: "10px 18px" }}>VS</div>
          <div style={{ flex: 1, height: CELL * 3, ...ditherFill(0.5, k.n, k.ink) }} />
        </div>
      )}
      {hasB && side(c.right, vsObj ? fb1 : fb0, bAt, 1)}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// gates — a list: each ordinal inverted in a square, the item beside it.
// ---------------------------------------------------------------------------
const Gates: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const { first, step } = gatesPace(beat.dur, at, n, Boolean(c.kicker));
  const base = Math.round((n <= 1 ? 88 : n === 2 ? 80 : n === 3 ? 72 : n === 4 ? 66 : 56) * look.typeScale);
  const gap = n <= 3 ? 52 : n === 4 ? 40 : 28;
  const T = n <= 3 ? 84 : n === 4 ? 76 : 64;
  const textW = COL.w - T - 30;
  const rowMaxH = Math.floor((COL.h - (c.kicker ? KICK_H + 10 : 0) - (n - 1) * gap) / Math.max(1, n)) - 6;
  const spec = roleOf(k, "num");
  const ord = Math.round((T * 0.5 * (spec.grow ?? 1)) / 4) * 4;
  // L: an object at each row's right end (left of the rail) when every row
  // keeps its size and line count beside it; one size, one treatment.
  const fitRow = (it: string, w: number) => fitBlock(k, "display", it, { maxW: w, base, min: 30, maxLines: n <= 2 ? 4 : 2 }, rowMaxH);
  const ids = React.useContext(CurrentPlanContext) && beat.objects.items && beat.objects.items.length === n ? beat.objects.items : null;
  const RS = clamp(Math.round((base * 1.15) / CELL) * CELL, 72, 112);
  const fits0 = items.map((it) => fitRow(it, textW));
  const fits1 = ids ? items.map((it) => fitRow(it, RIGHT - COL.x - T - 30 - RS - 24)) : null;
  const rows = ids && fits1 && fits1.every((ft, j) => ft.size === fits0[j].size && ft.lines.length === fits0[j].lines.length) ? ids : null;
  const rowTreat = treatmentPick(saltFor(look, beat, slotItem(0)), art.treatments.length);
  return (
    <Column gap={gap}>
      <Kicker k={k} text={c.kicker} at={at} />
      {items.map((_, j) => {
        const t0 = first + j * step;
        const fit = rows && fits1 ? fits1[j] : fits0[j];
        const lineH = fit.size * fit.spec.lh;
        return (
          <div key={j} style={{ position: rows ? "relative" : undefined, display: "flex", alignItems: "flex-start", gap: 30, alignSelf: "stretch" }}>
            <div style={{ width: T, height: T, flexShrink: 0, marginTop: Math.max(0, (lineH - T) / 2), display: "flex", alignItems: "center", justifyContent: "center", ...inverted(k, 0), ...typeCss(spec, ord), ...ditherIn(k, t0) }}>{j + 1}</div>
            <Lines k={k} fit={fit} color={k.ink} at={t0 + 2} />
            {rows && <Thing look={look} beat={beat} id={rows[j]} size={RS} at={t0 + 6} slot={slotItem(j)} variant={rowTreat} style={{ position: "absolute", right: RAIL_GAP, top: Math.max(0, (Math.max(fit.height, T) - RS) / 2) }} />}
          </div>
        );
      })}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// options — lettered squares. NEUTRAL BY CONTRACT: every row is drawn the
// same at every frame (one size, one colour, a uniform stagger).
// ---------------------------------------------------------------------------
const Options: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const T = 80;
  const textW = COL.w - T - 30;
  const want = Math.round((n <= 2 ? 84 : n === 3 ? 76 : 68) * look.typeScale);
  const sizeAt = (w: number) => Math.min(...items.map((it) => fitRole(k, "display", it, { maxW: w, base: want, min: 28, maxLines: 2 }).size), want);
  const fitsAt = (w: number, sz: number) => items.map((it) => fitRole(k, "display", it, { maxW: w, base: sz, min: sz, maxLines: 2 }));
  const size = sizeAt(textW);
  const fits0 = fitsAt(textW, size);
  // L: an object at each option's right end only when the options keep
  // their one size and every line count beside it. NEUTRAL: every option's
  // object is drawn the same way (one salt, one size, the rows' stagger).
  const ids = React.useContext(CurrentPlanContext) && beat.objects.items && beat.objects.items.length === n ? beat.objects.items : null;
  const OS = 88;
  const optW = RIGHT - COL.x - T - 30 - OS - 24;
  const fits1 = ids && sizeAt(optW) === size ? fitsAt(optW, size) : null;
  const rows = ids && fits1 && fits1.every((ft, j) => ft.lines.length === fits0[j].lines.length) ? ids : null;
  const fits = rows && fits1 ? fits1 : fits0;
  const rowSalt = saltFor(look, beat, slotItem(0));
  const h = Math.max(T, ...fits.map((x) => Math.round(x.height)));
  const first = at + STAG * 3;
  const rowGap = n <= 3 ? 34 : 26;
  const promptMaxH = COL.h - n * h - n * rowGap - (c.kicker ? KICK_H + rowGap : 0) - 30;
  const spec = roleOf(k, "num");
  return (
    <Column gap={rowGap}>
      <Kicker k={k} text={c.kicker} at={at} />
      <Block k={k} text={c.head} at={at + STAG} maxW={COL.w} base={Math.round(84 * look.typeScale)} min={44} maxLines={3} maxH={promptMaxH} color={k.ink} style={{ marginBottom: 12 }} />
      {items.map((_, j) => {
        const t0 = first + j * U;
        return (
          <div key={j} style={{ position: rows ? "relative" : undefined, alignSelf: "stretch", height: h, display: "flex", alignItems: "center", gap: 30 }}>
            <div style={{ width: T, height: T, flexShrink: 0, boxSizing: "border-box", border: `${BORDER}px solid ${k.ink}`, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, 40 * (spec.grow ?? 1)), color: k.ink, ...ditherIn(k, t0) }}>{LETTERS[j]}</div>
            <Lines k={k} fit={fits[j]} color={k.ink} at={t0 + 2} />
            {rows && <Thing look={look} beat={beat} id={rows[j]} size={OS} at={t0 + 6} slot={slotItem(j)} salt={rowSalt} style={{ position: "absolute", right: RAIL_GAP, top: (h - OS) / 2 }} />}
          </div>
        );
      })}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// bars — dithered cylinders standing on a baseline (the leader shaded
// darker, the rest lighter), values on top, labels underneath; when labels
// are too long for columns, bars lie along the rows instead. A withheld
// leader's name inverts when it is revealed.
// ---------------------------------------------------------------------------
const Bars: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const data = c.data;
  const n = data.length;
  const at = enterAt + 2;
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1e-9);
  const spec = roleOf(k, "num");
  const reveal = beat.withholdUntil;
  const first = at + STAG * 3;
  const grow = clamp(Math.round(beat.dur * 0.3), U * 2, U * 3);
  const P = Math.floor(COL.w / Math.max(1, n));
  const labelsOf = (j: number) => [barLabelAt(beat, j, 0), j === beat.leader && beat.leaderLabel ? beat.leaderLabel : ""].filter(Boolean);
  const colLabel = Math.min(n <= 3 ? 40 : 34, ...data.flatMap((_, j) => labelsOf(j).map((s) => fitOne(k, "copy", s, P - 20, 40).size)));
  const columns = n <= 5 && colLabel >= 26;
  const valuePx = (s: number) => Math.max(...data.map((d) => textWidth(formatValue(d.value), spec.face.m, s, spec.track, true)));
  const kickH = c.kicker ? KICK_H + 30 : 0;
  const subFit = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 2 }) : null;
  const subH = subFit ? subFit.height + 40 : 0;
  const subAt = first + n * STAG + STAG * 2;
  const shade = (lead: boolean) => (lead ? { dark: 0.4, light: 0 } : { dark: 0, light: 0.22 });

  const labelEl = (j: number, one: { size: number; text: string; spec: ReturnType<typeof roleOf> }, t0: number) => {
    const named = j === beat.leader && reveal >= 0 && f >= reveal;
    const pad = Math.max(4, Math.round(one.size * 0.14));
    return <div style={{ ...typeCss(one.spec, one.size), color: k.ink, ...(named ? inverted(k, pad) : null), ...ditherIn(k, t0) }}>{one.text}</div>;
  };
  const valueOf = (v: number, g: number) => (g >= 1 ? formatValue(v) : formatLike(v * g, { decimals: decimalsOf(v), grouped: true }));

  if (columns) {
    const valSize = Math.floor(Math.min((n <= 3 ? 52 : 44) * (spec.grow ?? 1), ((P - 12) * 44) / Math.max(1, valuePx(44))) / 4) * 4;
    const cw = Math.min(150, Math.floor((P * 0.62) / CELL) * CELL);
    const labelH = Math.ceil(colLabel * 1.32) + 28;
    const valH = Math.ceil(valSize * 1.1) + 14;
    const Hmax = Math.max(160, Math.min(640, COL.h - kickH - subH - labelH - valH - 10));
    const baseY = valH + Hmax;
    return (
      <Column gap={0}>
        <Kicker k={k} text={c.kicker} at={at} style={{ marginBottom: 30 }} />
        <div style={{ position: "relative", width: COL.w, height: baseY + labelH }}>
          <div style={{ position: "absolute", left: 0, top: baseY, width: COL.w, height: CELL, background: k.ink, ...ditherIn(k, at + 2) }} />
          {data.map((d, j) => {
            const t0 = first + j * STAG;
            const g = stepP(f, t0 + 4, grow);
            const lead = j === beat.leader;
            const target = Math.max(CELL * 8, Math.round(((Math.abs(d.value) / max) * Hmax) / CELL) * CELL);
            const label = fitOne(k, "copy", barLabelAt(beat, j, f), P - 20, colLabel);
            const cx = j * P + P / 2;
            const hNow = Math.round((target * g) / CELL) * CELL;
            return (
              <React.Fragment key={j}>
                <div style={{ position: "absolute", left: cx - cw / 2, top: baseY - target, ...ditherIn(k, t0) }}>
                  <Dithered k={k} kind="column" W={cw} H={target} grow={g} {...shade(lead)} />
                </div>
                <div style={{ position: "absolute", left: j * P, width: P, top: baseY - hNow - valH, height: valH, display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 10, visibility: g > 0 ? "visible" : "hidden" }}>
                  <div style={{ ...typeCss(spec, valSize), color: k.ink }}>{valueOf(d.value, g)}</div>
                </div>
                <div style={{ position: "absolute", left: j * P, width: P, top: baseY + 22, display: "flex", justifyContent: "center" }}>{labelEl(j, label, t0)}</div>
              </React.Fragment>
            );
          })}
        </div>
        {subFit && <Lines k={k} fit={subFit} color={k.ink} at={subAt} style={{ marginTop: 40 }} />}
      </Column>
    );
  }

  const rows =
    n <= 2
      ? { bh: 56, label: 52, val: 56, gap: 48 }
      : n === 3
        ? { bh: 52, label: 48, val: 52, gap: 40 }
        : n === 4
          ? { bh: 44, label: 44, val: 48, gap: 32 }
          : { bh: 36, label: 38, val: 40, gap: 22 };
  const m = { ...rows, val: rows.val * (spec.grow ?? 1) };
  const valW = valuePx(m.val) + 30;
  const reach = Math.floor((COL.w - valW) / CELL) * CELL;
  return (
    <Column gap={0}>
      <Kicker k={k} text={c.kicker} at={at} style={{ marginBottom: 40 }} />
      {data.map((d, j) => {
        const t0 = first + j * STAG;
        const g = stepP(f, t0 + 4, grow);
        const lead = j === beat.leader;
        const target = Math.max(CELL * 10, Math.round(((Math.abs(d.value) / max) * reach) / CELL) * CELL);
        const label = fitOne(k, "copy", barLabelAt(beat, j, f), COL.w - 20, m.label);
        const len = Math.round((target * g) / CELL) * CELL;
        return (
          <div key={j} style={{ alignSelf: "stretch", marginTop: j ? m.gap : 0 }}>
            <div style={{ display: "flex", marginBottom: 14 }}>{labelEl(j, label, t0)}</div>
            <div style={{ position: "relative", height: m.bh }}>
              <div style={{ position: "absolute", left: 0, top: 0, ...ditherIn(k, t0) }}>
                <Dithered k={k} kind="bar" W={target} H={m.bh} grow={g} {...shade(lead)} />
              </div>
              <div style={{ position: "absolute", left: len + 18, top: m.bh / 2 - m.val * 0.5, ...typeCss(spec, m.val), color: k.ink, visibility: g > 0 ? "visible" : "hidden" }}>{valueOf(d.value, g)}</div>
            </div>
          </div>
        );
      })}
      {subFit && <Lines k={k} fit={subFit} color={k.ink} at={subAt} style={{ marginTop: 44 }} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// icon — an outlined tile with a dithered shadow: a stock shape redrawn into
// the subject's icon.
// ---------------------------------------------------------------------------
const SHAPES = ["bolt", "node", "globe"];

const Icon: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const T = 272;
  const ICON = Math.round(T * 0.6);
  const pool = SHAPES.filter((d) => d !== beat.icon);
  const from = pool[Math.floor(hash(look.kindSalt + 3, beat.index) * pool.length) % pool.length];
  const morphAt = at + U;
  const inv = beat.risk;
  const headMaxH = COL.h - T - SHADOW - 40 - (c.kicker ? KICK_H + 10 : 0) - (c.sub ? 190 : 0);
  // I: the library object in the tile's place.
  const main = React.useContext(CurrentPlanContext) ? beat.objects.main : null;
  return (
    <Column gap={38}>
      <Kicker k={k} text={c.kicker} at={at} />
      {main ? (
        <Thing look={look} beat={beat} id={main} size={T + SHADOW} at={at + 2} slot={SLOT_MAIN} />
      ) : (
      <div style={{ position: "relative", width: T + SHADOW, height: T + SHADOW, ...ditherIn(k, at + 2) }}>
        <div style={{ position: "absolute", left: SHADOW, top: SHADOW, width: T, height: T, ...ditherFill(0.5, k.n, k.ink) }} />
        <div style={{ position: "absolute", left: 0, top: 0, width: T, height: T, boxSizing: "border-box", border: `${BORDER}px solid ${k.ink}`, background: inv ? k.ink : k.paper }}>
          <div style={{ position: "absolute", left: (T - BORDER * 2 - ICON) / 2, top: (T - BORDER * 2 - ICON) / 2, width: ICON, height: ICON }}>
            <Freeze frame={two(k.f)}>
              <IconMorph from={from} to={beat.icon} color={inv ? k.paper : k.ink} strokeWidth={2.2} start={morphAt} dur={U + 4} size={ICON} />
            </Freeze>
          </div>
        </div>
      </div>
      )}
      <Block k={k} text={c.head} at={at + STAG * 3} maxW={COL.w} base={Math.round(84 * look.typeScale)} min={40} maxLines={3} maxH={headMaxH} color={k.ink} />
      <Deck k={k} text={c.sub} at={at + STAG * 6} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the sourced sentence on a plate under a pixel quote mark, the
// source under it.
// ---------------------------------------------------------------------------
const Excerpt: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const W = COL.w - SHADOW;
  const padX = 34;
  const textW = W - padX * 2 - BORDER * 2;
  const subFit = c.sub ? fitRole(k, "copy", c.sub, { maxW: textW, base: 38, min: 26, maxLines: 3 }) : null;
  const headMaxH = COL.h - 150 - SHADOW - (c.kicker ? KICK_H + 20 : 0) - (subFit ? 24 + subFit.height : 0) - (c.via ? 90 : 0) - 60;
  const head = fitBlock(k, "copy", c.head, { maxW: textW, base: Math.round(60 * look.typeScale), min: 34, maxLines: 7 }, headMaxH);
  const end = at + STAG * 3 + head.lines.length * STAG + U;
  return (
    <Column gap={0}>
      <Kicker k={k} text={c.kicker} at={at} style={{ marginBottom: 24 }} />
      <Plate k={k} W={W} at={at}>
        <div style={{ padding: `30px ${padX}px 32px` }}>
          <DitherIn k={k} at={at + STAG} style={{ marginBottom: 24 }}>
            <PixelShape rows={QUOTE} cell={16} color={k.ink} />
          </DitherIn>
          <Lines k={k} fit={head} color={k.ink} at={at + STAG * 3} />
          {subFit && <Lines k={k} fit={subFit} color={k.ink} at={end} style={{ marginTop: 24 }} />}
        </div>
      </Plate>
      {c.via && <Kicker k={k} text={`VIA ${c.via}`} at={end + STAG * 2} style={{ marginTop: 26 }} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action as a pixel button: paper type and an arrow on
// solid ink over a dithered shadow; it presses into the shadow twice.
// ---------------------------------------------------------------------------
const Stamp: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const hasCard = Boolean(c.head || c.sub);
  const land = stampLand(at, hasCard);
  const W = COL.w - SHADOW;
  const padX = 40;
  const A = 9 * 10;
  const badge = fitRole(k, "display", c.badge, { maxW: W - padX * 3 - A, base: hasCard ? 68 : 84, min: 32, maxLines: 3 });
  const H = Math.max(150, Math.ceil(badge.height) + 72);
  const F = two(f);
  const pressed = (t: number) => F >= t && F < t + 4;
  const down = pressed(land + U + 6) || pressed(land + U * 3) ? SHADOW : 0;
  return (
    <Column gap={56}>
      {hasCard && (
        <div style={{ alignSelf: "stretch" }}>
          <Block k={k} text={c.head} at={at + STAG} maxW={COL.w} base={Math.round(80 * look.typeScale)} min={36} maxLines={4} color={k.ink} />
          {c.sub && <Block k={k} role="copy" text={c.sub} at={at + STAG * 4} maxW={COL.w} base={42} min={28} maxLines={3} color={k.ink} style={{ marginTop: c.head ? 22 : 0 }} />}
        </div>
      )}
      {c.badge && (
        <div style={{ position: "relative", width: W + SHADOW, height: H + SHADOW, ...ditherIn(k, land - 4) }}>
          <div style={{ position: "absolute", left: SHADOW, top: SHADOW, width: W, height: H, ...ditherFill(0.5, k.n, k.ink) }} />
          <div style={{ position: "absolute", left: down, top: down, width: W, height: H, background: k.ink, display: "flex", alignItems: "center", gap: padX, paddingLeft: padX }}>
            <PixelArrow cell={10} color={k.paper} />
            <Lines k={k} fit={badge} color={k.paper} at={land} />
          </div>
        </div>
      )}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// reveal — the answer in an inverted square: the withheld mark dithers out,
// then the letter dithers in.
// ---------------------------------------------------------------------------
const Reveal: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const letter = beat.answerLetter;
  const land = revealLand(at, Boolean(letter));
  const T = 256;
  const spec = roleOf(k, "num");
  const L = Math.floor(160 / 4) * 4;
  const wSize = Math.floor(Math.min(104, ((T - 60) * 100) / Math.max(1, textWidth(WITHHELD, spec.face.m, 100, spec.track, true))) / 4) * 4;
  const headMaxH = COL.h - (letter ? T + 40 : 0) - (c.kicker ? KICK_H + 10 : 0) - (c.sub ? 190 : 0);
  return (
    <Column gap={38}>
      <Kicker k={k} text={c.kicker} at={at} />
      {letter && (
        <div style={{ position: "relative", width: T, height: T, background: k.ink, ...ditherIn(k, at + 2) }}>
          {f < land && (
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, wSize), color: k.paper, ...ditherMask(stepP(f, land - U, U), k.n, true) }}>{WITHHELD}</div>
          )}
          {f >= land && (
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, L), color: k.paper, ...ditherIn(k, land) }}>{letter}</div>
          )}
        </div>
      )}
      <Block k={k} text={c.head} at={letter ? land + 6 : at + STAG} maxW={COL.w} base={Math.round(104 * look.typeScale)} min={44} maxLines={4} maxH={headMaxH} color={k.ink} />
      <Deck k={k} text={c.sub} at={(letter ? land : at) + U + 8} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// logo — the look's primitive over the channel's name, the handle under it.
// ---------------------------------------------------------------------------
const Logo: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const at = enterAt + 2;
  const nameAt = logoName(at);
  const name = fitOne(k, "display", CHANNEL_NAME, COL.w, Math.round(112 * look.typeScale));
  const handle = beat.content.handle ? fitOne(k, "copy", beat.content.handle, COL.w, 44) : null;
  return (
    <Column align="center" gap={44}>
      <Hero k={k} D={240} at={at} kind="sphere" />
      <div style={{ ...typeCss(name.spec, name.size), color: k.ink, ...ditherIn(k, nameAt) }}>{name.text}</div>
      {handle && <div style={{ ...typeCss(handle.spec, handle.size), color: k.ink, ...ditherIn(k, nameAt + STAG * 3) }}>{handle.text}</div>}
    </Column>
  );
};

export const SCENES: Record<BeatKind, React.FC<Ctx>> = {
  hook: SignScene,
  ticker: Ticker,
  dial: Dial,
  versus: Versus,
  gates: Gates,
  options: Options,
  bars: Bars,
  icon: Icon,
  card: SignScene,
  excerpt: Excerpt,
  slam: SignScene,
  stamp: Stamp,
  reveal: Reveal,
  payoff: SignScene,
  logo: Logo,
};

// Re-exported for the stage and index.
export type { Beat };
