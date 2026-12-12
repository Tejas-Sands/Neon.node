// styles/sketch/scenes.tsx — one renderer per beat kind for the Sketch style.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, the answer letter (after the engine's WITHHELD mark is struck
// out), list ordinals, option letters, the channel name, the engine's alert
// label and this style's two chrome words (VIA, VS). It chooses only HOW to
// show them — never copy, numbers or verdicts. Meters draw script numbers
// only. Marks (rings, arrows, boxes, ticks) are strokes, never words.
//
// LEGIBILITY: type never boils and is written in ink on the stock (or on a
// sticky note); only the drawn marks move once a scene is written.
//
// OBJECTS (art.tsx): the hook hero beside a run of short lines or under the
// story, the icon's object, one per list row, the versus pair on the VS
// rule, and an object above the slam / payoff or under the card — each only
// in space the layout leaves free. Under the current planner the scene's one
// library ornament replaces an old mark: the ticker, icon and answer rings
// (squarish loops round an isolated token; the slam keeps its elliptical
// ring, which threads between the words of a line), the payoff's double
// underline, the excerpt's frame, the stamp's arrow and the logo's star.
// Legacy renders keep every old mark.
import React from "react";
import { IconMorph } from "../../engine/fx";
import { WITHHELD, barLabelAt } from "../../engine/plan";
import { hash } from "../../engine/rng";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { ALERT_LABEL, CHANNEL_NAME, SAFE } from "../../engine/safe";
import { textWidth } from "../../engine/text";
import type { Beat, BeatKind, SceneCtx as EngineCtx } from "../../engine/types";
import {
  COL,
  Column,
  Kicker,
  Mark,
  Note,
  STAG,
  U,
  Write,
  Written,
  arrowStrokes,
  boxStrokes,
  clamp,
  decimalsOf,
  drawn,
  fitBlock,
  fitOne,
  fitRole,
  formatLike,
  formatValue,
  keyWordIndex,
  lin,
  lineStroke,
  numShape,
  ringStroke,
  roleOf,
  sideOf,
  tickStroke,
  two,
  typeCss,
  useKit,
  writeClip,
  writeEnd,
  writeTimes,
  type Fitted,
  type Kit,
} from "./kit";
import { FRAME_PAD, art } from "./art";
import type { Align, SketchLook } from "./look";

type Ctx = EngineCtx<SketchLook>;

// ---------------------------------------------------------------------------
// The object library
// ---------------------------------------------------------------------------
const Obj = art.Object;
const OrnArt = art.Ornament;
const N_TREAT = art.treatments.length;
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
const saltFor = (look: SketchLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);

/** A library object in a size x size box (absolute; place it with style). */
const Thing: React.FC<{ look: SketchLook; beat: Beat; id: string; size: number; at: number; slot: number; salt?: number; variant?: number; style?: React.CSSProperties }> = ({
  look,
  beat,
  id,
  size,
  at,
  slot,
  salt,
  variant,
  style,
}) => {
  const s = salt ?? saltFor(look, beat, slot);
  return (
    <div style={{ position: "absolute", width: size, height: size, pointerEvents: "none", ...style }}>
      <Obj look={look} id={id} size={size} variant={variant ?? treatmentPick(s, N_TREAT)} at={at} salt={s} risk={beat.risk} />
    </div>
  );
};

/** The scene's one library ornament in a w x h box. */
const Orn: React.FC<{ look: SketchLook; beat: Beat; role: OrnamentRole; w: number; h: number; at: number; style?: React.CSSProperties }> = ({ look, beat, role, w, h, at, style }) => {
  const s = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <div style={{ position: "absolute", width: w, height: h, pointerEvents: "none", ...style }}>
      <OrnArt look={look} role={role} w={w} h={h} variant={variantPick(s, art.ornaments[role])} at={at} salt={s} />
    </div>
  );
};

/** A list's objects: only when every row has one and the group plus a
 * column of them (24 px gap) fits left of the rail; a centred group shifts
 * left by half the extra width. */
function rowObjects(beat: Beat, n: number, align: Align, groupW: number, objS: number): string[] | null {
  const items = beat.objects.items;
  if (!items || items.length !== n) return null;
  const total = groupW + 24 + objS;
  const right = align === "center" ? COL.x + (COL.w + total) / 2 : COL.x + total;
  return right <= RIGHT ? items : null;
}

/** Versus objects on the VS rule: their size and inset from the column edges. */
const VS_OBJ = 120;
const VS_OX = 40;

const LETTERS = "ABCD";

/** Frames the hook must be finished before frame 0 (the cover). */
const COVER_MARGIN = 4;

/** Frame budget a scene's writing must fit in: the hook finishes before
 * frame 0; other scenes have no squeeze (undefined). */
const hookBudget = (enterAt: number, at: number) => (enterAt < 0 ? Math.max(8, -COVER_MARGIN - at) : undefined);

/** Sticky-note tilt for scene i: the look's tilt, its sign alternating. */
const tiltOf = (look: SketchLook, i: number) => (hash(look.kindSalt + 9, i) < 0.5 ? -1 : 1) * look.tilt;

