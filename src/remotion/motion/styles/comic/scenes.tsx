// styles/comic/scenes.tsx — one renderer per beat kind for Comic.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, the answer letter (the engine's WITHHELD mark until the
// reveal), list ordinals, option letters, the channel name, the engine's
// alert label and this style's two chrome words (VIA, VS). It chooses only
// HOW to show them — never copy, numbers or verdicts. Panels, dots, focus
// lines, bursts, arrows and quote marks are shapes, never words. There are
// no speech balloons and no sound words anywhere.
//
// LAYOUT: every scene is a page: its panels tile the content area in tiers
// with white gutters between them. Positions are stage px; inside a panel,
// panel-local px.
//
// OBJECTS (art.tsx): the hook hero, and the slam / card / payoff accent,
// under the words in the first panel (layout.ts reserves them from the room
// the words leave); the icon's object in the burst's place; one object per
// versus side beside or under its words. Under the current planner the
// scene's one library ornament replaces an old mark in its box: the payoff
// and stamp arrows; the slam gains speed lines under its words, the card
// panel corners round them and the ticker a burst ring round its number,
// each only with room. Legacy renders keep every old mark.
import React from "react";
import { AbsoluteFill } from "remotion";
import { IconMorph, ParticleMorph } from "../../engine/fx";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { WITHHELD, barLabelAt } from "../../engine/plan";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import { textWidth } from "../../engine/text";
import type { Beat, BeatKind, SceneCtx as EngineCtx } from "../../engine/types";
import {
  Arrow,
  At,
  BOX_LINE,
  Burst,
  COL,
  Dots,
  INK,
  Lines,
  Narr,
  PAD_X,
  PAD_Y,
  Panel,
  Quote,
  Rays,
  STAG,
  U,
  WHITE,
  clamp,
  decimalsOf,
  fitBlock,
  fitOne,
  fitRole,
  formatLike,
  formatValue,
  hash,
  innerOf,
  keyWordIndex,
  letterCss,
  letterPad,
  narrH,
  numShape,
  popCss,
  popDone,
  popHit,
  popP,
  roleOf,
  shellOf,
  stack,
  tintOf,
  typeCss,
  useKit,
  type Fitted,
  type Kit,
  type Rect,
  type Tint,
} from "./kit";
import { FRAME_PAD, art } from "./art";
import { ARROW, LABEL, labelRoom, signLayout } from "./layout";
import type { ComicLook } from "./look";

type Ctx = EngineCtx<ComicLook>;

const LETTERS = "ABCD";
const FULL: Rect = { x: COL.x, y: COL.top, w: COL.w, h: COL.h };

// ---------------------------------------------------------------------------
// The object library
// ---------------------------------------------------------------------------
const Obj = art.Object;
const OrnArt = art.Ornament;
const N_TREAT = art.treatments.length;
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
const saltFor = (look: ComicLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);

/** A library object in a size x size box (absolute; place it with style). */
const Thing: React.FC<{ look: ComicLook; beat: Beat; id: string; size: number; at: number; slot: number; variant?: number; style?: React.CSSProperties }> = ({ look, beat, id, size, at, slot, variant, style }) => {
  const s = saltFor(look, beat, slot);
  return (
    <div style={{ position: "absolute", width: size, height: size, pointerEvents: "none", ...style }}>
      <Obj look={look} id={id} size={size} variant={variant ?? treatmentPick(s, N_TREAT)} at={at} salt={s} risk={beat.risk} />
    </div>
  );
};

/** The scene's one library ornament in a w x h box. */
const Orn: React.FC<{ look: ComicLook; beat: Beat; role: OrnamentRole; w: number; h: number; at: number; style?: React.CSSProperties }> = ({ look, beat, role, w, h, at, style }) => {
  const s = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <div style={{ position: "absolute", width: w, height: h, pointerEvents: "none", ...style }}>
      <OrnArt look={look} role={role} w={w} h={h} variant={variantPick(s, art.ornaments[role])} at={at} salt={s} />
    </div>
  );
};

// Landing times, scene-local, shared with the sound cues (index.ts). `at` is
// the scene's first frame of entrance (enterAt + 2).
/** ticker: the frame the number hits the page. */
export const tickerHit = (at: number) => popHit(at + STAG);
/** versus: the frame the second panel slams in. */
export const versusSecond = (dur: number, at: number) => at + clamp(Math.round(dur * 0.22), U * 2, U * 5);
/** gates: the first panel and the gap between panels (the last lands by ~40%). */
export const gatesPace = (dur: number, at: number, n: number) => {
  const first = at;
  const step = n > 1 ? clamp(Math.floor((dur * 0.42 - U - first) / (n - 1)), STAG * 2, U * 2) : 0;
  return { first, step };
};
/** dial: when the count starts and ends, and the frame of the last value. */
export const dialPace = (dur: number, at: number, n: number) => {
  // The count starts once the first value has landed (its pop settled).
  const t0 = popDone(at + STAG);
  const t1 = Math.max(t0 + n * 4, dur - 14);
  const stepLen = (t1 - t0) / n;
  const segmented = n >= 2 && n <= 13;
  return { t0, t1, stepLen, segmented, lastAt: segmented ? t0 + (n - 1) * stepLen : t1 };
};
/** stamp: the frame the button hits. */
export const stampLand = (at: number, hasCard: boolean) => popHit(hasCard ? at + U : at + STAG);
/** reveal: the frame the answer letter bursts out. */
export const revealLand = (at: number, letter: boolean) => (letter ? at + U * 4 : at + STAG);
/** logo: the frame the channel's name hits the page. */
export const logoName = (at: number) => popHit(at + STAG);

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
/** The panel's label: a narration box flush in its top-left corner. */
const Label: React.FC<{ k: Kit; r: Rect; text: string; at: number; dark?: boolean; right?: boolean; dy?: number }> = ({ k, r, text, at, dark, right, dy = 0 }) =>
  text ? (
    <At x={right ? undefined : k.line - BOX_LINE} y={k.line - BOX_LINE + dy} style={right ? { right: k.line - BOX_LINE } : undefined}>
      <Narr k={k} text={text} at={at} maxW={r.w - 2 * k.line} size={LABEL} fill={dark ? INK : undefined} origin={right ? "100% 0%" : "0% 0%"} style={dark ? { color: WHITE } : undefined} />
    </At>
  ) : null;

/** A flex box over a panel's inside (below `top` px of label room). */
const Inside: React.FC<{ k: Kit; r: Rect; top?: number; align?: "center" | "left"; gap?: number; children?: React.ReactNode }> = ({ k, r, top = 0, align = "center", gap = 0, children }) => {
  const i = innerOf(k, r);
  return (
    <At x={i.x - r.x} y={i.y - r.y + top} w={i.w} h={i.h - top} style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: align === "center" ? "center" : "flex-start", gap }}>
      {children}
    </At>
  );
};

/** An outlined meter: a white track, filled to `share` in the tint's dot
 * colour, overshooting a little as it lands. */
