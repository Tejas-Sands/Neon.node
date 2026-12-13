// styles/studio/scenes.tsx — one renderer per beat kind for Studio.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, the answer letter (the engine's WITHHELD mark until the
// reveal), list ordinals, option letters, the channel name, the engine's
// alert label and this style's two chrome words (VIA, VS). It chooses only
// HOW to show them — never copy, numbers or verdicts. Coins, plinths, bars
// and buttons are objects, never words. A sign scene's hero is its own
// number in 3D (engine findNumber over its words) or, on the hook, the
// subject's icon on a coin — never a decorative shape unrelated to the story.
//
// LEGIBILITY: words are HTML ink on the light cyclorama or on frosted
// plates (7:1); 3D numerals and the leader are the deep set colour (4.5:1 on
// the cyclorama's floor tone, its darkest point); type on the deep button or
// coin is plate-white (4.5:1). 3D type is only numerals, letters and VS.
//
// OBJECTS (art.tsx, current-rules plans only): the hook hero on the floor
// band under the words (where the subject's coin stood), the icon scene's
// object in place of its coin, the versus pair standing on the rail either
// side of the VS, and an accent object on the floor band of a slam, card or
// payoff when the words keep their size. The scene's one library ornament:
// a clay ring round the ticker's number, dots beside the icon's object, a
// clay underline under a slam, a frame round a card, the payoff's pointer
// (in place of its flat arrow). Legacy renders keep every old piece.
import React from "react";
import { AbsoluteFill } from "remotion";
import { IconMorph, ParticleMorph } from "../../engine/fx";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { findNumber } from "../../engine/parse";
import { WITHHELD, barLabelAt } from "../../engine/plan";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import { textWidth } from "../../engine/text";
import type { Beat, BeatKind, SceneCtx as EngineCtx } from "../../engine/types";
import {
  At,
  COL,
  Clay,
  DEPTH,
  INK,
  Label,
  Lines,
  PLATE,
  STAG,
  Set3D,
  Shadow,
  TUMBLE,
  Type3D,
  U,
  W,
  EL,
  ZOOM,
  arriveCss,
  arriveP,
  arrived,
  band,
  cap3d,
  clamp,
  fitBlock,
  fitOne,
  fitRole,
  has3d,
  hash,
  labelH,
  plateCss,
  roleOf,
  slabGeometry,
  span3d,
  toPx,
  typeCss,
  useKit,
  width3d,
  worldY,
  type Band,
  type Fitted,
  type Kit,
} from "./kit";
import { FLOOR, FRAME_PAD, art } from "./art";
import { ARROW, labelRoom, signLayout, type SignLayout } from "./layout";
import type { StudioLook } from "./look";

type Ctx = EngineCtx<StudioLook>;

// ---------------------------------------------------------------------------
// The object library
// ---------------------------------------------------------------------------
const Obj = art.Object;
const OrnArt = art.Ornament;
const N_TREAT = art.treatments.length;
/** Objects and ornaments keep left of the button rail. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
const saltFor = (look: StudioLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);

/** A library object in a size x size box (absolute; place it with style).
 * Its floor is at FLOOR of the box height. */
const Thing: React.FC<{ look: StudioLook; beat: Beat; id: string; size: number; at: number; slot: number; variant?: number; style?: React.CSSProperties }> = ({ look, beat, id, size, at, slot, variant, style }) => {
  const s = saltFor(look, beat, slot);
  return (
    <div style={{ position: "absolute", width: size, height: size, pointerEvents: "none", ...style }}>
      <Obj look={look} id={id} size={size} variant={variant ?? treatmentPick(s, N_TREAT)} at={at} salt={s} risk={beat.risk} />
    </div>
  );
};

/** The scene's one library ornament in a w x h box. */
const Orn: React.FC<{ look: StudioLook; beat: Beat; role: OrnamentRole; w: number; h: number; at: number; style?: React.CSSProperties }> = ({ look, beat, role, w, h, at, style }) => {
  const s = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <div style={{ position: "absolute", width: w, height: h, pointerEvents: "none", ...style }}>
      <OrnArt look={look} role={role} w={w} h={h} variant={variantPick(s, art.ornaments[role])} at={at} salt={s} />
    </div>
  );
};

const LETTERS = "ABCD";

// Landing times, scene-local, shared with the sound cues (index.ts). `at` is
// the scene's first frame of entrance (enterAt + 2).
/** ticker: the frame the last numeral lands. */
export const tickerLock = (at: number, n = 3) => at + STAG + (n - 1) * 2 + TUMBLE;
/** versus: the frame the second side arrives. */
export const versusSecond = (dur: number, at: number) => at + clamp(Math.round(dur * 0.2), U * 2, U * 3);
/** gates: the first row and the gap between rows (the last lands by ~40%). */
export const gatesPace = (dur: number, at: number, n: number) => {
  const first = at;
  const step = n > 1 ? clamp(Math.floor((dur * 0.42 - U - first) / (n - 1)), STAG * 2, U * 2) : 0;
  return { first, step };
};
/** dial: when the count starts and ends, and the frame of the last value. */
export const dialPace = (dur: number, at: number, n: number) => {
  const t0 = at + STAG + TUMBLE;
  const t1 = Math.max(t0 + n * 4, dur - 14);
  const stepLen = (t1 - t0) / n;
  const segmented = n >= 2 && n <= 13;
  return { t0, t1, stepLen, segmented, lastAt: segmented ? t0 + (n - 1) * stepLen : t1 };
};
/** stamp: the frame the button lands. */
export const stampLand = (at: number, hasCard: boolean) => (hasCard ? at + U : at) + TUMBLE;
/** reveal: the frame the answer letter lands. */
export const revealLand = (at: number, letter: boolean) => (letter ? at + U * 3 + TUMBLE : at + STAG);
/** logo: the frame the channel's name has arrived. */
export const logoName = (at: number) => arrived(at + STAG);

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
const Kicker: React.FC<{ k: Kit; text: string; at: number; y?: number; right?: boolean }> = ({ k, text, at, y = COL.top, right }) =>
  text ? (
    <At x={right ? undefined : COL.x} y={y} style={right ? { right: W - COL.x - COL.w } : undefined}>
      <Label k={k} text={text} at={at} maxW={COL.w} />
    </At>
  ) : null;


/** A meter: a frosted track, a deep fill. */
const Meter: React.FC<{ k: Kit; x: number; y: number; w: number; share: number; at: number; dur: number }> = ({ k, x, y, w, share, at, dur }) => {
  const H = 26;
  const g = arriveP(k.f, at, Math.max(2, dur));
  const fill = Math.round(w * share * g);
  return (
    <At x={x} y={y} w={w} h={H} style={{ ...plateCss(H / 2), ...arriveCss(k.f, at - U, 0) }}>
      {fill > 0 && <div style={{ position: "absolute", left: 0, top: 0, width: Math.max(H, fill), height: H, borderRadius: H / 2, background: k.deep }} />}
    </At>
  );
};

