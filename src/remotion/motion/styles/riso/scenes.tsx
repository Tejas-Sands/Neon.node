// styles/riso/scenes.tsx — one renderer per beat kind for Riso.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, the answer letter (the engine's WITHHELD mark until the
// reveal), list ordinals, option letters, the channel name, the engine's
// alert label and this style's two chrome words (VIA, VS). It chooses only
// HOW to show them — never copy, numbers or verdicts. Bands, discs, arrows
// and quote marks are shapes, never words.
//
// INK ORDER on every sheet: ink A (the big shapes) prints first, then the
// key ink (the type), then ink B (ghosts and accents). Type is always the
// key ink; copy and labels sit on the paper or a light screen, display type
// and numbers may sit on one bright ink, and nothing sits where the two
// bright inks overprint (ink B shapes are placed clear of every type box).
//
// OBJECTS (art.tsx): the hook's hero under its words (layout.ts reserves it
// from the room the words leave); the icon's object in place of its disc;
// one object per list row and per versus side, at the right end, left of
// the rail, only when the words keep their size. Under the current planner
// the scene's one library ornament replaces an old mark in its box (the
// payoff and stamp arrows); new marks only with room: a scribbled underline
// under a card's headline and a star at the edge of the ticker's disc.
// Legacy renders keep every old mark.
import React from "react";
import { AbsoluteFill } from "remotion";
import { IconMorph, Odometer, ParticleMorph } from "../../engine/fx";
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
  COL,
  Lines,
  Quote,
  STAG,
  STRIP,
  Shape,
  Strip,
  U,
  W,
  clamp,
  decimalsOf,
  disc,
  fitBlock,
  fitOne,
  fitRole,
  formatLike,
  formatValue,
  freeDisc,
  hash,
  keyWordIndex,
  numShape,
  printDone,
  printP,
  regOf,
  roleOf,
  roomAround,
  stripH,
  twos,
  typeCss,
  useKit,
  wipeCss,
  type Fitted,
  type Kit,
  type Rect,
} from "./kit";
import { art } from "./art";
import { ARROW, labelRoom, signLayout } from "./layout";
import type { RisoLook } from "./look";

type Ctx = EngineCtx<RisoLook>;

// ---------------------------------------------------------------------------
// The object library
// ---------------------------------------------------------------------------
const Obj = art.Object;
const OrnArt = art.Ornament;
const N_TREAT = art.treatments.length;
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
const saltFor = (look: RisoLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);
/** Gap between an object and the words beside it, px. */
const OBJ_GAP = 24;

/** A library object in a size x size box at stage (x, y). `salt` overrides
 * the slot's (a list draws every row alike). */
const Thing: React.FC<{ look: RisoLook; beat: Beat; id: string; size: number; at: number; slot: number; x: number; y: number; variant?: number; salt?: number }> = ({ look, beat, id, size, at, slot, x, y, variant, salt }) => {
  const s = salt ?? saltFor(look, beat, slot);
  return (
    <div style={{ position: "absolute", left: x, top: y, width: size, height: size, pointerEvents: "none" }}>
      <Obj look={look} id={id} size={size} variant={variant ?? treatmentPick(s, N_TREAT)} at={at} salt={s} risk={beat.risk} />
    </div>
  );
};

/** The scene's one library ornament in a w x h box at stage (x, y). */
const Orn: React.FC<{ look: RisoLook; beat: Beat; role: OrnamentRole; x: number; y: number; w: number; h: number; at: number }> = ({ look, beat, role, x, y, w, h, at }) => {
  const s = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, pointerEvents: "none" }}>
      <OrnArt look={look} role={role} w={w} h={h} variant={variantPick(s, art.ornaments[role])} at={at} salt={s} />
    </div>
  );
};

/** The box a Label strip takes at (COL.x, y), stage px. */
const labelRect = (k: Kit, text: string, y: number): Rect => box(COL.x, y, fitOne(k, "strong", text, COL.w - 30, STRIP).width + 30, stripH(STRIP));

/** Whether two rects come within `m` px of each other. */
const near = (a: Rect, b: Rect, m: number) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;

const LETTERS = "ABCD";
const box = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

// Landing times, scene-local, shared with the sound cues (index.ts). `at` is
// the scene's first frame of entrance (enterAt + 2).
/** ticker: the frame the last wheel locks. */
export const tickerLock = (at: number) => at + STAG + U * 3;
/** versus: the frame the second ink's side prints. */
export const versusSecond = (dur: number, at: number) => at + clamp(Math.round(dur * 0.2), U * 2, U * 4);
/** gates: the first row and the gap between rows (the last prints by ~40%). */
export const gatesPace = (dur: number, at: number, n: number) => {
  const first = at;
  const step = n > 1 ? clamp(Math.floor((dur * 0.42 - U - first) / (n - 1)), STAG * 2, U * 2) : 0;
  return { first, step };
};
/** dial: when the count starts and ends, and the frame of the last value. */
export const dialPace = (dur: number, at: number, n: number) => {
  const t0 = printDone(at + STAG);
  const t1 = Math.max(t0 + n * 4, dur - 14);
  const stepLen = (t1 - t0) / n;
  const segmented = n >= 2 && n <= 13;
  return { t0, t1, stepLen, segmented, lastAt: segmented ? t0 + (n - 1) * stepLen : t1 };
};
/** stamp: the frame the button's ink has printed. */
export const stampLand = (at: number, hasCard: boolean) => printDone(hasCard ? at + U : at);
/** reveal: the frame the answer letter prints. */
export const revealLand = (at: number, letter: boolean) => (letter ? at + U * 4 : at + STAG);
/** logo: the frame the channel's name has printed. */
export const logoName = (at: number) => printDone(at + STAG);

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
/** The scene's label strip at the top-left of the content area. */
const Label: React.FC<{ k: Kit; text: string; at: number; salt: number; y?: number; right?: boolean }> = ({ k, text, at, salt, y = COL.top, right }) =>
  text ? (
    <At x={right ? undefined : COL.x} y={y} style={right ? { right: W - COL.x - COL.w } : undefined}>
      <Strip k={k} text={text} at={at} maxW={COL.w} salt={salt} />
    </At>
  ) : null;

/** A meter: a light screen track, filled in ink B on twos. */
const Meter: React.FC<{ k: Kit; x: number; y: number; w: number; share: number; at: number; dur: number; salt: number }> = ({ k, x, y, w, share, at, dur, salt }) => {
  const H = 40;
  const g = printP(k.f, at, Math.max(2, dur));
  const fill = Math.round(w * share * g);
  return (
    <>
      <Shape k={k} ink="screen" r={box(x, y, w, H)} at={at - U} />
      {fill > 0 && <Shape k={k} ink="b" r={box(x, y, fill, H)} at={at} dur={2} salt={salt} />}
    </>
  );
};

