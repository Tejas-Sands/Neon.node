// styles/transit/scenes.tsx — one renderer per beat kind for Transit.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, the answer letter (the engine's WITHHELD mark until the
// reveal), list ordinals, option letters, the channel name, the engine's
// alert label and this style's two chrome words (VIA, VS). It chooses only
// HOW to show them — never copy, numbers or verdicts. Stations, lines,
// badges and arrows are shapes, never words. No line names, no place names.
//
// LAYOUT: every scene draws the route line down its own gutter (so a recap
// tile shows it too); content sits in the column right of it and puts its
// stations on the line.
//
// OBJECTS (art.tsx), current plans only: the hook's hero is a sign on a spur
// under the headline when the column leaves room; the icon beat's tile
// becomes the library object; list rows (gates, options) carry their
// objects at the right end, and versus sides theirs at each side's right
// end, only when the words keep their size and line count beside them.
// Ornaments, one per scene: a platform stripe under a slam's headline, a
// station mark at the right of a card's header strip.
import React from "react";
import { IconMorph, Odometer } from "../../engine/fx";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import { WITHHELD, barLabelAt } from "../../engine/plan";
import { hash } from "../../engine/rng";
import { ALERT_LABEL, CHANNEL_NAME, SAFE } from "../../engine/safe";
import { textWidth } from "../../engine/text";
import type { Beat, BeatKind, SceneCtx as EngineCtx } from "../../engine/types";
import {
  ArrowTile,
  Arrive,
  Badge,
  Block,
  COL,
  Column,
  Kicker,
  LINE_X,
  Lines,
  STAG,
  Stop,
  TO_LINE,
  TRAVEL,
  U,
  arrive,
  arriving,
  clamp,
  decimalsOf,
  fitBlock,
  fitOne,
  fitRole,
  formatLike,
  formatValue,
  keyWordIndex,
  numShape,
  roleOf,
  typeCss,
  useKit,
  type Fitted,
  type Kit,
} from "./kit";
import { TransitObject, TransitOrnament, art } from "./art";
import type { TransitLook } from "./look";
import { TERMINUS_Y } from "./stage";

type Ctx = EngineCtx<TransitLook>;

const LETTERS = "ABCD";

// --- The object library ---------------------------------------------------------
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
/** A right-end object's margin from the column's right edge to the rail. */
const RAIL_GAP = COL.x + COL.w - RIGHT;
const saltFor = (look: TransitLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);

/** A library object in a size x size box. */
const Thing: React.FC<{ look: TransitLook; beat: Beat; id: string; size: number; at: number; slot: number; variant?: number; salt?: number; style?: React.CSSProperties }> = ({ look, beat, id, size, at, slot, variant, salt, style }) => {
  const sl = salt ?? saltFor(look, beat, slot);
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0, pointerEvents: "none", ...style }}>
      <TransitObject look={look} id={id} size={size} variant={variant ?? treatmentPick(sl, art.treatments.length)} at={at} salt={sl} risk={beat.risk} />
    </div>
  );
};

/** The scene's one library ornament in a w x h box. */
const Orn: React.FC<{ look: TransitLook; beat: Beat; role: OrnamentRole; w: number; h: number; at: number; tone?: "on"; style?: React.CSSProperties }> = ({ look, beat, role, w, h, at, tone, style }) => {
  const sl = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <div style={{ position: "relative", width: w, height: h, flexShrink: 0, pointerEvents: "none", ...style }}>
      <TransitOrnament look={look} role={role} w={w} h={h} variant={variantPick(sl, art.ornaments[role])} at={at} salt={sl} tone={tone} />
    </div>
  );
};

