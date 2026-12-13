// styles/chrome/scenes.tsx — one renderer per beat kind for Chrome.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, the answer letter (the engine's WITHHELD mark until the
// reveal), list ordinals, option letters, the channel name, the engine's
// alert label and this style's two chrome words (VIA, VS). It chooses only
// HOW to show them — never copy, numbers or verdicts. Coins, bars, arrows,
// quote marks and glints are shapes, never words.
//
// LEGIBILITY: display type and numbers are metal on the dark studio (its
// darkest reflection is checked at 4.5:1 on the studio's lightest point);
// copy is light on the studio (7:1); anything on a plate or a coin is dark
// ink (7:1 on a plate, 4.5:1 on a coin's darkest band). Glints are small and
// land after the type has, never over copy.
//
// OBJECTS (art.tsx), current plans only: the hook's hero stands under its
// headline (the sign block and the hero re-centred together in the room the
// block leaves; no room, no hero); the icon beat's coin becomes the library
// object; versus sides each get their object in their half's free room
// (above the top side, below the bottom one), both or neither. Ornaments,
// one per scene: a bevel underline under a slam's headline (the deck moves
// down for it), a star glint opposite a card's label.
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
  BoxSweep,
  COL,
  COPY,
  Glint,
  INK,
  Label,
  Lines,
  Metal,
  Quote,
  STAG,
  U,
  W,
  arriveCss,
  arriveP,
  arrived,
  clamp,
  clipText,
  coinCss,
  cylinder,
  decimalsOf,
  fitBlock,
  fitOne,
  fitRole,
  formatLike,
  formatValue,
  glintTimes,
  growCss,
  hash,
  labelH,
  METAL_SIZE,
  METAL_Y,
  metalGradient,
  numShape,
  plateCss,
  roleOf,
  shade,
  typeCss,
  useKit,
  type Fitted,
  type Kit,
} from "./kit";
import { ChromeObject, ChromeOrnament, art } from "./art";
import { ARROW, labelRoom, signLayout } from "./layout";
import type { ChromeLook } from "./look";

type Ctx = EngineCtx<ChromeLook>;

const LETTERS = "ABCD";

// --- The object library ---------------------------------------------------------
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
const saltFor = (look: ChromeLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);

/** A library object in a size x size box at (x, y). */
const Thing: React.FC<{ look: ChromeLook; beat: Beat; id: string; size: number; at: number; slot: number; x: number; y: number; variant?: number }> = ({ look, beat, id, size, at, slot, x, y, variant }) => {
  const sl = saltFor(look, beat, slot);
  return (
    <At x={x} y={y} w={size} h={size} style={{ pointerEvents: "none" }}>
      <ChromeObject look={look} id={id} size={size} variant={variant ?? treatmentPick(sl, art.treatments.length)} at={at} salt={sl} risk={beat.risk} />
    </At>
  );
};

/** The scene's one library ornament in a w x h box at (x, y). */
const Orn: React.FC<{ look: ChromeLook; beat: Beat; role: OrnamentRole; w: number; h: number; at: number; x: number; y: number }> = ({ look, beat, role, w, h, at, x, y }) => {
  const sl = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <At x={x} y={y} w={w} h={h} style={{ pointerEvents: "none" }}>
      <ChromeOrnament look={look} role={role} w={w} h={h} variant={variantPick(sl, art.ornaments[role])} at={at} salt={sl} />
    </At>
  );
};

// Landing times, scene-local, shared with the sound cues (index.ts). `at` is
// the scene's first frame of entrance (enterAt + 2).
/** ticker: the frame the count lands. */
export const tickerLock = (at: number) => at + STAG + U * 3;
/** versus: the frame the second side arrives. */
export const versusSecond = (dur: number, at: number) => at + clamp(Math.round(dur * 0.2), U * 2, U * 4);
/** gates: the first row and the gap between rows (the last lands by ~40%). */
export const gatesPace = (dur: number, at: number, n: number) => {
  const first = at;
  const step = n > 1 ? clamp(Math.floor((dur * 0.42 - U - first) / (n - 1)), STAG * 2, U * 2) : 0;
  return { first, step };
};
/** dial: when the count starts and ends, and the frame of the last value. */
export const dialPace = (dur: number, at: number, n: number) => {
  const t0 = arrived(at + STAG);
  const t1 = Math.max(t0 + n * 4, dur - 14);
  const stepLen = (t1 - t0) / n;
  const segmented = n >= 2 && n <= 13;
  return { t0, t1, stepLen, segmented, lastAt: segmented ? t0 + (n - 1) * stepLen : t1 };
};
/** stamp: the frame the button has landed. */
export const stampLand = (at: number, hasCard: boolean) => arrived(hasCard ? at + U : at);
/** reveal: the frame the answer letter lands. */
export const revealLand = (at: number, letter: boolean) => (letter ? at + U * 4 : at + STAG);
/** logo: the frame the channel's name has landed. */
export const logoName = (at: number) => arrived(at + STAG);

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
/** The scene's label plate at the top-left of the content area. */
const Kicker: React.FC<{ k: Kit; text: string; at: number; y?: number; right?: boolean }> = ({ k, text, at, y = COL.top, right }) =>
  text ? (
    <At x={right ? undefined : COL.x} y={y} style={right ? { right: W - COL.x - COL.w } : undefined}>
      <Label k={k} text={text} at={at} maxW={COL.w} />
    </At>
  ) : null;