/** A 3D number's world size so it is at most `maxW` px wide and its digits
 * `capPx` tall. */
const sizeFor = (text: string, maxW: number, capPx: number) => Math.min(maxW / (width3d(text) * ZOOM), capPx / (cap3d() * ZOOM));

/** The number's text for 3D: the sign, digits and an upper-cased suffix;
 * null when the 3D face lacks a character (then it is HTML). */
function numText(sym: string, number: string, suffix: string): string | null {
  const s = `${sym}${number}${suffix ? (/^(%|x|×|[kmbt]n?)$/i.test(suffix) ? suffix.toUpperCase() : ` ${suffix.toUpperCase()}`) : ""}`;
  return has3d(s) ? s : null;
}

// ---------------------------------------------------------------------------
// hook / slam / card / payoff
// ---------------------------------------------------------------------------
type Hero = { num: string } | { icon: string } | { obj: string } | null;

/** What a sign scene shows under its words: the scene's own number in 3D;
 * on the hook without one, the subject's icon on a coin (unless the engine
 * fell back to its generic icon); otherwise nothing. */
function heroOf(beat: Beat): Hero {
  const c = beat.content;
  const n = findNumber(c.head) ?? findNumber(c.sub);
  const text = n ? numText(n.sym, n.number, n.suffix) : null;
  if (text) return { num: text };
  return beat.kind === "hook" && beat.icon !== "node" ? { icon: beat.icon } : null;
}

/** The number standing on the band's floor, its glyphs tumbling in. */
const NumberHero: React.FC<{ k: Kit; b: Band; text: string; at: number; salt: number }> = ({ k, b, text, at, salt }) => {
  const capPx = Math.min(Math.round(250 * k.look.typeScale), b.floor - 70);
  return (
    <Set3D k={k} r={b}>
      <Type3D k={k} text={text} size={sizeFor(text, COL.w * 0.9, capPx)} color={k.deep} tumble={{ at, stag: 2, salt }} />
    </Set3D>
  );
};

/** A solid coin that rolls in and stands on the band's floor facing the
 * camera, the subject's icon on its face in plate white (a risk: ink). */
const CoinHero: React.FC<{ k: Kit; b: Band; icon: string; risk: boolean; at: number }> = ({ k, b, icon, risk, at }) => {
  const D = Math.min(320, b.floor - 30);
  const ICON = Math.round(D * 0.48);
  const R = D / 2 / ZOOM;
  const thick = 0.42;
  const land = at + TUMBLE;
  const p = arriveP(k.f, at, TUMBLE);
  const roll = (1 - p) * k.look.side * 3.2;
  const x = -(1 - p) * k.look.side * 4.2;
  const [cx, cy] = toPx(b, 0, R, thick / 2);
  return (
    <>
      <Set3D k={k} r={b}>
        {k.f >= at && (
          <>
            <mesh position={[x, R, 0]} rotation={[Math.PI / 2, 0, roll]}>
              <cylinderGeometry args={[R, R, thick, 64]} />
              <Clay color={risk ? INK : k.deep} />
            </mesh>
            <Shadow x={x} w={R * 2.4} d={thick * 4} opacity={0.32} />
          </>
        )}
      </Set3D>
      {k.f >= land && (
        <At x={cx - ICON / 2} y={cy - ICON / 2} w={ICON} h={ICON}>
          <IconMorph from={icon} to={icon} color={PLATE} strokeWidth={2.8} start={land} dur={1} size={ICON} />
        </At>
      )}
    </>
  );
};

/** A library object standing on the band's floor, centred, as large as the
 * band allows (its box's floor on the band's floor, the box inside the band). */
const ObjHero: React.FC<{ look: StudioLook; beat: Beat; b: Band; id: string; at: number }> = ({ look, beat, b, id, at }) => {
  const S = Math.floor(Math.min(330, b.floor / FLOOR - 10, (b.h - b.floor) / (1 - FLOOR)));
  return <Thing look={look} beat={beat} id={id} size={S} at={at} slot={SLOT_MAIN} style={{ left: W / 2 - S / 2, top: b.y + b.floor - S * FLOOR }} />;
};

/** The framed card's text column: inside a frame from the column's left edge
 * to the rail, inset FRAME_PAD and a little more. */
const FRAME_IN = FRAME_PAD + 8;
const FRAMED = { x: COL.x + FRAME_IN, w: RIGHT - COL.x - FRAME_IN * 2 };

const SignScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const at = enterAt + 2;
  const kind = beat.kind;
  const main = current ? beat.objects.main : null;
  let hero = heroOf(beat);
  // H / A: the library object takes the floor band when the scene has no
  // number of its own. The hook's object shrinks the words like the coin it
  // replaces; an accent (slam, card, payoff) only comes when the words keep
  // their size.
  if (main && !(hero && "num" in hero)) hero = { obj: main };
  let L: SignLayout = signLayout(k, beat, hero !== null);
  if (hero && "obj" in hero && kind !== "hook") {
    const plain = signLayout(k, beat, false);
    if (!L.set || L.head.size < plain.head.size) {
      hero = null;
      L = plain;
    }
  }
  // The card's frame (current plan, no hero): the words refit inside it,
  // only when they keep their size and the frame stays inside the column.
  let framed = false;
  if (current && kind === "card" && !L.set) {
    const F = signLayout(k, beat, false, FRAMED);
    const end = F.sub ? F.subTop + F.sub.height : F.headTop + F.head.height;
    if (F.head.size >= L.head.size && end + FRAME_IN <= COL.bottom) {
      L = F;
      framed = true;
    }
  }
  const n = L.head.lines.length;
  // The hook's hero lands with its words, so frame 0 (the cover) is whole;
  // the hook's library object starts with the scene (enterAt + 2).
  const heroAt = kind === "hook" ? (hero && "obj" in hero ? at : at + STAG) : at + STAG * 2 + n * STAG;
  const arrowAt = at + STAG * 3 + n * STAG;
  const textEnd = L.sub ? L.subTop + L.sub.height : L.headTop + L.head.height;
  const frameBox = framed ? { x: COL.x, y: L.headTop - FRAME_IN, w: RIGHT - COL.x, h: textEnd - L.headTop + FRAME_IN * 2 } : null;
  // The slam's underline, centred under the words (no deck, no hero).
  const ulW = Math.round(Math.min(2 * (RIGHT - W / 2), Math.max(220, L.head.width * 0.72)));
  const underline = current && kind === "slam" && !L.set && !L.sub && L.headTop + L.head.height + 56 <= COL.bottom;
  return (
    <AbsoluteFill>
      {L.set && hero && "num" in hero && <NumberHero k={k} b={L.set} text={hero.num} at={heroAt} salt={beat.index} />}
      {L.set && hero && "icon" in hero && <CoinHero k={k} b={L.set} icon={hero.icon} risk={beat.risk} at={heroAt} />}
      {L.set && hero && "obj" in hero && <ObjHero look={look} beat={beat} b={L.set} id={hero.obj} at={heroAt} />}
      {frameBox && <Orn look={look} beat={beat} role="frame" w={frameBox.w} h={frameBox.h} at={at} style={{ left: frameBox.x, top: frameBox.y }} />}
      {L.label && <Kicker k={k} text={L.label} at={at} y={L.labelTop} />}
      <At x={L.col.x} y={L.headTop} w={L.col.w}>
        <Lines k={k} fit={L.head} align={L.align} at={at + STAG} />
      </At>
      {underline && <Orn look={look} beat={beat} role="underline" w={ulW} h={44} at={at + STAG * 2 + n * STAG} style={{ left: W / 2 - ulW / 2, top: L.headTop + L.head.height + 10 }} />}
      {L.sub && (
        <At x={L.col.x} y={L.subTop} w={L.col.w}>
          <Lines k={k} fit={L.sub} align={L.align} at={at + STAG * 2 + n * STAG} />
        </At>
      )}
      {L.arrow && current && <Orn look={look} beat={beat} role="pointer" w={Math.round(ARROW * 1.3)} h={Math.round(ARROW * 0.6)} at={arrowAt} style={{ left: COL.x, top: L.arrowTop }} />}
      {L.arrow && !current && (
        <At x={COL.x} y={L.arrowTop} style={arriveCss(k.f, arrowAt, 0)}>
          <svg width={ARROW} height={ARROW * 0.6} viewBox="0 0 100 60" style={{ display: "block", transform: `translateX(${((1 - arriveP(k.f, arrowAt)) * -50).toFixed(1)}px)` }}>
            <path d="M4 22 H58 V4 L96 30 L58 56 V38 H4 Z" fill={k.deep} />
          </svg>
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// ticker — the number in solid 3D, its glyphs tumbling onto the floor one
// after another; a meter for a share; the headline and deck under it.
// ---------------------------------------------------------------------------
const Ticker: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  const sym = (num.prefix.match(/[$€£¥]\s*$/) ?? [""])[0].trim();
  const lead = num.prefix.replace(/[$€£¥]\s*$/, "").trim();
  const suffix = num.suffix.trim();
  const value = parseFloat(num.number.replace(/,/g, ""));
  const share = Number.isFinite(value) ? meterShare(value, suffix) : 1;
  const text3 = numText(sym, num.number, suffix);
  const kickH = labelRoom(c.kicker);
  const capPx = Math.round(230 * look.typeScale);
  const size = text3 ? sizeFor(text3, COL.w * 0.94, capPx) : 0;
  const numH = text3 ? Math.round(cap3d() * size * ZOOM) : 0;
  const htmlNum = text3 ? null : fitOne(k, "display", `${num.prefix}${num.number}${num.suffix}`.trim(), COL.w, 200);
  const blockNumH = text3 ? numH + 60 : Math.round((htmlNum?.size ?? 0) * 1.1);
  const leadFit = lead ? fitOne(k, "copy", lead, COL.w, 46) : null;
  const leadH = leadFit ? Math.round(leadFit.size * 1.3) + 24 : 0;
  const meterH = share < 1 ? 26 + 40 : 0;
  const numBlock = leadH + blockNumH + meterH;
  const budget = COL.h - kickH - numBlock - 60;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(78 * look.typeScale), min: 40, maxLines: 2 }, Math.max(60, budget - (c.sub ? 90 : 0))) : null;
  const sub = c.sub ? fitBlock(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 3 }, Math.max(40, budget - (head ? head.height + 18 : 0))) : null;
  const textH = (head?.height ?? 0) + (sub ? sub.height + (head ? 18 : 0) : 0);
  const gap = textH ? 60 : 0;
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - numBlock - gap - textH) / 2);
  const numTop = top + leadH;
  const floorY = numTop + numH + 20;
  const textTop = numTop + blockNumH + meterH + gap;
  const b = band(0, Math.max(COL.top - 60, numTop - numH * 1.4), W, 0);
  b.h = Math.round(floorY + 40 - b.y);
  b.floor = floorY - b.y;
  // The ring (current plan): round the number's picture (the back top edge
  // to the front bottom edge), clear of the kicker, the meter and the words,
  // left of the rail; with no lead line over the number.
  const current = React.useContext(CurrentPlanContext);
  let ring: { x: number; y: number; w: number; h: number } | null = null;
  if (current && text3 && !leadFit) {
    const [lo, hi] = span3d(text3);
    // The glyphs' true extent, plus a little for the side faces a turned set
    // shows.
    const x0 = W / 2 + lo * size * ZOOM - 8;
    const x1 = W / 2 + hi * size * ZOOM + 8;
    const dz = (DEPTH * size) / 2;
    // The glyphs' bevel (kit glyph3d: ~0.02-0.035 of the size) reaches past
    // the cap height, the baseline and both faces.
    const yTop = toPx(b, 0, (cap3d() + 0.03) * size, -dz - 0.04 * size)[1];
    const yBot = toPx(b, 0, -0.03 * size, dz + 0.04 * size)[1];
    // As much side room as the rail allows (the ring's rope is ~18 px deep
    // inside its box), never less than 36 px.
    const padX = Math.min(52, RIGHT - x1, x0 - (COL.x - 30));
    const box = { x: Math.round(x0 - padX), y: Math.round(yTop - 40), w: Math.round(x1 - x0 + padX * 2), h: Math.round(yBot - yTop + 80) };
    const below = share < 1 ? numTop + blockNumH + 40 - 26 : head || sub ? textTop : COL.bottom;
    if (padX >= 36 && box.y >= COL.top + kickH && box.y + box.h <= below - 8) ring = box;
  }
  return (
    <AbsoluteFill>
      {text3 && (
        <Set3D k={k} r={b}>
          <Type3D k={k} text={text3} size={size} color={k.deep} tumble={{ at: at + STAG, stag: 2, salt: beat.index }} />
        </Set3D>
      )}
      {ring && <Orn look={look} beat={beat} role="ring" w={ring.w} h={ring.h} at={tickerLock(at)} style={{ left: ring.x, top: ring.y }} />}
      <Kicker k={k} text={c.kicker} at={at} />
      {leadFit && (
        <At x={COL.x} y={numTop - leadH} w={COL.w} style={{ display: "flex", justifyContent: "center" }}>
          <div style={{ ...typeCss(leadFit.spec, leadFit.size), color: INK, ...arriveCss(k.f, at + STAG) }}>{leadFit.text}</div>
        </At>
      )}
      {htmlNum && (
        <At x={COL.x} y={numTop} w={COL.w} style={{ display: "flex", justifyContent: "center", ...arriveCss(k.f, at + STAG, 40) }}>
          <div style={{ ...typeCss(htmlNum.spec, htmlNum.size), color: k.deep }}>{htmlNum.text}</div>
        </At>
      )}
      {share < 1 && <Meter k={k} x={COL.x} y={numTop + blockNumH + 40 - 26} w={COL.w} share={share} at={tickerLock(at)} dur={U * 2} />}
      {head && (
        <At x={COL.x} y={textTop} w={COL.w}>
          <Lines k={k} fit={head} at={at + U} />
        </At>
      )}
      {sub && (
        <At x={COL.x} y={textTop + (head ? head.height + 18 : 0)} w={COL.w}>
          <Lines k={k} fit={sub} at={at + U + STAG * 2} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// dial — a count in solid 3D: each new value drops onto the floor in place of
// the last; a row of clay beads lights in the deep colour as values land (or
// a meter fills).
// ---------------------------------------------------------------------------
const Dial: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const from = Math.round(c.count?.from ?? 0);
  const to = Math.round(c.count?.to ?? 0);
  const suffix = (c.count?.suffix ?? "").trim();
  const n = Math.abs(to - from) + 1;
  const dir = to >= from ? 1 : -1;
  const { t0, t1, stepLen, segmented } = dialPace(beat.dur, at, n);
  const idx = f < t0 ? 0 : Math.min(n - 1, Math.floor((f - t0) / stepLen));
  const t = clamp((f - t0) / Math.max(1, t1 - t0));
  const val = segmented ? from + dir * idx : Math.round(from + (to - from) * t);
  const stepAt = f < t0 ? at + STAG : segmented ? Math.ceil(t0 + idx * stepLen) : t0;
  const widest = [String(from), String(to)].sort((a, b) => b.length - a.length)[0];
  const text3 = numText("", widest, suffix);
  const shown = numText("", String(val), suffix);
  const kickH = labelRoom(c.kicker);
  const capPx = Math.round(220 * look.typeScale);
  const size = text3 ? sizeFor(text3, COL.w * 0.9, capPx) : 0;
  const numH = text3 ? Math.round(cap3d() * size * ZOOM) : Math.round(200 * 1.1);
  const Q = segmented ? Math.min(56, Math.floor((COL.w - (n - 1) * 18) / n)) : 0;
  const rowH = (segmented ? Q : 26) + 56;
  const budget = COL.h - kickH - numH - rowH - 60;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(78 * look.typeScale), min: 40, maxLines: 3 }, Math.max(60, budget)) : null;
  const gap = head ? 60 : 0;
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - numH - rowH - gap - (head?.height ?? 0)) / 2);
  const floorY = top + numH;
  const rowTop = floorY + 56;
  const headTop = rowTop + (segmented ? Q : 26) + gap;
  const b = band(0, Math.max(COL.top - 60, top - numH * 0.9), W, 0);
  b.h = Math.round(floorY + 40 - b.y);
  b.floor = floorY - b.y;
  const htmlNum = shown ? null : fitOne(k, "display", `${val}${suffix ? ` ${suffix}` : ""}`, COL.w, 200);
  return (
    <AbsoluteFill>
      {shown && (
        <Set3D k={k} r={b}>
          <Type3D k={k} text={shown} size={size} color={k.deep} tumble={{ at: stepAt, stag: 1, salt: beat.index * 7 + idx, drop: f < t0 ? 3.2 : 0.9, dur: f < t0 ? TUMBLE : 8 }} />
        </Set3D>
      )}
      <Kicker k={k} text={c.kicker} at={at} />
      {htmlNum && (
        <At x={COL.x} y={top} w={COL.w} style={{ display: "flex", justifyContent: "center", ...arriveCss(f, at + STAG, 40) }}>
          <div style={{ ...typeCss(htmlNum.spec, htmlNum.size), color: k.deep }}>{htmlNum.text}</div>
        </At>
      )}
      {segmented ? (
        Array.from({ length: n }, (_, j) => {
          const land = Math.ceil(t0 + j * stepLen);
          const x = W / 2 - (n * Q + (n - 1) * 18) / 2 + j * (Q + 18);
          const col = f >= land ? k.deep : look.set.clay;
          return (
            <At
              key={j}
              x={x}
              y={rowTop}
              w={Q}
              h={Q}
              style={{ borderRadius: "50%", background: `radial-gradient(circle at 35% 30%, ${col === k.deep ? "#ffffff66" : "#ffffffcc"} 0%, ${col} 42%, ${col} 100%)`, boxShadow: `0 ${Math.round(Q * 0.18)}px ${Math.round(Q * 0.3)}px rgba(22,23,29,0.18)`, ...arriveCss(f, at + STAG * 2 + j, 20) }}
            />
          );
        })
      ) : (
        <Meter k={k} x={COL.x} y={rowTop} w={COL.w} share={1} at={t0} dur={t1 - t0} />
      )}
      {head && (
        <At x={COL.x} y={headTop} w={COL.w}>
          <Lines k={k} fit={head} at={at + U} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// versus — the two sides above and below a clay rail on the floor, a solid
// VS standing on it; the second side arrives later.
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
  const vsH = 110;
  const lab = labelH() + 22;
  const fitSide = (body: string, room: number) => (body ? fitBlock(k, "display", body, { maxW: COL.w, base: Math.round(88 * look.typeScale), min: 38, maxLines: 4 }, Math.max(60, room)) : null);
  const aBottom = both ? mid - vsH / 2 - 70 : bottom;
  const bTop = both ? mid + vsH / 2 + 56 : top;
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
            <Lines k={k} fit={fit} at={t0 + STAG} />
          </At>
        )}
      </>
    );
  };
  const floorY = mid + vsH / 2;
  const b = band(0, floorY - 260, W, 300, 260);
  const vsSize = sizeFor("VS", 260, vsH);
  const railP = arriveP(k.f, at + STAG, U);
  // V (current plan): the pair stands on the rail either side of the VS, in
  // one treatment, between side A's words and side B's label.
  const current = React.useContext(CurrentPlanContext);
  const sideIds = current && both ? beat.objects.sides : null;
  const vsW = width3d("VS") * vsSize * ZOOM;
  const spanL: [number, number] = [COL.x, W / 2 - vsW / 2 - 24];
  const spanR: [number, number] = [W / 2 + vsW / 2 + 24, RIGHT];
  const VS_S = Math.floor(Math.min(180, (floorY - aBottom - 4) / FLOOR, (bTop - 8 - floorY) / (1 - FLOOR), spanL[1] - spanL[0], spanR[1] - spanR[0]));
  const pair = sideIds && VS_S >= 110 ? sideIds : null;
  const sideTreat = treatmentPick(saltFor(look, beat, slotItem(0)), N_TREAT);
  return (
    <AbsoluteFill>
      {both && (
        <Set3D k={k} r={b}>
          {railP > 0 && (
            <mesh position={[0, 0.06, -0.4]} scale={[(W / ZOOM + 2) * railP, 0.12, 0.5]}>
              <boxGeometry args={[1, 1, 1]} />
              <Clay color={look.set.clay} />
            </mesh>
          )}
          <Type3D k={k} text="VS" size={vsSize} color={k.deep} tumble={{ at: at + STAG * 2, stag: 3, salt: beat.index }} />
        </Set3D>
      )}
      {pair &&
        [spanL, spanR].map((sp, i) => (
          <Thing key={i} look={look} beat={beat} id={pair[i]} size={VS_S} at={i === 0 ? at + STAG * 2 : bAt + STAG} slot={slotItem(i)} variant={sideTreat} style={{ left: (sp[0] + sp[1]) / 2 - VS_S / 2, top: floorY - VS_S * FLOOR }} />
        ))}
      <Kicker k={k} text={c.kicker} at={at} />
      {hasA && side(c.left, fitA, top, aBottom, at, both)}
      {hasB && side(c.right, fitB, bTop, bottom, bAt, false)}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// gates — a list: each row's ordinal a solid numeral that drops into place,
// the item in ink beside it; the rows arrive one after another.
// ---------------------------------------------------------------------------
const Gates: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const items = c.items;
  const n = Math.max(1, items.length);
  const at = enterAt + 2;
  const { first, step } = gatesPace(beat.dur, at, n);
  const base = Math.round((n <= 1 ? 88 : n === 2 ? 76 : n === 3 ? 66 : n === 4 ? 56 : 50) * look.typeScale);
  const T = n <= 3 ? 110 : n === 4 ? 92 : 78;
  const textW = COL.w - T - 40;
  const kickH = labelRoom(c.kicker);
  const gapY = n <= 3 ? 46 : 30;
  const rowMax = Math.floor((COL.h - kickH - (n - 1) * gapY) / n);
  const fits = items.map((it) => fitBlock(k, "display", it, { maxW: textW, base, min: 30, maxLines: n <= 2 ? 4 : 2 }, Math.max(T, rowMax)));
  const rowsH = fits.map((ft) => Math.max(T, ft.height));
  const total = rowsH.reduce((a, b) => a + b, 0) + (n - 1) * gapY;
  const y0 = COL.top + kickH + Math.max(0, (COL.h - kickH - total) / 2);
  const tops: number[] = [];
  let y = y0;
  for (let j = 0; j < n; j++) {
    tops.push(y);
    y += rowsH[j] + gapY;
  }
  const b = band(0, y0 - 200, COL.x + T + 40, y - gapY + 40 - (y0 - 200), y - gapY + 40 - (y0 - 200));
  const numCap = T * 0.86;
  return (
    <AbsoluteFill>
      <Set3D k={k} r={b}>
        {items.map((_, j) => {
          const ft = fits[j];
          const lineH = ft.size * ft.spec.lh;
          const s = sizeFor(String(j + 1), T, numCap);
          const baseY = worldY(b, tops[j] + lineH / 2 + (cap3d() * s * ZOOM) / 2);
          const x = (COL.x + T / 2 - b.w / 2) / ZOOM;
          return (
            <group key={j} position={[0, baseY, 0]}>
              <Type3D k={k} text={String(j + 1)} size={s} x={x} color={k.deep} shadow={false} tumble={{ at: first + j * step, salt: beat.index * 11 + j, drop: 2.2 }} />
            </group>
          );
        })}
      </Set3D>
      <Kicker k={k} text={c.kicker} at={at} />
      {items.map((_, j) => (
        <At key={j} x={COL.x + T + 40} y={tops[j]} w={textW}>
          <Lines k={k} fit={fits[j]} at={first + j * step + STAG} />
        </At>
      ))}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// options — the question in ink, then identical rows: a frosted tile with the
// letter, the option in ink. NEUTRAL BY CONTRACT: every option is drawn the
// same at every frame (one size, one colour, one arrival on a uniform
// stagger). No 3D here: nothing may stand out.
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
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(86 * look.typeScale), min: 40, maxLines: 3 }, Math.max(60, headMax)) : null;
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
          <Lines k={k} fit={head} at={at + STAG} />
        </At>
      )}
      {items.map((_, j) => {
        const y = rowsTop + j * (rowH + gapY);
        const t0 = first + j * STAG * 2;
        return (
          <React.Fragment key={j}>
            <At x={COL.x} y={y + (rowH - T) / 2} w={T} h={T} style={{ ...plateCss(20), display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, 40), lineHeight: `${T}px`, letterSpacing: 0, ...arriveCss(k.f, t0, 20) }}>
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
// bars — solid clay columns growing out of the floor (the leader in the deep
// colour); values over them and labels under them in ink; rows of flat bars
// when labels are too long. A withheld leader's name arrives on a plate.
// ---------------------------------------------------------------------------
const Bars: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const data = c.data;
  const n = Math.max(1, data.length);
  const at = enterAt + 2;
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1e-9);
  const spec = roleOf(k, "display");
  const reveal = beat.withholdUntil;
  const first = at + U;
  const grow = clamp(Math.round(beat.dur * 0.3), U * 2, U * 3);
  const kickH = labelRoom(c.kicker);
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w, base: 42, min: 28, maxLines: 3 }) : null;
  const subH = sub ? sub.height + 56 : 0;
  const chartTop = COL.top + kickH;
  const chartH = COL.h - kickH - subH;
  const x0 = COL.x;
  const chartW = COL.w;
  const P = Math.floor(chartW / n);
  const labelsOf = (j: number) => [barLabelAt(beat, j, 0), j === beat.leader && beat.leaderLabel ? beat.leaderLabel : ""].filter(Boolean);
  const colLabel = Math.min(n <= 3 ? 40 : 34, ...data.flatMap((_, j) => labelsOf(j).map((s) => fitOne(k, "copy", s, P - 24, 40).size)));
  const columns = n <= 5 && colLabel >= 26;
  const fmt = (v: number) => {
    const s = String(Math.abs(v));
    if (/e/i.test(s)) return String(v);
    const [int, dec] = s.split(".");
    return `${v < 0 ? "-" : ""}${int.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${dec ? `.${dec}` : ""}`;
  };
  const valueOf = (v: number, g: number) => {
    if (g >= 1) return fmt(v);
    const s = String(Math.abs(v));
    const dec = s.includes(".") && !/e/i.test(s) ? s.length - s.indexOf(".") - 1 : 0;
    return fmt(parseFloat((v * g).toFixed(dec)));
  };
  const valuePx = (s: number) => Math.max(...data.map((d) => textWidth(fmt(d.value), spec.face.m, s, spec.track, true)));
  const colorOf = (j: number) => (j === beat.leader ? k.deep : look.set.clay);
  const labelEl = (j: number, one: { size: number; text: string; spec: ReturnType<typeof roleOf> }, t0: number) => {
    const named = j === beat.leader && reveal >= 0 && f >= reveal;
    if (named) return <Label k={k} text={one.text} at={reveal} maxW={chartW} size={Math.max(26, Math.round(one.size * 0.9))} role="copy" />;
    return <div style={{ ...typeCss(one.spec, one.size), color: INK, ...arriveCss(f, t0, 14) }}>{one.text}</div>;
  };
  if (columns) {
    const valSize = Math.floor(Math.min(n <= 3 ? 50 : 42, ((P - 16) * 42) / Math.max(1, valuePx(42))));
    const labelH0 = Math.ceil(colLabel * 1.3) + 34;
    const valH = Math.ceil(valSize * 1.1) + 16;
    const Hmax = Math.max(120, chartH - labelH0 - valH - 30);
    const floorY = chartTop + valH + Hmax + 20;
    const b = band(0, chartTop - 40, W, floorY + 60 - (chartTop - 40), floorY - (chartTop - 40));
    const cw = Math.min(150, Math.floor(P * 0.58)) / ZOOM;
    const depth = cw * 0.9;
    const hs = data.map((d, j) => {
      const g = arriveP(f, first + j * STAG, grow);
      const target = Math.max(30, Math.round((Math.abs(d.value) / max) * Hmax));
      return { g, hW: (target * g) / (ZOOM * Math.cos(EL)) };
    });
    return (
      <AbsoluteFill>
        <Set3D k={k} r={b}>
          {data.map((_, j) => {
            const x = (x0 + j * P + P / 2 - W / 2) / ZOOM;
            const { g, hW } = hs[j];
            if (g <= 0) return null;
            return (
              <React.Fragment key={j}>
                <mesh position={[x, hW / 2, 0]} scale={[cw, Math.max(0.001, hW), depth]}>
                  <boxGeometry args={[1, 1, 1]} />
                  <Clay color={colorOf(j)} />
                </mesh>
                <Shadow x={x} z={0.05} w={cw * 1.6} d={depth * 2.2} opacity={0.3 * g} />
              </React.Fragment>
            );
          })}
        </Set3D>
        <Kicker k={k} text={c.kicker} at={at} />
        {data.map((d, j) => {
          const t0 = first + j * STAG;
          const { g, hW } = hs[j];
          const label = fitOne(k, "copy", barLabelAt(beat, j, f), P - 24, colLabel);
          const [, topPx] = toPx(b, 0, hW, -depth / 2);
          return (
            <React.Fragment key={j}>
              <At x={x0 + j * P} y={topPx - valH} w={P} h={valH} style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 12, boxSizing: "border-box", visibility: g > 0 ? "visible" : "hidden" }}>
                <div style={{ ...typeCss(spec, valSize), fontVariantNumeric: "tabular-nums", color: j === beat.leader ? k.deep : INK }}>{valueOf(d.value, g)}</div>
              </At>
              <At x={x0 + j * P} y={floorY + 30} w={P} style={{ display: "flex", justifyContent: "center" }}>
                {labelEl(j, label, t0)}
              </At>
            </React.Fragment>
          );
        })}
        {sub && (
          <At x={COL.x} y={COL.bottom - sub.height} w={COL.w}>
            <Lines k={k} fit={sub} color={INK} at={at + U * 2} />
          </At>
        )}
      </AbsoluteFill>
    );
  }
  const m = n <= 2 ? { bh: 58, label: 46, val: 50, gap: 40 } : n === 3 ? { bh: 52, label: 42, val: 46, gap: 32 } : n === 4 ? { bh: 44, label: 38, val: 42, gap: 24 } : { bh: 36, label: 32, val: 36, gap: 16 };
  const valW = valuePx(m.val) + 30;
  const reach = chartW - valW;
  const rowH = m.label * 1.3 + 12 + m.bh;
  const total = n * rowH + (n - 1) * m.gap;
  let y = chartTop + Math.max(0, (chartH - total) / 2);
  return (
    <AbsoluteFill>
      <Kicker k={k} text={c.kicker} at={at} />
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
            {len > 0 && <At x={x0} y={barTop} w={len} h={m.bh} style={{ borderRadius: m.bh / 4, background: colorOf(j), boxShadow: `0 ${Math.round(m.bh * 0.3)}px ${Math.round(m.bh * 0.5)}px rgba(22,23,29,0.16)` }} />}
            <At x={x0 + len + 18} y={barTop + m.bh / 2 - m.val * 0.6} style={{ ...typeCss(spec, m.val), fontVariantNumeric: "tabular-nums", color: j === beat.leader ? k.deep : INK, visibility: g > 0 ? "visible" : "hidden" }}>
              {valueOf(d.value, g)}
            </At>
          </React.Fragment>
        );
      })}
      {sub && (
        <At x={COL.x} y={COL.bottom - sub.height} w={COL.w}>
          <Lines k={k} fit={sub} at={at + U * 2} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// icon — a solid coin rolls in and stands facing the camera; the subject's
// icon is drawn on its face in plate white (a risk: an ink coin).
// ---------------------------------------------------------------------------
const SHAPES = ["bolt", "node", "globe"];

const Icon: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const D = 340;
  const ICON = Math.round(D * 0.48);
  const pool = SHAPES.filter((d) => d !== beat.icon);
  const from = pool[Math.floor(hash(look.kindSalt + 3, beat.index) * pool.length) % pool.length];
  const kickH = labelRoom(c.kicker);
  const budget = COL.h - kickH - D - 80;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(86 * look.typeScale), min: 40, maxLines: 3 }, Math.max(60, budget - (c.sub ? 110 : 0))) : null;
  const sub = c.sub ? fitBlock(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 3 }, Math.max(40, budget - (head ? head.height + 18 : 0))) : null;
  const textH = (head?.height ?? 0) + (sub ? sub.height + (head ? 18 : 0) : 0);
  const gap = textH ? 70 : 0;
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - D - gap - textH) / 2);
  const floorY = top + D + 10;
  const textTop = floorY + gap;
  const b = band(0, top - 200, W, floorY + 40 - (top - 200), floorY - (top - 200));
  const R = D / 2 / ZOOM;
  const thick = 0.42;
  const land = at + TUMBLE;
  // The coin rolls in from the side and stands up facing the camera.
  const p = arriveP(k.f, at, TUMBLE);
  const roll = (1 - p) * look.side * 3.2;
  const x = -(1 - p) * look.side * 4.2;
  const [cx, cy] = toPx(b, 0, R, thick / 2);
  const coin = beat.risk ? INK : k.deep;
  // I (current plan): the library object stands where the coin would, its
  // box's floor on the coin's floor; dots beside it.
  const current = React.useContext(CurrentPlanContext);
  const main = current ? beat.objects.main : null;
  if (main) {
    const S = 380;
    const oTop = floorY - S * FLOOR;
    return (
      <AbsoluteFill>
        <Thing look={look} beat={beat} id={main} size={S} at={at} slot={SLOT_MAIN} style={{ left: W / 2 - S / 2, top: oTop }} />
        <Orn look={look} beat={beat} role="accent" w={110} h={110} at={at + TUMBLE} style={{ left: W / 2 + S * 0.36, top: Math.max(top, oTop + 20) }} />
        <Kicker k={k} text={c.kicker} at={at} />
        {head && (
          <At x={COL.x} y={textTop} w={COL.w}>
            <Lines k={k} fit={head} at={at + U} />
          </At>
        )}
        {sub && (
          <At x={COL.x} y={textTop + (head ? head.height + 18 : 0)} w={COL.w}>
            <Lines k={k} fit={sub} at={at + U + STAG * 2} />
          </At>
        )}
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill>
      <Set3D k={k} r={b}>
        {k.f >= at && (
          <>
            <mesh position={[x, R, 0]} rotation={[Math.PI / 2, 0, roll]}>
              <cylinderGeometry args={[R, R, thick, 64]} />
              <Clay color={coin} />
            </mesh>
            <Shadow x={x} w={R * 2.4} d={thick * 4} opacity={0.32} />
          </>
        )}
      </Set3D>
      <Kicker k={k} text={c.kicker} at={at} />
      {k.f >= land && (
        <At x={cx - ICON / 2} y={cy - ICON / 2} w={ICON} h={ICON}>
          <IconMorph from={from} to={beat.icon} color={PLATE} strokeWidth={2.8} start={land} dur={U * 2} size={ICON} />
        </At>
      )}
      {head && (
        <At x={COL.x} y={textTop} w={COL.w}>
          <Lines k={k} fit={head} at={at + U} />
        </At>
      )}
      {sub && (
        <At x={COL.x} y={textTop + (head ? head.height + 18 : 0)} w={COL.w}>
          <Lines k={k} fit={sub} at={at + U + STAG * 2} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the sourced sentence in ink on a frosted card, a solid quote
// mark at its corner (never a balloon: nobody is shown saying it); the
// source on a plate under it.
// ---------------------------------------------------------------------------
const Excerpt: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const kickH = labelRoom(c.kicker);
  const viaH = c.via ? labelH() + 34 : 0;
  const padX = 50;
  const padY = 50;
  const Qs = 110;
  const textW = COL.w - padX * 2;
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: textW, base: 36, min: 26, maxLines: 3 }) : null;
  const headMax = COL.h - kickH - viaH - Qs * 0.5 - padY * 2 - (sub ? sub.height + 24 : 0) - 40;
  const head = fitBlock(k, "copy", c.head, { maxW: textW, base: Math.round(64 * look.typeScale), min: 32, maxLines: 7 }, headMax);
  const cardH = Math.round(Qs * 0.4 + padY * 2 + head.height + (sub ? sub.height + 24 : 0));
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - viaH - cardH) / 2);
  return (
    <AbsoluteFill>
      <Kicker k={k} text={c.kicker} at={at} />
      <At x={COL.x} y={top} w={COL.w} h={cardH} style={{ ...plateCss(28), ...arriveCss(k.f, at, 40) }} />
      <At x={COL.x + padX - 6} y={top - Qs * 0.42} style={arriveCss(k.f, at + STAG * 2, 30)}>
        <svg width={Qs} height={Qs * 0.8} viewBox="0 0 100 80" style={{ display: "block", overflow: "visible", filter: "drop-shadow(0 8px 10px rgba(22,23,29,0.18))" }}>
          <path d="M4 42 Q4 6 42 2 V20 Q24 24 24 40 H44 V78 H4 Z M54 42 Q54 6 92 2 V20 Q74 24 74 40 H94 V78 H54 Z" fill={k.deep} />
        </svg>
      </At>
      <At x={COL.x + padX} y={top + padY + Qs * 0.4} w={textW}>
        <Lines k={k} fit={head} at={at + STAG} />
        {sub && <Lines k={k} fit={sub} at={at + STAG * 3} style={{ marginTop: 24 }} />}
      </At>
      {c.via && <Kicker k={k} text={`VIA ${c.via}`} at={arrived(at + STAG) + STAG} y={top + cardH + 30} right />}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action on a solid button in the deep colour that
// drops onto the floor square to the camera, then presses in twice.
// ---------------------------------------------------------------------------
const Stamp: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const hasCard = Boolean(c.head || c.sub);
  const boxAt = hasCard ? at + U : at;
  const land = stampLand(at, hasCard);
  const A0 = 90;
  const padX = 56;
  const badge = c.badge ? fitRole(k, "display", c.badge, { maxW: COL.w - padX * 2 - A0 - 30, base: hasCard ? 72 : 86, min: 34, maxLines: 3 }) : null;
  const pillH = badge ? Math.max(A0, badge.height) + 80 : 0;
  const pillW = badge ? Math.min(COL.w + 40, badge.width + A0 + 30 + padX * 2) : 0;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(86 * look.typeScale), min: 36, maxLines: 4 }, COL.h * 0.38) : null;
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w, base: 42, min: 28, maxLines: 3 }) : null;
  const cardH = (head?.height ?? 0) + (sub ? sub.height + (head ? 18 : 0) : 0);
  const gap = cardH && badge ? 90 : 0;
  const top = COL.top + Math.max(0, (COL.h - cardH - gap - pillH - 40) / 2);
  const pillTop = top + cardH + gap;
  const floorY = pillTop + pillH + 10;
  const b = band(0, pillTop - 300, W, floorY + 60 - (pillTop - 300), floorY - (pillTop - 300));
  const wW = pillW / ZOOM;
  const hW = pillH / ZOOM / Math.cos(EL);
  const depth = 0.5;
  const geo = React.useMemo(() => (badge ? slabGeometry(wW, hW, depth, hW / 2) : null), [badge, wW, hW]);
  // Drop (no spin: the type rides the face), then two presses.
  const p = arriveP(k.f, boxAt, TUMBLE);
  const dropY = (1 - p) * (1 - p) * 4;
  const press = (t: number) => (k.f >= t && k.f < t + 10 ? Math.sin(((k.f - t) / 10) * Math.PI) : 0);
  const pz = -0.16 * Math.max(press(land + U), press(land + U * 3));
  const [, faceY] = toPx(b, 0, hW / 2 + dropY, depth / 2 + pz);
  const [, restY] = toPx(b, 0, hW / 2, depth / 2);
  return (
    <AbsoluteFill>
      {geo && k.f >= boxAt && (
        <Set3D k={k} r={b}>
          <mesh geometry={geo} position={[0, hW / 2 + dropY, pz]}>
            <Clay color={k.deep} />
          </mesh>
          <Shadow x={0} w={wW * 1.15} d={depth * 3} opacity={0.3 * p} />
        </Set3D>
      )}
      {head && (
        <At x={COL.x} y={top} w={COL.w}>
          <Lines k={k} fit={head} at={at} />
        </At>
      )}
      {sub && (
        <At x={COL.x} y={top + (head ? head.height + 18 : 0)} w={COL.w}>
          <Lines k={k} fit={sub} at={at + STAG * 2} />
        </At>
      )}
      {badge && k.f >= boxAt && (
        <At x={W / 2 - pillW / 2} y={restY - pillH / 2} w={pillW} h={pillH} style={{ transform: `translateY(${(faceY - restY).toFixed(1)}px)`, display: "flex", alignItems: "center", paddingLeft: padX, gap: 30, boxSizing: "border-box" }}>
          <svg width={A0} height={A0 * 0.6} viewBox="0 0 100 60" style={{ display: "block", flexShrink: 0 }}>
            <path d="M4 22 H58 V4 L96 30 L58 56 V38 H4 Z" fill={PLATE} />
          </svg>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {badge.lines.map((ln, i) => (
              <div key={i} style={{ ...typeCss(badge.spec, badge.size), color: PLATE }}>
                {ln}
              </div>
            ))}
          </div>
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// reveal — a clay plinth on the floor; the withheld mark sits over it until
// it bursts into dots that settle as the letter (engine/fx ParticleMorph),
// and the letter, solid, drops onto the plinth.
// ---------------------------------------------------------------------------
const Reveal: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const letter = beat.answerLetter;
  const land = revealLand(at, Boolean(letter));
  const dropAt = land - TUMBLE;
  const S = 380;
  const spec = roleOf(k, "display");
  const kickH = labelRoom(c.kicker);
  const setH = letter ? S + 60 : 0;
  const budget = COL.h - kickH - setH;
  const head = c.head ? fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(98 * look.typeScale), min: 44, maxLines: 4 }, Math.max(60, budget - (c.sub ? 110 : 0))) : null;
  const sub = c.sub ? fitBlock(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 3 }, Math.max(40, budget - (head ? head.height + 18 : 0))) : null;
  const textH = (head?.height ?? 0) + (sub ? sub.height + (head ? 18 : 0) : 0);
  const top = COL.top + kickH + Math.max(0, (COL.h - kickH - setH - textH) / 2);
  const floorY = top + S;
  const textTop = top + setH;
  const b = band(0, top - 160, W, floorY + 40 - (top - 160), floorY - (top - 160));
  const plinthH = 0.9;
  const plinthR = 1.25;
  const letterCap = 190;
  const ls = letter ? sizeFor(letter, 260, letterCap) : 0;
  const markSize = Math.round(150);
  const wSize = Math.floor(Math.min(110, (240 * 100) / Math.max(1, textWidth(WITHHELD, spec.face.m, 100, 0, true))));
  const [mx, my] = toPx(b, 0, plinthH + (letterCap / ZOOM) * 0.55);
  const pIn = arriveP(f, at, U);
  return (
    <AbsoluteFill>
      {letter && (
        <Set3D k={k} r={b}>
          <mesh position={[0, (plinthH / 2) * pIn, 0]} scale={[1, Math.max(0.001, pIn), 1]}>
            <cylinderGeometry args={[plinthR, plinthR * 1.06, plinthH, 64]} />
            <Clay color={look.set.clay} />
          </mesh>
          <Shadow x={0} w={plinthR * 3} d={plinthR * 2} opacity={0.3 * pIn} />
          <group position={[0, plinthH * pIn, 0]}>
            <Type3D k={k} text={letter} size={ls} color={k.deep} shadow={false} tumble={{ at: dropAt, salt: beat.index, drop: 3.6 }} />
          </group>
        </Set3D>
      )}
      <Kicker k={k} text={c.kicker} at={at} />
      {letter && f < dropAt && (
        <At x={mx - 150} y={my - 150} w={300} h={300} style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
          {f < at + 8 ? (
            <div style={{ ...typeCss(spec, wSize), color: INK, ...arriveCss(f, at + STAG, 20) }}>{WITHHELD}</div>
          ) : (
            <ParticleMorph from={WITHHELD} to={letter} face={spec.face.key} size={markSize} colors={[INK, k.deep]} start={at + 8} dur={Math.max(6, dropAt - at - 8)} seed={beat.index * 101 + 7} width={300} height={300} />
          )}
        </At>
      )}
      {head && (
        <At x={COL.x} y={textTop} w={COL.w}>
          <Lines k={k} fit={head} at={letter ? land : at + STAG} />
        </At>
      )}
      {sub && (
        <At x={COL.x} y={textTop + (head ? head.height + 18 : 0)} w={COL.w}>
          <Lines k={k} fit={sub} at={(letter ? land : at + STAG) + STAG * 2} />
        </At>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// logo — the channel's name big in ink at the column's optical centre; the
// handle on a plate under it.
// ---------------------------------------------------------------------------
const Logo: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const at = enterAt + 2;
  const fit = fitBlock(k, "display", CHANNEL_NAME, { maxW: COL.w, base: Math.round(140 * look.typeScale), min: 60, maxLines: 2 });
  const handle = beat.content.handle;
  const hH = handle ? labelH(40) + 40 : 0;
  const top = COL.top + Math.max(0, Math.round((COL.h - fit.height - hH) * 0.4));
  return (
    <AbsoluteFill>
      <At x={COL.x} y={top} w={COL.w}>
        <Lines k={k} fit={fit} align="center" at={at + STAG} />
      </At>
      {handle && (
        <At x={COL.x} y={top + fit.height + 30} w={COL.w} style={{ display: "flex", justifyContent: "center" }}>
          <Label k={k} text={handle} at={logoName(at)} maxW={COL.w} size={40} role="copy" />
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