// Landing times, scene-local, shared with the sound cues (index.ts). `at` is
// the scene's first frame of entrance (enterAt + 2).
/** ticker: the frame the count settles on the script's number. */
export const tickerSettle = (dur: number, at: number) => at + 4 + clamp(Math.round(dur * 0.34), U * 2, U * 4);
/** versus: the frame the second side starts being written. */
export const versusSecond = (dur: number, at: number) => at + clamp(Math.round(dur * 0.22), U + 4, U * 4);
/** gates: first row and the gap between rows (the last lands by ~40%). */
export const gatesPace = (dur: number, at: number, n: number, kicker: boolean) => {
  const first = at + (kicker ? STAG * 2 : 0);
  const step = n > 1 ? clamp(Math.floor((dur * 0.42 - U - first) / (n - 1)), STAG * 2, U * 3) : 0;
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
/** stamp: the frame the call-to-action box is drawn. */
export const stampLand = (at: number, hasCard: boolean) => (hasCard ? at + U + STAG : at);
/** reveal: the frame the withheld mark is struck out and the answer written. */
export const revealLand = (at: number, letter: boolean) => (letter ? at + U * 2 : at + STAG);
/** logo: the frame the channel name is written. */
export const logoName = (at: number) => at + 6;

/** A meter's share: a percentage or an "n / max" rating reads on its own
 * scale; any other number fills the bar. */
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
/** A hatched bar: a drawn outline and diagonal hatching up to `share`. */
const HatchBar: React.FC<{
  k: Kit;
  w: number;
  h: number;
  share: number;
  color: string;
  outline: string;
  at: number;
  salt: number;
  dense?: boolean;
  id: string;
}> = ({ k, w, h, share, color, outline, at, salt, dense, id }) => {
  const fill = Math.max(0, Math.min(1, share)) * w;
  const gap = dense ? 9 : 14;
  return (
    <div style={{ position: "relative", width: w, height: h }}>
      {fill > 1 && (
        <svg width={w} height={h} style={{ position: "absolute", inset: 0 }}>
          <defs>
            <pattern id={id} width={gap} height={gap} patternUnits="userSpaceOnUse" patternTransform="rotate(-40)">
              <rect x={0} y={0} width={dense ? 4.5 : 3.5} height={gap} fill={color} />
            </pattern>
          </defs>
          <rect x={3} y={4} width={Math.max(0, fill - 6)} height={h - 8} fill={`url(#${id})`} />
        </svg>
      )}
      <Mark k={k} w={w} h={h} strokes={boxStrokes(0, 0, w, h, salt, 6)} color={outline} width={k.look.stroke * 0.62} at={at} dur={U} salt={salt} style={{ position: "absolute", inset: 0 }} />
    </div>
  );
};

/** The deck: copy written in ink, a short accent bracket on its left. */
const Deck: React.FC<{ k: Kit; text: string; at: number; maxW?: number; budget?: number; style?: React.CSSProperties }> = ({ k, text, at, maxW = COL.w, budget, style }) => {
  if (!text) return null;
  const fit = fitRole(k, "copy", text, { maxW: maxW - 34, base: 50, min: 32, maxLines: 3 });
  return (
    <div style={{ position: "relative", paddingLeft: 34, ...style }}>
      <Mark k={k} w={12} h={fit.height} strokes={[lineStroke(6, 4, 4, fit.height - 4, 2, 71)]} color={k.accent} width={k.look.stroke * 0.6} at={at} dur={6} salt={at + 71} style={{ position: "absolute", left: 0, top: 0 }} />
      <Written k={k} lines={fit.lines} widths={fit.widths} spec={fit.spec} size={fit.size} color={k.ink} at={at + 4} budget={budget} />
    </div>
  );
};

/** Box of a key word inside a fitted block (block coordinates). */
function keyBox(fit: Fitted, keyWord: number, align: Align, blockW: number): { x: number; y: number; w: number; h: number } | null {
  if (keyWord < 0) return null;
  let seen = 0;
  for (let li = 0; li < fit.lines.length; li++) {
    const words = fit.lines[li].split(" ");
    if (keyWord < seen + words.length) {
      const hit = keyWord - seen;
      const s = fit.spec;
      const pre = words.slice(0, hit).join(" ");
      const x0 = (align === "center" ? (blockW - fit.widths[li]) / 2 : 0) + (pre ? textWidth(`${pre} `, s.face.m, fit.size, s.track, s.tabular) : 0);
      const w = textWidth(words[hit], s.face.m, fit.size, s.track, s.tabular);
      const lh = fit.size * s.lh;
      return { x: x0, y: li * lh, w, h: lh };
    }
    seen += words.length;
  }
  return null;
}

// ---------------------------------------------------------------------------
// hook / slam / card / payoff — the headline written large. The hook takes
// the look's mark (a box, an underline, or the highlighter on its key word);
// the slam rings its key word; the card is a sticky note; the payoff is
// underlined twice.
// ---------------------------------------------------------------------------
const SignScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const kind = beat.kind;
  const at = enterAt + 2;
  const budget = hookBudget(enterAt, at);
  const align: Align = kind === "payoff" ? "center" : look.align;
  const center = align === "center";
  const label = kind === "hook" ? (beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "") : c.kicker;
  const alertish = (kind === "hook" && beat.alert) || (kind === "card" && beat.tone === "alert");
  const mark = kind === "hook" ? (beat.alert ? "box" : look.hookMark) : kind === "slam" ? "ring" : kind === "payoff" ? "double" : "none";
  const boxed = mark === "box";
  const padX = boxed ? 40 : 0;
  const base = Math.round({ hook: 150, slam: 178, card: 112, payoff: 132 }[kind as "hook" | "slam" | "card" | "payoff"] * look.typeScale);
  const isCard = kind === "card";
  const noteW = COL.w - 20;
  const innerW = isCard ? noteW - 100 : COL.w - padX * 2;

  // Budget split for the hook: label, headline, mark, deck.
  const labelDur = label ? 8 : 0;
  const markDur = mark === "none" ? 0 : budget !== undefined ? 8 : U;
  const deckW = budget !== undefined && c.sub ? 12 : undefined;
  const headBudget = budget !== undefined ? Math.max(8, budget - labelDur - markDur - (c.sub ? 16 : 0)) : undefined;

  const subFit = c.sub && !isCard ? fitRole(k, "copy", c.sub, { maxW: COL.w - 34, base: 50, min: 32, maxLines: 3 }) : null;
  const subH = subFit ? subFit.height + 40 : 0;
  const labelH = label ? 70 : 0;
  const markH = mark === "double" || mark === "underline" ? 56 : 0;
  const headMaxH = COL.h - labelH - subH - markH - (boxed ? 70 : 0) - (isCard ? 150 + (c.sub ? 170 : 0) : 0);
  const head = fitBlock(k, "display", c.head, { maxW: innerW, base, min: 44, maxLines: 5 }, headMaxH);
  const blockW = center ? innerW : Math.ceil(head.width);
  const headAt = at + labelDur;
  const times = writeTimes(head.widths, headAt, headBudget);
  const headEnd = writeEnd(times, headAt);
  const markAt = headEnd;
  const deckAt = markAt + markDur;
  const key = kind === "slam" || mark === "highlight" ? keyWordIndex(c.head) : -1;
  const kb = mark === "ring" ? keyBox(head, key, align, blockW) : null;
  const sw = look.stroke;
  const main = beat.objects.main;
  const kick = label ? fitOne(k, "kicker", label, COL.w, 36) : null;
  const kickerH = kick ? kick.size * 1.2 + 16 : 0;

  const headline = (
    <div style={{ position: "relative", width: blockW, height: head.height }}>
      <Written
        k={k}
        lines={head.lines}
        widths={head.widths}
        spec={head.spec}
        size={head.size}
        color={k.ink}
        at={headAt}
        budget={headBudget}
        align={align}
        keyWord={key}
        keyColor={kind === "slam" ? k.accent : undefined}
        keyHi={mark === "highlight"}
      />
      {boxed && (
        <Mark
          k={k}
          w={blockW}
          h={head.height}
          strokes={boxStrokes(-padX + 6, -30, blockW + padX * 2 - 12, head.height + 56, beat.index * 13 + 1)}
          color={alertish ? k.accent : k.ink}
          width={sw}
          at={markAt}
          dur={markDur}
          salt={beat.index * 29 + 3}
          style={{ position: "absolute", left: 0, top: 0 }}
        />
      )}
      {kb && (
        <Mark
          k={k}
          w={blockW}
          h={head.height}
          strokes={[ringStroke(kb.x + kb.w / 2, kb.y + kb.h * 0.52, kb.w / 2 + head.size * 0.22, kb.h * 0.56, beat.index * 7 + 2)]}
          color={k.accent}
          width={sw}
          at={markAt}
          dur={markDur}
          salt={beat.index * 31 + 5}
          style={{ position: "absolute", left: 0, top: 0 }}
        />
      )}
      {(mark === "underline" || mark === "double") &&
        (() => {
          const lastW = head.widths[head.widths.length - 1] ?? 0;
          const w = Math.min(blockW, Math.max(220, (mark === "double" ? head.width : lastW) * 0.9));
          const x = center ? (blockW - w) / 2 : 0;
          const y = head.height + 14;
          if (mark === "double" && current) return <Orn look={look} beat={beat} role="underline" w={w} h={48} at={markAt} style={{ left: x, top: y - 6 }} />;
          const strokes = [lineStroke(x, y + 8, x + w, y + 2, 5, beat.index * 3 + 1, 8)];
          if (mark === "double") strokes.push(lineStroke(x + w * 0.12, y + 30, x + w * 0.94, y + 24, 4, beat.index * 3 + 2, 8));
          return <Mark k={k} w={blockW} h={head.height + 60} strokes={strokes} color={k.accent} width={sw} at={markAt} dur={markDur} salt={beat.index * 37 + 9} style={{ position: "absolute", left: 0, top: 0 }} />;
        })()}
    </div>
  );

  if (isCard) {
    // A: the object under the note, when the column has room for it.
    const cardSubH = c.sub ? fitRole(k, "copy", c.sub, { maxW: innerW, base: 42, min: 28, maxLines: 3 }).height : 0;
    const cardH = (label ? kickerH + 34 : 0) + 96 + head.height + (c.sub ? 26 + cardSubH : 0) + noteW * 0.06;
    const aS = main ? Math.floor(Math.min(200, COL.h - cardH - 34 - 30)) : 0;
    return (
      <Column align={align} gap={34}>
        <Kicker k={k} text={label} at={at} />
        <Note k={k} at={at + 2} w={noteW} tilt={tiltOf(look, beat.index)} style={{ alignSelf: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: center ? "center" : "flex-start", gap: 26 }}>
            <div style={{ alignSelf: center ? "center" : "flex-start" }}>{headline}</div>
            {c.sub && <Write k={k} role="copy" text={c.sub} at={deckAt} maxW={innerW} base={42} min={28} maxLines={3} color={k.ink} align={align} />}
          </div>
        </Note>
        {main && aS >= 130 && (
          <div style={{ position: "relative", width: aS, height: aS, flexShrink: 0, alignSelf: center ? "center" : "flex-end", marginRight: center ? 0 : COL.x + COL.w - RIGHT }}>
            <Thing look={look} beat={beat} id={main} size={aS} at={at + U} slot={SLOT_MAIN} style={{ left: 0, top: 0 }} />
          </div>
        )}
      </Column>
    );
  }

  // The block as the column lays it out (centred in COL), for the objects.
  const labelPart = label ? kickerH + 30 + (boxed ? 26 : 0) : 0;
  const blockH = labelPart + head.height + markH + (boxed ? 34 : 0) + (subFit ? 40 + subFit.height : 0);
  // H: the hook hero has landed by the cover frame, in the largest square
  // (140..220) beside a run of short rows on a left-aligned page, or in the
  // free band under the story; with no room there is no hero.
  const heroBox = (): { left: number; top: number; s: number } | null => {
    const blockTop = COL.top + (COL.h - blockH) / 2;
    const headTop = blockTop + labelPart;
    const rows: { top: number; h: number; right: number }[] = [];
    if (kick) rows.push({ top: blockTop, h: kickerH, right: COL.x + kick.width });
    const lh = head.size * head.spec.lh;
    if (boxed) rows.push({ top: headTop - 40, h: head.height + 76, right: COL.x + blockW + padX + 14 });
    else head.lines.forEach((_, i) => rows.push({ top: headTop + i * lh, h: lh, right: COL.x + head.widths[i] + 12 }));
    if (mark === "underline") {
      const lastW = head.widths[head.widths.length - 1] ?? 0;
      rows.push({ top: headTop + head.height, h: markH, right: COL.x + Math.min(blockW, Math.max(220, lastW * 0.9)) + 12 });
    }
    if (subFit) {
      const deckTop = headTop + head.height + markH + (boxed ? 34 : 0) + 40;
      const dl = subFit.size * subFit.spec.lh;
      subFit.lines.forEach((_, j) => rows.push({ top: deckTop + j * dl, h: dl, right: COL.x + 34 + subFit.widths[j] }));
    }
    let best: { left: number; top: number; s: number } | null = null;
    if (!center) {
      for (let a = 0; a < rows.length; a++) {
        let maxRight = 0;
        for (let b = a; b < rows.length; b++) {
          maxRight = Math.max(maxRight, rows[b].right);
          const spanH = rows[b].top + rows[b].h - rows[a].top;
          const sz = Math.floor(Math.min(220, spanH - 12, RIGHT - 44 - maxRight));
          if (sz >= 140 && (!best || sz > best.s)) best = { left: RIGHT - sz, top: rows[a].top + (spanH - sz) / 2, s: sz };
        }
      }
    }
    const free = COL.bottom - (blockTop + blockH);
    const below = Math.floor(Math.min(220, free - 34));
    if (below >= 140 && (!best || below > best.s)) best = { left: center ? (SAFE.W - below) / 2 : RIGHT - below, top: blockTop + blockH + (free - below) / 2, s: below };
    return best;
  };
  const hero = kind === "hook" && main ? heroBox() : null;
  // A: the slam / payoff object above the headline, when the column has room.
  const aS = (kind === "slam" || kind === "payoff") && main ? Math.floor(Math.min(220, COL.h - blockH - 30 - 40)) : 0;
  return (
    <>
      <Column align={align} gap={0}>
        {main && aS >= 140 && (
          <div style={{ position: "relative", width: aS, height: aS, flexShrink: 0, marginBottom: 30 }}>
            <Thing look={look} beat={beat} id={main} size={aS} at={at} slot={SLOT_MAIN} style={{ left: 0, top: 0 }} />
          </div>
        )}
        {label && <Kicker k={k} text={label} at={at} color={alertish ? k.accent : undefined} style={{ marginBottom: 30 + (boxed ? 26 : 0) }} />}
        <div style={{ marginBottom: markH + (boxed ? 34 : 0) }}>{headline}</div>
        {subFit && <Deck k={k} text={c.sub} at={deckAt} budget={deckW} style={{ marginTop: 40 }} />}
      </Column>
      {main && hero && <Thing look={look} beat={beat} id={main} size={hero.s} at={at} slot={SLOT_MAIN} style={{ left: hero.left, top: hero.top }} />}
    </>
  );
};