// Landing times, scene-local, shared with the sound cues (index.ts). `at` is
// the scene's first frame of entrance (enterAt + 2).
/** ticker: the frame the number's last wheel locks. */
export const tickerSettle = (dur: number, at: number) => at + 6 + clamp(Math.round(dur * 0.3), U * 2, U * 3);
/** versus: the frame the branch reaches the second side. */
export const versusSecond = (dur: number, at: number) => at + clamp(Math.round(dur * 0.22), U + 4, U * 4);
/** gates: first stop and the gap between stops (the last lands by ~40%). */
export const gatesPace = (dur: number, at: number, n: number, kicker: boolean) => {
  const first = at + (kicker ? STAG * 2 : 0);
  const step = n > 1 ? clamp(Math.floor((dur * 0.42 - U - first) / (n - 1)), STAG * 3, U * 3) : 0;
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
/** stamp: the frame the sign's arrow lands. */
export const stampLand = (at: number, hasCard: boolean) => (hasCard ? at + U + STAG * 2 : at + STAG);
/** reveal: the frame the board turns from the withheld mark to the answer. */
export const revealLand = (at: number, letter: boolean) => (letter ? at + U * 2 : at + STAG);
/** logo: the frame the channel name arrives at the terminus. */
export const logoName = (at: number) => at + 6;

/** A meter's share: a percentage or an "n / max" rating reads on its own
 * scale; any other number fills the meter. */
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
/** The route line down this scene's gutter (the stage draws the same line in
 * world space; this copy is what a recap tile shows). The logo scene is the
 * terminus: the line stops at its station under a bar. */
const Gutter: React.FC<{ look: TransitLook; beat: Beat }> = ({ look, beat }) => {
  const w = look.lineW;
  const end = beat.kind === "logo" ? TERMINUS_Y : SAFE.H;
  return (
    <>
      <div style={{ position: "absolute", left: LINE_X - w / 2, top: 0, width: w, height: end, background: look.route.line }} />
      {beat.kind === "logo" && <div style={{ position: "absolute", left: LINE_X - w * 1.6, top: end - w * 0.5, width: w * 3.2, height: w, background: look.route.line }} />}
    </>
  );
};

/** A spur: the route colour from the line to an element's left edge (the
 * element's left is the column's left), at height y. */
const Spur: React.FC<{ k: Kit; y: number; at: number; to?: number; color?: string }> = ({ k, y, at, to = 0, color }) => {
  const p = arrive(k.f, at, 8);
  const w = k.look.lineW;
  const len = to - TO_LINE;
  return <div style={{ position: "absolute", left: TO_LINE, top: y - w / 2, width: len * p, height: w, background: color ?? k.accent }} />;
};

/** The deck: copy in the soft ink. */
const Deck: React.FC<{ k: Kit; text: string; at: number; maxW?: number; style?: React.CSSProperties }> = ({ k, text, at, maxW = COL.w, style }) => {
  if (!text) return null;
  const fit = fitRole(k, "copy", text, { maxW, base: 50, min: 32, maxLines: 3 });
  return <Lines k={k} fit={fit} color={k.soft} at={at} style={style} />;
};

/** A scene's label: a kicker, or for an alert a pill in the route colour. */
const Label: React.FC<{ k: Kit; text: string; at: number; alert: boolean; style?: React.CSSProperties }> = ({ k, text, at, alert, style }) => {
  if (!text) return null;
  if (!alert) return <Kicker k={k} text={text} at={at} style={style} />;
  const one = fitOne(k, "kicker", text, COL.w - 60, 36);
  return (
    <div style={{ ...style, ...arriving(k.f, at, U, -24) }}>
      <div style={{ ...typeCss(one.spec, one.size), color: k.on, background: k.accent, borderRadius: 999, padding: "10px 26px 8px" }}>{one.text}</div>
    </div>
  );
};

/** Centre of the first line of a fitted block, px from its top. */
const firstLineY = (fit: Fitted) => (fit.size * fit.spec.lh) / 2;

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
  const base = Math.round({ hook: 148, slam: 172, card: 104, payoff: 128 }[kind as "hook" | "slam" | "card" | "payoff"] * look.typeScale);
  const panel = kind === "card" || (kind === "hook" && look.hookMark === "panel");
  const padX = panel ? 44 : 0;
  const padY = panel ? 38 : 0;
  const innerW = COL.w - padX * 2;
  const subFit = c.sub ? fitRole(k, "copy", c.sub, { maxW: innerW, base: kind === "card" ? 44 : 50, min: 30, maxLines: 3 }) : null;
  const labelH = label ? 72 : 0;
  const strip = kind === "card" && Boolean(label);
  const headMaxH = COL.h - labelH - (subFit ? subFit.height + 40 : 0) - padY * 2 - (kind === "payoff" ? 140 : 0) - (look.hookMark === "bar" && kind === "hook" ? 60 : 0);
  const head = fitBlock(k, "display", c.head, { maxW: innerW, base, min: 44, maxLines: 5 }, headMaxH);
  const key = kind === "slam" ? keyWordIndex(c.head) : -1;
  const headAt = at + (label ? STAG : 0);
  const lineCount = head.lines.length;
  const deckAt = headAt + lineCount * STAG + 6;
  const ink = panel ? look.ground.panelInk : k.ink;
  const bar = kind === "hook" && look.hookMark === "bar";
  const current = React.useContext(CurrentPlanContext);
  // The column the sign leaves free (it is centred in the column).
  const panelOnlyH = (strip ? 76 : 0) + padY * 2 + head.height + (subFit ? subFit.height + 24 : 0);
  const used = panel ? (!strip && label ? 72 : 0) + panelOnlyH : labelH + head.height + (bar ? 60 : 0) + (subFit ? subFit.height + (bar ? 26 : 40) : 0) + (kind === "payoff" ? 140 : 0);
  const HERO_GAP = 44;
  // H: the hook's hero, a sign on a spur under it.
  const heroId = current && kind === "hook" ? beat.objects.main : null;
  const heroS = heroId ? Math.floor(Math.min(340, COL.h - used - HERO_GAP - 20)) : 0;
  const heroEl =
    heroId && heroS >= 150 ? (
      <div style={{ position: "relative", alignSelf: "stretch", height: heroS, marginTop: panel ? HERO_GAP - 26 : HERO_GAP }}>
        <Spur k={k} y={heroS / 2} at={enterAt + 2} />
        <Thing look={look} beat={beat} id={heroId} size={heroS} at={enterAt + 2} slot={SLOT_MAIN} style={{ position: "absolute", left: 0, top: 0 }} />
      </div>
    ) : null;
  // Slam: a platform stripe under the headline when the column has room.
  const underW = Math.round(Math.min(head.width, 560));
  const under = current && kind === "slam" && COL.h - used >= 26 + 24 + 40 && underW >= 200;
  // Card: a station mark at the right of the header strip.
  const MARK_W = 92;
  const MARK_H = 44;
  const markOn = current && strip && fitOne(k, "kicker", label, innerW, 38).width + MARK_W + 40 <= innerW;

  const headline = <Lines k={k} fit={head} color={ink} at={headAt} keyWord={key} keyMode="pill" />;

  if (panel) {
    // A sign panel: the card's header strip carries its kicker; a spur
    // joins the panel to the line.
    const stripH = strip ? 76 : 0;
    const panelH = stripH + padY * 2 + head.height + (subFit ? subFit.height + 24 : 0);
    return (
      <Column gap={26}>
        {!strip && <Label k={k} text={label} at={at} alert={Boolean(alertish)} />}
        <div style={{ position: "relative", alignSelf: "stretch" }}>
          <Spur k={k} y={stripH ? stripH / 2 : padY + firstLineY(head)} at={at} />
          <Arrive f={k.f} at={at} dx={-48} style={{ width: COL.w, height: panelH, background: look.ground.panel, borderRadius: 18, overflow: "hidden" }}>
            {strip && (
              <div style={{ position: "relative", height: stripH, background: k.accent, display: "flex", alignItems: "center", paddingLeft: padX }}>
                <Kicker k={k} text={label} at={at + STAG} color={k.on} maxW={innerW} />
                {markOn && <Orn look={look} beat={beat} role="accent" w={MARK_W} h={MARK_H} at={at + U} tone="on" style={{ position: "absolute", right: padX, top: (stripH - MARK_H) / 2 }} />}
              </div>
            )}
            <div style={{ padding: `${padY}px ${padX}px`, display: "flex", flexDirection: "column", gap: 24 }}>
              {headline}
              {subFit && <Lines k={k} fit={subFit} color={ink} at={deckAt} />}
            </div>
          </Arrive>
          <Stop k={k} y={stripH ? stripH / 2 : padY + firstLineY(head)} at={at} major />
        </div>
        {heroEl}
      </Column>
    );
  }

  return (
    <Column gap={0}>
      {label && <Label k={k} text={label} at={at} alert={Boolean(alertish)} style={{ marginBottom: 28 }} />}
      <div style={{ position: "relative", alignSelf: "stretch" }}>
        <Stop k={k} y={firstLineY(head)} at={at} major />
        {headline}
        {bar && (
          <div style={{ position: "relative", height: 60 }}>
            <Spur k={k} y={34} at={deckAt - 6} to={Math.max(240, head.width * 0.8)} />
          </div>
        )}
        {under && <Orn look={look} beat={beat} role="underline" w={underW} h={24} at={deckAt} style={{ marginTop: 26 }} />}
      </div>
      {kind === "payoff" ? (
        <div style={{ display: "flex", alignItems: "center", gap: 30, marginTop: 44 }}>
          <ArrowTile k={k} size={96} dir="right" at={deckAt} />
          {subFit && <Lines k={k} fit={fitRole(k, "copy", c.sub, { maxW: COL.w - 126, base: 50, min: 30, maxLines: 3 })} color={k.soft} at={deckAt + STAG} />}
        </div>
      ) : (
        subFit && <Lines k={k} fit={subFit} color={k.soft} at={deckAt} style={{ marginTop: bar ? 26 : 40 }} />
      )}
      {heroEl}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// ticker — the number on a line badge, its wheels rolling to the script's
// figure; a spur joins the badge to the line.
// ---------------------------------------------------------------------------
const Ticker: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  const at = enterAt + 2;
  const settle = tickerSettle(beat.dur, at);
  const shape = numShape(num.number);
  const share = shape ? meterShare(shape.value, num.suffix) : 1;
  const sym = (num.prefix.match(/[$€£¥]\s*$/) ?? [""])[0].trim();
  const lead = num.prefix.replace(/[$€£¥]\s*$/, "").trim();
  const bigSuffix = /^(%|x|×)$/.test(num.suffix);
  const sufRatio = bigSuffix ? 0.72 : 0.4;
  const spec = roleOf(k, "num");
  const em = (s: string, ratio = 1) => (s ? textWidth(s, spec.face.m, 100, spec.track, true) * ratio : 0);
  const sufGap = num.suffix && !bigSuffix ? 14 : 4;
  const padX = 44;
  const emTotal = em(sym) + em(num.number) + (num.suffix ? em(num.suffix, sufRatio) : 0);
  const size = Math.max(1, Math.min(Math.round(210 * look.typeScale), Math.floor(((COL.w - padX * 2 - sufGap) * 100) / Math.max(1, emTotal))));
  const badgeW = Math.round((emTotal * size) / 100 + sufGap + padX * 2);
  const badgeH = Math.round(size * 1.28);
  const meterW = COL.w - 40;
  const fill = arrive(f, at + 8, settle - at - 8);
  return (
    <Column gap={30}>
      <Kicker k={k} text={c.kicker} at={at} />
      {lead && <Block k={k} role="copy" text={lead} at={at + STAG} maxW={COL.w} base={44} min={30} maxLines={1} color={k.soft} />}
      <div style={{ position: "relative", alignSelf: "stretch", height: badgeH }}>
        <Spur k={k} y={badgeH / 2} at={at} />
        <Arrive f={f} at={at + 2} dx={-60} style={{ position: "absolute", left: 0, top: 0, width: badgeW, height: badgeH, borderRadius: look.badge === "square" ? 22 : badgeH / 2, background: k.accent, display: "flex", alignItems: "center", justifyContent: "center", gap: 0 }}>
          {sym && <div style={{ ...typeCss(spec, size), color: k.on }}>{sym}</div>}
          <Odometer text={num.number} face={spec.face.key} size={size} color={k.on} at={at + 6} settle={settle} lh={1.1} stag={3} unit={14} step={1} />
          {num.suffix && <div style={{ ...typeCss(spec, Math.round(size * sufRatio)), color: k.on, marginLeft: sufGap, alignSelf: bigSuffix ? "center" : "flex-end", marginBottom: bigSuffix ? 0 : size * 0.18 }}>{num.suffix}</div>}
        </Arrive>
        <Stop k={k} y={badgeH / 2} at={at} major />
      </div>
      {share < 1 && (
        <div style={{ position: "relative", width: meterW, height: 26, marginTop: 6 }}>
          <div style={{ position: "absolute", left: 0, top: 9, width: meterW, height: 8, background: look.ground.ghost, borderRadius: 4 }} />
          <div style={{ position: "absolute", left: 0, top: 5, width: meterW * share * fill, height: 16, background: k.accent, borderRadius: 8 }} />
        </div>
      )}
      <Block k={k} text={c.head} at={at + STAG * 3} maxW={COL.w} base={Math.round(74 * look.typeScale)} min={40} maxLines={2} color={k.ink} />
      <Deck k={k} text={c.sub} at={at + STAG * 5} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// dial — a countdown as stops: the number changes on each value while the
// train runs down a branch line, stop by stop.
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
  const idx = f < t0 ? 0 : Math.min(n - 1, Math.floor((f - t0) / stepLen));
  const t = clamp((f - t0) / Math.max(1, t1 - t0));
  const val = segmented ? from + dir * idx : Math.round(from + (to - from) * t);
  const changeAt = segmented ? (idx > 0 ? t0 + idx * stepLen : at) : at;
  const widest = [String(from), String(to)].sort((a, b) => b.length - a.length)[0];
  const spec = roleOf(k, "num");
  const sufSize = 84;
  const sufW = suffix ? textWidth(suffix, spec.face.m, sufSize, spec.track) + 16 : 0;
  const one = fitOne(k, "num", widest, COL.w - sufW, Math.round(300 * look.typeScale));
  const roll = arrive(f, changeAt, 8);
  // The branch: a level line from the route line across the column.
  const W = COL.w - 30;
  const stops = segmented ? n : 2;
  const gap = W / Math.max(1, stops - 1);
  // The train moves on to the next stop as each value lands.
  const hop = idx >= 1 ? TRAVEL(clamp((f - (t0 + idx * stepLen)) / Math.min(stepLen, 10))) : 1;
  const trainX = segmented ? (idx - 1 + hop) * gap : t * W;
  const white = look.ground.dark ? look.ground.bg : "#ffffff";
  const lineY = 40;
  return (
    <Column gap={36}>
      <Kicker k={k} text={c.kicker} at={at} />
      <div style={{ display: "flex", alignItems: "baseline", overflow: "hidden", ...arriving(f, at + 2) }}>
        <div style={{ ...typeCss(spec, one.size), color: k.ink, transform: `translateY(${((1 - roll) * one.size * 0.35).toFixed(1)}px)`, opacity: 0.25 + 0.75 * roll }}>{val}</div>
        {suffix && <div style={{ ...typeCss(spec, sufSize), color: k.accent, marginLeft: 16 }}>{suffix}</div>}
      </div>
      <div style={{ position: "relative", alignSelf: "stretch", height: lineY * 2 }}>
        <Spur k={k} y={lineY} at={at + 2} to={W} />
        <Stop k={k} y={lineY} at={at + 2} major />
        <svg width={W + 40} height={lineY * 2} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          {Array.from({ length: stops }, (_, j) => {
            const s = arrive(f, at + 6 + j * 2, 8);
            const passed = segmented ? j < idx || (j === idx && f >= t0) : j === 0 || t >= 1;
            return s > 0 ? <circle key={j} cx={j * gap} cy={lineY} r={look.lineW * 0.7 * s} fill={passed ? k.accent : white} stroke={k.ink} strokeWidth={Math.max(4, look.lineW * 0.28)} /> : null;
          })}
          {f >= t0 && <circle cx={trainX} cy={lineY} r={look.lineW * 0.95} fill={k.ink} stroke={white} strokeWidth={Math.max(5, look.lineW * 0.3)} />}
        </svg>
      </div>
      {c.head && <Deck k={k} text={c.head} at={at + STAG * 3} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// versus — a fork: the first side is a stop on the route line; the line
// splits at 45 degrees and the branch (the second line's colour) runs down
// to the second side's stop.
// ---------------------------------------------------------------------------
const BR = 112;

const Versus: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const hasA = Boolean(c.left.label || c.left.body);
  const hasB = Boolean(c.right.label || c.right.body);
  const both = hasA && hasB;
  const bAt = both ? versusSecond(beat.dur, at) : at;
  const forkH = both ? 190 : 0;
  const sideMaxH = both ? Math.floor((COL.h - (c.kicker ? 72 : 0) - forkH - 2 * 70) / 2) : COL.h - (c.kicker ? 72 : 0) - 120;
  const fitSide = (s: { label: string; body: string }, w: number) => (s.body ? fitBlock(k, "display", s.body, { maxW: w, base: Math.round(96 * look.typeScale), min: 40, maxLines: 4 }, sideMaxH) : null);
  const labelH = 56;
  // V: each side's object at its right end (left of the rail), when both
  // sides keep their size and line count beside it; one size, one treatment.
  const sideIds = React.useContext(CurrentPlanContext) && both ? beat.objects.sides : null;
  const fa0 = fitSide(c.left, COL.w);
  const fb0 = fitSide(c.right, COL.w - BR);
  const hOf = (sd: { label: string }, ft: Fitted | null) => (sd.label ? labelH : 0) + (ft?.height ?? 0);
  const vsS = sideIds ? Math.floor(Math.min(170, hOf(c.left, fa0), hOf(c.right, fb0))) : 0;
  const keeps = (a: Fitted | null, b: Fitted | null) => (!a && !b) || (a !== null && b !== null && a.size === b.size && a.lines.length === b.lines.length);
  const labelFits = (sd: { label: string }, w: number) => !sd.label || fitOne(k, "kicker", sd.label, COL.w, 38).width <= w;
  const wA = RIGHT - COL.x - vsS - 24;
  const wB = RIGHT - COL.x - BR - vsS - 24;
  const fa1 = vsS >= 100 ? fitSide(c.left, wA) : null;
  const fb1 = vsS >= 100 ? fitSide(c.right, wB) : null;
  const vsObj = vsS >= 100 && keeps(fa0, fa1) && keeps(fb0, fb1) && labelFits(c.left, wA) && labelFits(c.right, wB) ? sideIds : null;
  const fa = vsObj ? fa1 : fa0;
  const fb = vsObj ? fb1 : fb0;
  const sideTreat = treatmentPick(saltFor(look, beat, slotItem(0)), art.treatments.length);
  const route2 = look.route2;
  const side = (s: { label: string; body: string }, fit: Fitted | null, t0: number, color: string) => {
    const y = s.label ? labelH / 2 - 4 : fit ? firstLineY(fit) : 0;
    return { y, el: (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
        {s.label && <Kicker k={k} text={s.label} at={t0} color={color} style={{ marginBottom: fit ? 10 : 0, height: labelH - 10 }} />}
        {fit && <Lines k={k} fit={fit} color={k.ink} at={t0 + STAG} />}
      </div>
    ) };
  };
  const A = side(c.left, fa, at + 2, k.accent);
  const B = side(c.right, fb, bAt, k.accent);
  const grow = arrive(f, bAt - 10, 12);
  const vs = fitOne(k, "kicker", "VS", 160, 44);
  // The branch, in the B block's coordinates (its top is the fork's top).
  const x0 = TO_LINE;
  const xb = TO_LINE + BR;
  const pts: [number, number][] = [
    [x0, 6],
    [xb, 6 + BR],
    [xb, forkH + B.y],
  ];
  return (
    <Column gap={0}>
      {c.kicker && <Kicker k={k} text={c.kicker} at={at} color={k.soft} style={{ marginBottom: 30 }} />}
      {hasA && (
        <div style={{ position: "relative", alignSelf: "stretch" }}>
          <Stop k={k} y={A.y} at={at + 2} major />
          {A.el}
          {vsObj && <Thing look={look} beat={beat} id={vsObj[0]} size={vsS} at={at + U} slot={slotItem(0)} variant={sideTreat} style={{ position: "absolute", right: RAIL_GAP, top: (hOf(c.left, fa) - vsS) / 2 }} />}
        </div>
      )}
      {both && (
        <div style={{ position: "relative", alignSelf: "stretch", marginTop: 0 }}>
          <svg width={BR + 40} height={forkH + B.y + 40} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
            <path d={`M ${pts.map((p) => p.join(" ")).join(" L ")}`} fill="none" stroke={route2.line} strokeWidth={look.lineW * 0.9} strokeLinejoin="round" pathLength={1} strokeDasharray={`${grow.toFixed(4)} 1`} />
          </svg>
          <div style={{ height: forkH, display: "flex", alignItems: "center", paddingLeft: BR + 40 }}>
            <Badge k={k} text="VS" size={vs.size} at={bAt - 8} shape="pill" fill={route2.line} ink={route2.on} />
          </div>
          <div style={{ position: "relative", marginLeft: BR, ...arriving(f, bAt, U, -24) }}>
            {B.el}
            {vsObj && <Thing look={look} beat={beat} id={vsObj[1]} size={vsS} at={bAt + U} slot={slotItem(1)} variant={sideTreat} style={{ position: "absolute", right: RAIL_GAP, top: (hOf(c.right, fb) - vsS) / 2 }} />}
          </div>
          <StopAt k={k} x={xb} y={forkH + B.y} at={bAt + 2} />
        </div>
      )}
      {hasB && !both && (
        <div style={{ position: "relative", alignSelf: "stretch" }}>
          <Stop k={k} y={B.y} at={bAt} major />
          {B.el}
        </div>
      )}
    </Column>
  );
};

/** A ring station at an explicit x (column coordinates), for branches. */
const StopAt: React.FC<{ k: Kit; x: number; y: number; at: number }> = ({ k, x, y, at }) => {
  const s = arrive(k.f, at, 8);
  if (s <= 0) return null;
  const w = k.look.lineW;
  const R = Math.round(w * 1.25);
  const white = k.look.ground.dark ? k.look.ground.bg : "#ffffff";
  return (
    <svg width={R * 2 + w * 2} height={R * 2 + w * 2} style={{ position: "absolute", left: x - R - w, top: y - R - w, overflow: "visible", transform: `scale(${s.toFixed(3)})` }}>
      <circle cx={R + w} cy={R + w} r={R} fill={white} stroke={k.ink} strokeWidth={Math.max(5, w * 0.34)} />
    </svg>
  );
};

// ---------------------------------------------------------------------------
// gates — a list as stations: each item's ordinal is a line badge on the
// route line, the item arriving beside it.
// ---------------------------------------------------------------------------
const Gates: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const { first, step } = gatesPace(beat.dur, at, n, Boolean(c.kicker));
  const base = Math.round((n <= 1 ? 100 : n === 2 ? 92 : n === 3 ? 84 : n === 4 ? 78 : 64) * look.typeScale);
  const gap = n <= 3 ? 60 : n === 4 ? 48 : 32;
  const rowMaxH = Math.floor((COL.h - (c.kicker ? 72 : 0) - (n - 1) * gap) / Math.max(1, n)) - 6;
  const ord = n <= 3 ? 48 : 42;
  // L: an object at each row's right end (left of the rail) when every row
  // keeps its size and line count beside it; one size, one treatment.
  const fitRow = (it: string, w: number) => fitBlock(k, "display", it, { maxW: w, base, min: 30, maxLines: n <= 2 ? 4 : 2 }, rowMaxH);
  const ids = React.useContext(CurrentPlanContext) && beat.objects.items && beat.objects.items.length === n ? beat.objects.items : null;
  const RS = clamp(Math.round(base * 1.15), 84, 120);
  const fits0 = items.map((it) => fitRow(it, COL.w));
  const fits1 = ids ? items.map((it) => fitRow(it, RIGHT - COL.x - RS - 24)) : null;
  const rows = ids && fits1 && fits1.every((ft, j) => ft.size === fits0[j].size && ft.lines.length === fits0[j].lines.length) ? ids : null;
  const rowTreat = treatmentPick(saltFor(look, beat, slotItem(0)), art.treatments.length);
  return (
    <Column gap={gap}>
      <Kicker k={k} text={c.kicker} at={at} />
      {items.map((_, j) => {
        const t0 = first + j * step;
        const fit = rows && fits1 ? fits1[j] : fits0[j];
        const y = firstLineY(fit);
        return (
          <div key={j} style={{ position: "relative", alignSelf: "stretch" }}>
            <Lines k={k} fit={fit} color={k.ink} at={t0 + 2} />
            {rows && <Thing look={look} beat={beat} id={rows[j]} size={RS} at={t0 + 6} slot={slotItem(j)} variant={rowTreat} style={{ position: "absolute", right: RAIL_GAP, top: (fit.height - RS) / 2 }} />}
            <div style={{ position: "absolute", left: TO_LINE, top: y, transform: "translate(-50%, -50%)" }}>
              <Badge k={k} text={String(j + 1)} size={ord} at={t0} />
            </div>
          </div>
        );
      })}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// options — lettered stops. NEUTRAL BY CONTRACT: every row is drawn the same
// at every frame (one size, one colour, a uniform stagger).
// ---------------------------------------------------------------------------
const Options: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const want = Math.round((n <= 2 ? 100 : n === 3 ? 90 : 82) * look.typeScale);
  const sizeAt = (w: number) => Math.min(...items.map((it) => fitRole(k, "display", it, { maxW: w, base: want, min: 30, maxLines: 2 }).size), want);
  const fitsAt = (w: number, sz: number) => items.map((it) => fitRole(k, "display", it, { maxW: w, base: sz, min: sz, maxLines: 2 }));
  const size = sizeAt(COL.w);
  const fits0 = fitsAt(COL.w, size);
  // L: an object at each option's right end only when the options keep
  // their one size and every line count beside it. NEUTRAL: every option's
  // object is drawn the same way (one salt, one size, the rows' stagger).
  const ids = React.useContext(CurrentPlanContext) && beat.objects.items && beat.objects.items.length === n ? beat.objects.items : null;
  const OS = 100;
  const optW = RIGHT - COL.x - OS - 24;
  const fits1 = ids && sizeAt(optW) === size ? fitsAt(optW, size) : null;
  const rows = ids && fits1 && fits1.every((ft, j) => ft.lines.length === fits0[j].lines.length) ? ids : null;
  const fits = rows && fits1 ? fits1 : fits0;
  const rowSalt = saltFor(look, beat, slotItem(0));
  const h = Math.max(84, ...fits.map((x) => Math.round(x.height)));
  const first = at + STAG * 3;
  const rowGap = n <= 3 ? 40 : 30;
  const promptMaxH = COL.h - n * h - n * rowGap - (c.kicker ? 46 + rowGap : 0) - 30;
  return (
    <Column gap={rowGap}>
      <Kicker k={k} text={c.kicker} at={at} />
      <Block k={k} text={c.head} at={at + STAG} maxW={COL.w} base={Math.round(96 * look.typeScale)} min={52} maxLines={3} maxH={promptMaxH} color={k.ink} style={{ marginBottom: 14 }} />
      {items.map((_, j) => {
        const t0 = first + j * U;
        return (
          <div key={j} style={{ position: "relative", alignSelf: "stretch", height: h, display: "flex", alignItems: "center" }}>
            <Lines k={k} fit={fits[j]} color={k.ink} at={t0 + 2} />
            <div style={{ position: "absolute", left: TO_LINE, top: h / 2, transform: "translate(-50%, -50%)" }}>
              <Badge k={k} text={LETTERS[j]} size={44} at={t0} />
            </div>
            {rows && <Thing look={look} beat={beat} id={rows[j]} size={OS} at={t0 + 6} slot={slotItem(j)} salt={rowSalt} style={{ position: "absolute", right: RAIL_GAP, top: (h - OS) / 2 }} />}
          </div>
        );
      })}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// bars — lines as bars: each value is a line run out from the route line to
// a terminus stop; the leader runs in the route colour, the rest in grey. A
// withheld leader's name lights up on a route pill when it is revealed.
// ---------------------------------------------------------------------------
const Bars: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const data = c.data;
  const n = data.length;
  const at = enterAt + 2;
  const m =
    n <= 2
      ? { bw: 36, label: 62, val: 66, gap: 52 }
      : n === 3
        ? { bw: 34, label: 58, val: 62, gap: 44 }
        : n === 4
          ? { bw: 32, label: 54, val: 58, gap: 36 }
          : { bw: 26, label: 46, val: 50, gap: 24 };
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1e-9);
  const spec = roleOf(k, "num");
  const valW = Math.max(...data.map((d) => textWidth(formatValue(d.value), spec.face.m, m.val, spec.track, true))) + 60;
  const reach = COL.w - valW - TO_LINE;
  const reveal = beat.withholdUntil;
  const first = at + STAG * 3;
  const grow = clamp(Math.round(beat.dur * 0.3), U * 2, U * 3);
  const grey = look.ground.dark ? "#566173" : "#a9b0ba";
  const white = look.ground.dark ? look.ground.bg : "#ffffff";
  return (
    <Column gap={0}>
      <Kicker k={k} text={c.kicker} at={at} style={{ marginBottom: 44 }} />
      {data.map((d, j) => {
        const t0 = first + j * STAG;
        const g = arrive(f, t0 + 4, grow);
        const lead = j === beat.leader;
        const target = Math.max(60, (Math.abs(d.value) / max) * reach);
        const value = g >= 1 ? formatValue(d.value) : formatLike(d.value * g, { decimals: decimalsOf(d.value), grouped: true });
        const label = fitOne(k, "copy", barLabelAt(beat, j, f), COL.w, m.label);
        const named = lead && reveal >= 0 && f >= reveal;
        const lit = named ? arrive(f, reveal, 8) : 0;
        const pad = Math.round(label.size * 0.14);
        const len = target * g;
        const R = m.bw * 0.72;
        return (
          <div key={j} style={{ alignSelf: "stretch", marginTop: j ? m.gap : 0 }}>
            <div style={{ display: "flex", marginBottom: 12 }}>
              <div
                style={{
                  ...typeCss(label.spec, label.size),
                  color: lit > 0.5 ? k.on : k.ink,
                  background: lit > 0 ? k.accent : undefined,
                  boxShadow: lit > 0 ? `0 0 0 ${Math.round(pad * lit)}px ${k.accent}` : undefined,
                  borderRadius: pad,
                  ...arriving(f, t0),
                }}
              >
                {label.text}
              </div>
            </div>
            <div style={{ position: "relative", height: m.bw + 16, display: "flex", alignItems: "center" }}>
              <div style={{ position: "absolute", left: TO_LINE, top: 8, width: len, height: m.bw, background: lead ? k.accent : grey }} />
              {g > 0 && (
                <svg width={R * 2 + 12} height={R * 2 + 12} style={{ position: "absolute", left: TO_LINE + len - R - 6, top: 8 + m.bw / 2 - R - 6 }}>
                  <circle cx={R + 6} cy={R + 6} r={R} fill={white} stroke={k.ink} strokeWidth={Math.max(4, m.bw * 0.28)} />
                </svg>
              )}
              <div style={{ position: "absolute", left: TO_LINE + len + R + 16, top: 8 + m.bw / 2 - m.val * 0.5, ...typeCss(spec, m.val), color: lead ? k.accent : k.ink, opacity: g > 0 ? 1 : 0 }}>{value}</div>
            </div>
          </div>
        );
      })}
      {c.sub && <Block k={k} role="copy" text={c.sub} at={first + n * STAG + STAG * 2} maxW={COL.w} base={42} min={28} maxLines={2} color={k.soft} style={{ marginTop: 44 }} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// icon — a pictogram tile on a spur: a stock shape redrawn into the
// subject's icon.
// ---------------------------------------------------------------------------
const SHAPES = ["bolt", "node", "globe"];

const Icon: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const D = 300;
  const ICON = Math.round(D * 0.58);
  const pool = SHAPES.filter((d) => d !== beat.icon);
  const from = pool[Math.floor(hash(look.kindSalt + 3, beat.index) * pool.length) % pool.length];
  const morphAt = at + U;
  const headMaxH = COL.h - D - 40 - (c.kicker ? 72 : 0) - (c.sub ? 200 : 0);
  // I: the library object in the tile's place.
  const main = React.useContext(CurrentPlanContext) ? beat.objects.main : null;
  return (
    <Column gap={38}>
      <Kicker k={k} text={c.kicker} at={at} />
      <div style={{ position: "relative", alignSelf: "stretch", height: D }}>
        <Spur k={k} y={D / 2} at={at} />
        {main ? (
          <Thing look={look} beat={beat} id={main} size={D} at={at + 2} slot={SLOT_MAIN} style={{ position: "absolute", left: 0, top: 0 }} />
        ) : (
          <Arrive f={k.f} at={at + 2} dx={-50} style={{ position: "absolute", left: 0, top: 0, width: D, height: D, borderRadius: Math.round(D * 0.16), background: beat.risk ? look.ground.panel : k.accent }}>
            <div style={{ position: "absolute", left: (D - ICON) / 2, top: (D - ICON) / 2, width: ICON, height: ICON }}>
              <IconMorph from={from} to={beat.icon} color={beat.risk ? look.ground.panelInk : k.on} strokeWidth={1.9} start={morphAt} dur={U + 4} size={ICON} />
            </div>
          </Arrive>
        )}
        <Stop k={k} y={D / 2} at={at} major />
      </div>
      <Block k={k} text={c.head} at={at + STAG * 3} maxW={COL.w} base={Math.round(92 * look.typeScale)} min={44} maxLines={3} maxH={headMaxH} color={k.ink} />
      <Deck k={k} text={c.sub} at={at + STAG * 6} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the sourced sentence as a posted notice: a quote mark, a rule in
// the second line's colour beside the text, the source under it.
// ---------------------------------------------------------------------------
const Excerpt: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const barW = 12;
  const textW = COL.w - barW - 34;
  const subH = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 3 }).height : 0;
  const headMaxH = COL.h - 150 - (c.kicker ? 64 : 0) - (c.sub ? 32 + subH : 0) - (c.via ? 80 : 0) - 20;
  const head = fitBlock(k, "copy", c.head, { maxW: textW, base: Math.round(68 * look.typeScale), min: 36, maxLines: 7 }, headMaxH);
  const end = at + STAG * 2 + head.lines.length * STAG + U;
  const q = fitOne(k, "display", "“", 200, 170);
  const grow = arrive(k.f, at + STAG, U);
  return (
    <Column gap={0}>
      <Kicker k={k} text={c.kicker} at={at} style={{ marginBottom: 20 }} />
      <div style={{ position: "relative", alignSelf: "stretch" }}>
        <Stop k={k} y={q.size * 0.32} at={at} major />
        <div style={{ ...typeCss(q.spec, q.size), color: k.accent, height: q.size * 0.62, overflow: "visible", ...arriving(k.f, at, U, -30) }}>{"“"}</div>
      </div>
      <div style={{ display: "flex", gap: 34, alignSelf: "stretch" }}>
        <div style={{ width: barW, height: head.height * grow, background: look.route2.line, borderRadius: barW / 2, flexShrink: 0 }} />
        <Lines k={k} fit={head} color={k.ink} at={at + STAG * 2} />
      </div>
      {c.sub && <Block k={k} role="copy" text={c.sub} at={end} maxW={COL.w} base={40} min={28} maxLines={3} color={k.soft} style={{ marginTop: 32 }} />}
      {c.via && <Kicker k={k} text={`VIA ${c.via}`} at={end + STAG * 2} style={{ marginTop: 34 }} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action as a wayfinding sign: a panel with an arrow
// tile and the words; the arrow nudges the way twice.
// ---------------------------------------------------------------------------
const Stamp: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const hasCard = Boolean(c.head || c.sub);
  const land = stampLand(at, hasCard);
  const A = hasCard ? 120 : 150;
  const padX = 40;
  const badge = fitRole(k, "display", c.badge, { maxW: COL.w - A - padX * 3, base: hasCard ? 70 : 88, min: 34, maxLines: 3 });
  const panelH = Math.max(A + 56, Math.ceil(badge.height) + 70);
  const nudge = (t: number) => {
    const p = clamp((f - t) / 14);
    return p > 0 && p < 1 ? Math.sin(p * Math.PI) * 18 : 0;
  };
  const dx = nudge(land + U + 4) + nudge(land + U * 3);
  return (
    <Column gap={56}>
      {hasCard && (
        <div style={{ position: "relative", alignSelf: "stretch" }}>
          <Block k={k} text={c.head} at={at + STAG} maxW={COL.w} base={Math.round(88 * look.typeScale)} min={40} maxLines={4} color={k.ink} />
          {c.sub && <Block k={k} role="copy" text={c.sub} at={at + STAG * 4} maxW={COL.w} base={44} min={28} maxLines={3} color={k.soft} style={{ marginTop: c.head ? 22 : 0 }} />}
        </div>
      )}
      {c.badge && (
        <div style={{ position: "relative", alignSelf: "stretch", height: panelH }}>
          <Spur k={k} y={panelH / 2} at={land - 4} />
          <Arrive f={f} at={land - 4} dx={-60} style={{ position: "absolute", left: 0, top: 0, width: COL.w, height: panelH, background: look.ground.panel, borderRadius: 20, display: "flex", alignItems: "center", gap: padX, paddingLeft: padX }}>
            <ArrowTile k={k} size={A} dir="right" at={land} style={{ transform: dx ? `translateX(${dx.toFixed(1)}px)` : undefined }} />
            <Lines k={k} fit={badge} color={look.ground.panelInk} at={land + 2} />
          </Arrive>
          <Stop k={k} y={panelH / 2} at={land - 4} major />
        </div>
      )}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// reveal — the answer on a departure board: a panel showing the withheld
// mark turns over to the answer letter on the route colour.
// ---------------------------------------------------------------------------
const Reveal: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const letter = beat.answerLetter;
  const land = revealLand(at, Boolean(letter));
  const D = 260;
  const spec = roleOf(k, "num");
  const turn = TRAVEL(clamp((f - land) / 10));
  const headMaxH = COL.h - (letter ? D + 40 : 0) - (c.kicker ? 72 : 0) - (c.sub ? 200 : 0);
  const wSize = Math.min(110, Math.floor(((D - 50) * 100) / Math.max(1, textWidth(WITHHELD, spec.face.m, 100, spec.track, true))));
  return (
    <Column gap={38}>
      <Kicker k={k} text={c.kicker} at={at} />
      {letter && (
        <div style={{ position: "relative", alignSelf: "stretch", height: D }}>
          <Spur k={k} y={D / 2} at={at} />
          <Arrive f={f} at={at + 2} dx={-50} style={{ position: "absolute", left: 0, top: 0, width: D, height: D, borderRadius: 22, overflow: "hidden", background: look.ground.panel }}>
            <div style={{ position: "absolute", left: 0, top: 0, width: D, height: D * 2, transform: `translateY(${(-turn * D).toFixed(1)}px)` }}>
              <div style={{ width: D, height: D, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <div style={{ ...typeCss(spec, wSize), color: look.ground.panelInk }}>{WITHHELD}</div>
              </div>
              <div style={{ width: D, height: D, display: "flex", alignItems: "center", justifyContent: "center", background: k.accent }}>
                <div style={{ ...typeCss(spec, 170), color: k.on }}>{f >= land ? letter : ""}</div>
              </div>
            </div>
          </Arrive>
          <Stop k={k} y={D / 2} at={at} major />
        </div>
      )}
      <Block k={k} text={c.head} at={letter ? land + 8 : at + STAG} maxW={COL.w} base={Math.round(116 * look.typeScale)} min={48} maxLines={4} maxH={headMaxH} color={k.ink} />
      <Deck k={k} text={c.sub} at={(letter ? land : at) + U + 8} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// logo — the terminus: the channel's name at the station the line ends at,
// the handle under it.
// ---------------------------------------------------------------------------
const Logo: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const at = enterAt + 2;
  const nameAt = logoName(at);
  const name = fitOne(k, "display", CHANNEL_NAME, COL.w, Math.round(130 * look.typeScale));
  const h = Math.ceil(name.size * name.spec.lh);
  const handle = beat.content.handle ? fitOne(k, "copy", beat.content.handle, COL.w, 48) : null;
  return (
    <div style={{ position: "absolute", left: COL.x, top: TERMINUS_Y - h / 2, width: COL.w }}>
      <div style={{ position: "relative" }}>
        <Stop k={k} y={h / 2} at={at} major />
        <div style={{ ...typeCss(name.spec, name.size), color: k.ink, ...arriving(k.f, nameAt, U, -50) }}>{name.text}</div>
      </div>
      {handle && <div style={{ ...typeCss(handle.spec, handle.size), color: k.soft, marginTop: 22, ...arriving(k.f, nameAt + STAG * 3, U, -30) }}>{handle.text}</div>}
      <div style={{ marginTop: 40 }}>
        <ArrowTile k={k} size={84} dir="right" at={nameAt + STAG * 6} />
      </div>
    </div>
  );
};

const KINDS: Record<BeatKind, React.FC<Ctx>> = {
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

/** Every scene draws the route line down its gutter first. */
const withLine = (Scene: React.FC<Ctx>): React.FC<Ctx> => {
  const Lined: React.FC<Ctx> = (props) => (
    <>
      <Gutter look={props.look} beat={props.beat} />
      <Scene {...props} />
    </>
  );
  return Lined;
};

export const SCENES = Object.fromEntries(Object.entries(KINDS).map(([kind, S]) => [kind, withLine(S)])) as Record<BeatKind, React.FC<Ctx>>;

// Re-exported for the stage and index.
export type { Beat };