/** A number set big in the key ink: the currency sign, rolling wheels
 * (engine/fx Odometer) and the suffix (smaller unless it is %, x or ×), with
 * a ghost of the whole in ink B. */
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
  const drop = ((m.asc - m.desc) * (size - s2)) / 2;
  const el = (color: string, at: number, settle: number, rolling: boolean, shown: string) => (
    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "center", color }}>
      {sym && <div style={{ ...typeCss(spec, size), lineHeight: `${H}px`, height: H }}>{sym}</div>}
      {rolling ? (
        <Odometer text={shown} face={spec.face.key} size={size} color={color} at={at} settle={settle} lh={spec.lh} stag={STAG} unit={U} step={2} />
      ) : (
        <div style={{ ...typeCss(spec, size), lineHeight: `${H}px`, height: H }}>{shown}</div>
      )}
      {suffix && <div style={{ ...typeCss(spec, s2), lineHeight: `${H}px`, height: H, marginLeft: gap, transform: `translateY(${drop.toFixed(1)}px)` }}>{suffix.toUpperCase()}</div>}
    </div>
  );
  return { size, height: H, width: (emTotal * size) / 100 + gap, el };
}

/** The number block with its ghost: the key prints from `at`, the ghost one
 * stagger later and off register. */
const NumberInk: React.FC<{ k: Kit; N: ReturnType<typeof numberSet>; text: string; at: number; settle: number; rolling: boolean; salt: number; wipeAt?: number }> = ({ k, N, text, at, settle, rolling, salt, wipeAt }) => {
  const off = regOf(k, "b", salt, at + STAG);
  const w0 = wipeAt === undefined ? wipeCss(k.f, at, 2) : wipeCss(k.f, wipeAt, 6);
  const w1 = wipeAt === undefined ? wipeCss(k.f, at + STAG, 2) : wipeCss(k.f, wipeAt + 2, 6);
  return (
    <div style={{ position: "relative" }}>
      <div aria-hidden style={{ position: "absolute", inset: 0, mixBlendMode: "multiply", transform: `translate(${off.x}px, ${off.y}px)`, ...w1 }}>
        {N.el(k.b, at + STAG, settle + STAG, rolling, text)}
      </div>
      <div style={{ position: "relative", mixBlendMode: "multiply", ...w0 }}>{N.el(k.key, at, settle, rolling, text)}</div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// hook / slam / card / payoff
// ---------------------------------------------------------------------------
const SignScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const at = enterAt + 2;
  const L = signLayout(k, beat);
  const key = L.keyWord ? keyWordIndex(beat.content.head) : -1;
  // A card with no deck: a scribbled underline under its headline, clear of
  // ink A's band and of the ink B disc, inside the content area.
  const ulH = 44;
  const ulW = Math.round(Math.min(L.head.width, 560));
  const ulBox = box(L.headX, Math.round(L.headTop + L.head.height + Math.max(28, L.head.size * 0.26) + 14), ulW, ulH);
  const underline =
    current && beat.kind === "card" && !L.sub && !L.arrow && ulW >= 200 && ulBox.y + ulH <= COL.bottom && (!L.aRect || L.shape !== "disc" || !near(ulBox, L.aRect, 0)) && (!L.bRect || !near(ulBox, L.bRect, 16));
  return (
    <AbsoluteFill>
      {L.aRect && <Shape k={k} ink="a" r={L.aRect} round={L.aRound} at={at} salt={beat.index} />}
      {L.bRect && <Shape k={k} ink="b" r={L.bRect} round="50%" at={at + STAG * 2} salt={beat.index + 1} />}
      <Label k={k} text={L.label} at={at} salt={beat.index} />
      <At x={L.headX} y={L.headTop} w={COL.w}>
        <Lines k={k} fit={L.head} at={at + STAG} ghost salt={beat.index} keyWord={key} keyAt={printDone(at + STAG)} />
      </At>
      {L.sub && (
        <At x={COL.x} y={L.subTop} w={COL.w}>
          <Lines k={k} fit={L.sub} at={at + STAG * 2} />
        </At>
      )}
      {L.arrow &&
        (current ? (
          <Orn look={look} beat={beat} role="pointer" x={COL.x} y={L.arrowTop} w={ARROW} h={Math.round(ARROW * 0.72)} at={at + STAG * 3} />
        ) : (
          <At x={COL.x} y={L.arrowTop} style={wipeCss(k.f, at + STAG * 3)}>
            <Arrow size={ARROW} color={k.b} />
          </At>
        ))}
      {underline && <Orn look={look} beat={beat} role="underline" x={ulBox.x} y={ulBox.y} w={ulBox.w} h={ulBox.h} at={printDone(at + STAG)} />}
      {L.hero && beat.objects.main && <Thing look={look} beat={beat} id={beat.objects.main} size={L.hero.s} at={at} slot={SLOT_MAIN} x={L.hero.x} y={L.hero.y} />}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// ticker — the number big in the key ink, its wheels rolling and locking
// left first, over a disc of ink A; a meter fills in ink B for a share; the
// headline and deck under it on the paper.
// ---------------------------------------------------------------------------
const Ticker: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const at = enterAt + 2;
  const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  const sym = (num.prefix.match(/[$€£¥]\s*$/) ?? [""])[0].trim();
  const lead = num.prefix.replace(/[$€£¥]\s*$/, "").trim();
  const suffix = num.suffix.trim();
  const shape = numShape(num.number);
  const share = shape ? meterShare(shape.value, suffix) : 1;
  const labelH = labelRoom(c.kicker);
  const N = numberSet(k, sym, num.number, suffix, COL.w - 60, Math.round(260 * look.typeScale));
  const leadFit = lead ? fitOne(k, "copy", lead, COL.w, 46) : null;
  const leadH = leadFit ? Math.round(leadFit.size * 1.3) + 30 : 0;
  const meterH = share < 1 ? 40 + 44 : 0;
  const numBlock = leadH + N.height + meterH;
  const budget = COL.h - labelH - numBlock - 70;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(80 * look.typeScale), min: 40, maxLines: 2 }, Math.max(60, budget - (c.sub ? 90 : 0))) : null;
  const sub = c.sub ? fitBlock(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 3 }, Math.max(40, budget - (head ? head.height + 18 : 0))) : null;
  const textH = (head?.height ?? 0) + (sub ? sub.height + (head ? 18 : 0) : 0);
  const gap = textH ? 70 : 0;
  const top = COL.top + labelH + Math.max(0, (COL.h - labelH - numBlock - gap - textH) / 2);
  const numTop = top + leadH;
  const textTop = numTop + N.height + meterH + gap;
  const cx = W / 2;
  const cy = numTop + N.height / 2;
  const avoid: Rect[] = [];
  if (leadFit) avoid.push(box(cx - leadFit.width / 2, numTop - leadH, leadFit.width, leadH - 30));
  // Display type may sit on ink A; copy may not.
  if (sub) avoid.push(box(COL.x, textTop + (head ? head.height + 18 : 0), sub.width, sub.height));
  const want = Math.max(N.width * 0.4, N.height * 0.82);
  const r = Math.min(want, 340, roomAround(cx, cy, avoid, 24), cy - (COL.top - 20));
  const aRect = r >= 120 ? disc(cx, cy, r) : box(0, numTop - 14, W, N.height + 28);
  // A star on the disc's upper right edge, clear of every type box, inside
  // the content area and left of the rail.
  // Tried at a few angles round the edge (upper right first).
  const STAR = 110;
  const types: Rect[] = [...avoid];
  if (head) types.push(box(COL.x, textTop, head.width, head.height));
  if (c.kicker) types.push(labelRect(k, c.kicker, COL.top));
  const numBox = box(cx - N.width / 2, numTop, N.width, N.height);
  // Its centre a quarter of its size outside the disc: it overprints the edge.
  const starAt = current && r >= 120
    ? [-55, -35, -125, -145, 35, 145]
        .map((deg) => box(Math.round(cx + (r + STAR / 4) * Math.cos((deg * Math.PI) / 180) - STAR / 2), Math.round(cy + (r + STAR / 4) * Math.sin((deg * Math.PI) / 180) - STAR / 2), STAR, STAR))
        .find((b) => b.x >= COL.x && b.x + STAR <= RIGHT && b.y >= COL.top && b.y + STAR <= COL.bottom && !near(b, numBox, 0) && !types.some((t) => near(b, t, 16)))
    : undefined;
  const star = Boolean(starAt);
  const sx = starAt?.x ?? 0;
  const sy = starAt?.y ?? 0;
  return (
    <AbsoluteFill>
      <Shape k={k} ink="a" r={aRect} round={r >= 120 ? "50%" : undefined} at={at} salt={beat.index} />
      <Label k={k} text={c.kicker} at={at} salt={beat.index} />
      {leadFit && (
        <At x={COL.x} y={numTop - leadH} w={COL.w} style={{ display: "flex", justifyContent: "center" }}>
          <div style={{ ...typeCss(leadFit.spec, leadFit.size), color: k.key, mixBlendMode: "multiply", ...wipeCss(k.f, at + STAG) }}>{leadFit.text}</div>
        </At>
      )}
      <At x={COL.x} y={numTop} w={COL.w}>
        <NumberInk k={k} N={N} text={num.number} at={at + STAG} settle={tickerLock(at)} rolling={Boolean(shape)} salt={beat.index} />
      </At>
      {share < 1 && <Meter k={k} x={COL.x} y={numTop + N.height + 44} w={COL.w} share={share} at={tickerLock(at) + 2} dur={U * 2} salt={beat.index + 3} />}
      {star && <Orn look={look} beat={beat} role="accent" x={sx} y={sy} w={STAR} h={STAR} at={tickerLock(at)} />}
      {head && (
        <At x={COL.x} y={textTop} w={COL.w}>
          <Lines k={k} fit={head} at={at + U} />
        </At>
      )}
      {sub && (
        <At x={COL.x} y={textTop + (head ? head.height + 18 : 0)} w={COL.w}>
          <Lines k={k} fit={sub} at={at + U + STAG} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// dial — a count: each value prints over the last (a quick wipe); a row of
// discs fills in ink A as each value lands (or a meter fills).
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
  const labelH = labelRoom(c.kicker);
  const N = numberSet(k, "", widest, suffix.trim(), COL.w - 60, Math.round(250 * look.typeScale));
  const Q = segmented ? Math.min(64, Math.floor((COL.w - (n - 1) * 16) / n)) : 0;
  const rowH = (segmented ? Q : 40) + 50;
  const budget = COL.h - labelH - N.height - rowH - 70;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(80 * look.typeScale), min: 40, maxLines: 3 }, Math.max(60, budget)) : null;
  const gap = head ? 70 : 0;
  const top = COL.top + labelH + Math.max(0, (COL.h - labelH - N.height - rowH - gap - (head?.height ?? 0)) / 2);
  const rowTop = top + N.height + 50;
  const headTop = rowTop + (segmented ? Q : 40) + gap;
  // A band of ink A behind the count (bleeding off both edges).
  const band = box(0, top - 22, W, N.height + 44);
  return (
    <AbsoluteFill>
      <Shape k={k} ink="a" r={band} at={at} salt={beat.index} />
      <Label k={k} text={c.kicker} at={at} salt={beat.index} />
      <At x={COL.x} y={top} w={COL.w}>
        <NumberInk k={k} N={N} text={String(val)} at={at + STAG} settle={at + STAG} rolling={false} salt={beat.index} />
      </At>
      {segmented ? (
        Array.from({ length: n }, (_, j) => {
          const land = Math.ceil(t0 + j * stepLen);
          const x = W / 2 - (n * Q + (n - 1) * 16) / 2 + j * (Q + 16);
          return (
            <React.Fragment key={j}>
              <Shape k={k} ink="screen" r={box(x, rowTop, Q, Q)} round="50%" at={at + STAG * 2} />
              {f >= land && <Shape k={k} ink="a" r={box(x, rowTop, Q, Q)} round="50%" at={land} dur={6} salt={beat.index * 31 + j} />}
            </React.Fragment>
          );
        })
      ) : (
        <Meter k={k} x={COL.x} y={rowTop} w={COL.w} share={1} at={t0} dur={t1 - t0} salt={beat.index + 3} />
      )}
      {head && (
        <At x={COL.x} y={headTop} w={COL.w}>
          <Lines k={k} fit={head} at={at + U} />
        </At>
      )}
    </AbsoluteFill>
  );
};