// ---------------------------------------------------------------------------
// ticker — the number written large, counting up on twos; a ring drawn
// round it as it settles; a hatched meter under it.
// ---------------------------------------------------------------------------
const Ticker: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const { f } = k;
  const c = beat.content;
  const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  const at = enterAt + 2;
  const settle = tickerSettle(beat.dur, at);
  const shape = numShape(num.number);
  const e = drawn(f, at + 4, settle - at - 4);
  const shown = two(f) >= settle || !shape ? num.number : formatLike(shape.value * e, shape);
  const share = shape ? meterShare(shape.value, num.suffix) : 1;
  const sym = (num.prefix.match(/[$€£¥]\s*$/) ?? [""])[0].trim();
  const lead = num.prefix.replace(/[$€£¥]\s*$/, "").trim();
  const bigSuffix = /^(%|x|×)$/.test(num.suffix);
  const sufRatio = bigSuffix ? 0.8 : 0.42;
  const numSpec = roleOf(k, "num");
  const em = (s: string, ratio = 1) => (s ? textWidth(s, numSpec.face.m, 100, numSpec.track, true) * ratio : 0);
  const sufGap = num.suffix && !bigSuffix ? 16 : 4;
  const emTotal = em(sym) + em(num.number) + (num.suffix ? em(num.suffix, sufRatio) : 0);
  // Under the current planner the number leaves room for its ring (40 px
  // each side) inside the column and left of the rail.
  const fitW = current ? Math.min(COL.w - 80, 2 * (RIGHT - SAFE.W / 2) - 80) : COL.w - 80;
  const size = Math.max(1, Math.min(Math.round(250 * look.typeScale), Math.floor(((fitW - sufGap) * 100) / Math.max(1, emTotal))));
  const numW = (emTotal * size) / 100 + sufGap;
  const numH = size * 1.05;
  return (
    <Column align="center" gap={30}>
      <Kicker k={k} text={c.kicker} at={at} />
      {lead && <Write k={k} role="copy" text={lead} at={at + STAG} maxW={COL.w} base={42} min={30} maxLines={1} color={k.soft} align="center" />}
      <div style={{ position: "relative", display: "flex", alignItems: "baseline", justifyContent: "center", opacity: f >= at ? 1 : 0 }}>
        {sym && <div style={{ ...typeCss(numSpec, size), color: k.ink }}>{sym}</div>}
        <div style={{ ...typeCss(numSpec, size), color: k.ink }}>{shown}</div>
        {num.suffix && <div style={{ ...typeCss(numSpec, Math.round(size * sufRatio)), color: k.accent, marginLeft: sufGap, ...writeClip(f, at + STAG, 6, em(num.suffix, sufRatio) * (size / 100)) }}>{num.suffix}</div>}
        {current ? (
          <Orn look={look} beat={beat} role="ring" w={numW + 80} h={numH * 1.24} at={settle} style={{ left: "50%", top: -numH * 0.1, marginLeft: -numW / 2 - 40 }} />
        ) : (
        <Mark
          k={k}
          w={numW}
          h={numH}
          strokes={[ringStroke(numW / 2, numH * 0.52, numW / 2 + 44, numH * 0.62, beat.index * 5 + 1)]}
          color={k.accent}
          width={look.stroke}
          at={settle}
          dur={U}
          salt={beat.index * 41 + 3}
          style={{ position: "absolute", left: "50%", top: 0, marginLeft: -numW / 2 }}
        />
        )}
      </div>
      <div style={{ marginTop: 26 }}>
        <HatchBar k={k} w={COL.w - 40} h={46} share={share * e} color={k.accent} outline={k.ink} at={at + 2} salt={beat.index * 11 + 4} id={`sk-hatch-t${beat.index}`} />
      </div>
      <Write k={k} text={c.head} at={at + STAG * 3} maxW={COL.w} base={Math.round(72 * look.typeScale)} min={40} maxLines={2} color={k.ink} align="center" />
      <Deck k={k} text={c.sub} at={at + STAG * 6} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// dial — a countdown: the number is rewritten on each value; a row of
// boxes is crossed off one by one.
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
  const { t0, t1: tEnd, stepLen, segmented } = dialPace(beat.dur, at, n);
  const ff = two(f);
  const idx = ff < t0 ? 0 : Math.min(n - 1, Math.floor((ff - t0) / stepLen));
  const t = lin(f, t0, Math.max(1, tEnd - t0));
  const val = segmented ? from + dir * idx : Math.round(from + (to - from) * t);
  const changeAt = segmented && idx > 0 ? Math.round(t0 + idx * stepLen) : at;
  const widest = [String(from), String(to)].sort((a, b) => b.length - a.length)[0];
  const numSpec = roleOf(k, "num");
  const sufSize = 90;
  const sufW = suffix ? textWidth(suffix, numSpec.face.m, sufSize, numSpec.track) + 16 : 0;
  const one = fitOne(k, "num", widest, COL.w - sufW, Math.round(320 * look.typeScale));
  const valW = textWidth(String(val), numSpec.face.m, one.size, numSpec.track, true);
  const boxes = segmented ? n : 0;
  const bs = boxes > 9 ? 48 : 64;
  const gap = boxes > 9 ? 14 : 20;
  return (
    <Column align="center" gap={40}>
      <Kicker k={k} text={c.kicker} at={at} />
      <div style={{ display: "flex", alignItems: "baseline" }}>
        <div style={{ ...typeCss(numSpec, one.size), color: k.ink, ...writeClip(f, changeAt, 4, valW) }}>{val}</div>
        {suffix && <div style={{ ...typeCss(numSpec, sufSize), color: k.accent, marginLeft: 16 }}>{suffix}</div>}
      </div>
      {boxes > 0 ? (
        <div style={{ display: "flex", gap }}>
          {Array.from({ length: boxes }, (_, j) => {
            // Crossed-off boxes: the values already shown (the row empties).
            const crossAt = j < idx ? Math.round(t0 + (j + 1) * stepLen) : Infinity;
            return (
              <div key={j} style={{ position: "relative", width: bs, height: bs }}>
                <Mark k={k} w={bs} h={bs} strokes={boxStrokes(4, 4, bs - 8, bs - 8, 300 + j, 4)} color={k.ink} width={look.stroke * 0.5} at={at + STAG + j * 2} dur={8} salt={500 + j} style={{ position: "absolute", inset: 0 }} />
                {crossAt !== Infinity && (
                  <Mark
                    k={k}
                    w={bs}
                    h={bs}
                    strokes={[lineStroke(2, 2, bs - 2, bs - 2, 2, 600 + j), lineStroke(bs - 2, 4, 4, bs - 4, -2, 700 + j)]}
                    color={k.accent}
                    width={look.stroke * 0.6}
                    at={crossAt}
                    dur={4}
                    salt={800 + j}
                    style={{ position: "absolute", inset: 0 }}
                  />
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <HatchBar k={k} w={COL.w - 40} h={46} share={1 - t} color={k.accent} outline={k.ink} at={at + 4} salt={beat.index * 11 + 9} id={`sk-hatch-d${beat.index}`} />
      )}
      {c.head && <Deck k={k} text={c.head} at={at + STAG * 3} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// versus — two sides written one after the other, a wavy rule between them
// with VS ringed on it.
// ---------------------------------------------------------------------------
const Versus: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const hasA = Boolean(c.left.label || c.left.body);
  const hasB = Boolean(c.right.label || c.right.body);
  const both = hasA && hasB;
  const bAt = both ? versusSecond(beat.dur, at) : at;
  // V: both sides' objects sit on the VS rule, the rule shortened between them.
  const sideIds = both ? beat.objects.sides : null;
  const sideTreat = treatmentPick(saltFor(look, beat, slotItem(0)), N_TREAT);
  const vsH = both ? (sideIds ? 160 : 130) : 0;
  const sideMaxH = both ? Math.floor((COL.h - (c.kicker ? 70 : 0) - vsH - 2 * 70) / 2) : COL.h - (c.kicker ? 70 : 0) - 120;
  const side = (s: { label: string; body: string }, t0: number) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: sideOf(look.align), alignSelf: "stretch" }}>
      <Kicker k={k} text={s.label} at={t0} maxW={COL.w} style={{ marginBottom: s.body ? 16 : 0 }} />
      <Write k={k} text={s.body} at={t0 + 8} maxW={COL.w} base={Math.round(100 * look.typeScale)} min={40} maxLines={4} maxH={sideMaxH} color={k.ink} align={look.align} />
    </div>
  );
  const vs = fitOne(k, "display", "VS", 160, 58);
  const ruleAt = bAt - 8;
  return (
    <Column align="center" gap={0}>
      {c.kicker && <Kicker k={k} text={c.kicker} at={at} color={k.soft} style={{ alignSelf: sideOf(look.align), marginBottom: 26 }} />}
      {hasA && side(c.left, at + 2)}
      {both && (
        <div style={{ position: "relative", width: COL.w, height: vsH }}>
          <Mark k={k} w={COL.w} h={vsH} strokes={sideIds ? [lineStroke(VS_OX + VS_OBJ + 20, vsH / 2, COL.w / 2 - 70, vsH / 2 - 3, 4, beat.index + 3), lineStroke(COL.w / 2 + 70, vsH / 2 + 2, COL.w - VS_OX - VS_OBJ - 20, vsH / 2 - 2, -4, beat.index + 5)] : [lineStroke(0, vsH / 2, COL.w / 2 - 70, vsH / 2 - 3, 4, beat.index + 3), lineStroke(COL.w / 2 + 70, vsH / 2 + 2, COL.w, vsH / 2 - 2, -4, beat.index + 5)]} color={k.soft} width={look.stroke * 0.55} at={ruleAt} dur={8} salt={beat.index * 17 + 1} style={{ position: "absolute", inset: 0 }} />
          <div style={{ position: "absolute", left: COL.w / 2 - 60, top: vsH / 2 - 60, width: 120, height: 120, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ ...typeCss(vs.spec, vs.size), color: k.accent, ...writeClip(k.f, ruleAt + 4, 4, vs.width) }}>VS</div>
            <Mark k={k} w={120} h={120} strokes={[ringStroke(60, 62, 52, 46, beat.index + 77)]} color={k.accent} width={look.stroke * 0.7} at={ruleAt + 8} dur={8} salt={beat.index * 19 + 3} style={{ position: "absolute", inset: 0 }} />
          </div>
          {sideIds &&
            [0, 1].map((i) => (
              <Thing key={i} look={look} beat={beat} id={sideIds[i]} size={VS_OBJ} at={i === 0 ? at + 10 : bAt + 8} slot={slotItem(i)} variant={sideTreat} style={{ left: i === 0 ? VS_OX : COL.w - VS_OX - VS_OBJ, top: (vsH - VS_OBJ) / 2 }} />
            ))}
        </div>
      )}
      {hasB && side(c.right, bAt)}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// gates — a numbered list written row by row, each number ringed.
// ---------------------------------------------------------------------------
const Gates: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const { first, step } = gatesPace(beat.dur, at, n, Boolean(c.kicker));
  const base = Math.round((n <= 1 ? 88 : n === 2 ? 80 : n === 3 ? 72 : n === 4 ? 64 : 54) * look.typeScale);
  const gap = n <= 3 ? 40 : n === 4 ? 30 : 22;
  const chip = n <= 3 ? 88 : 72;
  const textW = COL.w - chip - 34;
  const rowMaxH = Math.floor((COL.h - (c.kicker ? 70 : 0) - (n - 1) * gap) / Math.max(1, n)) - 10;
  const numSpec = roleOf(k, "num");
  const fits = items.map((it) => fitBlock(k, "display", it, { maxW: textW, base, min: 30, maxLines: n <= 2 ? 5 : 2 }, rowMaxH));
  // The rows are one group as wide as the widest row, placed by the look.
  const groupW = Math.min(COL.w, chip + 34 + Math.ceil(Math.max(0, ...fits.map((x) => x.width))) + 4);
  // L: one object per row, right of the group, one salt for the whole list.
  const objS = chip + 8;
  const objs = rowObjects(beat, n, look.align, groupW, objS);
  const rowSalt = saltFor(look, beat, slotItem(0));
  const shift = objs && look.align === "center" ? -(24 + objS) / 2 : 0;
  return (
    <Column align="center" gap={gap}>
      <Kicker k={k} text={c.kicker} at={at} style={{ alignSelf: look.align === "center" ? "center" : "flex-start" }} />
      {items.map((_, j) => {
        const t0 = first + j * step;
        const fit = fits[j];
        const ord = Math.round(chip * 0.56);
        const ordW = textWidth(String(j + 1), numSpec.face.m, ord, numSpec.track, true);
        return (
          <div key={j} style={{ display: "flex", alignItems: "center", gap: 34, width: groupW, alignSelf: sideOf(look.align), ...(objs ? { position: "relative", left: shift } : null) }}>
            <div style={{ position: "relative", width: chip, height: chip, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div style={{ ...typeCss(numSpec, ord), color: k.accent, ...writeClip(k.f, t0, 4, ordW) }}>{j + 1}</div>
              <Mark k={k} w={chip} h={chip} strokes={[ringStroke(chip / 2, chip / 2 + 2, chip / 2 - 4, chip / 2 - 6, 400 + j)]} color={k.accent} width={look.stroke * 0.7} at={t0 + 4} dur={8} salt={420 + j * 7} style={{ position: "absolute", inset: 0 }} />
            </div>
            <Written k={k} lines={fit.lines} widths={fit.widths} spec={fit.spec} size={fit.size} color={k.ink} at={t0 + 6} />
            {objs && <Thing look={look} beat={beat} id={objs[j]} size={objS} at={t0 + 6} slot={slotItem(j)} salt={rowSalt} style={{ left: groupW + 24, top: (Math.max(chip, fit.height) - objS) / 2 }} />}
          </div>
        );
      })}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// options — lettered rows. NEUTRAL BY CONTRACT: every row is drawn the same
// at every frame (one size, one height, one colour, a uniform stagger).
// ---------------------------------------------------------------------------
const Options: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const chip = 92;
  const textW = COL.w - chip - 34;
  const want = Math.round((n <= 2 ? 84 : n === 3 ? 76 : 68) * look.typeScale);
  const size = Math.min(...items.map((it) => fitRole(k, "display", it, { maxW: textW, base: want, min: 30, maxLines: 2 }).size), want);
  const fits = items.map((it) => fitRole(k, "display", it, { maxW: textW, base: size, min: size, maxLines: 2 }));
  const h = Math.max(chip, ...fits.map((x) => Math.round(x.height)));
  const first = at + STAG * 3;
  const rowGap = n <= 3 ? 34 : 26;
  const promptMaxH = COL.h - n * h - n * rowGap - (c.kicker ? 46 + rowGap : 0) - 30;
  const letter = roleOf(k, "num");
  const ROW = U;
  // Every row has the same width: the group is as wide as the widest option.
  const groupW = Math.min(COL.w, chip + 34 + Math.ceil(Math.max(0, ...fits.map((x) => x.width))) + 4);
  // L: every option has an object or none (the planner), one size, one salt.
  const objS = chip + 4;
  const objs = rowObjects(beat, n, look.align, groupW, objS);
  const rowSalt = saltFor(look, beat, slotItem(0));
  const shift = objs && look.align === "center" ? -(24 + objS) / 2 : 0;
  return (
    <Column align="center" gap={rowGap}>
      <Kicker k={k} text={c.kicker} at={at} style={{ alignSelf: look.align === "center" ? "center" : "flex-start" }} />
      <Write k={k} text={c.head} at={at + STAG} maxW={COL.w} base={Math.round(96 * look.typeScale)} min={52} maxLines={3} maxH={promptMaxH} color={k.ink} align={look.align} style={{ alignSelf: sideOf(look.align), marginBottom: 10 }} />
      {items.map((_, j) => {
        const fit = fits[j];
        const t0 = first + j * ROW;
        const lw = textWidth(LETTERS[j], letter.face.m, 52, letter.track, true);
        return (
          <div key={j} style={{ display: "flex", alignItems: "center", gap: 34, height: h, width: groupW, alignSelf: sideOf(look.align), ...(objs ? { position: "relative", left: shift } : null) }}>
            <div style={{ position: "relative", width: chip, height: chip, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div style={{ ...typeCss(letter, 52), color: k.ink, ...writeClip(k.f, t0, 4, lw) }}>{LETTERS[j]}</div>
              <Mark k={k} w={chip} h={chip} strokes={boxStrokes(6, 6, chip - 12, chip - 12, 900, 5)} color={k.ink} width={look.stroke * 0.55} at={t0} dur={8} salt={900 + j * 3} style={{ position: "absolute", inset: 0 }} />
            </div>
            <Written k={k} lines={fit.lines} widths={fit.widths} spec={fit.spec} size={fit.size} color={k.ink} at={t0 + 4} />
            {objs && <Thing look={look} beat={beat} id={objs[j]} size={objS} at={t0 + 4} slot={slotItem(j)} salt={rowSalt} style={{ left: groupW + 24, top: (h - objS) / 2 }} />}
          </div>
        );
      })}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// bars — a hand-drawn bar chart: outlined bars hatched as they grow, the
// leader hatched dense in the accent; a withheld leader's name is ringed
// when it is revealed.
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
      ? { bh: 62, label: 58, val: 56, gap: 48 }
      : n === 3
        ? { bh: 56, label: 54, val: 52, gap: 40 }
        : n === 4
          ? { bh: 50, label: 50, val: 48, gap: 32 }
          : { bh: 42, label: 44, val: 42, gap: 22 };
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1e-9);
  const numSpec = roleOf(k, "num");
  const valW = Math.max(...data.map((d) => textWidth(formatValue(d.value), numSpec.face.m, m.val, numSpec.track, true))) + 26;
  const maxBar = COL.w - valW;
  const reveal = beat.withholdUntil;
  const first = at + STAG * 3;
  const grow = clamp(Math.round(beat.dur * 0.3), U * 2, U * 3);
  return (
    <Column align="left" gap={0}>
      <Kicker k={k} text={c.kicker} at={at} style={{ marginBottom: 40 }} />
      {data.map((d, j) => {
        const t0 = first + j * STAG;
        const g = drawn(f, t0 + 4, grow);
        const lead = j === beat.leader;
        const target = Math.max(40, (Math.abs(d.value) / max) * maxBar);
        const value = g >= 1 ? formatValue(d.value) : formatLike(d.value * g, { decimals: decimalsOf(d.value), grouped: true });
        const label = fitOne(k, "copy", barLabelAt(beat, j, f), COL.w, m.label);
        const named = lead && reveal >= 0 && f >= reveal;
        return (
          <div key={j} style={{ width: COL.w, marginTop: j ? m.gap : 0 }}>
            <div style={{ position: "relative", display: "inline-block", marginBottom: 8 }}>
              <div style={{ ...typeCss(label.spec, label.size), color: k.ink, ...writeClip(f, named ? reveal : t0, 6, label.width) }}>{label.text}</div>
              {named && (
                <Mark
                  k={k}
                  w={label.width}
                  h={label.size * 1.2}
                  strokes={[ringStroke(label.width / 2, label.size * 0.62, label.width / 2 + 26, label.size * 0.7, 61)]}
                  color={k.accent}
                  width={look.stroke * 0.8}
                  at={reveal + 6}
                  dur={8}
                  salt={91}
                  style={{ position: "absolute", left: 0, top: 0 }}
                />
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", height: m.bh }}>
              <HatchBar k={k} w={target} h={m.bh} share={g} color={lead ? k.accent : k.soft} outline={k.ink} at={t0} salt={1000 + j * 7} dense={lead} id={`sk-hatch-b${beat.index}-${j}`} />
              <div style={{ ...typeCss(numSpec, m.val), color: lead ? k.accent : k.ink, marginLeft: 18, opacity: g > 0 ? 1 : 0 }}>{value}</div>
            </div>
          </div>
        );
      })}
      {c.sub && <Write k={k} role="copy" text={c.sub} at={first + n * STAG + STAG * 2} maxW={COL.w} base={42} min={28} maxLines={2} color={k.soft} style={{ marginTop: 40 }} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// icon — a ring drawn on the page; a doodle redrawn into the subject's icon.
// ---------------------------------------------------------------------------
const DOODLES = ["bolt", "node", "globe"];

const Icon: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const at = enterAt + 2;
  const D = 360;
  const ICON = Math.round(D * 0.52);
  /** I: a library object inside the ring. */
  const OS = Math.round(D * 0.6);
  const pool = DOODLES.filter((d) => d !== beat.icon);
  const from = pool[Math.floor(hash(look.kindSalt + 3, beat.index) * pool.length) % pool.length];
  const morphAt = at + U + 4;
  const headMaxH = COL.h - D - 40 - (c.kicker ? 70 : 0) - (c.sub ? 200 : 0);
  const show = drawn(k.f, at + STAG * 2, 4);
  return (
    <Column align="center" gap={36}>
      <Kicker k={k} text={c.kicker} at={at} />
      <div style={{ position: "relative", width: D, height: D, flexShrink: 0 }}>
        {current ? (
          <Orn look={look} beat={beat} role="ring" w={D - 28} h={D - 40} at={at} style={{ left: 14, top: 20 }} />
        ) : (
          <Mark k={k} w={D} h={D} strokes={[ringStroke(D / 2, D / 2, D / 2 - 14, D / 2 - 20, beat.index * 3 + 8)]} color={beat.risk ? k.accent : k.ink} width={look.stroke} at={at} dur={U} salt={beat.index * 23 + 1} style={{ position: "absolute", inset: 0 }} />
        )}
        {beat.objects.main && <Thing look={look} beat={beat} id={beat.objects.main} size={OS} at={at + STAG * 2} slot={SLOT_MAIN} style={{ left: (D - OS) / 2, top: (D - OS) / 2 }} />}
        {!beat.objects.main && show > 0 && (
          <div style={{ position: "absolute", left: (D - ICON) / 2, top: (D - ICON) / 2, width: ICON, height: ICON }}>
            <IconMorph from={from} to={beat.icon} color={beat.risk ? k.accent : k.ink} strokeWidth={1.7} start={morphAt} dur={U + 4} size={ICON} />
          </div>
        )}
      </div>
      <Write k={k} text={c.head} at={at + STAG * 3} maxW={COL.w} base={Math.round(92 * look.typeScale)} min={44} maxLines={3} maxH={headMaxH} color={k.ink} align="center" />
      <Deck k={k} text={c.sub} at={at + STAG * 7} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the sourced sentence copied out by hand under big quote marks,
// a bracket beside it.
// ---------------------------------------------------------------------------
const Excerpt: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const at = enterAt + 2;
  const barW = 16;
  // Under the current planner a frame replaces the bar; the text narrows so
  // the frame (FRAME_PAD each side) stays left of the rail.
  const textW = current ? Math.min(COL.w - barW - 34, RIGHT - COL.x - 2 * FRAME_PAD) : COL.w - barW - 34;
  const subH = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 3 }).height : 0;
  const headMaxH = COL.h - 150 - (c.kicker ? 64 : 0) - (c.sub ? 32 + subH : 0) - (c.via ? 80 : 0) - 20 - (current ? 64 : 0);
  const head = fitBlock(k, "copy", c.head, { maxW: textW, base: Math.round(70 * look.typeScale), min: 36, maxLines: 7 }, headMaxH);
  const times = writeTimes(head.widths, at + STAG * 2);
  const end = writeEnd(times, at + STAG * 2);
  const q = fitOne(k, "display", "“", 200, 170);
  return (
    <Column align="left" gap={0}>
      <Kicker k={k} text={c.kicker} at={at} style={{ marginBottom: 20 }} />
      <div style={{ ...typeCss(q.spec, q.size), color: k.accent, height: q.size * 0.62, overflow: "visible", ...writeClip(k.f, at, 4, q.width) }}>{"“"}</div>
      {current ? (
        <div style={{ position: "relative", width: Math.ceil(head.width) + 2 * FRAME_PAD, padding: `26px ${FRAME_PAD}px`, boxSizing: "border-box", marginTop: 12 }}>
          <Orn look={look} beat={beat} role="frame" w={Math.ceil(head.width) + 2 * FRAME_PAD} h={head.height + 52} at={at + STAG} style={{ left: 0, top: 0 }} />
          <Written k={k} lines={head.lines} widths={head.widths} spec={head.spec} size={head.size} color={k.ink} at={at + STAG * 2} />
        </div>
      ) : (
        <div style={{ display: "flex", gap: 34, alignSelf: "stretch" }}>
          <Mark k={k} w={barW} h={Math.max(barW, head.height)} strokes={[lineStroke(barW / 2, 6, barW / 2 - 2, Math.max(barW, head.height) - 6, 3, 51, 8)]} color={k.accent} width={look.stroke * 0.8} at={at + STAG} dur={U} salt={beat.index * 43 + 5} />
          <Written k={k} lines={head.lines} widths={head.widths} spec={head.spec} size={head.size} color={k.ink} at={at + STAG * 2} />
        </div>
      )}
      {c.sub && <Write k={k} role="copy" text={c.sub} at={end + STAG} maxW={COL.w} base={40} min={28} maxLines={3} color={k.soft} style={{ marginTop: 32 }} />}
      {c.via && <Kicker k={k} text={`VIA ${c.via}`} at={end + STAG * 3} style={{ marginTop: 34 }} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action: written in a drawn box, an arrow pointing at
// it, the box traced over again for emphasis.
// ---------------------------------------------------------------------------
const Stamp: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const at = enterAt + 2;
  const hasCard = Boolean(c.head || c.sub);
  const land = stampLand(at, hasCard);
  const badge = fitRole(k, "display", c.badge, { maxW: COL.w - 220, base: hasCard ? 64 : 84, min: 34, maxLines: 3 });
  const bw = Math.ceil(badge.width) + 96;
  const bh = Math.ceil(badge.height) + 70;
  const trace = land + U * 2;
  const retrace = trace + U * 2 + 4 < beat.dur - 8;
  // Under the current planner a library pointer replaces the arrow, left of
  // the badge, when the column leaves it room.
  const ptrW = Math.floor(Math.min(200, (COL.w - bw) / 2 - 40));
  const pointer = current && ptrW >= 110;
  return (
    <Column align="center" gap={56}>
      {hasCard && (
        <Note k={k} at={at} w={COL.w - 20} tilt={tiltOf(look, beat.index)}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <Write k={k} text={c.head} at={at + STAG} maxW={COL.w - 120} base={Math.round(84 * look.typeScale)} min={40} maxLines={4} color={k.ink} align="center" />
            {c.sub && <Write k={k} role="copy" text={c.sub} at={at + STAG * 4} maxW={COL.w - 120} base={40} min={28} maxLines={3} color={k.ink} align="center" style={{ marginTop: c.head ? 22 : 0 }} />}
          </div>
        </Note>
      )}
      {c.badge && (
        <div style={{ position: "relative", width: bw, height: bh, flexShrink: 0 }}>
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Written k={k} lines={badge.lines} widths={badge.widths} spec={badge.spec} size={badge.size} color={k.accent} at={land} align="center" />
          </div>
          <Mark k={k} w={bw} h={bh} strokes={boxStrokes(0, 0, bw, bh, beat.index * 7 + 41, 14)} color={k.ink} width={look.stroke} at={trace} dur={U} salt={beat.index * 47 + 1} style={{ position: "absolute", inset: 0 }} />
          {retrace && <Mark k={k} w={bw} h={bh} strokes={boxStrokes(-8, -6, bw + 14, bh + 12, beat.index * 7 + 43, 18)} color={k.accent} width={look.stroke * 0.7} at={trace + U + 4} dur={U} salt={beat.index * 53 + 7} style={{ position: "absolute", inset: 0 }} />}
          {pointer ? (
            <Orn look={look} beat={beat} role="pointer" w={ptrW} h={90} at={trace + 6} style={{ left: -ptrW - 24, top: bh / 2 - 45 }} />
          ) : (
            <Mark k={k} w={140} h={90} strokes={arrowStrokes(0, 8, 118, 70, -18, beat.index * 3 + 61)} color={k.accent} width={look.stroke * 0.8} at={trace + 6} dur={8} salt={beat.index * 59 + 3} style={{ position: "absolute", left: -150, top: -70 }} />
          )}
        </div>
      )}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// reveal — the answer: the withheld mark sits ringed; it is struck out and
// the answer letter is written beside it, ringed in the accent.
// ---------------------------------------------------------------------------
const Reveal: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const letter = beat.answerLetter;
  const land = revealLand(at, Boolean(letter));
  const D = 250;
  const numSpec = roleOf(k, "num");
  const L = 170;
  const wW = textWidth(WITHHELD, numSpec.face.m, 110, numSpec.track, true);
  const lW = letter ? textWidth(letter, numSpec.face.m, L, numSpec.track, true) : 0;
  const headMaxH = COL.h - (letter ? D + 40 : 0) - (c.kicker ? 70 : 0) - (c.sub ? 200 : 0);
  return (
    <Column align="center" gap={38}>
      <Kicker k={k} text={c.kicker} at={at} />
      {letter && (
        <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
          <div style={{ position: "relative", width: D, height: D, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ ...typeCss(numSpec, 110), color: k.soft, ...writeClip(f, at, 6, wW) }}>{WITHHELD}</div>
            <Mark k={k} w={D} h={D} strokes={[ringStroke(D / 2, D / 2, D / 2 - 12, D / 2 - 30, 7)]} color={k.soft} width={look.stroke * 0.7} at={at + 6} dur={U} salt={beat.index * 61 + 1} style={{ position: "absolute", inset: 0 }} />
            <Mark k={k} w={D} h={D} strokes={[lineStroke(24, D * 0.62, D - 24, D * 0.4, 6, 13), lineStroke(30, D * 0.44, D - 20, D * 0.6, -6, 17)]} color={k.accent} width={look.stroke} at={land} dur={6} salt={beat.index * 67 + 3} style={{ position: "absolute", inset: 0 }} />
          </div>
          <Mark k={k} w={90} h={60} strokes={arrowStrokes(4, 34, 84, 30, -8, 19, 22)} color={k.ink} width={look.stroke * 0.7} at={land + 4} dur={6} salt={beat.index * 71 + 5} />
          <div style={{ position: "relative", width: D, height: D, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ ...typeCss(numSpec, L), color: k.accent, ...writeClip(f, land + 8, 6, lW) }}>{letter}</div>
            {current ? (
              <Orn look={look} beat={beat} role="ring" w={D - 28} h={D - 20} at={land + 14} style={{ left: 14, top: 14 }} />
            ) : (
              <Mark k={k} w={D} h={D} strokes={[ringStroke(D / 2, D / 2 + 4, D / 2 - 14, D / 2 - 10, 23)]} color={k.accent} width={look.stroke} at={land + 14} dur={U} salt={beat.index * 73 + 7} style={{ position: "absolute", inset: 0 }} />
            )}
          </div>
        </div>
      )}
      <Write k={k} text={c.head} at={letter ? land + 14 : at + STAG} maxW={COL.w} base={Math.round(120 * look.typeScale)} min={48} maxLines={4} maxH={headMaxH} color={k.ink} align="center" />
      <Deck k={k} text={c.sub} at={(letter ? land : at) + U * 2 + 4} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// logo — the channel's name written large, underlined twice; the handle
// written under it; a star doodle.
// ---------------------------------------------------------------------------
const Logo: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const at = enterAt + 2;
  const nameAt = logoName(at);
  const name = fitOne(k, "display", CHANNEL_NAME, COL.w - 140, Math.round(140 * look.typeScale));
  const [t] = writeTimes([name.width], nameAt);
  const end = t.start + t.dur;
  const w = Math.ceil(name.width);
  const h = Math.ceil(name.size * name.spec.lh);
  // Under the current planner a library accent replaces the star, on the
  // side that keeps it inside the column and left of the rail.
  const starSide = !current ? null : SAFE.W / 2 + w / 2 + 92 <= RIGHT ? "right" : SAFE.W / 2 - w / 2 - 92 >= COL.x ? "left" : null;
  const star: [number, number][] = Array.from({ length: 11 }, (_, j) => {
    const a = -Math.PI / 2 + (j * Math.PI * 4) / 5;
    return [36 + Math.cos(a) * 30, 36 + Math.sin(a) * 30];
  });
  return (
    <Column align="center" gap={40}>
      <div style={{ position: "relative", width: w, height: h + 70 }}>
        <div style={{ ...typeCss(name.spec, name.size), color: k.ink, ...writeClip(k.f, t.start, t.dur, name.width) }}>{name.text}</div>
        <Mark k={k} w={w} h={h + 70} strokes={[lineStroke(-6, h + 18, w + 6, h + 10, 5, 3, 8), lineStroke(w * 0.1, h + 44, w * 0.92, h + 38, 4, 5, 8)]} color={k.accent} width={look.stroke} at={end} dur={U} salt={beat.index * 79 + 1} style={{ position: "absolute", left: 0, top: 0 }} />
        {starSide ? (
          <Orn look={look} beat={beat} role="accent" w={72} h={72} at={end + U} style={starSide === "right" ? { right: -92, top: -40 } : { left: -92, top: -40 }} />
        ) : (
          <Mark k={k} w={72} h={72} strokes={[star]} color={k.accent} width={look.stroke * 0.7} at={end + U} dur={U} salt={beat.index * 83 + 3} style={{ position: "absolute", right: -92, top: -40 }} />
        )}
      </div>
      <Write k={k} role="copy" text={beat.content.handle} at={end + STAG * 2} maxW={COL.w} base={46} min={30} maxLines={1} color={k.ink} align="center" />
      <div style={{ width: 120, height: 30 }}>
        <Mark k={k} w={120} h={30} strokes={[tickStroke(40, 0, 30, 4)]} color={k.accent} width={look.stroke * 0.7} at={end + STAG * 5} dur={6} salt={89} />
      </div>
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