/** Glints on a block of metal lines: each on the top of a hashed letter. */
const GlintsOn: React.FC<{ k: Kit; fit: Fitted; x: number; y: number; boxW: number; align: "left" | "center"; land: number; dur: number; salt: number }> = ({ k, fit, x, y, boxW, align, land, dur, salt }) => {
  const times = glintTimes(k.look, land, dur, salt);
  const lh = fit.size * fit.spec.lh;
  return (
    <>
      {times.map((t, i) => {
        const li = Math.floor(hash(k.look.kindSalt + 31, salt * 11 + i) * fit.lines.length) % fit.lines.length;
        const w = fit.widths[li];
        const x0 = align === "center" ? x + (boxW - w) / 2 : x;
        const gx = x0 + w * (0.08 + 0.84 * hash(k.look.kindSalt + 37, salt * 13 + i));
        const gy = y + li * lh + (lh - fit.size) / 2 + fit.size * 0.18;
        return <Glint key={i} k={k} x={gx} y={gy} at={t} size={Math.round(clamp(fit.size * 0.7, 44, 96))} />;
      })}
    </>
  );
};

/** A meter: a dark polished track, an accent cylinder filling it. */
const Meter: React.FC<{ k: Kit; x: number; y: number; w: number; share: number; at: number; dur: number }> = ({ k, x, y, w, share, at, dur }) => {
  const H = 30;
  const g = arriveP(k.f, at, Math.max(2, dur));
  const fill = Math.round(w * share * g);
  return (
    <At x={x} y={y} w={w} h={H} style={{ borderRadius: H / 2, background: shade(k.look.studio.edge, 0.08), boxShadow: `inset 0 3px 8px rgba(0,0,0,0.6), 0 1px 0 rgba(255,255,255,0.12)`, ...growCss(k.f, at - U, 0.96) }}>
      {fill > 0 && <div style={{ position: "absolute", left: 0, top: 0, width: Math.max(H, fill), height: H, borderRadius: H / 2, background: cylinder(k.look, 180, k.accent) }} />}
    </At>
  );
};

/** A number in metal: currency sign, the digits and the suffix (smaller
 * unless it is %, x or ×), baseline-aligned, each part with its own
 * reflection and bevel. */
function numberSet(k: Kit, sym: string, number: string, suffix: string, maxW: number, cap: number) {
  const spec = roleOf(k, "num");
  const m = spec.face.m;
  const bigSuffix = /^(%|x|×)$/i.test(suffix);
  const ratio = bigSuffix ? 0.72 : 0.4;
  const gap = suffix && !bigSuffix ? 14 : 4;
  const em = (s: string, r = 1) => (s ? textWidth(s.toUpperCase(), m, 100, 0, true) * r : 0);
  const emTotal = em(sym) + em(number) + em(suffix, ratio);
  const size = Math.max(1, Math.min(cap, Math.floor(((maxW - gap) * 100) / Math.max(1, emTotal))));
  const H = Math.round(size * spec.lh);
  const s2 = Math.round(size * ratio);
  const part = (text: string, sz: number, extra?: React.CSSProperties) => {
    const bevel = Math.max(2, Math.round(sz * 0.04));
    return (
      <div style={{ position: "relative", ...extra }}>
        <div aria-hidden style={{ ...typeCss(spec, sz), position: "absolute", left: 0, top: bevel, color: k.look.metal.bevel }}>
          {text}
        </div>
        <div style={{ ...typeCss(spec, sz), position: "relative", ...clipText(metalGradient(k.look), { backgroundSize: METAL_SIZE, backgroundPosition: `0% ${METAL_Y * 100}%`, backgroundRepeat: "no-repeat" }) }}>{text}</div>
      </div>
    );
  };
  const el = (shown: string) => (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "center", height: H }}>
      {sym && part(sym, size)}
      {part(shown, size)}
      {suffix && part(suffix.toUpperCase(), s2, { marginLeft: gap })}
    </div>
  );
  return { size, height: H, width: (emTotal * size) / 100 + gap, el };
}

/** The number counting up to its value over 3U (CURVE), whole-number shaped
 * like the source; a non-number prints as given. */
const countText = (f: number, at: number, number: string) => {
  const shape = numShape(number);
  if (!shape) return number;
  const p = arriveP(f, at, U * 3);
  return p >= 1 ? number : formatLike(shape.value * p, shape);
};

// ---------------------------------------------------------------------------
// hook / slam / card / payoff
// ---------------------------------------------------------------------------
const HERO_GAP = 44;
const UNDER_GAP = 26;
const UNDER_H = 24;

const SignScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const at = enterAt + 2;
  const L0 = signLayout(k, beat);
  const n = L0.head.lines.length;
  const land = arrived(at + STAG + (n - 1) * STAG);
  const current = React.useContext(CurrentPlanContext);
  // The room the sign block leaves (the block is centred in it).
  const lab = labelRoom(L0.label);
  const PAD = 30;
  const blockH = L0.sub ? L0.subTop - L0.headTop + L0.sub.height : L0.head.height;
  const free = L0.arrow ? 0 : COL.h - lab - 2 * PAD - blockH;
  // H: the hero under the hook's block. Slam: an underline under the head.
  const heroId = current && beat.kind === "hook" ? beat.objects.main : null;
  const heroS = heroId ? Math.floor(Math.min(360, free - HERO_GAP)) : 0;
  const hero = heroId && heroS >= 150 ? heroId : null;
  const underW = Math.round(Math.min(Math.max(0, ...L0.head.widths), 560));
  const under = current && beat.kind === "slam" && free >= UNDER_GAP + UNDER_H && underW >= 200;
  const extra = hero ? HERO_GAP + heroS : under ? UNDER_GAP + UNDER_H : 0;
  const headTop = extra ? Math.round(COL.top + lab + Math.max(PAD, (COL.h - lab - blockH - extra) / 2)) : L0.headTop;
  const L = { ...L0, headTop, subTop: L0.subTop + (headTop - L0.headTop) + (under ? UNDER_GAP + UNDER_H : 0) };
  // Card: a star glint opposite the label, in the label's row.
  const GL = 72;
  const labW = L0.label ? fitOne(k, "label", L0.label, COL.w - 44, 28).width + 44 : 0;
  const glint = current && beat.kind === "card" && L0.label && labW + 40 + GL <= COL.w;
  return (
    <AbsoluteFill>
      {L.label && <Kicker k={k} text={L.label} at={at} />}
      {glint && <Orn look={look} beat={beat} role="accent" w={GL} h={GL} at={at + U} x={RIGHT - GL} y={COL.top + (labelH() - GL) / 2} />}
      {hero && <Thing look={look} beat={beat} id={hero} size={heroS} at={enterAt + 2} slot={SLOT_MAIN} x={COL.x} y={headTop + blockH + HERO_GAP} />}
      {under && <Orn look={look} beat={beat} role="underline" w={underW} h={UNDER_H} at={land + STAG} x={(W - underW) / 2} y={headTop + L0.head.height + UNDER_GAP} />}
      <At x={L.headX} y={L.headTop} w={COL.w}>
        <Metal k={k} fit={L.head} align={L.align} at={at + STAG} />
      </At>
      <GlintsOn k={k} fit={L.head} x={L.headX} y={L.headTop} boxW={COL.w} align={L.align} land={land} dur={beat.dur} salt={beat.index} />
      {L.sub && (
        <At x={COL.x} y={L.subTop} w={COL.w}>
          <Lines k={k} fit={L.sub} align={L.align} at={at + STAG * 2 + n * STAG} />
        </At>
      )}
      {L.arrow && (
        <At x={COL.x} y={L.arrowTop} style={arriveCss(k.f, land + STAG, 0)}>
          <div style={{ transform: `translateX(${((1 - arriveP(k.f, land + STAG, U)) * -60).toFixed(1)}px)` }}>
            <Arrow k={k} size={ARROW} />
          </div>
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// ticker — the number big in metal, counting up to its value; a meter fills
// for a share; the headline (metal) and deck (copy) under it.
// ---------------------------------------------------------------------------
const Ticker: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  const sym = (num.prefix.match(/[$€£¥]\s*$/) ?? [""])[0].trim();
  const lead = num.prefix.replace(/[$€£¥]\s*$/, "").trim();
  const suffix = num.suffix.trim();
  const shape = numShape(num.number);
  const share = shape ? meterShare(shape.value, suffix) : 1;
  const kickH = labelRoom(c.kicker);
  const N = numberSet(k, sym, num.number, suffix, COL.w - 40, Math.round(250 * look.typeScale));
  const leadFit = lead ? fitOne(k, "copy", lead, COL.w, 46) : null;
  const leadH = leadFit ? Math.round(leadFit.size * 1.3) + 26 : 0;
  const meterH = share < 1 ? 30 + 48 : 0;
  const numBlock = leadH + N.height + meterH;
  const budget = COL.h - kickH - numBlock - 70;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(80 * look.typeScale), min: 40, maxLines: 2 }, Math.max(60, budget - (c.sub ? 90 : 0))) : null;
  const sub = c.sub ? fitBlock(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 3 }, Math.max(40, budget - (head ? head.height + 20 : 0))) : null;
  const textH = (head?.height ?? 0) + (sub ? sub.height + (head ? 20 : 0) : 0);
  const gap = textH ? 70 : 0;
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - numBlock - gap - textH) / 2);
  const numTop = top + leadH;
  const textTop = numTop + N.height + meterH + gap;
  const lock = tickerLock(at);
  return (
    <AbsoluteFill>
      <Kicker k={k} text={c.kicker} at={at} />
      {leadFit && (
        <At x={COL.x} y={numTop - leadH} w={COL.w} style={{ display: "flex", justifyContent: "center" }}>
          <div style={{ ...typeCss(leadFit.spec, leadFit.size), color: COPY, ...arriveCss(k.f, at + STAG, 24) }}>{leadFit.text}</div>
        </At>
      )}
      <At x={COL.x} y={numTop} w={COL.w} style={arriveCss(k.f, at + STAG, 40)}>
        {N.el(countText(k.f, at + STAG, num.number))}
      </At>
      <Glint k={k} x={W / 2 + N.width * 0.32} y={numTop + N.height * 0.22} at={lock} size={90} />
      {share < 1 && <Meter k={k} x={COL.x} y={numTop + N.height + 48} w={COL.w} share={share} at={at + STAG} dur={U * 3} />}
      {head && (
        <At x={COL.x} y={textTop} w={COL.w}>
          <Metal k={k} fit={head} at={at + U} />
        </At>
      )}
      {sub && (
        <At x={COL.x} y={textTop + (head ? head.height + 20 : 0)} w={COL.w}>
          <Lines k={k} fit={sub} at={at + U + STAG * 2} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// dial — a count in metal, each value replacing the last; a row of metal
// beads lights in the accent as each value lands (or a meter fills).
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
  const kickH = labelRoom(c.kicker);
  const N = numberSet(k, "", widest, suffix.trim(), COL.w - 40, Math.round(240 * look.typeScale));
  const Q = segmented ? Math.min(60, Math.floor((COL.w - (n - 1) * 18) / n)) : 0;
  const rowH = (segmented ? Q : 30) + 54;
  const budget = COL.h - kickH - N.height - rowH - 70;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(80 * look.typeScale), min: 40, maxLines: 3 }, Math.max(60, budget)) : null;
  const gap = head ? 70 : 0;
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - N.height - rowH - gap - (head?.height ?? 0)) / 2);
  const rowTop = top + N.height + 54;
  const headTop = rowTop + (segmented ? Q : 30) + gap;
  return (
    <AbsoluteFill>
      <Kicker k={k} text={c.kicker} at={at} />
      <At x={COL.x} y={top} w={COL.w} style={arriveCss(f, at + STAG, 40)}>
        {N.el(String(val))}
      </At>
      {segmented ? (
        Array.from({ length: n }, (_, j) => {
          const land = Math.ceil(t0 + j * stepLen);
          const x = W / 2 - (n * Q + (n - 1) * 18) / 2 + j * (Q + 18);
          const lit = f >= land;
          return (
            <At key={j} x={x} y={rowTop} w={Q} h={Q} style={{ ...(lit ? { borderRadius: "50%", background: `radial-gradient(circle at 34% 28%, ${shade(k.accent, 0.6)} 0%, ${k.accent} 45%, ${shade(k.accent, -0.45)} 100%)`, boxShadow: `0 0 18px ${k.accent}55` } : coinCss(look)), ...growCss(f, at + STAG * 2 + j, 0.6) }} />
          );
        })
      ) : (
        <Meter k={k} x={COL.x} y={rowTop} w={COL.w} share={1} at={t0} dur={t1 - t0} />
      )}
      {head && (
        <At x={COL.x} y={headTop} w={COL.w}>
          <Metal k={k} fit={head} at={at + U} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// versus — the two sides above and below a chrome rail that draws out from
// the centre, the VS on a metal coin on it; the second side arrives later.
// ---------------------------------------------------------------------------
const Versus: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const hasA = Boolean(c.left.label || c.left.body);
  const hasB = Boolean(c.right.label || c.right.body);
  const both = hasA && hasB;
  const bAt = both ? versusSecond(beat.dur, at) : at;
  const kickH = labelRoom(c.kicker);
  const top = COL.top + kickH;
  const bottom = COL.bottom;
  const mid = Math.round((top + bottom) / 2);
  const D = 140;
  const lab = labelH() + 24;
  const fitSide = (body: string, room: number) => (body ? fitBlock(k, "display", body, { maxW: COL.w, base: Math.round(90 * look.typeScale), min: 38, maxLines: 4 }, Math.max(60, room)) : null);
  const aBottom = both ? mid - D / 2 - 30 : bottom;
  const bTop = both ? mid + D / 2 + 30 : top;
  const fitA = hasA ? fitSide(c.left.body, aBottom - top - (c.left.label ? lab : 0)) : null;
  const fitB = hasB ? fitSide(c.right.body, bottom - bTop - (c.right.label ? lab : 0)) : null;
  const side = (sd: { label: string; body: string }, fit: Fitted | null, y0: number, y1: number, t0: number, alignEnd: boolean) => {
    const h = (sd.label ? lab : 0) + (fit?.height ?? 0);
    const y = alignEnd ? y1 - h : y0;
    return (
      <>
        {sd.label && <Kicker k={k} text={sd.label} at={t0} y={y} />}
        {fit && (
          <At x={COL.x} y={y + (sd.label ? lab : 0)} w={COL.w}>
            <Metal k={k} fit={fit} at={t0 + STAG} />
          </At>
        )}
      </>
    );
  };
  const railP = arriveP(k.f, at + STAG, U + 6);
  const vs = fitOne(k, "label", "VS", D * 0.6, 50);
  const vsAt = arrived(at + STAG) - 2;
  // V: each side's object in its half's free room — above the top side,
  // below the bottom one — both or neither, one size, one treatment.
  const sideIds = React.useContext(CurrentPlanContext) && both ? beat.objects.sides : null;
  const hA = (c.left.label ? lab : 0) + (fitA?.height ?? 0);
  const hB = (c.right.label ? lab : 0) + (fitB?.height ?? 0);
  const OBJ_GAP = 30;
  const vsS = sideIds ? Math.floor(Math.min(240, aBottom - hA - top - OBJ_GAP, bottom - bTop - hB - OBJ_GAP)) : 0;
  const vsObj = vsS >= 110 ? sideIds : null;
  const sideTreat = treatmentPick(saltFor(look, beat, slotItem(0)), art.treatments.length);
  return (
    <AbsoluteFill>
      <Kicker k={k} text={c.kicker} at={at} />
      {hasA && side(c.left, fitA, top, aBottom, at, both)}
      {hasB && side(c.right, fitB, bTop, bottom, bAt, false)}
      {vsObj && <Thing look={look} beat={beat} id={vsObj[0]} size={vsS} at={at + U} slot={slotItem(0)} variant={sideTreat} x={COL.x} y={aBottom - hA - OBJ_GAP - vsS} />}
      {vsObj && <Thing look={look} beat={beat} id={vsObj[1]} size={vsS} at={bAt + U} slot={slotItem(1)} variant={sideTreat} x={COL.x} y={bTop + hB + OBJ_GAP} />}
      {both && (
        <>
          <At x={0} y={mid - 9} w={W} h={18} style={{ background: `linear-gradient(180deg, ${look.metal.stops[0]} 0%, ${look.metal.stops[1]} 40%, ${look.metal.stops[2]} 55%, ${look.metal.stops[4]} 100%)`, boxShadow: "0 8px 20px rgba(0,0,0,0.5)", transform: `scaleX(${railP.toFixed(4)})`, visibility: k.f < at + STAG ? "hidden" : undefined }}>
            <BoxSweep k={k} land={arrived(at + STAG, U + 6)} />
          </At>
          <At x={W / 2 - D / 2} y={mid - D / 2} w={D} h={D} style={{ ...coinCss(look), display: "flex", alignItems: "center", justifyContent: "center", ...growCss(k.f, vsAt, 0.5) }}>
            <div style={{ ...typeCss(vs.spec, vs.size), color: INK }}>{vs.text}</div>
          </At>
        </>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// gates — a list: each row's ordinal on a metal coin (dark numeral), the item
// in metal beside it; the rows arrive one after another.
// ---------------------------------------------------------------------------
const Gates: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const items = c.items;
  const n = Math.max(1, items.length);
  const at = enterAt + 2;
  const { first, step } = gatesPace(beat.dur, at, n);
  const base = Math.round((n <= 1 ? 90 : n === 2 ? 78 : n === 3 ? 68 : n === 4 ? 58 : 50) * look.typeScale);
  const T = n <= 3 ? 100 : n === 4 ? 86 : 74;
  const textW = COL.w - T - 36;
  const kickH = labelRoom(c.kicker);
  const gapY = n <= 3 ? 46 : 30;
  const rowMax = Math.floor((COL.h - kickH - (n - 1) * gapY) / n);
  const fits = items.map((it) => fitBlock(k, "display", it, { maxW: textW, base, min: 30, maxLines: n <= 2 ? 4 : 2 }, Math.max(T, rowMax)));
  const rowsH = fits.map((ft) => Math.max(T, ft.height));
  const total = rowsH.reduce((a, b) => a + b, 0) + (n - 1) * gapY;
  let y = COL.top + kickH + Math.max(0, (COL.h - kickH - total) / 2);
  const spec = roleOf(k, "num");
  return (
    <AbsoluteFill>
      <Kicker k={k} text={c.kicker} at={at} />
      {items.map((_, j) => {
        const t0 = first + j * step;
        const ft = fits[j];
        const lineH = ft.size * ft.spec.lh;
        const top = y;
        y += rowsH[j] + gapY;
        const dTop = top + Math.max(0, (lineH - T) / 2);
        return (
          <React.Fragment key={j}>
            <At x={COL.x} y={dTop} w={T} h={T} style={{ ...coinCss(look), display: "flex", alignItems: "center", justifyContent: "center", ...growCss(k.f, t0, 0.6) }}>
              <div style={{ ...typeCss(spec, Math.round(T * 0.46)), lineHeight: `${T}px`, color: INK }}>{j + 1}</div>
            </At>
            <At x={COL.x + T + 36} y={top} w={textW}>
              <Metal k={k} fit={ft} at={t0 + STAG} sweep={j === n - 1} />
            </At>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// options — the question in metal, then identical rows: a plate with the
// letter, the option light on the studio. NEUTRAL BY CONTRACT: every option
// is drawn the same at every frame (one size, one colour, one arrival on a
// uniform stagger).
// ---------------------------------------------------------------------------
const Options: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const items = c.items;
  const n = Math.max(1, items.length);
  const at = enterAt + 2;
  const T = 76;
  const textW = COL.w - T - 32;
  const want = Math.round((n <= 2 ? 66 : n === 3 ? 60 : 54) * look.typeScale);
  const size = Math.min(...items.map((it) => fitRole(k, "display", it, { maxW: textW, base: want, min: 28, maxLines: 2 }).size), want);
  const fits = items.map((it) => fitRole(k, "display", it, { maxW: textW, base: size, min: size, maxLines: 2 }));
  const rowH = Math.max(T, ...fits.map((x) => Math.round(x.height)));
  const gapY = 32;
  const kickH = labelRoom(c.kicker);
  const rowsH = n * rowH + (n - 1) * gapY;
  const headMax = COL.h - kickH - rowsH - 90;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(88 * look.typeScale), min: 40, maxLines: 3 }, Math.max(60, headMax)) : null;
  const headH = head ? head.height + 80 : 0;
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - headH - rowsH) / 2);
  const rowsTop = top + headH;
  const first = at + U;
  const spec = roleOf(k, "label");
  return (
    <AbsoluteFill>
      <Kicker k={k} text={c.kicker} at={at} />
      {head && (
        <At x={COL.x} y={top} w={COL.w}>
          <Metal k={k} fit={head} at={at + STAG} />
        </At>
      )}
      {items.map((_, j) => {
        const y = rowsTop + j * (rowH + gapY);
        const t0 = first + j * STAG * 2;
        return (
          <React.Fragment key={j}>
            <At x={COL.x} y={y + (rowH - T) / 2} w={T} h={T} style={{ ...plateCss(look, 18), display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, 40), lineHeight: `${T}px`, letterSpacing: 0, ...growCss(k.f, t0, 0.7) }}>
              {LETTERS[j]}
            </At>
            <At x={COL.x + T + 32} y={y} w={textW} h={rowH} style={{ display: "flex", alignItems: "center" }}>
              <Lines k={k} fit={fits[j]} at={t0 + 2} />
            </At>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// bars — polished metal cylinders rising from a metal rail (the leader
// tinted in the accent); values over them, labels under; rows when labels
// are too long. A withheld leader's name arrives on a plate when revealed.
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
  const grow = clamp(Math.round(beat.dur * 0.3), U * 2, U * 4);
  const kickH = labelRoom(c.kicker);
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w, base: 42, min: 28, maxLines: 3 }) : null;
  const subH = sub ? sub.height + 60 : 0;
  const chartTop = COL.top + kickH;
  const chartH = COL.h - kickH - subH;
  const x0 = COL.x;
  const chartW = COL.w;
  const P = Math.floor(chartW / n);
  const labelsOf = (j: number) => [barLabelAt(beat, j, 0), j === beat.leader && beat.leaderLabel ? beat.leaderLabel : ""].filter(Boolean);
  const colLabel = Math.min(n <= 3 ? 40 : 34, ...data.flatMap((_, j) => labelsOf(j).map((s) => fitOne(k, "copy", s, P - 24, 40).size)));
  const columns = n <= 5 && colLabel >= 26;
  const valuePx = (s: number) => Math.max(...data.map((d) => textWidth(formatValue(d.value), spec.face.m, s, 0, true)));
  const valueOf = (v: number, g: number) => (g >= 1 ? formatValue(v) : formatLike(v * g, { decimals: decimalsOf(v), grouped: true }));
  const tint = (j: number) => (j === beat.leader ? k.accent : undefined);
  const labelEl = (j: number, one: { size: number; text: string; spec: ReturnType<typeof roleOf> }, t0: number) => {
    const named = j === beat.leader && reveal >= 0 && f >= reveal;
    if (named) return <Label k={k} text={one.text} at={reveal} maxW={chartW} size={Math.max(26, Math.round(one.size * 0.9))} role="copy" />;
    return <div style={{ ...typeCss(one.spec, one.size), color: COPY, ...arriveCss(f, t0, 16) }}>{one.text}</div>;
  };
  let chart: React.ReactNode;
  if (columns) {
    const valSize = Math.floor(Math.min(n <= 3 ? 50 : 42, ((P - 16) * 42) / Math.max(1, valuePx(42))));
    const cw = Math.min(140, Math.floor(P * 0.6));
    const labelH0 = Math.ceil(colLabel * 1.3) + 30;
    const valH = Math.ceil(valSize * 1.1) + 14;
    const Hmax = Math.max(120, chartH - labelH0 - valH - 10);
    const baseY = chartTop + valH + Hmax;
    chart = (
      <>
        {data.map((d, j) => {
          const t0 = first + j * STAG;
          const g = arriveP(f, t0, grow);
          const target = Math.max(30, Math.round((Math.abs(d.value) / max) * Hmax));
          const hNow = Math.round(target * g);
          const label = fitOne(k, "copy", barLabelAt(beat, j, f), P - 24, colLabel);
          const cx = x0 + j * P + P / 2;
          return (
            <React.Fragment key={j}>
              {hNow > 0 && (
                <At x={cx - cw / 2} y={baseY - hNow} w={cw} h={hNow} style={{ background: cylinder(look, 90, tint(j)), borderRadius: "10px 10px 0 0", boxShadow: "0 18px 40px rgba(0,0,0,0.45)" }}>
                  <BoxSweep k={k} land={t0 + grow} radius="10px 10px 0 0" second={1000} />
                </At>
              )}
              <At x={x0 + j * P} y={baseY - hNow - valH} w={P} h={valH} style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 10, boxSizing: "border-box", visibility: g > 0 ? "visible" : "hidden" }}>
                <div style={{ ...typeCss(spec, valSize), color: COPY }}>{valueOf(d.value, g)}</div>
              </At>
              <At x={x0 + j * P} y={baseY + 26} w={P} style={{ display: "flex", justifyContent: "center" }}>
                {labelEl(j, label, t0)}
              </At>
            </React.Fragment>
          );
        })}
        <At x={x0 - 20} y={baseY} w={chartW + 40} h={8} style={{ borderRadius: 4, background: `linear-gradient(180deg, ${look.metal.stops[0]}, ${look.metal.stops[2]})`, ...growCss(f, at + STAG, 0.9) }} />
      </>
    );
  } else {
    const m = n <= 2 ? { bh: 58, label: 46, val: 50, gap: 40 } : n === 3 ? { bh: 52, label: 42, val: 46, gap: 32 } : n === 4 ? { bh: 44, label: 38, val: 42, gap: 24 } : { bh: 36, label: 32, val: 36, gap: 16 };
    const valW = valuePx(m.val) + 30;
    const reach = chartW - valW;
    const rowH = m.label * 1.3 + 12 + m.bh;
    const total = n * rowH + (n - 1) * m.gap;
    let y = chartTop + Math.max(0, (chartH - total) / 2);
    chart = (
      <>
        {data.map((d, j) => {
          const t0 = first + j * STAG;
          const g = arriveP(f, t0, grow);
          const target = Math.max(Math.round(m.bh * 1.6), Math.round((Math.abs(d.value) / max) * reach));
          const len = Math.round(Math.min(reach, target * g));
          const label = fitOne(k, "copy", barLabelAt(beat, j, f), chartW - 20, m.label);
          const top = y;
          y += rowH + m.gap;
          const barTop = top + m.label * 1.3 + 12;
          return (
            <React.Fragment key={j}>
              <At x={x0} y={top}>
                {labelEl(j, label, t0)}
              </At>
              {len > 0 && (
                <At x={x0} y={barTop} w={len} h={m.bh} style={{ background: cylinder(look, 180, tint(j)), borderRadius: `0 ${m.bh / 2}px ${m.bh / 2}px 0`, boxShadow: "0 14px 30px rgba(0,0,0,0.45)" }}>
                  <BoxSweep k={k} land={t0 + grow} second={1000} />
                </At>
              )}
              <At x={x0 + len + 18} y={barTop + m.bh / 2 - m.val * 0.55} style={{ ...typeCss(spec, m.val), color: COPY, visibility: g > 0 ? "visible" : "hidden" }}>
                {valueOf(d.value, g)}
              </At>
            </React.Fragment>
          );
        })}
      </>
    );
  }
  return (
    <AbsoluteFill>
      <Kicker k={k} text={c.kicker} at={at} />
      {chart}
      {sub && (
        <At x={COL.x} y={COL.bottom - sub.height} w={COL.w}>
          <Lines k={k} fit={sub} at={at + U * 2} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// icon — a big metal coin holding a stock shape redrawn into the subject's
// icon in dark ink (a risk gets an accent rim); the headline under it.
// ---------------------------------------------------------------------------
const SHAPES = ["bolt", "node", "globe"];

const Icon: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const D = 380;
  const ICON = Math.round(D * 0.46);
  const pool = SHAPES.filter((d) => d !== beat.icon);
  const from = pool[Math.floor(hash(look.kindSalt + 3, beat.index) * pool.length) % pool.length];
  const kickH = labelRoom(c.kicker);
  const budget = COL.h - kickH - D - 70;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(88 * look.typeScale), min: 40, maxLines: 3 }, Math.max(60, budget - (c.sub ? 110 : 0))) : null;
  const sub = c.sub ? fitBlock(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 3 }, Math.max(40, budget - (head ? head.height + 20 : 0))) : null;
  const textH = (head?.height ?? 0) + (sub ? sub.height + (head ? 20 : 0) : 0);
  const gap = textH ? 70 : 0;
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - D - gap - textH) / 2);
  const cx = W / 2;
  const cy = top + D / 2;
  const textTop = top + D + gap;
  const land = arrived(at);
  const coin: React.CSSProperties = coinCss(look);
  if (beat.risk) coin.boxShadow = `inset 0 0 0 6px ${look.metal.stops[3]}, inset 0 -10px 18px rgba(0,0,0,0.25), 0 0 0 10px ${k.accent}, 0 24px 50px rgba(0,0,0,0.5)`;
  // I: the library object in the coin's place.
  const main = React.useContext(CurrentPlanContext) ? beat.objects.main : null;
  return (
    <AbsoluteFill>
      <Kicker k={k} text={c.kicker} at={at} />
      {main ? (
        <Thing look={look} beat={beat} id={main} size={D} at={at} slot={SLOT_MAIN} x={cx - D / 2} y={cy - D / 2} />
      ) : (
        <>
          <At x={cx - D / 2} y={cy - D / 2} w={D} h={D} style={{ ...coin, ...growCss(k.f, at, 0.7, U + 4) }}>
            <BoxSweep k={k} land={land} radius="50%" />
            <div style={{ position: "absolute", left: (D - ICON) / 2, top: (D - ICON) / 2 }}>
              <IconMorph from={from} to={beat.icon} color={INK} strokeWidth={2.8} start={land + 2} dur={U * 2} size={ICON} />
            </div>
          </At>
          <Glint k={k} x={cx - D * 0.28} y={cy - D * 0.3} at={land + U * 2 + 4} size={80} />
        </>
      )}
      {head && (
        <At x={COL.x} y={textTop} w={COL.w}>
          <Metal k={k} fit={head} at={at + U} />
        </At>
      )}
      {sub && (
        <At x={COL.x} y={textTop + (head ? head.height + 20 : 0)} w={COL.w}>
          <Lines k={k} fit={sub} at={at + U + STAG * 2} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the sourced sentence light on the studio beside a metal rail,
// a metal quote mark over it (never a balloon: nobody is shown saying it);
// the source on a plate under it.
// ---------------------------------------------------------------------------
const Excerpt: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const kickH = labelRoom(c.kicker);
  const viaH = c.via ? labelH() + 34 : 0;
  const Qs = 120;
  const inset = 44;
  const textW = COL.w - inset;
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: textW, base: 36, min: 26, maxLines: 3 }) : null;
  const headMax = COL.h - kickH - viaH - Qs - 30 - (sub ? sub.height + 26 : 0) - 30;
  const head = fitBlock(k, "copy", c.head, { maxW: textW, base: Math.round(66 * look.typeScale), min: 32, maxLines: 7 }, headMax);
  const textH = head.height + (sub ? sub.height + 26 : 0);
  const blockH = Qs + 30 + textH;
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - viaH - blockH) / 2);
  const textTop = top + Qs + 30;
  const railP = arriveP(k.f, at + STAG, U + 6);
  return (
    <AbsoluteFill>
      <Kicker k={k} text={c.kicker} at={at} />
      <At x={COL.x} y={top} style={arriveCss(k.f, at, 30)}>
        <Quote k={k} size={Qs} />
      </At>
      <At x={COL.x} y={textTop} w={8} h={textH} style={{ borderRadius: 4, background: `linear-gradient(90deg, ${look.metal.stops[2]}, ${look.metal.stops[0]}, ${look.metal.stops[4]})`, transformOrigin: "50% 0%", transform: `scaleY(${railP.toFixed(4)})`, visibility: k.f < at + STAG ? "hidden" : undefined }} />
      <At x={COL.x + inset} y={textTop} w={textW}>
        <Lines k={k} fit={head} at={at + STAG * 2} />
        {sub && <Lines k={k} fit={sub} at={at + STAG * 4} style={{ marginTop: 26 }} />}
      </At>
      {c.via && <Kicker k={k} text={`VIA ${c.via}`} at={arrived(at + STAG * 2) + STAG} y={textTop + textH + 34} right />}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action on a polished button (dark type, a dark arrow);
// a light sweep crosses it as it lands and it pulses twice.
// ---------------------------------------------------------------------------
const Stamp: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const hasCard = Boolean(c.head || c.sub);
  const land = stampLand(at, hasCard);
  const boxAt = hasCard ? at + U : at;
  const A0 = 96;
  const padX = 56;
  const badge = c.badge ? fitRole(k, "display", c.badge, { maxW: COL.w - padX * 2 - A0 - 34, base: hasCard ? 72 : 88, min: 34, maxLines: 3 }) : null;
  const pillH = badge ? Math.max(A0, badge.height) + 84 : 0;
  const pillW = badge ? Math.min(COL.w + 60, badge.width + A0 + 34 + padX * 2) : 0;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(88 * look.typeScale), min: 36, maxLines: 4 }, COL.h * 0.38) : null;
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w, base: 42, min: 28, maxLines: 3 }) : null;
  const cardH = (head?.height ?? 0) + (sub ? sub.height + (head ? 20 : 0) : 0);
  const gap = cardH && badge ? 90 : 0;
  const top = COL.top + Math.max(0, (COL.h - cardH - gap - pillH) / 2);
  const pillTop = top + cardH + gap;
  const pulse = (t: number) => (k.f >= t ? 1 + 0.05 * Math.sin(Math.min(1, (k.f - t) / 10) * Math.PI) : 1);
  const s = Math.max(pulse(land + U), pulse(land + U * 3));
  const px = W / 2 - pillW / 2;
  return (
    <AbsoluteFill>
      {head && (
        <At x={COL.x} y={top} w={COL.w}>
          <Metal k={k} fit={head} at={at} />
        </At>
      )}
      {sub && (
        <At x={COL.x} y={top + (head ? head.height + 20 : 0)} w={COL.w}>
          <Lines k={k} fit={sub} at={at + STAG * 2} />
        </At>
      )}
      {badge && (
        <At x={px} y={pillTop} w={pillW} h={pillH} style={{ transform: `scale(${s.toFixed(4)})` }}>
          <div style={{ position: "absolute", inset: 0, ...plateCss(look, pillH / 2), display: "flex", alignItems: "center", paddingLeft: padX, gap: 34, ...growCss(k.f, boxAt, 0.8) }}>
            <Arrow k={k} size={A0} color={INK} />
            <div style={{ display: "flex", flexDirection: "column" }}>
              {badge.lines.map((ln, i) => (
                <div key={i} style={{ ...typeCss(badge.spec, badge.size), color: INK }}>
                  {ln}
                </div>
              ))}
            </div>
            <BoxSweep k={k} land={land} radius={pillH / 2} second={U * 4} />
          </div>
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// reveal — the answer letter on a metal coin: the withheld mark sits there
// until it bursts into dots that settle as the letter (engine/fx
// ParticleMorph); a light sweep and a glint as it lands.
// ---------------------------------------------------------------------------
const Reveal: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const letter = beat.answerLetter;
  const land = revealLand(at, Boolean(letter));
  const D = 360;
  const spec = roleOf(k, "num");
  const L = Math.round(200 * Math.min(1, (D * 0.5) / Math.max(1, textWidth("W", spec.face.m, 200, 0, true))));
  const wSize = Math.floor(Math.min(100, (D * 0.5 * 100) / Math.max(1, textWidth(WITHHELD, spec.face.m, 100, 0, true))));
  const kickH = labelRoom(c.kicker);
  const discH = letter ? D + 70 : 0;
  const budget = COL.h - kickH - discH;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(100 * look.typeScale), min: 44, maxLines: 4 }, Math.max(60, budget - (c.sub ? 110 : 0))) : null;
  const sub = c.sub ? fitBlock(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 3 }, Math.max(40, budget - (head ? head.height + 20 : 0))) : null;
  const textH = (head?.height ?? 0) + (sub ? sub.height + (head ? 20 : 0) : 0);
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - discH - textH) / 2);
  const cx = W / 2;
  const cy = top + D / 2;
  const textTop = top + discH;
  const textAt = letter ? land : at + STAG;
  const center: React.CSSProperties = { position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", lineHeight: `${D}px` };
  return (
    <AbsoluteFill>
      <Kicker k={k} text={c.kicker} at={at} />
      {letter && (
        <At x={cx - D / 2} y={cy - D / 2} w={D} h={D} style={{ ...coinCss(look), ...growCss(f, at, 0.7) }}>
          {f < at + 6 && <div style={{ ...center, ...typeCss(spec, wSize), lineHeight: `${D}px`, color: INK }}>{WITHHELD}</div>}
          {f >= at + 6 && f < land && (
            <div style={{ position: "absolute", left: D * 0.15, top: D * 0.15 }}>
              <ParticleMorph from={WITHHELD} to={letter} face={spec.face.key} size={L} colors={[INK, INK]} start={at + 6} dur={land - at - 6} seed={beat.index * 101 + 7} width={D * 0.7} height={D * 0.7} />
            </div>
          )}
          {f >= land && <div style={{ ...center, ...typeCss(spec, L), lineHeight: `${D}px`, color: INK }}>{letter}</div>}
          <BoxSweep k={k} land={land} radius="50%" />
        </At>
      )}
      {letter && <Glint k={k} x={cx + D * 0.3} y={cy - D * 0.32} at={land + 2} size={90} />}
      {head && (
        <At x={COL.x} y={textTop} w={COL.w}>
          <Metal k={k} fit={head} at={textAt} />
        </At>
      )}
      {sub && (
        <At x={COL.x} y={textTop + (head ? head.height + 20 : 0)} w={COL.w}>
          <Lines k={k} fit={sub} at={textAt + STAG * 2} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// logo — the channel's name big in metal, standing on a polished floor (its
// reflection fading below it); the handle on a plate under that.
// ---------------------------------------------------------------------------
const Logo: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const at = enterAt + 2;
  const nameAt = at + STAG;
  const fit = fitBlock(k, "display", CHANNEL_NAME, { maxW: COL.w, base: Math.round(140 * look.typeScale), min: 60, maxLines: 2 });
  const handle = beat.content.handle;
  // The floor reflects the last line only, squashed and fading.
  const lastLh = fit.size * fit.spec.lh;
  const lastFit: Fitted = { ...fit, lines: [fit.lines[fit.lines.length - 1]], widths: [fit.widths[fit.widths.length - 1]], height: lastLh };
  const refl = Math.round(lastLh * 0.6);
  const hH = handle ? labelH(40) + 50 : 0;
  const top = COL.top + (COL.h - fit.height - refl - hH) / 2;
  const land = logoName(at) + (fit.lines.length - 1) * STAG;
  return (
    <AbsoluteFill>
      <At x={COL.x} y={top} w={COL.w}>
        <Metal k={k} fit={fit} align="center" at={nameAt} />
      </At>
      <At x={COL.x} y={top + fit.height + 6} w={COL.w} h={refl} style={{ overflow: "hidden", opacity: 0.16, WebkitMaskImage: "linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 100%)", maskImage: "linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 100%)" }}>
        <div aria-hidden style={{ transform: "scaleY(-0.6)", transformOrigin: "50% 0px", position: "relative", top: refl }}>
          <Metal k={k} fit={lastFit} align="center" at={nameAt + (fit.lines.length - 1) * STAG} sweep={false} />
        </div>
      </At>
      <GlintsOn k={k} fit={fit} x={COL.x} y={top} boxW={COL.w} align="center" land={land} dur={beat.dur} salt={beat.index} />
      {handle && (
        <At x={COL.x} y={top + fit.height + refl + 50} w={COL.w} style={{ display: "flex", justifyContent: "center" }}>
          <Label k={k} text={handle} at={land + STAG} maxW={COL.w} size={40} role="copy" />
        </At>
      )}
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

export type { Beat };