const Meter: React.FC<{ k: Kit; W: number; share: number; at: number; dur: number; tint: Tint }> = ({ k, W, share, at, dur, tint }) => {
  const H = 46;
  const g = Math.max(0, popP(k.f, at, Math.max(1, dur)));
  const inner = W - BOX_LINE * 2 - 2;
  const w = Math.round(Math.min(inner, inner * share * g));
  return (
    <div style={{ width: W, height: H, boxSizing: "border-box", border: `${BOX_LINE + 1}px solid ${INK}`, background: WHITE, position: "relative", overflow: "hidden", ...popCss(k.f, at - U, 1.1) }}>
      {w > 0 && <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: w, background: tint.dot, borderRight: w < inner ? `${BOX_LINE + 1}px solid ${INK}` : undefined, boxSizing: "border-box" }} />}
    </div>
  );
};

/** A number set as comic lettering: the currency sign, the number, and the
 * suffix (smaller unless it is %, x or ×), in the accent with an ink
 * outline and drop. */
function numberSet(k: Kit, num: { prefix: string; number: string; suffix: string }, maxW: number, cap: number) {
  const spec = roleOf(k, "num");
  const sym = (num.prefix.match(/[$€£¥]\s*$/) ?? [""])[0].trim();
  const suffix = num.suffix.trim();
  const bigSuffix = /^(%|x|×)$/i.test(suffix);
  const ratio = bigSuffix ? 0.75 : 0.42;
  const gap = suffix && !bigSuffix ? 16 : 6;
  const em = (s: string, r = 1) => (s ? textWidth(s.toUpperCase(), spec.face.m, 100, spec.track, true) * r : 0);
  const emTotal = em(sym) + em(num.number) + em(suffix, ratio);
  const size = Math.max(1, Math.min(cap, Math.floor(((maxW - gap - letterPad(cap) * 2) * 100) / Math.max(1, emTotal))));
  const row = (shown: string, fill: string) => (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "center" }}>
      {sym && <div style={{ ...typeCss(spec, size), ...letterCss(size, fill) }}>{sym}</div>}
      <div style={{ ...typeCss(spec, size), ...letterCss(size, fill) }}>{shown}</div>
      {suffix && <div style={{ ...typeCss(spec, Math.round(size * ratio)), ...letterCss(Math.round(size * ratio), fill), marginLeft: gap }}>{suffix.toUpperCase()}</div>}
    </div>
  );
  return { size, height: Math.round(size * 1.04), width: (emTotal * size) / 100 + gap, row };
}