/** Versus objects: largest and smallest side, px. */
const VS_OBJ = 190;
const VS_OBJ_MIN = 110;

// ---------------------------------------------------------------------------
// versus — the sheet split in two inks: ink A's side on top, ink B's below,
// printed one after the other; where they overlap (a slanted seam band) they
// overprint, and the VS sits there in a key disc.
// ---------------------------------------------------------------------------
const Versus: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const at = enterAt + 2;
  const hasA = Boolean(c.left.label || c.left.body);
  const hasB = Boolean(c.right.label || c.right.body);
  const both = hasA && hasB;
  const bAt = both ? versusSecond(beat.dur, at) : at;
  const top = COL.top;
  const bottom = COL.bottom;
  const mid = (top + bottom) / 2;
  const s = both ? Math.round((40 + hash(look.kindSalt + 19, beat.index) * 50) * (hash(look.kindSalt + 23, beat.index) < 0.5 ? 1 : -1)) : 0;
  const ov = 64;
  // Seam centre line: from (0, mid + s/2) to (W, mid - s/2).
  const yL = mid + s / 2;
  const yR = mid - s / 2;
  const aBottom = Math.min(yL, yR) - ov / 2 - 26;
  const bTop = Math.max(yL, yR) + ov / 2 + 26;
  const kickH = c.kicker ? labelRoom(c.kicker) : 0;
  const lab = stripH(STRIP) + 22;
  const fitSide = (body: string, room: number) => (body ? fitBlock(k, "display", body, { maxW: COL.w, base: Math.round(92 * look.typeScale), min: 38, maxLines: 4 }, Math.max(60, room)) : null);
  const aTop = top + 30 + kickH;
  const fitA = hasA ? fitSide(c.left.body, (both ? aBottom : bottom - 30) - aTop - (c.left.label ? lab : 0)) : null;
  const bTop0 = both ? bTop : top + 30 + kickH;
  const fitB = hasB ? fitSide(c.right.body, bottom - 30 - bTop0 - (c.right.label ? lab : 0)) : null;
  const polyA = both ? `polygon(0px 0px, ${W}px 0px, ${W}px ${yR + ov / 2 - top}px, 0px ${yL + ov / 2 - top}px)` : undefined;
  const polyB = both ? `polygon(0px ${yL - ov / 2 - top}px, ${W}px ${yR - ov / 2 - top}px, ${W}px ${bottom - top}px, 0px ${bottom - top}px)` : undefined;
  const field = box(0, top, W, bottom - top);
  const side = (sd: { label: string; body: string }, fit: Fitted | null, y0: number, y1: number, t0: number) => (
    <>
      {sd.label && <Label k={k} text={sd.label} at={t0 + STAG} salt={beat.index + (t0 === at ? 0 : 7)} y={y0} />}
      {fit && (
        <At x={COL.x} y={y0 + (sd.label ? lab : 0)} w={COL.w} h={Math.max(0, y1 - y0 - (sd.label ? lab : 0))} style={{ display: "flex", alignItems: "center" }}>
          <Lines k={k} fit={fit} at={t0 + STAG} ghost={false} />
        </At>
      )}
    </>
  );
  const vs = fitOne(k, "display", "VS", 110, 56);
  const D = 150;
  const vsAt = printDone(bAt) + 2;
  // V: the sides' words fill the column, so their objects sit on the seam,
  // flanking the VS disc — the first side's left of it, the second's right
  // ("phone VS laptop") — clear of every type box and label; one size for
  // both (VS_OBJ_MIN..VS_OBJ), both or neither. Words untouched.
  const sideIds = current && both ? beat.objects.sides : null;
  const seamY = (x: number) => yL + ((yR - yL) * x) / W;
  const sideBoxes: Rect[] = [];
  const textBox = (fit: Fitted | null, sd: { label: string }, y0: number, y1: number) => {
    if (!fit) return;
    const t = y0 + (sd.label ? lab : 0);
    sideBoxes.push(box(COL.x, t + (y1 - t - fit.height) / 2, fit.width, fit.height));
  };
  const labelBox = (text: string, y: number) => {
    if (text) sideBoxes.push(labelRect(k, text, y));
  };
  if (sideIds) {
    textBox(fitA, c.left, aTop, aBottom);
    textBox(fitB, c.right, bTop, bottom - 30);
    labelBox(c.left.label, aTop);
    labelBox(c.right.label, bTop);
    labelBox(c.kicker, top);
  }
  const seamAt = (cx: number, sz: number) => box(Math.round(cx - sz / 2), Math.round(seamY(cx) - sz / 2), sz, sz);
  const fitsAt = (cx: number, sz: number) => {
    const r = seamAt(cx, sz);
    return r.x >= COL.x && r.x + r.w <= RIGHT && !sideBoxes.some((t) => near(r, t, 14));
  };
  let vsS = 0;
  if (sideIds) {
    for (let sz = VS_OBJ; sz >= VS_OBJ_MIN; sz -= 10) {
      if (fitsAt(W / 2 - D / 2 - OBJ_GAP - sz / 2, sz) && fitsAt(W / 2 + D / 2 + OBJ_GAP + sz / 2, sz)) {
        vsS = sz;
        break;
      }
    }
  }
  const sideTreat = treatmentPick(saltFor(look, beat, slotItem(0)), N_TREAT);
  const seamObj = (j: 0 | 1) => {
    if (!sideIds || !vsS) return null;
    const r = seamAt(j === 0 ? W / 2 - D / 2 - OBJ_GAP - vsS / 2 : W / 2 + D / 2 + OBJ_GAP + vsS / 2, vsS);
    return <Thing look={look} beat={beat} id={sideIds[j]} size={vsS} at={vsAt + j * STAG * 2} slot={slotItem(j)} variant={sideTreat} x={r.x} y={r.y} />;
  };
  return (
    <AbsoluteFill>
      {hasA && <Shape k={k} ink="a" r={field} at={at} salt={beat.index} style={polyA ? { clipPath: printP(k.f, at) >= 1 ? polyA : wipePoly(polyA, printP(k.f, at), bottom - top) } : undefined} />}
      {hasB && (
        <Shape
          k={k}
          ink="b"
          r={field}
          at={bAt}
          salt={beat.index + 1}
          style={polyB ? { clipPath: printP(k.f, bAt) >= 1 ? polyB : wipePoly(polyB, printP(k.f, bAt), bottom - top) } : undefined}
        />
      )}
      <Label k={k} text={c.kicker} at={at} salt={beat.index + 3} />
      {hasA && side(c.left, fitA, aTop, both ? aBottom : bottom - 30, at)}
      {hasB && side(c.right, fitB, both ? bTop : aTop, bottom - 30, bAt)}
      {both && (
        <At x={W / 2 - D / 2} y={mid - D / 2} w={D} h={D} style={{ borderRadius: "50%", background: k.key, display: "flex", alignItems: "center", justifyContent: "center", ...wipeCss(k.f, vsAt, 6) }}>
          <div style={{ ...typeCss(vs.spec, vs.size), color: k.paper }}>VS</div>
        </At>
      )}
      {seamObj(0)}
      {seamObj(1)}
    </AbsoluteFill>
  );
};

/** A polygon clip intersected with the print wipe (a clip-path takes one
 * shape): the polygon's points are clamped to the printed depth. */
function wipePoly(poly: string, p: number, h: number): string {
  const depth = Math.max(0.08, p) * h;
  return poly.replace(/(-?\d+(?:\.\d+)?)px (-?\d+(?:\.\d+)?)px/g, (_, x, y) => `${x}px ${Math.min(parseFloat(y), depth).toFixed(1)}px`);
}

// ---------------------------------------------------------------------------
// gates — a list: each row an ordinal on a disc of ink A (its numeral in the
// key, a ghost of it in ink B) and the item in the key on the paper; the
// rows print one after another.
// ---------------------------------------------------------------------------
const Gates: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const items = c.items;
  const n = Math.max(1, items.length);
  const at = enterAt + 2;
  const { first, step } = gatesPace(beat.dur, at, n);
  const base = Math.round((n <= 1 ? 92 : n === 2 ? 80 : n === 3 ? 70 : n === 4 ? 60 : 52) * look.typeScale);
  const T = n <= 3 ? 104 : n === 4 ? 88 : 74;
  const textW = COL.w - T - 34;
  const kickH = labelRoom(c.kicker);
  const gapY = n <= 3 ? 44 : 28;
  const rowMax = Math.floor((COL.h - kickH - (n - 1) * gapY) / n);
  const fits = items.map((it) => fitBlock(k, "display", it, { maxW: textW, base, min: 30, maxLines: n <= 2 ? 4 : 2 }, Math.max(T, rowMax)));
  // L: the poster type fills the column, so there is no room beside a row's
  // words: the row's object (T) takes its ordinal disc's slot, nudged
  // 0.14 T right into the 34 px gap (its figure stays ~27 px off the words),
  // and the ordinal prints as a badge (0.5 T) over the slot's top left
  // corner. The words do not move. Every row draws alike.
  const rows = current && beat.objects.items && beat.objects.items.length === items.length ? beat.objects.items : null;
  const rowSalt = saltFor(look, beat, slotItem(0));
  const OS = T;
  const OX = Math.round(T * 0.14);
  const BD = Math.round(T * 0.5);
  const rowsH = fits.map((ft) => Math.max(T, ft.height));
  const total = rowsH.reduce((a, b) => a + b, 0) + (n - 1) * gapY;
  let y = COL.top + kickH + Math.max(0, (COL.h - kickH - total) / 2);
  const spec = roleOf(k, "num");
  return (
    <AbsoluteFill>
      <Label k={k} text={c.kicker} at={at} salt={beat.index} />
      {items.map((_, j) => {
        const t0 = first + j * step;
        const ft = fits[j];
        const lineH = ft.size * ft.spec.lh;
        const top = y;
        y += rowsH[j] + gapY;
        const dTop = top + Math.max(0, (lineH - T) / 2);
        const off = regOf(k, "b", beat.index * 17 + j, t0 + STAG * 2);
        const numCss: React.CSSProperties = { position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, Math.round(T * 0.56)), lineHeight: `${T}px` };
        // A small disc of ink B in the margin overprints the ordinal disc's
        // left edge (clear of the numeral).
        const bR = Math.round(T * 0.38);
        const bx = COL.x + T / 2 - T * 0.8;
        if (rows) {
          const offB = regOf(k, "b", beat.index * 17 + j, t0 + STAG * 3);
          const badgeCss: React.CSSProperties = { ...numCss, ...typeCss(spec, Math.round(BD * 0.62)), lineHeight: `${BD}px` };
          return (
            <React.Fragment key={j}>
              <Thing look={look} beat={beat} id={rows[j]} size={OS} at={t0} slot={slotItem(j)} salt={rowSalt} x={COL.x + OX} y={dTop + Math.round(OX / 2)} />
              <Shape k={k} ink="a" r={box(COL.x, dTop, BD, BD)} round="50%" at={t0 + STAG * 2} salt={beat.index * 13 + j} />
              <At x={COL.x} y={dTop} w={BD} h={BD} style={{ mixBlendMode: "multiply" }}>
                <div aria-hidden style={{ ...badgeCss, color: k.b, transform: `translate(${offB.x}px, ${offB.y}px)`, ...wipeCss(k.f, t0 + STAG * 3, 6) }}>{j + 1}</div>
                <div style={{ ...badgeCss, color: k.key, ...wipeCss(k.f, t0 + STAG * 2, 6) }}>{j + 1}</div>
              </At>
              <At x={COL.x + T + 34} y={top} w={textW}>
                <Lines k={k} fit={ft} at={t0 + STAG} />
              </At>
            </React.Fragment>
          );
        }
        return (
          <React.Fragment key={j}>
            <Shape k={k} ink="a" r={box(COL.x, dTop, T, T)} round="50%" at={t0} salt={beat.index * 13 + j} />
            <Shape k={k} ink="b" r={disc(bx, dTop + T / 2, bR)} round="50%" at={t0 + STAG * 2} salt={beat.index * 13 + j + 40} />
            <At x={COL.x} y={dTop} w={T} h={T} style={{ mixBlendMode: "multiply" }}>
              <div aria-hidden style={{ ...numCss, color: k.b, transform: `translate(${off.x}px, ${off.y}px)`, ...wipeCss(k.f, t0 + STAG * 2, 6) }}>{j + 1}</div>
              <div style={{ ...numCss, color: k.key, ...wipeCss(k.f, t0 + STAG, 6) }}>{j + 1}</div>
            </At>
            <At x={COL.x + T + 34} y={top} w={textW}>
              <Lines k={k} fit={ft} at={t0 + STAG} />
            </At>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// options — the question over a band of ink A, then identical rows: a key
// square with its letter knocked out, and the option in the key on the
// paper. NEUTRAL BY CONTRACT: every option is drawn the same at every frame
// (one size, one ink, one print on a uniform stagger).
// ---------------------------------------------------------------------------
const Options: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const items = c.items;
  const n = Math.max(1, items.length);
  const at = enterAt + 2;
  const T = 76;
  const textW = COL.w - T - 32;
  const want = Math.round((n <= 2 ? 72 : n === 3 ? 64 : 58) * look.typeScale);
  const sizeAt = (w: number) => Math.min(...items.map((it) => fitRole(k, "display", it, { maxW: w, base: want, min: 28, maxLines: 2 }).size), want);
  const fitsAt = (w: number, sz: number) => items.map((it) => fitRole(k, "display", it, { maxW: w, base: sz, min: sz, maxLines: 2 }));
  const size = sizeAt(textW);
  const fits0 = fitsAt(textW, size);
  // L: an object at each option's right end, left of the rail, only when the
  // options keep their one size and every line count in the narrower space.
  // NEUTRAL: every option's object is drawn the same way (one salt, one
  // size, one print on the rows' uniform stagger).
  const OS = T + 16;
  const ids = current ? beat.objects.items : null;
  const optW = RIGHT - OS - OBJ_GAP - (COL.x + T + 32);
  const fits1 = ids && ids.length === items.length && sizeAt(optW) === size ? fitsAt(optW, size) : null;
  const rows = fits1 && fits1.every((ft, j) => ft.size === fits0[j].size && ft.lines.length === fits0[j].lines.length) ? ids : null;
  const fits = rows && fits1 ? fits1 : fits0;
  const rowSalt = saltFor(look, beat, slotItem(0));
  const rowH = Math.max(T, ...fits.map((x) => Math.round(x.height)));
  const gapY = 30;
  const kickH = labelRoom(c.kicker);
  const rowsH = n * rowH + (n - 1) * gapY;
  const headMax = COL.h - kickH - rowsH - 110;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(88 * look.typeScale), min: 40, maxLines: 3 }, Math.max(60, headMax)) : null;
  const headH = head ? head.height + 44 : 0;
  const total = headH + (head ? 60 : 0) + rowsH;
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - total) / 2);
  const rowsTop = top + headH + (head ? 60 : 0);
  const first = at + U;
  const spec = roleOf(k, "num");
  return (
    <AbsoluteFill>
      {head && <Shape k={k} ink="a" r={box(0, top, W, head.height + 44)} at={at} salt={beat.index} />}
      <Label k={k} text={c.kicker} at={at} salt={beat.index} />
      {head && (
        <At x={COL.x} y={top + 22} w={COL.w}>
          <Lines k={k} fit={head} at={at + STAG} ghost salt={beat.index} />
        </At>
      )}
      {items.map((_, j) => {
        const y = rowsTop + j * (rowH + gapY);
        const t0 = first + j * STAG * 2;
        return (
          <React.Fragment key={j}>
            <At x={COL.x} y={y + (rowH - T) / 2} w={T} h={T} style={{ background: k.key, color: k.paper, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, 44), lineHeight: `${T}px`, ...wipeCss(k.f, t0, 6) }}>
              {LETTERS[j]}
            </At>
            <At x={COL.x + T + 32} y={y} w={rows ? optW : textW} h={rowH} style={{ display: "flex", alignItems: "center" }}>
              <Lines k={k} fit={fits[j]} at={t0 + 2} />
            </At>
            {rows && <Thing look={look} beat={beat} id={rows[j]} size={OS} at={t0 + 4} slot={slotItem(j)} salt={rowSalt} x={RIGHT - OS} y={Math.round(y + rowH / 2 - OS / 2)} />}
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// bars — a chart on the paper: bars in ink A (the leader also in ink B off
// register, so it prints in the overprint colour), rising on twos from a key
// baseline; values over them, labels under; rows when labels are too long. A
// withheld leader's name is knocked out of a key strip when revealed.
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
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w - 60, base: 42, min: 28, maxLines: 3 }) : null;
  const subH = sub ? sub.height + 56 + 40 : 0;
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
  const labelEl = (j: number, one: { size: number; text: string; spec: ReturnType<typeof roleOf> }, t0: number) => {
    const named = j === beat.leader && reveal >= 0 && f >= reveal;
    if (named) {
      return <Strip k={k} text={one.text} at={reveal} maxW={chartW} size={Math.max(26, Math.round(one.size * 0.9))} role="copy" salt={beat.index + 29} />;
    }
    return <div style={{ ...typeCss(one.spec, one.size), color: k.key, mixBlendMode: "multiply", ...wipeCss(f, t0, 6) }}>{one.text}</div>;
  };
  const bar = (j: number, r: Rect, t0: number) => (
    <>
      <Shape k={k} ink="a" r={r} at={t0} dur={2} salt={beat.index * 7 + j} />
      {j === beat.leader && <Shape k={k} ink="b" r={r} at={t0 + 2} dur={2} salt={beat.index * 7 + j + 50} />}
    </>
  );
  let chart: React.ReactNode;
  if (columns) {
    const valSize = Math.floor(Math.min(n <= 3 ? 52 : 44, ((P - 16) * 44) / Math.max(1, valuePx(44))));
    const cw = Math.min(150, Math.floor(P * 0.62));
    const labelH = Math.ceil(colLabel * 1.3) + 30;
    const valH = Math.ceil(valSize * 1.1) + 12;
    const Hmax = Math.max(120, chartH - labelH - valH - 6);
    const baseY = chartTop + valH + Hmax;
    chart = (
      <>
        {data.map((d, j) => {
          const t0 = first + j * STAG;
          const g = printP(f, t0, grow);
          const target = Math.max(30, Math.round((Math.abs(d.value) / max) * Hmax));
          const hNow = Math.round(target * g);
          const label = fitOne(k, "copy", barLabelAt(beat, j, f), P - 24, colLabel);
          const cx = x0 + j * P + P / 2;
          return (
            <React.Fragment key={j}>
              {hNow > 0 && bar(j, box(cx - cw / 2, baseY - hNow, cw, hNow), t0)}
              <At x={x0 + j * P} y={baseY - hNow - valH} w={P} h={valH} style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 8, boxSizing: "border-box", visibility: g > 0 ? "visible" : "hidden" }}>
                <div style={{ ...typeCss(spec, valSize), color: k.key, mixBlendMode: "multiply" }}>{valueOf(d.value, g)}</div>
              </At>
              <At x={x0 + j * P} y={baseY + 22} w={P} style={{ display: "flex", justifyContent: "center" }}>
                {labelEl(j, label, t0)}
              </At>
            </React.Fragment>
          );
        })}
        <Shape k={k} ink="key" r={box(x0, baseY, chartW, 6)} at={at + STAG} />
      </>
    );
  } else {
    const m = n <= 2 ? { bh: 60, label: 46, val: 52, gap: 40 } : n === 3 ? { bh: 54, label: 42, val: 48, gap: 32 } : n === 4 ? { bh: 46, label: 38, val: 44, gap: 24 } : { bh: 38, label: 32, val: 38, gap: 16 };
    const valW = valuePx(m.val) + 30;
    const reach = chartW - valW;
    const rowH = m.label * 1.3 + 12 + m.bh;
    const total = n * rowH + (n - 1) * m.gap;
    let y = chartTop + Math.max(0, (chartH - total) / 2);
    chart = (
      <>
        <Shape k={k} ink="key" r={box(x0 - 24, y - 10, 6, total + 20)} at={at + STAG} />
        {data.map((d, j) => {
          const t0 = first + j * STAG;
          const g = printP(f, t0, grow);
          const target = Math.max(Math.round(m.bh * 1.6), Math.round((Math.abs(d.value) / max) * reach));
          const len = Math.round(Math.min(reach, target * g));
          const label = fitOne(k, "copy", barLabelAt(beat, j, f), chartW - 20, m.label);
          const top = y;
          y += rowH + m.gap;
          const barTop = top + m.label * 1.3 + 12;
          return (
            <React.Fragment key={j}>
              <At x={x0} y={top}>{labelEl(j, label, t0)}</At>
              {len > 0 && bar(j, box(x0, barTop, len, m.bh), t0)}
              <At x={x0 + len + 18} y={barTop + m.bh / 2 - m.val * 0.55} style={{ ...typeCss(spec, m.val), color: k.key, mixBlendMode: "multiply", visibility: g > 0 ? "visible" : "hidden" }}>
                {valueOf(d.value, g)}
              </At>
            </React.Fragment>
          );
        })}
      </>
    );
  }
  const subTop = COL.bottom - subH + 40;
  return (
    <AbsoluteFill>
      <Label k={k} text={c.kicker} at={at} salt={beat.index} />
      {chart}
      {sub && (
        <>
          <Shape k={k} ink="screen" r={box(COL.x, subTop, COL.w, sub.height + 56)} at={at + U * 2} />
          <At x={COL.x + 30} y={subTop + 28} w={COL.w - 60}>
            <Lines k={k} fit={sub} at={at + U * 2 + STAG} />
          </At>
        </>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// icon — a disc of ink A holding a stock shape redrawn into the subject's
// icon in the key ink (a key disc with a paper icon for a risk); a disc of
// ink B overprints its edge; the headline under it on the paper.
// ---------------------------------------------------------------------------
const SHAPES = ["bolt", "node", "globe"];

const Icon: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const at = enterAt + 2;
  const D = 400;
  const ICON = Math.round(D * 0.44);
  const pool = SHAPES.filter((d) => d !== beat.icon);
  const from = pool[Math.floor(hash(look.kindSalt + 3, beat.index) * pool.length) % pool.length];
  const inv = beat.risk;
  const kickH = labelRoom(c.kicker);
  const budget = COL.h - kickH - D - 70;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(88 * look.typeScale), min: 40, maxLines: 3 }, Math.max(60, budget - (c.sub ? 110 : 0))) : null;
  const sub = c.sub ? fitBlock(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 3 }, Math.max(40, budget - (head ? head.height + 18 : 0))) : null;
  const textH = (head?.height ?? 0) + (sub ? sub.height + (head ? 18 : 0) : 0);
  const gap = textH ? 70 : 0;
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - D - gap - textH) / 2);
  const cx = W / 2 + Math.round((hash(look.kindSalt + 5, beat.index) - 0.5) * 120);
  const cy = top + D / 2;
  const textTop = top + D + gap;
  const avoid: Rect[] = [disc(cx, cy, D * 0.3)];
  if (head) avoid.push(box(COL.x, textTop, head.width, head.height));
  if (sub) avoid.push(box(COL.x, textTop + (head ? head.height + 18 : 0), sub.width, sub.height));
  if (c.kicker) avoid.push(box(COL.x, COL.top, COL.w * 0.7, stripH(STRIP)));
  const side = cx > W / 2 ? -1 : 1;
  const bRect = freeDisc(
    [
      [cx + side * D * 0.5, cy + D * 0.32],
      [cx + side * D * 0.5, cy - D * 0.32],
      [cx - side * D * 0.5, cy + D * 0.32],
    ],
    avoid,
    hash(look.kindSalt + 7, beat.index),
    70,
    150,
  );
  const morphAt = printDone(at) + 2;
  // I: the library object takes the disc's place (it prints its own inks).
  const main = current ? beat.objects.main : null;
  const OBJ = Math.round(D * 0.8);
  return (
    <AbsoluteFill>
      {!main && <Shape k={k} ink={inv ? "key" : "a"} r={disc(cx, cy, D / 2)} round="50%" at={at} salt={beat.index} />}
      {!main && bRect && <Shape k={k} ink="b" r={bRect} round="50%" at={at + STAG * 2} salt={beat.index + 1} />}
      <Label k={k} text={c.kicker} at={at} salt={beat.index} />
      {main ? (
        <Thing look={look} beat={beat} id={main} size={OBJ} at={at} slot={SLOT_MAIN} x={cx - OBJ / 2} y={cy - OBJ / 2} />
      ) : (
        <At x={cx - ICON / 2} y={cy - ICON / 2} w={ICON} h={ICON} style={{ mixBlendMode: inv ? undefined : "multiply", ...wipeCss(k.f, at + STAG) }}>
          <IconMorph from={from} to={beat.icon} color={inv ? k.paper : k.key} strokeWidth={2.8} start={morphAt} dur={U * 2} size={ICON} />
        </At>
      )}
      {head && (
        <At x={COL.x} y={textTop} w={COL.w}>
          <Lines k={k} fit={head} at={at + U} />
        </At>
      )}
      {sub && (
        <At x={COL.x} y={textTop + (head ? head.height + 18 : 0)} w={COL.w}>
          <Lines k={k} fit={sub} at={at + U + STAG} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the sourced sentence in the key on a light screen of ink A, a
// fat quote mark in ink B at its corner (a block, never a balloon: nobody is
// shown saying it); the source knocked out of a strip under it.
// ---------------------------------------------------------------------------
const Excerpt: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const kickH = labelRoom(c.kicker);
  const viaH = c.via ? stripH(STRIP) + 30 : 0;
  const padX = 48;
  const padY = 44;
  const Qs = 120;
  const textW = COL.w - padX * 2;
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: textW, base: 36, min: 26, maxLines: 3 }) : null;
  const headMax = COL.h - kickH - viaH - Qs * 0.5 - padY * 2 - (sub ? sub.height + 24 : 0) - 40;
  const head = fitBlock(k, "copy", c.head, { maxW: textW, base: Math.round(68 * look.typeScale), min: 32, maxLines: 7 }, headMax);
  const fieldH = Math.round(Qs * 0.5 + padY * 2 + head.height + (sub ? sub.height + 24 : 0));
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - viaH - fieldH) / 2);
  return (
    <AbsoluteFill>
      <Shape k={k} ink="screen" r={box(COL.x, top, COL.w, fieldH)} at={at} />
      <At x={COL.x + padX - 10} y={top - Qs * 0.3} style={wipeCss(k.f, at + STAG * 2)}>
        <Quote size={Qs} color={k.b} />
      </At>
      <Label k={k} text={c.kicker} at={at} salt={beat.index} />
      <At x={COL.x + padX} y={top + padY + Qs * 0.5} w={textW}>
        <Lines k={k} fit={head} at={at + STAG} />
        {sub && <Lines k={k} fit={sub} at={at + STAG * 3} style={{ marginTop: 24 }} />}
      </At>
      {c.via && <Label k={k} text={`VIA ${c.via}`} at={printDone(at + STAG) + STAG} salt={beat.index + 5} y={top + fieldH + 30} right />}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action on a stadium of ink A with an arrow in ink B
// beside it (they overprint); it pulses twice after it prints.
// ---------------------------------------------------------------------------
const Stamp: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const at = enterAt + 2;
  const hasCard = Boolean(c.head || c.sub);
  const land = stampLand(at, hasCard);
  const boxAt = hasCard ? at + U : at;
  const A0 = 104;
  const padX = 56;
  const badge = c.badge ? fitRole(k, "display", c.badge, { maxW: COL.w - padX * 2 - A0 - 34, base: hasCard ? 80 : 96, min: 36, maxLines: 3 }) : null;
  const pillH = badge ? Math.max(A0, badge.height) + 80 : 0;
  const pillW = badge ? Math.min(COL.w + 60, badge.width + A0 + 34 + padX * 2) : 0;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(88 * look.typeScale), min: 36, maxLines: 4 }, COL.h * 0.38) : null;
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w, base: 42, min: 28, maxLines: 3 }) : null;
  const cardH = (head?.height ?? 0) + (sub ? sub.height + (head ? 18 : 0) : 0);
  const gap = cardH && badge ? 90 : 0;
  const top = COL.top + Math.max(0, (COL.h - cardH - gap - pillH) / 2);
  const pillTop = top + cardH + gap;
  const pulse = (t: number) => (k.f >= t ? 1 + 0.06 * (1 - printP(k.f, t, 8)) : 1);
  const s = Math.max(pulse(land + U), pulse(land + U * 3));
  const px = W / 2 - pillW / 2;
  return (
    <AbsoluteFill>
      {head && (
        <At x={COL.x} y={top} w={COL.w}>
          <Lines k={k} fit={head} at={at} ghost salt={beat.index} />
        </At>
      )}
      {sub && (
        <At x={COL.x} y={top + (head ? head.height + 18 : 0)} w={COL.w}>
          <Lines k={k} fit={sub} at={at + STAG * 2} />
        </At>
      )}
      {badge && (
        <div style={{ position: "absolute", left: 0, top: 0, width: W, height: 1920, transformOrigin: `${W / 2}px ${pillTop + pillH / 2}px`, transform: `scale(${s.toFixed(4)})` }}>
          <Shape k={k} ink="a" r={box(px, pillTop, pillW, pillH)} round={`${pillH / 2}px`} at={boxAt} salt={beat.index} />
          {current ? (
            <Orn look={look} beat={beat} role="pointer" x={px + padX} y={pillTop + pillH / 2 - Math.round(A0 * 0.72) / 2} w={A0} h={Math.round(A0 * 0.72)} at={boxAt + STAG * 2} />
          ) : (
            <At x={px + padX} y={pillTop} h={pillH} style={{ display: "flex", alignItems: "center", ...wipeCss(k.f, boxAt + STAG * 2) }}>
              <Arrow size={A0} color={k.b} />
            </At>
          )}
          <At x={px + padX + A0 + 34} y={pillTop} h={pillH} style={{ display: "flex", alignItems: "center" }}>
            <Lines k={k} fit={badge} at={boxAt + STAG} />
          </At>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// reveal — the answer letter on a disc of ink A: the withheld mark sits
// there until it bursts into dots that settle as the letter (engine/fx
// ParticleMorph), which then prints in the key with its ghost.
// ---------------------------------------------------------------------------
const Reveal: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const letter = beat.answerLetter;
  const land = revealLand(at, Boolean(letter));
  const D = 380;
  const spec = roleOf(k, "num");
  const L = Math.round(210 * Math.min(1, (D * 0.52) / Math.max(1, textWidth("W", spec.face.m, 210, 0, true))));
  const wSize = Math.floor(Math.min(110, (D * 0.5 * 100) / Math.max(1, textWidth(WITHHELD, spec.face.m, 100, 0, true))));
  const kickH = labelRoom(c.kicker);
  const discH = letter ? D + 70 : 0;
  const budget = COL.h - kickH - discH;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(104 * look.typeScale), min: 44, maxLines: 4 }, Math.max(60, budget - (c.sub ? 110 : 0))) : null;
  const sub = c.sub ? fitBlock(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 3 }, Math.max(40, budget - (head ? head.height + 18 : 0))) : null;
  const textH = (head?.height ?? 0) + (sub ? sub.height + (head ? 18 : 0) : 0);
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - discH - textH) / 2);
  const cx = W / 2;
  const cy = top + D / 2;
  const textTop = top + discH;
  const off = regOf(k, "b", beat.index + 3, land + 2);
  const textAt = letter ? land : at + STAG;
  const letterCss: React.CSSProperties = { position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, L), lineHeight: `${D}px` };
  return (
    <AbsoluteFill>
      {letter && <Shape k={k} ink="a" r={disc(cx, cy, D / 2)} round="50%" at={at} salt={beat.index} />}
      <Label k={k} text={c.kicker} at={at} salt={beat.index} />
      {letter && (
        <At x={cx - D / 2} y={cy - D / 2} w={D} h={D} style={{ mixBlendMode: "multiply" }}>
          {f < at + 6 && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, wSize), lineHeight: `${D}px`, color: k.key, ...wipeCss(f, at + STAG, 2) }}>{WITHHELD}</div>}
          {f >= at + 6 && f < land && (
            <div style={{ position: "absolute", left: D * 0.15, top: D * 0.15 }}>
              <ParticleMorph from={WITHHELD} to={letter} face={spec.face.key} size={L} colors={[k.key, k.key]} start={at + 6} dur={land - at - 6} seed={beat.index * 101 + 7} width={D * 0.7} height={D * 0.7} />
            </div>
          )}
          {f >= land && (
            <>
              <div aria-hidden style={{ ...letterCss, color: k.b, transform: `translate(${off.x}px, ${off.y}px)`, ...wipeCss(f, land + 2, 6) }}>{letter}</div>
              <div style={{ ...letterCss, color: k.key, ...wipeCss(f, land, 4) }}>{letter}</div>
            </>
          )}
        </At>
      )}
      {head && (
        <At x={COL.x} y={textTop} w={COL.w}>
          <Lines k={k} fit={head} at={textAt} ghost={!letter} salt={beat.index} />
        </At>
      )}
      {sub && (
        <At x={COL.x} y={textTop + (head ? head.height + 18 : 0)} w={COL.w}>
          <Lines k={k} fit={sub} at={textAt + STAG * 2} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// logo — the channel's name big in the key over a disc of ink A, its ghost
// in ink B; the handle knocked out of a strip under it.
// ---------------------------------------------------------------------------
const Logo: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const at = enterAt + 2;
  const nameAt = at + STAG;
  const fit = fitBlock(k, "display", CHANNEL_NAME, { maxW: COL.w, base: Math.round(150 * look.typeScale), min: 60, maxLines: 2 });
  const handle = beat.content.handle;
  const hH = handle ? stripH(40) + 44 : 0;
  const top = COL.top + (COL.h - fit.height - hH) / 2;
  const cy = top + fit.height / 2;
  const R = Math.min(380, Math.max(fit.width, fit.height) * 0.56);
  const side = hash(look.kindSalt + 29, beat.index) < 0.5 ? 1 : -1;
  const bc: [number, number] = [W / 2 + side * R * 0.9, cy - R * 0.55];
  const bR = Math.min(150, roomAround(bc[0], bc[1], [box(W / 2 - fit.width / 2, top, fit.width, fit.height)], 20));
  return (
    <AbsoluteFill>
      <Shape k={k} ink="a" r={disc(W / 2, cy, R)} round="50%" at={at} salt={beat.index} />
      {bR >= 60 && <Shape k={k} ink="b" r={disc(bc[0], bc[1], bR)} round="50%" at={at + STAG * 2} salt={beat.index + 1} />}
      <At x={COL.x} y={top} w={COL.w}>
        <Lines k={k} fit={fit} align="center" at={nameAt} ghost salt={beat.index} />
      </At>
      {handle && (
        <At x={COL.x} y={top + fit.height + 44} w={COL.w} style={{ display: "flex", justifyContent: "center" }}>
          <Strip k={k} text={handle} at={logoName(at) + STAG} maxW={COL.w} size={40} role="copy" salt={beat.index + 3} />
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

// Re-exported for the stage and index.
export type { Beat };
export { twos };