// ---------------------------------------------------------------------------
// hook / slam / card / payoff
// ---------------------------------------------------------------------------
const SignScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const kind = beat.kind;
  const at = enterAt + 2;
  const L = signLayout(k, beat);
  const [A, B] = L.panels;
  const inA = innerOf(k, A);
  const tA = kind === "hook" ? k.tints[0] : tintOf(k, beat.index);
  const alertish = (kind === "hook" && beat.alert) || (kind === "card" && beat.tone === "alert");
  const key = kind === "slam" ? keyWordIndex(c.head) : -1;
  const keyAt = at + U + STAG;
  const subH = L.subIn && L.sub ? L.subTop - L.headTop + L.sub.height : L.head.height;
  const wide = Math.max(L.head.width, L.subIn && L.sub ? L.sub.width : 0);
  const arrowH = Math.round(ARROW * 0.72);
  // The focus lines keep clear of the words and of the object under them.
  const clearTop = L.headTop;
  const clearBot = L.obj ? L.obj.y + L.obj.s : L.headTop + subH;
  const clearW = Math.max(wide, L.obj ? L.obj.s : 0);
  const objAt = kind === "hook" ? at : kind === "slam" ? popDone(keyAt) : at + U;
  // The slam's speed lines under its words, and the card's panel corners
  // round them: only without an object, inside the panel's inner box.
  const ulW = Math.round(Math.min(inA.w, Math.max(240, L.head.width * 0.7)));
  const ulTop = L.headTop + L.head.height + 10;
  const speed = current && kind === "slam" && !L.subIn && !L.obj && ulTop + 44 <= inA.y + inA.h;
  const FP = FRAME_PAD + 10;
  const cardBox = { x: Math.round(L.headCx - L.head.width / 2 - FP), y: L.headTop - FP, w: Math.round(L.head.width + 2 * FP), h: Math.round(L.head.height + 2 * FP) };
  const corners = current && kind === "card" && !L.obj && cardBox.x >= A.x + k.line + 6 && cardBox.x + cardBox.w <= A.x + A.w - k.line - 6 && cardBox.y >= inA.y + labelRoom(L.label) - 10 && cardBox.y + cardBox.h <= A.y + A.h - k.line - 6;
  return (
    <AbsoluteFill>
      <Panel k={k} r={A} tint={tA} dots={L.rays ? "edge" : "corner"} salt={beat.index}>
        {L.rays && <Rays k={k} w={A.w} h={A.h} cx={L.headCx - A.x} cy={(clearTop + clearBot) / 2 - A.y} rx={clearW / 2} ry={(clearBot - clearTop) / 2} at={kind === "slam" ? popHit(keyAt) : at + STAG} salt={beat.index + 1} />}
        <Label k={k} r={A} text={L.label} at={at + STAG} dark={alertish} />
        <At x={inA.x - A.x} y={L.headTop - A.y} w={inA.w}>
          <Lines k={k} fit={L.head} align="center" keyWord={key} keyAt={key >= 0 ? keyAt : undefined} />
        </At>
        {L.subIn && L.sub && (
          <At x={inA.x - A.x} y={L.subTop - A.y} w={inA.w}>
            <Lines k={k} fit={L.sub} align="center" at={kind === "slam" ? popHit(keyAt) + STAG : at + STAG * 2} />
          </At>
        )}
        {L.arrow && !B && (
          <At x={inA.x - A.x} y={L.headTop - A.y + L.head.height + 34} w={inA.w} style={{ display: "flex", justifyContent: "center" }}>
            {current ? (
              <div style={{ position: "relative", width: ARROW, height: arrowH }}>
                <Orn look={look} beat={beat} role="pointer" w={ARROW} h={arrowH} at={at + U} style={{ left: 0, top: 0 }} />
              </div>
            ) : (
              <div style={popCss(k.f, at + U, 1.5)}>
                <Arrow size={ARROW} fill={look.box} />
              </div>
            )}
          </At>
        )}
        {speed && <Orn look={look} beat={beat} role="underline" w={ulW} h={44} at={popDone(keyAt)} style={{ left: L.headCx - A.x - ulW / 2, top: ulTop - A.y }} />}
        {corners && <Orn look={look} beat={beat} role="frame" w={cardBox.w} h={cardBox.h} at={at + U} style={{ left: cardBox.x - A.x, top: cardBox.y - A.y }} />}
        {L.obj && beat.objects.main && <Thing look={look} beat={beat} id={beat.objects.main} size={L.obj.s} at={objAt} slot={SLOT_MAIN} style={{ left: L.obj.x - A.x, top: L.obj.y - A.y }} />}
      </Panel>
      {B && L.sub && (
        <Panel k={k} r={B} tint={tintOf(k, beat.index, 1)} at={at + U} dots="corner" salt={beat.index + 7}>
          <Inside k={k} r={B}>
            <div style={{ display: "flex", alignItems: "center", gap: 34 }}>
              {L.arrow &&
                (current ? (
                  <div style={{ position: "relative", width: ARROW, height: arrowH, flexShrink: 0 }}>
                    <Orn look={look} beat={beat} role="pointer" w={ARROW} h={arrowH} at={at + U + STAG * 2} style={{ left: 0, top: 0 }} />
                  </div>
                ) : (
                  <div style={popCss(k.f, at + U + STAG * 2, 1.5)}>
                    <Arrow size={ARROW} fill={look.box} style={{ height: arrowH }} />
                  </div>
                ))}
              <Lines k={k} fit={L.sub} align={L.arrow ? "left" : "center"} at={at + U + STAG} />
            </div>
          </Inside>
        </Panel>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// ticker — the number slams onto its panel as outlined lettering, focus
// lines shooting in round it; a meter fills for a share; the headline and
// deck have the panel under it.
// ---------------------------------------------------------------------------
const Ticker: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  const at = enterAt + 2;
  const numAt = at + STAG;
  const hit = tickerHit(at);
  const shape = numShape(num.number);
  const share = shape ? meterShare(shape.value, num.suffix.trim()) : 1;
  const lead = num.prefix.replace(/[$€£¥]\s*$/, "").trim();
  const innerW = COL.w - 2 * (k.line + PAD_X);
  const shell = shellOf(k);
  const labelH = labelRoom(c.kicker);
  const leadFit = lead ? fitOne(k, "copy", lead, innerW, 46) : null;
  const leadH = leadFit ? Math.round(leadFit.size * 1.3) + 14 : 0;
  const meterH = share < 1 ? 46 + 34 : 0;
  const N = numberSet(k, num, innerW, Math.round(250 * look.typeScale));
  const aMin = shell + labelH + leadH + N.height + meterH + 40;
  const hasB = Boolean(c.head || c.sub);
  const bBudget = COL.h - look.gutter - aMin - shell;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: innerW, base: Math.round(84 * look.typeScale), min: 40, maxLines: 2 }, Math.max(60, bBudget - (c.sub ? 90 : 0))) : null;
  const sub = c.sub ? fitBlock(k, "copy", c.sub, { maxW: innerW, base: 40, min: 28, maxLines: 3 }, Math.max(40, bBudget - (head ? head.height + 16 : 0))) : null;
  const bMin = shell + (head?.height ?? 0) + (sub ? sub.height + (head ? 16 : 0) : 0);
  const [A, B] = hasB ? stack(k, [aMin, bMin], [2.2, 1]) : [FULL];
  const inA = innerOf(k, A);
  const numTop = inA.y - A.y + labelH + Math.max(0, (inA.h - labelH - leadH - N.height - meterH) / 2) + leadH;
  // A burst ring round the number when it lands, inside the panel, left of
  // the rail and clear of the lead line above and the meter below.
  const ringPadY = leadFit ? 10 : 24;
  const ringW = Math.round(Math.min(N.width, innerW) + 2 * 44);
  const ringBox = { x: Math.round(A.w / 2 - ringW / 2), y: Math.round(numTop - ringPadY), w: ringW, h: Math.round(N.height + 2 * ringPadY) };
  const ringOk =
    current && ringBox.x >= k.line + 6 && A.x + ringBox.x + ringBox.w <= Math.min(A.x + A.w - k.line - 6, RIGHT) && ringBox.y >= inA.y - A.y + labelH - 6 && ringBox.y + ringBox.h <= (share < 1 ? numTop + N.height + 30 : A.h - k.line - 6);
  return (
    <AbsoluteFill>
      <Panel k={k} r={A} tint={tintOf(k, beat.index)} dots="edge" salt={beat.index}>
        <Rays k={k} w={A.w} h={A.h} cx={A.w / 2} cy={numTop + N.height / 2} rx={Math.min(N.width, innerW) / 2} ry={N.height / 2} at={hit} salt={beat.index + 3} />
        <Label k={k} r={A} text={c.kicker} at={at + U} />
        {leadFit && (
          <At x={inA.x - A.x} y={numTop - leadH} w={inA.w} style={{ display: "flex", justifyContent: "center" }}>
            <div style={{ ...typeCss(leadFit.spec, leadFit.size), color: INK, ...popCss(k.f, at, 1.2) }}>{leadFit.text}</div>
          </At>
        )}
        <At x={inA.x - A.x} y={numTop} w={inA.w} style={popCss(k.f, numAt, 1.9)}>
          {N.row(num.number, k.accent)}
        </At>
        {ringOk && <Orn look={look} beat={beat} role="ring" w={ringBox.w} h={ringBox.h} at={hit} style={{ left: ringBox.x, top: ringBox.y }} />}
        {share < 1 && (
          <At x={inA.x - A.x} y={numTop + N.height + 34} w={inA.w}>
            <Meter k={k} W={inA.w} share={share} at={hit + 2} dur={U * 3} tint={tintOf(k, beat.index)} />
          </At>
        )}
      </Panel>
      {B && (
        <Panel k={k} r={B} tint={tintOf(k, beat.index, 1)} at={at + U} dots="corner" salt={beat.index + 5}>
          <Inside k={k} r={B} gap={16}>
            {head && <Lines k={k} fit={head} align="center" />}
            {sub && <Lines k={k} fit={sub} align="center" at={at + U + STAG * 2} />}
          </Inside>
        </Panel>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// dial — a count: the number steps through each value, popping on each; a
// row of small panels fills in as each value lands (or a meter fills).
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
  const widest = [String(from), String(to)].sort((a, b) => b.length - a.length)[0];
  const innerW = COL.w - 2 * (k.line + PAD_X);
  const shell = shellOf(k);
  const labelH = labelRoom(c.kicker);
  const N = numberSet(k, { prefix: "", number: widest, suffix }, innerW, Math.round(240 * look.typeScale));
  const Q = segmented ? Math.min(70, Math.floor((innerW - (n - 1) * 14) / n)) : 0;
  const rowH = segmented ? Q + 34 : 46 + 34;
  const aMin = shell + labelH + N.height + rowH + 40;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: innerW, base: Math.round(84 * look.typeScale), min: 40, maxLines: 3 }, Math.max(60, COL.h - look.gutter - aMin - shell)) : null;
  const [A, B] = head ? stack(k, [aMin, shell + head.height], [2.2, 1]) : [FULL];
  const inA = innerOf(k, A);
  const numTop = inA.y - A.y + labelH + Math.max(0, (inA.h - labelH - N.height - rowH) / 2);
  const stepAt = f < t0 ? at + STAG : segmented ? t0 + idx * stepLen : t0;
  return (
    <AbsoluteFill>
      <Panel k={k} r={A} tint={tintOf(k, beat.index)} dots="edge" salt={beat.index}>
        <Rays k={k} w={A.w} h={A.h} cx={A.w / 2} cy={numTop + N.height / 2} rx={N.width / 2} ry={N.height / 2} at={popHit(at + STAG)} salt={beat.index + 3} />
        <Label k={k} r={A} text={c.kicker} at={at + U} />
        <At x={inA.x - A.x} y={numTop} w={inA.w} style={popCss(f, Math.floor(stepAt), f < t0 ? 1.8 : 1.16, f < t0 ? U : 6)}>
          {N.row(String(val), k.accent)}
        </At>
        <At x={inA.x - A.x} y={numTop + N.height + 34} w={inA.w} style={{ display: "flex", justifyContent: "center", gap: 14 }}>
          {segmented ? (
            Array.from({ length: n }, (_, j) => {
              const land = Math.ceil(t0 + j * stepLen);
              const on = f >= land;
              return <div key={j} style={{ width: Q, height: Q, boxSizing: "border-box", border: `${BOX_LINE + 1}px solid ${INK}`, background: on ? k.accent : WHITE, ...(on ? popCss(f, land, 1.4, 6) : f < at + STAG ? { visibility: "hidden" } : null) }} />;
            })
          ) : (
            <Meter k={k} W={inA.w} share={1} at={t0} dur={t1 - t0} tint={tintOf(k, beat.index)} />
          )}
        </At>
      </Panel>
      {B && head && (
        <Panel k={k} r={B} tint={tintOf(k, beat.index, 1)} at={at + U} dots="corner" salt={beat.index + 5}>
          <Inside k={k} r={B}>
            <Lines k={k} fit={head} align="center" />
          </Inside>
        </Panel>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// versus — two panels split by a slanted gutter; the second slams in after
// the first; a VS burst lands across the seam.
// ---------------------------------------------------------------------------
/** Versus objects: largest and smallest side, px; gap from the words. */
const VS_OBJ = 190;
const VS_OBJ_MIN = 110;
const VS_GAP = 28;
const Versus: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const at = enterAt + 2;
  const hasA = Boolean(c.left.label || c.left.body);
  const hasB = Boolean(c.right.label || c.right.body);
  const both = hasA && hasB;
  const bAt = both ? versusSecond(beat.dur, at) : at;
  const g = look.gutter;
  const s = both ? look.slant * look.side : 0;
  const mid = COL.h / 2;
  // The seam: from (0, mid + s/2) on the left to (w, mid - s/2) on the right.
  const yL = mid + s / 2;
  const yR = mid - s / 2;
  const w = COL.w;
  const innerW = w - 2 * (k.line + PAD_X);
  const labelH = labelRoom("x");
  const kickH = c.kicker ? labelRoom(c.kicker) : 0;
  const halfH = (both ? mid - Math.abs(s) / 2 - g / 2 : COL.h) - shellOf(k);
  const fitSide = (sd: { label: string; body: string }, room: number, maxW = innerW) => (sd.body ? fitBlock(k, "display", sd.body, { maxW, base: Math.round(96 * look.typeScale), min: 38, maxLines: 4 }, Math.max(60, room)) : null);
  const roomA = halfH - (c.left.label ? labelH : 0) - kickH - 30;
  const roomB = halfH - (c.right.label ? labelH : 0) - (hasA ? 0 : kickH) - 30;
  const fitA0 = hasA ? fitSide(c.left, roomA) : null;
  const fitB0 = hasB ? fitSide(c.right, roomB) : null;
  const polyA: [number, number][] = both ? [[0, 0], [w, 0], [w, yR - g / 2], [0, yL - g / 2]] : [[0, 0], [w, 0], [w, COL.h], [0, COL.h]];
  const polyB: [number, number][] = both ? [[0, yL + g / 2], [w, yR + g / 2], [w, COL.h], [0, COL.h]] : [[0, 0], [w, 0], [w, COL.h], [0, COL.h]];
  const lowLeft = yL >= yR;
  // A side's labels sit in its top corner; under a slanted seam, in the
  // corner where the seam is lower (the box never crosses the border).
  const sideBody = (sd: { label: string; body: string }, fit: Fitted | null, top: number, bottom: number, t0: number, kick: string, right: boolean, tw = innerW) => (
    <>
      {kick && <Label k={k} r={FULL} text={kick} at={t0 + STAG} dy={top - k.line} right={right} />}
      {sd.label && <Label k={k} r={FULL} text={sd.label} at={t0 + STAG * 2} dy={top - k.line + (kick ? kickH : 0)} right={right} />}
      {fit && (
        <At x={k.line + PAD_X} y={top + (sd.label ? labelH : 0) + (kick ? kickH : 0)} w={tw} h={Math.max(0, bottom - top - (sd.label ? labelH : 0) - (kick ? kickH : 0))} style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Lines k={k} fit={fit} align="center" />
        </At>
      )}
    </>
  );
  const vs = fitOne(k, "display", "VS", 120, 64);
  const D = 190;
  // V: one object per side, panel-local, one size for both: at the right
  // of the side's words, which narrow to make room only when they keep their
  // type size (they may take another line inside their height budget), else
  // in the band under them (right corner, away from the VS burst at the
  // seam's middle and from a side label in its top corner). None unless
  // both sides have room.
  const sideIds = current && both ? beat.objects.sides : null;
  const topA = k.line;
  const botA = Math.min(yL, yR) - g / 2 - k.line;
  const topB = Math.max(yL, yR) + g / 2 + k.line;
  const botB = COL.h - k.line;
  const objRight = Math.min(w - k.line - PAD_X, RIGHT - COL.x);
  const spot = (sd: { label: string; body: string }, fit: Fitted | null, top: number, bottom: number, kick: string, room: number) => {
    const t = top + (sd.label ? labelH : 0) + (kick ? kickH : 0);
    const areaH = bottom - t;
    const sB = Math.floor(Math.min(VS_OBJ, areaH - 20));
    const tw = objRight - sB - VS_GAP - (k.line + PAD_X);
    const nf = fit ? fitSide(sd, room, tw) : null;
    if (sB >= VS_OBJ_MIN && (!fit || (nf && nf.size === fit.size))) return { s: sB, x: objRight - sB, cy: t + areaH / 2, fit: nf, tw };
    const under = Math.floor(Math.min(VS_OBJ, (areaH - (fit ? fit.height : 0)) / 2 - 16));
    return { s: under, x: objRight - under, cy: bottom - 8 - under / 2, fit, tw: innerW };
  };
  const spots0 = sideIds ? [spot(c.left, fitA0, topA, botA, c.kicker, roomA), spot(c.right, fitB0, topB, botB, "", roomB)] : null;
  const vsS = spots0 ? Math.min(spots0[0].s, spots0[1].s) : 0;
  const spots = vsS >= VS_OBJ_MIN ? spots0 : null;
  const fitA = spots ? spots[0].fit : fitA0;
  const fitB = spots ? spots[1].fit : fitB0;
  const sideTreat = treatmentPick(saltFor(look, beat, slotItem(0)), N_TREAT);
  const sideObj = (j: number, t0: number) => {
    if (!spots || !sideIds) return null;
    const sp = spots[j];
    return <Thing look={look} beat={beat} id={sideIds[j]} size={vsS} at={t0} slot={slotItem(j)} variant={sideTreat} style={{ left: sp.x + (sp.s - vsS), top: sp.cy - vsS / 2 }} />;
  };
  return (
    <AbsoluteFill>
      {hasA && (
        <Panel k={k} r={FULL} tint={tintOf(k, beat.index)} poly={polyA} dots="corner" salt={beat.index}>
          {sideBody(c.left, fitA, k.line, both ? Math.min(yL, yR) - g / 2 - k.line : COL.h - k.line, at, c.kicker, false, spots ? spots[0].tw : innerW)}
          {sideObj(0, at + U)}
        </Panel>
      )}
      {hasB && (
        <Panel k={k} r={FULL} tint={tintOf(k, beat.index, 1)} poly={polyB} at={both ? bAt : undefined} dots="corner" salt={beat.index + 9}>
          {sideBody(c.right, fitB, both ? Math.max(yL, yR) + g / 2 + k.line : k.line, COL.h - k.line, bAt, hasA ? "" : c.kicker, both && !lowLeft, spots ? spots[1].tw : innerW)}
          {sideObj(1, popDone(bAt))}
        </Panel>
      )}
      {both && (
        <div style={{ position: "absolute", left: COL.x + w / 2 - D / 2, top: COL.top + mid - D / 2, ...popCss(k.f, popDone(bAt), 2, U, look.side * 20) }}>
          <Burst size={D} fill={look.box} salt={beat.index + 31} points={12}>
            <div style={{ ...typeCss(vs.spec, vs.size), ...letterCss(vs.size, look.accent) }}>VS</div>
          </Burst>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// gates — a list as a page of tiers: one panel per item, each with its
// ordinal on a solid ink tile; the panels slam in one after another.
// ---------------------------------------------------------------------------
const Gates: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const items = c.items;
  const n = Math.max(1, items.length);
  const at = enterAt + 2;
  const { first, step } = gatesPace(beat.dur, at, n);
  const base = Math.round((n <= 1 ? 96 : n === 2 ? 84 : n === 3 ? 74 : n === 4 ? 64 : 54) * look.typeScale);
  const T = n <= 3 ? 80 : n === 4 ? 68 : 58;
  const padY = n <= 3 ? 24 : 14;
  const innerW = COL.w - 2 * (k.line + PAD_X);
  const textW = innerW - T - 28;
  const kickH = labelRoom(c.kicker);
  const shell = 2 * (k.line + padY);
  const rowMax = Math.floor((COL.h - (n - 1) * look.gutter - kickH) / n) - shell;
  const fits = items.map((it) => fitBlock(k, "display", it, { maxW: textW, base, min: 30, maxLines: n <= 2 ? 4 : 2 }, Math.max(T, rowMax)));
  const rects = stack(k, fits.map((ft, j) => shell + Math.max(T, ft.height) + (j === 0 ? kickH : 0)), fits.map(() => 1));
  const spec = roleOf(k, "num");
  return (
    <AbsoluteFill>
      {items.map((_, j) => {
        const r = rects[j];
        const t0 = first + j * step;
        const top = j === 0 ? kickH : 0;
        const ft = fits[j];
        const lineH = ft.size * ft.spec.lh;
        return (
          <Panel key={j} k={k} r={r} tint={tintOf(k, beat.index, j)} at={j === 0 ? undefined : t0} dots="corner" salt={beat.index * 7 + j}>
            {j === 0 && <Label k={k} r={r} text={c.kicker} at={at + STAG} />}
            <At x={k.line + PAD_X} y={k.line + padY + top} w={innerW} h={r.h - shell - top} style={{ display: "flex", alignItems: "center" }}>
              {/* The tile sits level with the item's first line. */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: 28 }}>
                <div style={{ width: T, height: T, flexShrink: 0, marginTop: Math.max(0, (lineH - T) / 2), background: INK, color: WHITE, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, Math.round(T * 0.56)) }}>{j + 1}</div>
                <Lines k={k} fit={ft} />
              </div>
            </At>
          </Panel>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// options — the question in the top panel, then identical white panels with
// letter boxes. NEUTRAL BY CONTRACT: every option is drawn the same at every
// frame (one size, one fill, one motion on a uniform stagger).
// ---------------------------------------------------------------------------
const Options: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const items = c.items;
  const n = Math.max(1, items.length);
  const at = enterAt + 2;
  const T = 70;
  const padY = 16;
  const innerW = COL.w - 2 * (k.line + PAD_X);
  const textW = innerW - T - 28;
  const want = Math.round((n <= 2 ? 76 : n === 3 ? 68 : 60) * look.typeScale);
  const size = Math.min(...items.map((it) => fitRole(k, "display", it, { maxW: textW, base: want, min: 28, maxLines: 2 }).size), want);
  const fits = items.map((it) => fitRole(k, "display", it, { maxW: textW, base: size, min: size, maxLines: 2 }));
  const rowH = 2 * (k.line + padY) + Math.max(T, ...fits.map((x) => Math.round(x.height)));
  const kickH = labelRoom(c.kicker);
  const headMax = COL.h - n * (rowH + look.gutter) - shellOf(k) - kickH - 20;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: innerW, base: Math.round(90 * look.typeScale), min: 40, maxLines: 3 }, Math.max(60, headMax)) : null;
  const rects = stack(k, [shellOf(k) + kickH + (head?.height ?? 0), ...items.map(() => rowH)], [1, ...items.map(() => 0)]);
  const first = at + U;
  const spec = roleOf(k, "num");
  const plain: Tint = { tint: WHITE, dot: WHITE };
  return (
    <AbsoluteFill>
      <Panel k={k} r={rects[0]} tint={tintOf(k, beat.index)} dots="corner" salt={beat.index}>
        <Label k={k} r={rects[0]} text={c.kicker} at={at + STAG} />
        <Inside k={k} r={rects[0]} top={kickH}>
          {head && <Lines k={k} fit={head} align="center" />}
        </Inside>
      </Panel>
      {items.map((_, j) => {
        const r = rects[j + 1];
        return (
          <Panel key={j} k={k} r={r} tint={plain} at={first + j * U} dots="none">
            <At x={k.line + PAD_X} y={k.line + padY} w={innerW} h={r.h - 2 * (k.line + padY)} style={{ display: "flex", alignItems: "center", gap: 28 }}>
              <div style={{ width: T, height: T, flexShrink: 0, boxSizing: "border-box", border: `${BOX_LINE + 1}px solid ${INK}`, background: WHITE, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, 42), color: INK }}>{LETTERS[j]}</div>
              <Lines k={k} fit={fits[j]} />
            </At>
          </Panel>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// bars — a chart panel: outlined columns printed in Ben-Day dots (the
// leader in the solid accent) rising with the overshoot from an ink
// baseline, values on top, labels under; rows when labels are too long. A
// withheld leader's name lands in a narration box when revealed.
// ---------------------------------------------------------------------------
const Bars: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const data = c.data;
  const n = Math.max(1, data.length);
  const at = enterAt + 2;
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1e-9);
  const spec = roleOf(k, "num");
  const reveal = beat.withholdUntil;
  const first = at + U;
  const grow = clamp(Math.round(beat.dur * 0.3), U * 3, U * 5);
  const tint = tintOf(k, beat.index);
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w - 2 * (k.line + PAD_X), base: 44, min: 28, maxLines: 3 }) : null;
  const [A, B] = sub ? stack(k, [COL.h * 0.6, shellOf(k) + sub.height], [1, 0]) : [FULL];
  const inA = innerOf(k, A);
  const kickH = labelRoom(c.kicker);
  const chartW = inA.w;
  const chartH = inA.h - kickH;
  const x0 = inA.x - A.x;
  const y0 = inA.y - A.y + kickH;
  const P = Math.floor(chartW / n);
  const labelsOf = (j: number) => [barLabelAt(beat, j, 0), j === beat.leader && beat.leaderLabel ? beat.leaderLabel : ""].filter(Boolean);
  const colLabel = Math.min(n <= 3 ? 40 : 34, ...data.flatMap((_, j) => labelsOf(j).map((s) => fitOne(k, "copy", s, P - 24, 40).size)));
  const columns = n <= 5 && colLabel >= 26;
  const valuePx = (s: number) => Math.max(...data.map((d) => textWidth(formatValue(d.value), spec.face.m, s, spec.track, true)));
  const valueOf = (v: number, g: number) => (g >= 1 ? formatValue(v) : formatLike(v * g, { decimals: decimalsOf(v), grouped: true }));
  const fillOf = (j: number) => (j === beat.leader ? k.accent : WHITE);
  const BL = BOX_LINE + 1;
  const labelEl = (j: number, one: { size: number; text: string; spec: ReturnType<typeof roleOf> }, t0: number) => {
    const named = j === beat.leader && reveal >= 0 && f >= reveal;
    return (
      <div
        style={{
          ...typeCss(one.spec, one.size),
          color: INK,
          ...(named ? { background: look.box, border: `${BOX_LINE}px solid ${INK}`, padding: `2px ${Math.round(one.size * 0.3)}px`, ...popCss(f, reveal, 1.5) } : null),
          ...(f < t0 ? { visibility: "hidden" as const } : null),
        }}
      >
        {one.text}
      </div>
    );
  };
  const barDots = (j: number) => (j === beat.leader ? null : <Dots k={k} tint={tint} mode="full" salt={j} />);

  let chart: React.ReactNode;
  if (columns) {
    const valSize = Math.floor(Math.min(n <= 3 ? 54 : 44, ((P - 16) * 44) / Math.max(1, valuePx(44))));
    const cw = Math.min(150, Math.floor(P * 0.62));
    const labelH = Math.ceil(colLabel * 1.3) + 34;
    const valH = Math.ceil(valSize * 1.1) + 14;
    const Hmax = Math.max(120, chartH - labelH - valH - 6);
    const baseY = y0 + valH + Hmax;
    chart = (
      <>
        {data.map((d, j) => {
          const t0 = first + j * STAG;
          const g = Math.max(0, popP(f, t0, grow));
          const target = Math.max(30, Math.round((Math.abs(d.value) / max) * Hmax));
          const hNow = Math.round(target * g);
          const label = fitOne(k, "copy", barLabelAt(beat, j, f), P - 24, colLabel);
          const cx = x0 + j * P + P / 2;
          return (
            <React.Fragment key={j}>
              {hNow > 0 && (
                <div style={{ position: "absolute", left: cx - cw / 2, top: baseY - hNow, width: cw, height: hNow + BL / 2, boxSizing: "border-box", border: `${BL}px solid ${INK}`, borderBottom: "none", background: fillOf(j), overflow: "hidden" }}>
                  {barDots(j)}
                </div>
              )}
              <div style={{ position: "absolute", left: x0 + j * P, width: P, top: baseY - hNow - valH, height: valH, display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 10, visibility: g > 0 ? "visible" : "hidden" }}>
                <div style={{ ...typeCss(spec, valSize), color: INK }}>{valueOf(d.value, Math.min(1, g))}</div>
              </div>
              <div style={{ position: "absolute", left: x0 + j * P, width: P, top: baseY + 20, display: "flex", justifyContent: "center" }}>{labelEl(j, label, t0)}</div>
            </React.Fragment>
          );
        })}
        <div style={{ position: "absolute", left: x0, top: baseY, width: chartW, height: BL, background: INK }} />
      </>
    );
  } else {
    const m = n <= 2 ? { bh: 60, label: 48, val: 54, gap: 40 } : n === 3 ? { bh: 54, label: 44, val: 50, gap: 32 } : n === 4 ? { bh: 46, label: 40, val: 46, gap: 24 } : { bh: 38, label: 34, val: 40, gap: 16 };
    const valW = valuePx(m.val) + 30;
    const reach = chartW - valW;
    chart = (
      <At x={x0} y={y0} w={chartW} h={chartH} style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
        {data.map((d, j) => {
          const t0 = first + j * STAG;
          const g = Math.max(0, popP(f, t0, grow));
          const target = Math.max(Math.round(m.bh * 1.6), Math.round((Math.abs(d.value) / max) * reach));
          const len = Math.round(Math.min(reach, target * g));
          const label = fitOne(k, "copy", barLabelAt(beat, j, f), chartW - 20, m.label);
          return (
            <div key={j} style={{ marginTop: j ? m.gap : 0 }}>
              <div style={{ display: "flex", marginBottom: 12 }}>{labelEl(j, label, t0)}</div>
              <div style={{ position: "relative", height: m.bh }}>
                {len > 0 && (
                  <div style={{ position: "absolute", left: 0, top: 0, width: len, height: m.bh, boxSizing: "border-box", border: `${BL}px solid ${INK}`, background: fillOf(j), overflow: "hidden" }}>
                    {barDots(j)}
                  </div>
                )}
                <div style={{ position: "absolute", left: len + 18, top: m.bh / 2 - m.val * 0.5, ...typeCss(spec, m.val), color: INK, visibility: g > 0 ? "visible" : "hidden" }}>{valueOf(d.value, Math.min(1, g))}</div>
              </div>
            </div>
          );
        })}
      </At>
    );
  }
  return (
    <AbsoluteFill>
      <Panel k={k} r={A} tint={{ tint: WHITE, dot: tint.dot }} dots="none">
        <Label k={k} r={A} text={c.kicker} at={at + STAG} />
        {chart}
      </Panel>
      {B && sub && (
        <Panel k={k} r={B} tint={tintOf(k, beat.index, 1)} at={at + U * 2} dots="corner" salt={beat.index + 5}>
          <Inside k={k} r={B}>
            <Lines k={k} fit={sub} align="center" />
          </Inside>
        </Panel>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// icon — a burst holding a stock shape redrawn into the subject's icon (an
// ink burst with a white icon for a risk); the headline has the panel under.
// ---------------------------------------------------------------------------
const SHAPES = ["bolt", "node", "globe"];

const Icon: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const at = enterAt + 2;
  const D = 330;
  const ICON = Math.round(D * 0.44);
  const pool = SHAPES.filter((d) => d !== beat.icon);
  const from = pool[Math.floor(hash(look.kindSalt + 3, beat.index) * pool.length) % pool.length];
  const inv = beat.risk;
  const innerW = COL.w - 2 * (k.line + PAD_X);
  const kickH = labelRoom(c.kicker);
  const aMin = shellOf(k) + kickH + D + 20;
  const budget = COL.h - look.gutter - aMin - shellOf(k);
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: innerW, base: Math.round(90 * look.typeScale), min: 40, maxLines: 3 }, Math.max(60, budget - (c.sub ? 110 : 0))) : null;
  const sub = c.sub ? fitBlock(k, "copy", c.sub, { maxW: innerW, base: 40, min: 28, maxLines: 3 }, Math.max(40, budget - (head ? head.height + 16 : 0))) : null;
  const [A, B] = head || sub ? stack(k, [aMin, shellOf(k) + (head?.height ?? 0) + (sub ? sub.height + 16 : 0)], [1.4, 1]) : [FULL];
  const burstAt = at + STAG;
  const morphAt = popDone(burstAt) + 2;
  // I: the library object takes the burst's place (its own treatment may be
  // the burst).
  const main = current ? beat.objects.main : null;
  const cy = kickH + (A.h - kickH) / 2;
  return (
    <AbsoluteFill>
      <Panel k={k} r={A} tint={tintOf(k, beat.index)} dots="edge" salt={beat.index}>
        <Rays k={k} w={A.w} h={A.h} cx={A.w / 2} cy={cy} rx={D * 0.42} ry={D * 0.42} at={popHit(burstAt)} salt={beat.index + 3} />
        <Label k={k} r={A} text={c.kicker} at={at + U} dark={inv} />
        {main && <Thing look={look} beat={beat} id={main} size={D} at={burstAt} slot={SLOT_MAIN} style={{ left: A.w / 2 - D / 2, top: cy - D / 2 }} />}
        {!main && <At x={A.w / 2 - D / 2} y={cy - D / 2} style={popCss(k.f, burstAt, 1.7, U, look.side * 14)}>
          <Burst size={D} fill={inv ? INK : WHITE} salt={beat.index + 11} points={16} inner={0.82}>
            <div style={{ width: ICON, height: ICON }}>
              <IconMorph from={from} to={beat.icon} color={inv ? WHITE : INK} strokeWidth={2.8} start={morphAt} dur={U * 2} size={ICON} />
            </div>
          </Burst>
        </At>}
      </Panel>
      {B && (
        <Panel k={k} r={B} tint={tintOf(k, beat.index, 1)} at={at + U} dots="corner" salt={beat.index + 5}>
          <Inside k={k} r={B} gap={16}>
            {head && <Lines k={k} fit={head} align="center" />}
            {sub && <Lines k={k} fit={sub} align="center" at={at + U + STAG * 2} />}
          </Inside>
        </Panel>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the sourced sentence in a white box under a fat quote mark
// (a box, never a balloon: nobody is shown saying it); the source in a
// narration box in the panel's bottom corner.
// ---------------------------------------------------------------------------
const Excerpt: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const A = FULL;
  const kickH = labelRoom(c.kicker);
  const viaH = c.via ? narrH(LABEL) + 18 : 0;
  const boxPad = 34;
  const textW = COL.w - 2 * (k.line + PAD_X) - 2 * (boxPad + BOX_LINE + 1);
  const Qs = 96;
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: textW, base: 36, min: 26, maxLines: 3 }) : null;
  const headMax = COL.h - shellOf(k) - kickH - viaH - Qs * 0.8 - 2 * (boxPad + BOX_LINE) - (sub ? sub.height + 22 : 0) - 50;
  const head = fitBlock(k, "copy", c.head, { maxW: textW, base: Math.round(78 * look.typeScale), min: 32, maxLines: 7 }, headMax);
  return (
    <AbsoluteFill>
      <Panel k={k} r={A} tint={tintOf(k, beat.index)} dots="corner" salt={beat.index}>
        <Label k={k} r={A} text={c.kicker} at={at + STAG} />
        <At x={k.line + PAD_X} y={k.line + PAD_Y + kickH} w={COL.w - 2 * (k.line + PAD_X)} h={A.h - shellOf(k) - kickH - viaH} style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div style={{ position: "relative", background: WHITE, border: `${BOX_LINE + 1}px solid ${INK}`, padding: `${boxPad + Qs * 0.4}px ${boxPad}px ${boxPad}px`, marginTop: Qs * 0.4, ...popCss(k.f, at + U, 1.15) }}>
            <Quote size={Qs} fill={look.box} style={{ position: "absolute", left: boxPad - 6, top: -Qs * 0.4 }} />
            <Lines k={k} fit={head} />
            {sub && <Lines k={k} fit={sub} style={{ marginTop: 22 }} />}
          </div>
        </At>
        {c.via && <Label k={k} r={A} text={`VIA ${c.via}`} at={popDone(at + U) + STAG} right dy={A.h - 2 * k.line - narrH(LABEL) + 2 * BOX_LINE} />}
      </Panel>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action as a big white box in a panel of focus lines;
// it slams in and pops twice after it lands.
// ---------------------------------------------------------------------------
const Stamp: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const at = enterAt + 2;
  const hasCard = Boolean(c.head || c.sub);
  const land = stampLand(at, hasCard);
  const boxAt = hasCard ? at + U : at + STAG;
  const innerW = COL.w - 2 * (k.line + PAD_X);
  const A0 = 96;
  const padX = 40;
  const badge = c.badge ? fitRole(k, "display", c.badge, { maxW: innerW - padX * 2 - BOX_LINE * 2 - A0 - 34, base: hasCard ? 84 : 100, min: 36, maxLines: 3 }) : null;
  const boxH = badge ? Math.max(A0, badge.height) + 68 + BOX_LINE * 2 : 0;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: innerW, base: Math.round(90 * look.typeScale), min: 36, maxLines: 4 }, COL.h * 0.36) : null;
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: innerW, base: 42, min: 28, maxLines: 3 }) : null;
  const cardH = (head?.height ?? 0) + (sub ? sub.height + (head ? 18 : 0) : 0);
  const rects = hasCard && badge ? stack(k, [shellOf(k) + cardH, shellOf(k) + boxH + 60], [1, 1.3]) : [FULL];
  const R = rects[rects.length - 1];
  const pulse = (t: number) => (k.f >= t ? 1 + 0.07 * (1 - Math.max(0, Math.min(1, popP(k.f, t, 6)))) : 1);
  const s = Math.max(pulse(land + U + 4), pulse(land + U * 4));
  const boxW = badge ? Math.min(innerW, badge.width + A0 + 34 + padX * 2 + BOX_LINE * 2) : 0;
  return (
    <AbsoluteFill>
      {hasCard && rects.length > 1 && (
        <Panel k={k} r={rects[0]} tint={tintOf(k, beat.index)} dots="corner" salt={beat.index}>
          <Inside k={k} r={rects[0]} gap={18}>
            {head && <Lines k={k} fit={head} align="center" />}
            {sub && <Lines k={k} fit={sub} align="center" at={at + STAG * 2} />}
          </Inside>
        </Panel>
      )}
      {badge && (
        <Panel k={k} r={R} tint={tintOf(k, beat.index, 1)} at={rects.length > 1 ? at + STAG * 2 : undefined} dots="edge" salt={beat.index + 5}>
          <Rays k={k} w={R.w} h={R.h} cx={R.w / 2} cy={R.h / 2} rx={boxW / 2} ry={boxH / 2} at={land} salt={beat.index + 3} />
          <Inside k={k} r={R}>
            <div style={{ transform: s > 1 ? `scale(${s.toFixed(4)})` : undefined }}>
              <div style={{ display: "flex", alignItems: "center", gap: 34, background: WHITE, border: `${BOX_LINE + 2}px solid ${INK}`, padding: `34px ${padX}px`, ...popCss(k.f, boxAt, 1.6, U, look.side * -6) }}>
                {current ? (
                  <div style={{ position: "relative", width: A0, height: Math.round(A0 * 0.72), flexShrink: 0 }}>
                    <Orn look={look} beat={beat} role="pointer" w={A0} h={Math.round(A0 * 0.72)} at={popDone(boxAt)} style={{ left: 0, top: 0 }} />
                  </div>
                ) : (
                  <Arrow size={A0} fill={k.accent} />
                )}
                <Lines k={k} fit={badge} />
              </div>
            </div>
          </Inside>
        </Panel>
      )}
      {!badge && hasCard && rects.length === 1 && (
        <Panel k={k} r={FULL} tint={tintOf(k, beat.index)} dots="corner" salt={beat.index}>
          <Inside k={k} r={FULL} gap={18}>
            {head && <Lines k={k} fit={head} align="center" />}
            {sub && <Lines k={k} fit={sub} align="center" at={at + STAG * 2} />}
          </Inside>
        </Panel>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// reveal — the answer letter in a white burst: the withheld mark sits there
// until it bursts into dots that settle as the letter (engine/fx
// ParticleMorph), which then lands as lettering with focus lines.
// ---------------------------------------------------------------------------
const Reveal: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const letter = beat.answerLetter;
  const land = revealLand(at, Boolean(letter));
  const D = 320;
  const spec = roleOf(k, "num");
  const L = Math.round(190 * Math.min(1, (D * 0.56) / Math.max(1, textWidth("W", spec.face.m, 190, spec.track, true))));
  const wSize = Math.floor(Math.min(110, ((D * 0.5) * 100) / Math.max(1, textWidth(WITHHELD, spec.face.m, 100, spec.track, true))));
  const innerW = COL.w - 2 * (k.line + PAD_X);
  const kickH = labelRoom(c.kicker);
  const aMin = letter ? shellOf(k) + kickH + D + 20 : 0;
  const budget = COL.h - (letter ? look.gutter + aMin : 0) - shellOf(k) - (letter ? 0 : kickH);
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: innerW, base: Math.round(110 * look.typeScale), min: 44, maxLines: 4 }, Math.max(60, budget - (c.sub ? 110 : 0))) : null;
  const sub = c.sub ? fitBlock(k, "copy", c.sub, { maxW: innerW, base: 40, min: 28, maxLines: 3 }, Math.max(40, budget - (head ? head.height + 16 : 0))) : null;
  const words = (head?.height ?? 0) + (sub ? sub.height + 16 : 0);
  const rects = letter ? (head || sub ? stack(k, [aMin, shellOf(k) + words], [1.3, 1]) : [FULL]) : [FULL];
  const A = rects[0];
  const cy = kickH + (A.h - kickH) / 2;
  const B = letter ? rects[1] : rects[0];
  return (
    <AbsoluteFill>
      {letter && (
        <Panel k={k} r={A} tint={tintOf(k, beat.index)} dots="edge" salt={beat.index}>
          <Rays k={k} w={A.w} h={A.h} cx={A.w / 2} cy={cy} rx={D * 0.4} ry={D * 0.4} at={land} salt={beat.index + 3} />
          <Label k={k} r={A} text={c.kicker} at={at + STAG} />
          <At x={A.w / 2 - D / 2} y={cy - D / 2} style={popCss(f, at, 1.4)}>
            <Burst size={D} fill={WHITE} salt={beat.index + 13} points={16} inner={0.84}>
              {f < at + 6 && <div style={{ ...typeCss(spec, wSize), color: INK }}>{WITHHELD}</div>}
              {f >= at + 6 && f < land && (
                <div style={{ position: "absolute", left: D * 0.15, top: D * 0.15 }}>
                  <ParticleMorph from={WITHHELD} to={letter} face={spec.face.key} size={L} colors={[INK, look.accent]} start={at + 6} dur={land - at - 6} seed={beat.index * 101 + 7} width={D * 0.7} height={D * 0.7} />
                </div>
              )}
              {f >= land && <div style={{ ...typeCss(spec, L), ...letterCss(L, look.accent), ...popCss(f, land, 1.6) }}>{letter}</div>}
            </Burst>
          </At>
        </Panel>
      )}
      {B && (head || sub || !letter) && (
        <Panel k={k} r={B} tint={tintOf(k, beat.index, letter ? 1 : 0)} at={letter ? land : undefined} dots="corner" salt={beat.index + 5}>
          {!letter && <Label k={k} r={B} text={c.kicker} at={at + STAG} />}
          <Inside k={k} r={B} top={letter ? 0 : kickH} gap={16}>
            {head && <Lines k={k} fit={head} align="center" />}
            {sub && <Lines k={k} fit={sub} align="center" at={(letter ? land : at) + U} />}
          </Inside>
        </Panel>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// logo — the channel's name lettered in the accent on a splash panel of
// focus lines; the handle in a narration box under it.
// ---------------------------------------------------------------------------
const Logo: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const at = enterAt + 2;
  const nameAt = at + STAG;
  const innerW = COL.w - 2 * (k.line + PAD_X);
  const name = fitOne(k, "display", CHANNEL_NAME, innerW - letterPad(150) * 2, Math.round(150 * look.typeScale));
  const nameH = Math.round(name.size * name.spec.lh);
  const handle = beat.content.handle;
  const hH = handle ? narrH(40) + 36 : 0;
  const top = (COL.h - nameH - hH) / 2;
  return (
    <AbsoluteFill>
      <Panel k={k} r={FULL} tint={k.tints[0]} dots="edge" salt={beat.index}>
        <Rays k={k} w={COL.w} h={COL.h} cx={COL.w / 2} cy={top + (nameH + hH) / 2} rx={name.width / 2} ry={(nameH + hH) / 2} at={logoName(at)} salt={beat.index + 3} />
        <At x={0} y={top} w={COL.w} style={{ display: "flex", justifyContent: "center", ...popCss(k.f, nameAt, 1.8, U, look.side * -8) }}>
          <div style={{ ...typeCss(name.spec, name.size), ...letterCss(name.size, look.accent) }}>{name.text}</div>
        </At>
        {handle && (
          <At x={0} y={top + nameH + 36} w={COL.w} style={{ display: "flex", justifyContent: "center" }}>
            <Narr k={k} text={handle} at={popDone(nameAt) + STAG} maxW={innerW} size={40} role="copy" fill={WHITE} origin="50% 0%" />
          </At>
        )}
      </Panel>
    </AbsoluteFill>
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
