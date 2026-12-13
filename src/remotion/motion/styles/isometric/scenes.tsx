// styles/isometric/scenes.tsx — one renderer per beat kind for Isometric.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, the answer letter (the engine's WITHHELD mark until the
// reveal), list ordinals, option letters, the channel name, the engine's
// alert label and this style's two chrome words (VIA, VS). It chooses only
// HOW to show them — never copy, numbers or verdicts. Blocks, towers, slabs
// and stairs are shapes, never words.
//
// LAYOUT: a left-aligned column on the floor. Type stands upright (never
// projected); display type is extruded along the iso axis; plates are
// upright slabs; data are blocks.
//
// OBJECTS (art.tsx): the column is a centred flex column, so free room is
// computed from the fitted heights and an object is added only when that
// room holds it. The hook's hero: a stack hook's cube stack becomes the
// hero, else a row under the words (or under the slab), right-aligned left
// of the rail. The icon's object takes the toy tile's place. List rows: an
// object at each row's right end when every row keeps its words, else it
// takes the ordinal tile's place and the ordinal is a toy badge on its
// corner. Versus sides: at each plate's right end, both or neither, the
// body narrowed only at the same size. Under the current planner, the
// scene's one library ornament: a slam with no deck gets a floor-line
// underline, a ticker whose board leaves room a cube accent. Legacy renders
// keep every old mark.
import React from "react";
import { IconMorph, ParticleMorph, SplitFlap, flapSpec, splitFlapLockAt } from "../../engine/fx";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { WITHHELD, barLabelAt } from "../../engine/plan";
import { hash } from "../../engine/rng";
import { ALERT_LABEL, CHANNEL_NAME, SAFE } from "../../engine/safe";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import { textWidth } from "../../engine/text";
import type { Beat, BeatKind, SceneCtx as EngineCtx } from "../../engine/types";
import {
  BOUNCE,
  Block,
  C30,
  COL,
  Column,
  Drop,
  Kicker,
  Lines,
  Prism,
  S30,
  STAG,
  Slab,
  U,
  bounce,
  clamp,
  decimalsOf,
  depthFor,
  dropping,
  extrude,
  fitBlock,
  fitOne,
  fitRole,
  formatLike,
  formatValue,
  keyWordIndex,
  lin,
  numShape,
  roleOf,
  typeCss,
  useKit,
  type Fitted,
  type Kit,
} from "./kit";
import { IsoObject, art } from "./art";
import { NEUTRAL_TOY, PLATE, PLATE_INK, PLATE_SOFT, TOY_INK, shadeOf, type IsoLook } from "./look";

type Ctx = EngineCtx<IsoLook>;

const LETTERS = "ABCD";

// ---------------------------------------------------------------------------
// The object library
// ---------------------------------------------------------------------------
const OrnArt = art.Ornament;
const N_TREAT = art.treatments.length;
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
/** A right-aligned row's margin from the column's right edge to the rail. */
const RAIL_GAP = COL.x + COL.w - RIGHT;
const saltFor = (look: IsoLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);
/** Gap above an object row and beside an object, px. */
const OBJ_GAP = 30;

/** Below this size a floor tile's printed icon reads as a diamond: small
 * objects draw extruded or as a cube. */
const SMALL = 150;
/** The treatment for an object of `size` px at salt `sl`. */
const treatFor = (sl: number, size: number) => (size < SMALL ? 1 + treatmentPick(sl, 2) : treatmentPick(sl, N_TREAT));

/** A library object in a size x size box, a flex item (the scene places
 * it). `salt` overrides the slot's (a list draws every row alike);
 * `onPlate` when it stands on a white plate. */
const Thing: React.FC<{ look: IsoLook; beat: Beat; id: string; size: number; at: number; slot: number; variant?: number; salt?: number; onPlate?: boolean; style?: React.CSSProperties }> = ({ look, beat, id, size, at, slot, variant, salt, onPlate, style }) => {
  const sl = salt ?? saltFor(look, beat, slot);
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0, pointerEvents: "none", ...style }}>
      <IsoObject look={look} id={id} size={size} variant={variant ?? treatFor(sl, size)} at={at} salt={sl} risk={beat.risk} onPlate={onPlate} />
    </div>
  );
};

/** The largest square (lo..hi px) beside a run of consecutive rows, right of
 * the run's widest row in a box innerW wide; null when none fits. Rows are
 * {y, h, w} from the box's top; the lowest of equal squares wins. */
function holeBeside(rows: { y: number; h: number; w: number }[], innerW: number, lo: number, hi: number): { s: number; y: number } | null {
  let best: { s: number; y: number } | null = null;
  for (let i = 0; i < rows.length; i++) {
    let wmax = 0;
    for (let j = i; j < rows.length; j++) {
      wmax = Math.max(wmax, rows[j].w);
      const top = rows[i].y;
      const bot = rows[j].y + rows[j].h;
      const s = Math.floor(Math.min(hi, innerW - wmax - OBJ_GAP, bot - top));
      if (s >= lo && (!best || s >= best.s)) best = { s, y: top + (bot - top - s) / 2 };
    }
  }
  return best;
}

/** The scene's one library ornament in a w x h box. */
const Orn: React.FC<{ look: IsoLook; beat: Beat; role: OrnamentRole; w: number; h: number; at: number; style?: React.CSSProperties }> = ({ look, beat, role, w, h, at, style }) => {
  const sl = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <div style={{ position: "relative", width: w, height: h, flexShrink: 0, pointerEvents: "none", ...style }}>
      <OrnArt look={look} role={role} w={w} h={h} variant={variantPick(sl, art.ornaments[role])} at={at} salt={sl} />
    </div>
  );
};

/** The largest object (lo..hi px) a row under the content takes, with its
 * gap, from the room `used` leaves in the column; 0 when it does not fit. */
const rowObject = (used: number, lo: number, hi: number) => {
  const s = Math.floor(Math.min(hi, COL.h - used - OBJ_GAP - 12));
  return s >= lo ? s : 0;
};

// Landing times, scene-local, shared with the sound cues (index.ts). `at` is
// the scene's first frame of entrance (enterAt + 2).
/** ticker: the frame the last flap card locks. */
export const tickerSettle = (dur: number, at: number, number: string) => at + splitFlapLockAt(dur, number);
/** versus: the frame the second plate lands. */
export const versusSecond = (dur: number, at: number) => at + clamp(Math.round(dur * 0.22), U + 4, U * 4);
/** gates: first block and the gap between blocks (the last lands by ~40%). */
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
/** stamp: the frame the button lands. */
export const stampLand = (at: number, hasCard: boolean) => (hasCard ? at + U + STAG * 2 : at + STAG);
/** reveal: the frame the dots settle into the answer letter. */
export const revealLand = (at: number, letter: boolean) => (letter ? at + U * 3 : at + STAG);
/** logo: the frame the channel name lands. */
export const logoName = (at: number) => at + 8;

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
/** The extrusion colour for display type on the floor: a toy's own colour on
 * a bold floor, its shaded side on a pastel one. */
const exOf = (k: Kit, i = 0) => (k.look.floor.bold ? k.look.toys[i] : shadeOf(k.look.toys[i], "right"));

/** Horizontal room an extrusion of `depth` px needs. */
const exW = (depth: number) => Math.ceil(depth * C30) + 2;
/** Vertical room an extrusion of `depth` px needs. */
const exH = (depth: number) => Math.ceil(depth * S30 + depth * 0.35) + 2;

/** A slab placed in the column: on a left-falling look it is pushed right by
 * its extrusion so the side stays inside the column. */
const Placed: React.FC<{ k: Kit; depth: number; style?: React.CSSProperties; children?: React.ReactNode }> = ({ k, depth, style, children }) => (
  <div style={{ position: "relative", marginLeft: k.look.side < 0 ? exW(depth) : 0, marginBottom: exH(depth), ...style }}>{children}</div>
);

/** The deck: copy in the soft ink. */
const Deck: React.FC<{ k: Kit; text: string; at: number; maxW?: number; style?: React.CSSProperties }> = ({ k, text, at, maxW = COL.w, style }) => {
  if (!text) return null;
  const fit = fitRole(k, "copy", text, { maxW, base: 48, min: 32, maxLines: 3 });
  return <Lines k={k} fit={fit} color={k.soft} at={at} style={style} />;
};

/** A scene's label: a kicker, or for an alert the label on a toy block. */
const Label: React.FC<{ k: Kit; text: string; at: number; alert: boolean; color?: string; style?: React.CSSProperties }> = ({ k, text, at, alert, color, style }) => {
  if (!text) return null;
  if (!alert) return <Kicker k={k} text={text} at={at} color={color} style={style} />;
  const one = fitOne(k, "kicker", text, COL.w - 80, 36);
  const toy = k.look.toys[0];
  return (
    <div style={{ display: "flex", ...style, ...dropping(k.f, at, U, 50) }}>
      <div style={{ ...typeCss(one.spec, one.size), color: TOY_INK, background: toy, padding: "10px 24px 8px", boxShadow: `${k.look.side * 8}px 8px 0 0 ${shadeOf(toy, "right")}` }}>{one.text}</div>
    </div>
  );
};

/** A tower of cubes, stacked bottom-up, each dropping onto the last. */
const CubeStack: React.FC<{ k: Kit; s: number; count: number; at: number }> = ({ k, s, count, at }) => {
  const W = 2 * s * C30;
  const H = s + count * s;
  return (
    <div style={{ position: "relative", width: W, height: H }}>
      {Array.from({ length: count }, (_, j) => {
        const top = H - 2 * s - j * s;
        return <Drop key={j} f={k.f} at={at + j * STAG} h={140} style={{ position: "absolute", left: 0, top }}>
          <Prism w={s} d={s} h={s} color={k.look.toys[j % 3]} />
        </Drop>;
      })}
    </div>
  );
};

/** Three blocks side by side, each a step taller: the way up. */
const Stairs: React.FC<{ k: Kit; s: number; at: number }> = ({ k, s, at }) => {
  const gap = Math.round(s * 0.35);
  const W = 3 * 2 * s * C30 + 2 * gap;
  const H = s + 3 * s;
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap, width: W, height: H, flexShrink: 0 }}>
      {[0, 1, 2].map((j) => (
        <Drop key={j} f={k.f} at={at + j * STAG} h={110} style={{ flexShrink: 0 }}>
          <Prism w={s} d={s} h={(j + 1) * s} color={k.look.toys[j % 3]} />
        </Drop>
      ))}
    </div>
  );
};

/** A row of cubes along the screen's x (the dial's count, the logo's mark). */
const CubeRow: React.FC<{ k: Kit; s: number; colors: string[]; ats: (number | null)[]; gap?: number }> = ({ k, s, colors, ats, gap = 10 }) => {
  const W = 2 * s * C30;
  return (
    <div style={{ display: "flex", gap, height: 2 * s, alignItems: "flex-end" }}>
      {colors.map((c, j) => {
        const t = ats[j];
        if (t === null || k.f < t) return <div key={j} style={{ width: W, height: 2 * s, flexShrink: 0 }} />;
        return <Drop key={j} f={k.f} at={t} h={120} style={{ flexShrink: 0 }}>
          <Prism w={s} d={s} h={s} color={c} />
        </Drop>;
      })}
    </div>
  );
};

/** A horizontal meter as a slab: the track in grey, the fill a toy slab. */
const Meter: React.FC<{ k: Kit; W: number; share: number; at: number; dur: number }> = ({ k, W, share, at, dur }) => {
  const g = clamp(lin(k.f, at, dur));
  const e = BOUNCE(g);
  const H = 30;
  const fillW = Math.max(0, Math.min(W, W * share * e));
  return (
    <Placed k={k} depth={12}>
      <Drop f={k.f} at={at - 4} style={{ position: "relative", width: W, height: H }}>
        <Slab k={k} W={W} H={H} depth={12} face={NEUTRAL_TOY} sides={NEUTRAL_TOY} />
        {fillW >= 2 && (
          <div style={{ position: "absolute", left: 0, top: 0 }}>
            <Slab k={k} W={fillW} H={H} depth={12} face={k.look.toys[0]} sides={k.look.toys[0]} />
          </div>
        )}
      </Drop>
    </Placed>
  );
};

/** Height of a kicker row. */
const KICK_H = 64;

// ---------------------------------------------------------------------------
// hook / slam / card / payoff
// ---------------------------------------------------------------------------
const SignScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const kind = beat.kind;
  // H: only the hook's hero (this style has no accent slot).
  const hero = current && kind === "hook" ? beat.objects.main : null;
  const at = enterAt + 2;
  const label = kind === "hook" ? (beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "") : c.kicker;
  const alertish = (kind === "hook" && beat.alert) || (kind === "card" && beat.tone === "alert");
  const base = Math.round({ hook: 146, slam: 168, card: 100, payoff: 124 }[kind as "hook" | "slam" | "card" | "payoff"] * look.typeScale);
  const plate = kind === "card" || (kind === "hook" && look.hookBase === "slab");
  const stack = kind === "hook" && look.hookBase === "stack";
  const D = 20;
  const padX = plate ? 46 : 0;
  const padY = plate ? 40 : 0;
  const ex = plate ? 0 : depthFor(k, base);
  const W = plate ? COL.w - exW(D) : COL.w;
  const innerW = W - padX * 2 - exW(ex);
  const stairs = kind === "payoff" ? 40 : 0;
  const stairsW = stairs ? Math.ceil(6 * stairs * C30 + 2 * Math.round(stairs * 0.35)) + 30 : 0;
  const subFit = c.sub ? fitRole(k, "copy", c.sub, { maxW: innerW - stairsW, base: kind === "card" ? 44 : 50, min: 30, maxLines: 3 }) : null;
  const inLabel = kind === "card" && Boolean(label);
  const labelH = label ? KICK_H + 10 : 0;
  const stackH = stack ? 190 : 0;
  const subH = subFit ? Math.max(subFit.height, stairs ? 4 * stairs : 0) + 36 : stairs ? 4 * stairs + 36 : 0;
  const headMaxH = COL.h - labelH - subH - padY * 2 - stackH - (plate ? exH(D) : exH(ex)) - 20;
  const head = fitBlock(k, "display", c.head, { maxW: innerW, base, min: 44, maxLines: 5 }, headMaxH);
  const key = kind === "slam" ? keyWordIndex(c.head) : -1;
  const headAt = at + (label ? STAG : 0) + (stack ? STAG * 2 : 0);
  const deckAt = headAt + head.lines.length * STAG + 6;

  if (plate) {
    const kickH = inLabel ? KICK_H : 0;
    const H = Math.ceil(padY * 2 + kickH + head.height + (subFit ? subFit.height + 22 : 0));
    // H on a slab: beside a run of short lines inside the slab (the words
    // never move), else a row under the slab when the column has room.
    const lineH = head.size * head.spec.lh;
    const rows = [
      ...head.lines.map((_, i) => ({ y: i * lineH, h: lineH, w: head.widths[i] })),
      ...(subFit ? subFit.lines.map((_, i) => ({ y: head.height + 22 + i * subFit.size * subFit.spec.lh, h: subFit.size * subFit.spec.lh, w: subFit.widths[i] })) : []),
    ];
    const hole = hero ? holeBeside(rows, innerW, 150, 240) : null;
    const usedP = (!inLabel && label ? labelH + 26 : 0) + H + exH(D);
    const heroP = hero && !hole ? rowObject(usedP, 150, 240) : 0;
    return (
      <Column align="left" gap={26}>
        {!inLabel && <Label k={k} text={label} at={at} alert={Boolean(alertish)} />}
        <Placed k={k} depth={D}>
          <Drop f={k.f} at={at} h={120}>
            <Slab k={k} W={W} H={H} depth={D} face={PLATE} sides={look.toys[0]} radius={4}>
              <div style={{ padding: `${padY}px ${padX}px`, display: "flex", flexDirection: "column", gap: 0 }}>
                {inLabel && <Label k={k} text={label} at={at + STAG} alert={Boolean(alertish)} color={PLATE_INK} style={{ height: KICK_H - 12, marginBottom: 12 }} />}
                <Lines k={k} fit={head} color={PLATE_INK} at={headAt} />
                {subFit && <Lines k={k} fit={subFit} color={PLATE_SOFT} at={deckAt} style={{ marginTop: 22 }} />}
              </div>
              {hole && hero && <Thing look={look} beat={beat} id={hero} size={hole.s} at={at} slot={SLOT_MAIN} onPlate style={{ position: "absolute", left: padX + innerW - hole.s, top: padY + kickH + hole.y }} />}
            </Slab>
          </Drop>
        </Placed>
        {heroP > 0 && hero && <Thing look={look} beat={beat} id={hero} size={heroP} at={at} slot={SLOT_MAIN} style={{ alignSelf: "flex-end", marginRight: RAIL_GAP, marginTop: OBJ_GAP - 26 }} />}
      </Column>
    );
  }

  // A stack hook's hero takes the cube stack's place (its box, 176 px);
  // a bare hook's goes in a row under the words when there is room.
  const used = (stack ? 206 : 0) + (label ? KICK_H + 24 : 0) + head.height + exH(ex) + (subFit ? 40 + subFit.height : 0);
  const heroRow = hero && !stack ? rowObject(used, 150, 240) : 0;
  // A slam with no deck: a floor-line underline under its words.
  const ulW = Math.round(Math.min(560, head.width));
  const underline = current && kind === "slam" && !subFit && COL.h - used >= 28 + 40 + 12;
  return (
    <Column align="left" gap={0}>
      {stack &&
        (hero ? (
          <Thing look={look} beat={beat} id={hero} size={176} at={at} slot={SLOT_MAIN} style={{ marginBottom: 30 }} />
        ) : (
          <div style={{ marginBottom: 30, marginLeft: look.side < 0 ? 0 : 6 }}>
            <CubeStack k={k} s={44} count={3} at={at} />
          </div>
        ))}
      {label && <Label k={k} text={label} at={at + (stack ? STAG * 2 : 0)} alert={Boolean(alertish)} style={{ marginBottom: 24 }} />}
      <Lines k={k} fit={head} color={k.ink} at={headAt} extrudeColor={exOf(k)} keyWord={key} keyToy={look.toys[1]} style={{ marginLeft: look.side < 0 ? exW(ex) : 0 }} />
      {kind === "payoff" ? (
        <div style={{ display: "flex", alignItems: "flex-end", gap: 30, marginTop: 40 }}>
          <Stairs k={k} s={stairs} at={deckAt} />
          {subFit && <Lines k={k} fit={subFit} color={k.soft} at={deckAt + STAG * 2} />}
        </div>
      ) : (
        subFit && <Lines k={k} fit={subFit} color={k.soft} at={deckAt} style={{ marginTop: 40 }} />
      )}
      {underline && <Orn look={look} beat={beat} role="underline" w={ulW} h={40} at={deckAt} style={{ marginTop: 28, marginLeft: look.side < 0 ? exW(ex) : 0 }} />}
      {heroRow > 0 && hero && <Thing look={look} beat={beat} id={hero} size={heroRow} at={at} slot={SLOT_MAIN} style={{ alignSelf: "flex-end", marginRight: RAIL_GAP, marginTop: OBJ_GAP }} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// ticker — the number on a row of flap tiles (toy blocks), counting up and
// locking left to right; a slab meter for a share.
// ---------------------------------------------------------------------------
const Ticker: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  const at = enterAt + 2;
  const settle = tickerSettle(beat.dur, at, num.number);
  const shape = numShape(num.number);
  const share = shape ? meterShare(shape.value, num.suffix) : 1;
  const spec = roleOf(k, "num");
  const maxW = COL.w - 30;
  const flap = flapSpec(num, spec.face, false, maxW, Math.round(300 * look.typeScale), false);
  // The scene's ornament: a cube accent right of the board when it leaves
  // room left of the rail (the board never moves for it).
  const current = React.useContext(CurrentPlanContext);
  const ACC = Math.round(Math.min(150, flap.ch));
  const accent = current && RIGHT - COL.x - flap.width >= ACC + 50 && ACC >= 80;
  const board = <SplitFlap num={num} face={spec.face.key} maxW={maxW} maxH={Math.round(300 * look.typeScale)} bg={look.toys[0]} fg={TOY_INK} ground={look.floor.bg} unitColor={k.ink} at={at} dur={beat.dur} upper={false} />;
  return (
    <Column align="left" gap={30}>
      <Kicker k={k} text={c.kicker} at={at} />
      {flap.lead && <Block k={k} role="copy" text={flap.lead} at={at + STAG} maxW={COL.w} base={44} min={30} maxLines={1} color={k.soft} />}
      {accent ? (
        <div style={{ position: "relative", alignSelf: "stretch" }}>
          {board}
          <Orn look={look} beat={beat} role="accent" w={ACC} h={ACC} at={settle} style={{ position: "absolute", left: RIGHT - COL.x - ACC, top: `calc(50% - ${ACC / 2}px)` }} />
        </div>
      ) : (
        board
      )}
      {share < 1 && <Meter k={k} W={maxW} share={share} at={at + 8} dur={settle - at - 8} />}
      <Block k={k} text={c.head} at={at + STAG * 3} maxW={COL.w - 20} base={Math.round(74 * look.typeScale)} min={40} maxLines={2} color={k.ink} extrudeColor={exOf(k)} />
      <Deck k={k} text={c.sub} at={at + STAG * 5} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// dial — a count as blocks: the big number changes on each value and a cube
// drops onto the row as each value lands.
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
  const sufW = suffix ? textWidth(suffix, spec.face.m, sufSize, spec.track) + 20 : 0;
  const one = fitOne(k, "num", widest, COL.w - sufW - 20, Math.round(300 * look.typeScale));
  const hop = bounce(f, changeAt, 8);
  const ex = depthFor(k, one.size);
  const s = segmented ? Math.min(46, Math.floor((COL.w - 20 - (n - 1) * 10) / n / (2 * C30))) : 0;
  return (
    <Column align="left" gap={40}>
      <Kicker k={k} text={c.kicker} at={at} />
      <div style={{ display: "flex", alignItems: "baseline", marginLeft: look.side < 0 ? exW(ex) : 0, ...dropping(f, at + 2) }}>
        <div style={{ ...typeCss(spec, one.size), color: k.ink, textShadow: extrude(ex, look.side, exOf(k)), transform: `translateY(${((1 - hop) * -40).toFixed(1)}px)` }}>{val}</div>
        {suffix && <div style={{ ...typeCss(spec, sufSize), color: k.ink, marginLeft: 20 }}>{suffix}</div>}
      </div>
      {segmented ? (
        <CubeRow k={k} s={s} colors={Array.from({ length: n }, (_, j) => look.toys[j % 3])} ats={Array.from({ length: n }, (_, j) => (j === 0 ? t0 - 6 : t0 + j * stepLen - 4))} />
      ) : (
        <Meter k={k} W={COL.w - 30} share={1} at={t0} dur={t1 - t0} />
      )}
      {c.head && <Deck k={k} text={c.head} at={at + STAG * 3} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// versus — two plates, one above the other, a VS block between them; the
// second plate drops in after the first.
// ---------------------------------------------------------------------------
const Versus: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const at = enterAt + 2;
  const hasA = Boolean(c.left.label || c.left.body);
  const hasB = Boolean(c.right.label || c.right.body);
  const both = hasA && hasB;
  const bAt = both ? versusSecond(beat.dur, at) : at;
  const D = 16;
  const W = COL.w - exW(D);
  const padX = 40;
  const padY = 32;
  const vsH = both ? 120 : 0;
  const plateMaxH = both ? Math.floor((COL.h - (c.kicker ? KICK_H + 20 : 0) - vsH - 2 * exH(D)) / 2) : COL.h - (c.kicker ? KICK_H + 20 : 0) - 60;
  const labH = (s: { label: string }) => (s.label ? KICK_H : 0);
  const fitSide = (s: { label: string; body: string }, maxW = W - padX * 2) =>
    s.body ? fitBlock(k, "display", s.body, { maxW, base: Math.round(92 * look.typeScale), min: 40, maxLines: 4 }, plateMaxH - padY * 2 - labH(s)) : null;
  // V: an object at each plate's right end, both or neither, one size: a
  // body narrows for it only when it keeps its size (its line count is
  // bounded by plateMaxH as before). The plate's right padding clears the
  // rail, so the object stays left of RIGHT.
  const sideIds = current && both ? beat.objects.sides : null;
  const VS0 = 160;
  const fA0 = hasA ? fitSide(c.left) : null;
  const fB0 = hasB ? fitSide(c.right) : null;
  const fA1 = sideIds && fA0 ? fitSide(c.left, W - padX * 2 - VS0 - OBJ_GAP) : null;
  const fB1 = sideIds && fB0 ? fitSide(c.right, W - padX * 2 - VS0 - OBJ_GAP) : null;
  const okA = !fA0 || (fA1 !== null && fA1.size === fA0.size);
  const okB = !fB0 || (fB1 !== null && fB1.size === fB0.size);
  const bodyH = (sd: { label: string }, fit: Fitted | null) => labH(sd) + (fit ? fit.height : 0);
  const vsS = sideIds && okA && okB ? Math.floor(Math.min(VS0, bodyH(c.left, fA1) + padY, bodyH(c.right, fB1) + padY)) : 0;
  const vsObj = vsS >= 110;
  const fitA = vsObj ? fA1 : fA0;
  const fitB = vsObj ? fB1 : fB0;
  const sideTreat = treatFor(saltFor(look, beat, slotItem(0)), vsS);
  const plate = (s: { label: string; body: string }, fit: Fitted | null, t0: number, toy: string, j: 0 | 1) => {
    const H = Math.ceil(padY * 2 + labH(s) + (fit ? fit.height : 0));
    return (
      <Placed k={k} depth={D}>
        <Drop f={f} at={t0} h={120}>
          <Slab k={k} W={W} H={H} depth={D} face={PLATE} sides={toy} radius={4}>
            <div style={{ padding: `${padY}px ${padX}px`, display: "flex", flexDirection: "column" }}>
              {s.label && <Kicker k={k} text={s.label} at={t0 + STAG} color={PLATE_INK} toy={toy} style={{ height: KICK_H - 10, marginBottom: 10 }} />}
              {fit && <Lines k={k} fit={fit} color={PLATE_INK} at={t0 + STAG * 2} />}
            </div>
            {vsObj && sideIds && <Thing look={look} beat={beat} id={sideIds[j]} size={vsS} at={t0 + U} slot={slotItem(j)} variant={sideTreat} onPlate style={{ position: "absolute", right: padX - 10, top: (H - vsS) / 2 }} />}
          </Slab>
        </Drop>
      </Placed>
    );
  };
  const vs = fitOne(k, "kicker", "VS", 200, 44);
  const T = 96;
  return (
    <Column align="left" gap={0}>
      {c.kicker && <Kicker k={k} text={c.kicker} at={at} style={{ marginBottom: 20 }} />}
      {hasA && plate(c.left, fitA, at + 2, look.toys[0], 0)}
      {both && (
        <div style={{ height: vsH, display: "flex", alignItems: "center", paddingLeft: 40 }}>
          <Placed k={k} depth={14} style={{ marginBottom: 0 }}>
            <Drop f={f} at={bAt - 8} h={90}>
              <Slab k={k} W={T} H={T * 0.72} depth={14} face={look.toys[1]} sides={look.toys[1]}>
                <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(vs.spec, vs.size), color: TOY_INK, marginRight: `-${vs.spec.track}em` }}>VS</div>
              </Slab>
            </Drop>
          </Placed>
        </div>
      )}
      {hasB && plate(c.right, fitB, bAt, look.toys[2], 1)}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// gates — a list as blocks: each item's ordinal on a toy tile, the item
// beside it; the tiles drop in one after another.
// ---------------------------------------------------------------------------
const Gates: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const { first, step } = gatesPace(beat.dur, at, n, Boolean(c.kicker));
  const base = Math.round((n <= 1 ? 96 : n === 2 ? 88 : n === 3 ? 80 : n === 4 ? 74 : 62) * look.typeScale);
  const gap = n <= 3 ? 56 : n === 4 ? 44 : 30;
  const T = n <= 3 ? 92 : n === 4 ? 82 : 72;
  const D = 12;
  const textW = COL.w - T - exW(D) - 34;
  const rowMaxH = Math.floor((COL.h - (c.kicker ? KICK_H + 10 : 0) - (n - 1) * gap) / Math.max(1, n)) - 6;
  const ord = Math.round(T * 0.52);
  const spec = roleOf(k, "display");
  const fitAt = (it: string, w: number) => fitBlock(k, "display", it, { maxW: w, base, min: 30, maxLines: n <= 2 ? 4 : 2 }, rowMaxH);
  const fits0 = items.map((it) => fitAt(it, textW));
  // L: an object (T + 8) at each row's right end, left of the rail, when
  // every row keeps its size and line count beside it; else the object
  // takes the toy tile's place (T + 16, reaching 8 px round it) and the
  // ordinal is a small toy badge on its corner. Words never change. Every
  // row draws alike (one salt).
  const ids = current && beat.objects.items && beat.objects.items.length === items.length ? beat.objects.items : null;
  const OS = T + 8;
  const rightW = textW - OS - 24 - RAIL_GAP;
  const fits1 = ids ? items.map((it) => fitAt(it, rightW)) : null;
  const atRight = Boolean(fits1 && fits1.every((ft, j) => ft.size === fits0[j].size && ft.lines.length === fits0[j].lines.length));
  const fits = atRight && fits1 ? fits1 : fits0;
  const rowSalt = saltFor(look, beat, slotItem(0));
  const BD = Math.round(T * 0.46);
  return (
    <Column align="left" gap={gap}>
      <Kicker k={k} text={c.kicker} at={at} />
      {items.map((_, j) => {
        const t0 = first + j * step;
        const fit = fits[j];
        const toy = look.toys[j % 3];
        const lineH = fit.size * fit.spec.lh;
        const top = Math.max(0, (lineH - T) / 2);
        return (
          <div key={j} style={{ display: "flex", alignItems: "flex-start", gap: 34, alignSelf: "stretch" }}>
            {ids && !atRight ? (
              <div style={{ position: "relative", width: T, height: T, flexShrink: 0, marginTop: top, marginLeft: look.side < 0 ? exW(D) : 0 }}>
                <Thing look={look} beat={beat} id={ids[j]} size={T + 16} at={t0} slot={slotItem(j)} salt={rowSalt} style={{ position: "absolute", left: -8, top: -8 }} />
                {k.f >= t0 + 4 && (
                  <div style={{ position: "absolute", left: -8, top: -8, width: BD, height: BD, background: toy, boxShadow: `${look.side * 5}px 5px 0 0 ${shadeOf(toy, "right")}`, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, Math.round(BD * 0.62)), color: TOY_INK }}>{j + 1}</div>
                )}
              </div>
            ) : (
              <Placed k={k} depth={D} style={{ marginTop: top, marginBottom: 0 }}>
                <Drop f={k.f} at={t0} h={110}>
                  <Slab k={k} W={T} H={T} depth={D} face={toy} sides={toy}>
                    <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, ord), color: TOY_INK }}>{j + 1}</div>
                  </Slab>
                </Drop>
              </Placed>
            )}
            <Lines k={k} fit={fit} color={k.ink} at={t0 + 3} />
            {ids && atRight && <Thing look={look} beat={beat} id={ids[j]} size={OS} at={t0 + 3} slot={slotItem(j)} salt={rowSalt} style={{ marginLeft: "auto", marginRight: RAIL_GAP, marginTop: Math.max(0, (lineH - OS) / 2) }} />}
          </div>
        );
      })}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// options — lettered tiles. NEUTRAL BY CONTRACT: every row is drawn the same
// at every frame (one size, one colour, a uniform stagger).
// ---------------------------------------------------------------------------
const Options: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const T = 88;
  const D = 12;
  const textW = COL.w - T - exW(D) - 32;
  const want = Math.round((n <= 2 ? 96 : n === 3 ? 86 : 78) * look.typeScale);
  const sizeAt = (w: number) => Math.min(...items.map((it) => fitRole(k, "display", it, { maxW: w, base: want, min: 30, maxLines: 2 }).size), want);
  const fitsAt = (w: number, sz: number) => items.map((it) => fitRole(k, "display", it, { maxW: w, base: sz, min: sz, maxLines: 2 }));
  const size = sizeAt(textW);
  const fits0 = fitsAt(textW, size);
  // L: an object at each option's right end only when the options keep
  // their one size and every line count beside it. NEUTRAL: every option's
  // object is drawn the same way (one salt, one size, the rows' stagger).
  const ids = current && beat.objects.items && beat.objects.items.length === items.length ? beat.objects.items : null;
  const OS = T;
  const optW = textW - OS - 24 - RAIL_GAP;
  const fits1 = ids && sizeAt(optW) === size ? fitsAt(optW, size) : null;
  const rows = fits1 && fits1.every((ft, j) => ft.lines.length === fits0[j].lines.length) ? ids : null;
  const fits = rows && fits1 ? fits1 : fits0;
  const rowSalt = saltFor(look, beat, slotItem(0));
  const h = Math.max(T + exH(D), ...fits.map((x) => Math.round(x.height)));
  const first = at + STAG * 3;
  const rowGap = n <= 3 ? 36 : 26;
  const promptMaxH = COL.h - n * h - n * rowGap - (c.kicker ? KICK_H + rowGap : 0) - 30;
  const spec = roleOf(k, "display");
  return (
    <Column align="left" gap={rowGap}>
      <Kicker k={k} text={c.kicker} at={at} />
      <Block k={k} text={c.head} at={at + STAG} maxW={COL.w - 20} base={Math.round(92 * look.typeScale)} min={50} maxLines={3} maxH={promptMaxH} color={k.ink} extrudeColor={exOf(k)} style={{ marginBottom: 14 }} />
      {items.map((_, j) => {
        const t0 = first + j * U;
        return (
          <div key={j} style={{ alignSelf: "stretch", height: h, display: "flex", alignItems: "center", gap: 32 }}>
            <Placed k={k} depth={D} style={{ marginBottom: 0 }}>
              <Drop f={k.f} at={t0} h={110}>
                <Slab k={k} W={T} H={T} depth={D} face={PLATE} sides={NEUTRAL_TOY}>
                  <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, 50), color: PLATE_INK }}>{LETTERS[j]}</div>
                </Slab>
              </Drop>
            </Placed>
            <Lines k={k} fit={fits[j]} color={k.ink} at={t0 + 3} />
            {rows && <Thing look={look} beat={beat} id={rows[j]} size={OS} at={t0 + 3} slot={slotItem(j)} salt={rowSalt} style={{ marginLeft: "auto", marginRight: RAIL_GAP }} />}
          </div>
        );
      })}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// bars — towers rising off the floor (the leader in a toy colour, the rest
// grey), values on top, labels underneath; when labels are too long for
// towers, slabs run out to the right instead. A withheld leader's name lands
// on a toy block when it is revealed.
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
  const leadToy = look.toys[0];
  const P = Math.floor(COL.w / Math.max(1, n));
  const labelsOf = (j: number) => [barLabelAt(beat, j, 0), j === beat.leader && beat.leaderLabel ? beat.leaderLabel : ""].filter(Boolean);
  const towerLabel = Math.min(n <= 3 ? 50 : 42, ...data.flatMap((_, j) => labelsOf(j).map((s) => fitOne(k, "copy", s, P - 24, 50).size)));
  const towers = n <= 5 && towerLabel >= 32;
  const valuePx = (s: number) => Math.max(...data.map((d) => textWidth(formatValue(d.value), spec.face.m, s, spec.track, true)));
  const kickH = c.kicker ? KICK_H + 30 : 0;
  const subFit = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w, base: 42, min: 28, maxLines: 2 }) : null;
  const subH = subFit ? subFit.height + 40 : 0;
  const subAt = first + n * STAG + STAG * 2;

  const litLabel = (j: number, one: { size: number; text: string; spec: ReturnType<typeof roleOf> }, t0: number) => {
    const lead = j === beat.leader;
    const named = lead && reveal >= 0 && f >= reveal;
    const lit = named ? bounce(f, reveal, 8) : 0;
    const pad = Math.round(one.size * 0.16);
    return (
      <div
        style={{
          ...typeCss(one.spec, one.size),
          color: named ? TOY_INK : k.ink,
          background: named ? leadToy : undefined,
          boxShadow: named ? `0 0 0 ${pad}px ${leadToy}, ${look.side * (pad + 8)}px ${pad + 8}px 0 0 ${shadeOf(leadToy, "right")}` : undefined,
          transform: named && lit < 1 ? `scale(${(0.7 + 0.3 * lit).toFixed(3)})` : undefined,
          ...dropping(f, t0, U, 40),
        }}
      >
        {one.text}
      </div>
    );
  };

  if (towers) {
    const valSize = Math.min(n <= 3 ? 60 : 50, Math.floor(((P - 12) * 50) / Math.max(1, valuePx(50))));
    const wt = Math.min(130, (P * 0.6) / (2 * C30));
    const foot = wt; // (w + d) * S30
    const labelH = Math.ceil(towerLabel * 1.3) + 30;
    const valH = Math.ceil(valSize * 1.25) + 14;
    const Hmax = Math.max(160, Math.min(620, COL.h - kickH - subH - labelH - valH - foot - 10));
    const areaH = valH + Hmax + foot;
    return (
      <Column align="left" gap={0}>
        <Kicker k={k} text={c.kicker} at={at} style={{ marginBottom: 30 }} />
        <div style={{ position: "relative", width: COL.w, height: areaH + labelH }}>
          {data.map((d, j) => {
            const t0 = first + j * STAG;
            const g = clamp(lin(f, t0 + 4, grow));
            const e = BOUNCE(g);
            const lead = j === beat.leader;
            const target = Math.max(24, (Math.abs(d.value) / max) * Hmax);
            const h = Math.max(1, target * e);
            const value = g >= 1 ? formatValue(d.value) : formatLike(d.value * Math.min(1, e), { decimals: decimalsOf(d.value), grouped: true });
            const label = fitOne(k, "copy", barLabelAt(beat, j, f), P - 24, towerLabel);
            const boxW = 2 * wt * C30;
            const cx = j * P + P / 2;
            const baseY = valH + Hmax + foot;
            return (
              <React.Fragment key={j}>
                <div style={{ position: "absolute", left: cx - boxW / 2, top: baseY - foot - h, ...dropping(f, t0, 8, 30) }}>
                  <Prism w={wt} d={wt} h={h} color={lead ? leadToy : NEUTRAL_TOY} />
                </div>
                <div style={{ position: "absolute", left: j * P, width: P, top: baseY - foot - h - valH, height: valH, display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 10, opacity: g > 0 ? 1 : 0 }}>
                  <div style={{ ...typeCss(spec, valSize), color: k.ink }}>{value}</div>
                </div>
                <div style={{ position: "absolute", left: j * P, width: P, top: baseY + 24, display: "flex", justifyContent: "center" }}>{litLabel(j, label, t0)}</div>
              </React.Fragment>
            );
          })}
        </div>
        {subFit && <Lines k={k} fit={subFit} color={k.soft} at={subAt} style={{ marginTop: 40 }} />}
      </Column>
    );
  }

  const m =
    n <= 2
      ? { bw: 40, label: 60, val: 62, gap: 50 }
      : n === 3
        ? { bw: 36, label: 56, val: 58, gap: 42 }
        : n === 4
          ? { bw: 32, label: 52, val: 54, gap: 34 }
          : { bw: 26, label: 44, val: 48, gap: 22 };
  const D = 12;
  const valW = valuePx(m.val) + 30;
  const reach = COL.w - valW - exW(D);
  return (
    <Column align="left" gap={0}>
      <Kicker k={k} text={c.kicker} at={at} style={{ marginBottom: 40 }} />
      {data.map((d, j) => {
        const t0 = first + j * STAG;
        const g = clamp(lin(f, t0 + 4, grow));
        const e = BOUNCE(g);
        const lead = j === beat.leader;
        const target = Math.max(40, (Math.abs(d.value) / max) * reach);
        const len = Math.max(0, Math.min(reach + 20, target * e));
        const value = g >= 1 ? formatValue(d.value) : formatLike(d.value * Math.min(1, e), { decimals: decimalsOf(d.value), grouped: true });
        const label = fitOne(k, "copy", barLabelAt(beat, j, f), COL.w - 20, m.label);
        const toy = lead ? leadToy : NEUTRAL_TOY;
        return (
          <div key={j} style={{ alignSelf: "stretch", marginTop: j ? m.gap : 0 }}>
            <div style={{ display: "flex", marginBottom: 14 }}>{litLabel(j, label, t0)}</div>
            <div style={{ position: "relative", height: m.bw + exH(D), marginLeft: look.side < 0 ? exW(D) : 0 }}>
              {len >= 2 && (
                <div style={{ position: "absolute", left: 0, top: 0 }}>
                  <Slab k={k} W={len} H={m.bw} depth={D} face={toy} sides={toy} />
                </div>
              )}
              <div style={{ position: "absolute", left: len + exW(D) + 14, top: m.bw / 2 - m.val * 0.5, ...typeCss(spec, m.val), color: k.ink, opacity: g > 0 ? 1 : 0 }}>{value}</div>
            </div>
          </div>
        );
      })}
      {subFit && <Lines k={k} fit={subFit} color={k.soft} at={subAt} style={{ marginTop: 44 }} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// icon — a toy tile: a stock shape redrawn into the subject's icon.
// ---------------------------------------------------------------------------
const SHAPES = ["bolt", "node", "globe"];

const Icon: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const main = current ? beat.objects.main : null;
  const c = beat.content;
  const at = enterAt + 2;
  const T = 280;
  const D = 24;
  const ICON = Math.round(T * 0.6);
  const pool = SHAPES.filter((d) => d !== beat.icon);
  const from = pool[Math.floor(hash(look.kindSalt + 3, beat.index) * pool.length) % pool.length];
  const morphAt = at + U;
  const faceC = beat.risk ? PLATE : look.toys[0];
  const headMaxH = COL.h - T - exH(D) - 40 - (c.kicker ? KICK_H + 10 : 0) - (c.sub ? 200 : 0);
  return (
    <Column align="left" gap={38}>
      <Kicker k={k} text={c.kicker} at={at} />
      {main ? (
        // I: the library object takes the toy tile's place (and its room).
        <Thing look={look} beat={beat} id={main} size={T} at={at + 2} slot={SLOT_MAIN} style={{ marginBottom: exH(D) - 20 }} />
      ) : (
        <Placed k={k} depth={D} style={{ marginBottom: exH(D) - 20 }}>
          <Drop f={k.f} at={at + 2} h={140}>
            <Slab k={k} W={T} H={T} depth={D} face={faceC} sides={beat.risk ? look.toys[0] : faceC} radius={6}>
              <div style={{ position: "absolute", left: (T - ICON) / 2, top: (T - ICON) / 2, width: ICON, height: ICON }}>
                <IconMorph from={from} to={beat.icon} color={beat.risk ? PLATE_INK : TOY_INK} strokeWidth={1.9} start={morphAt} dur={U + 4} size={ICON} />
              </div>
            </Slab>
          </Drop>
        </Placed>
      )}
      <Block k={k} text={c.head} at={at + STAG * 3} maxW={COL.w - 20} base={Math.round(90 * look.typeScale)} min={44} maxLines={3} maxH={headMaxH} color={k.ink} extrudeColor={exOf(k)} />
      <Deck k={k} text={c.sub} at={at + STAG * 6} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the sourced sentence on a plate, a quote block on its corner,
// the source under it.
// ---------------------------------------------------------------------------
const Excerpt: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const D = 18;
  const W = COL.w - exW(D);
  const padX = 44;
  const padTop = 76;
  const padY = 40;
  const textW = W - padX * 2;
  const subFit = c.sub ? fitRole(k, "copy", c.sub, { maxW: textW, base: 40, min: 28, maxLines: 3 }) : null;
  const headMaxH = COL.h - padTop - padY - exH(D) - 40 - (c.kicker ? KICK_H + 20 : 0) - (subFit ? 26 + subFit.height : 0) - (c.via ? 90 : 0);
  const head = fitBlock(k, "copy", c.head, { maxW: textW, base: Math.round(66 * look.typeScale), min: 36, maxLines: 7 }, headMaxH);
  const end = at + STAG * 2 + head.lines.length * STAG + U;
  const H = Math.ceil(padTop + padY + head.height + (subFit ? 26 + subFit.height : 0));
  const Q = 92;
  const q = fitOne(k, "display", "“", Q, 120);
  const toy = look.toys[1];
  return (
    <Column align="left" gap={0}>
      <Kicker k={k} text={c.kicker} at={at} style={{ marginBottom: 56 }} />
      <Placed k={k} depth={D}>
        <Drop f={k.f} at={at} h={120}>
          <Slab k={k} W={W} H={H} depth={D} face={PLATE} sides={look.toys[0]} radius={4}>
            <div style={{ padding: `${padTop}px ${padX}px ${padY}px` }}>
              <Lines k={k} fit={head} color={PLATE_INK} at={at + STAG * 2} />
              {subFit && <Lines k={k} fit={subFit} color={PLATE_SOFT} at={end} style={{ marginTop: 26 }} />}
            </div>
          </Slab>
          <div style={{ position: "absolute", left: padX - 10, top: -Q / 2 }}>
            <Drop f={k.f} at={at + STAG} h={80}>
              <Slab k={k} W={Q} H={Q} depth={12} face={toy} sides={toy}>
                <div style={{ height: "100%", display: "flex", justifyContent: "center", ...typeCss(q.spec, q.size), color: TOY_INK, lineHeight: `${Math.round(Q * 1.1)}px` }}>{"“"}</div>
              </Slab>
            </Drop>
          </div>
        </Drop>
      </Placed>
      {c.via && <Kicker k={k} text={`VIA ${c.via}`} at={end + STAG * 2} style={{ marginTop: 30 }} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action as a toy button: a block with the words on it
// that presses down twice.
// ---------------------------------------------------------------------------
const Stamp: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const hasCard = Boolean(c.head || c.sub);
  const land = stampLand(at, hasCard);
  const D = 26;
  const W = COL.w - exW(D);
  const padX = 50;
  const badge = fitRole(k, "display", c.badge, { maxW: W - padX * 2, base: hasCard ? 76 : 92, min: 34, maxLines: 3 });
  const H = Math.max(170, Math.ceil(badge.height) + 80);
  const push = (t: number) => {
    const p = clamp((f - t) / 12);
    return p > 0 && p < 1 ? Math.sin(p * Math.PI) * 0.75 : 0;
  };
  const press = push(land + U + 6) + push(land + U * 3);
  const toy = look.toys[0];
  return (
    <Column align="left" gap={60}>
      {hasCard && (
        <div style={{ alignSelf: "stretch" }}>
          <Block k={k} text={c.head} at={at + STAG} maxW={COL.w - 20} base={Math.round(86 * look.typeScale)} min={40} maxLines={4} color={k.ink} extrudeColor={exOf(k)} />
          {c.sub && <Block k={k} role="copy" text={c.sub} at={at + STAG * 4} maxW={COL.w} base={44} min={28} maxLines={3} color={k.soft} style={{ marginTop: c.head ? 24 : 0 }} />}
        </div>
      )}
      {c.badge && (
        <Placed k={k} depth={D}>
          <Drop f={f} at={land - 6} h={160}>
            <Slab k={k} W={W} H={H} depth={D} face={toy} sides={toy} press={press} radius={8}>
              <div style={{ height: "100%", display: "flex", alignItems: "center", paddingLeft: padX }}>
                <Lines k={k} fit={badge} color={TOY_INK} at={land} />
              </div>
            </Slab>
          </Drop>
        </Placed>
      )}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// reveal — the answer on a toy block: the withheld mark breaks into dots
// that regather as the letter.
// ---------------------------------------------------------------------------
const Reveal: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const letter = beat.answerLetter;
  const land = revealLand(at, Boolean(letter));
  const T = 260;
  const D = 24;
  const spec = roleOf(k, "num");
  const L = 170;
  const toy = look.toys[0];
  const headMaxH = COL.h - (letter ? T + exH(D) + 40 : 0) - (c.kicker ? KICK_H + 10 : 0) - (c.sub ? 200 : 0);
  const wSize = Math.min(110, Math.floor(((T - 50) * 100) / Math.max(1, textWidth(WITHHELD, spec.face.m, 100, spec.track, true))));
  return (
    <Column align="left" gap={38}>
      <Kicker k={k} text={c.kicker} at={at} />
      {letter && (
        <Placed k={k} depth={D} style={{ marginBottom: exH(D) - 20 }}>
          <Drop f={f} at={at + 2} h={140}>
            <Slab k={k} W={T} H={T} depth={D} face={toy} sides={toy} radius={6}>
              {f < at + 6 ? (
                <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, wSize), color: TOY_INK }}>{WITHHELD}</div>
              ) : f < land ? (
                <div style={{ position: "absolute", inset: 0 }}>
                  <ParticleMorph from={WITHHELD} to={letter} face={spec.face.key} size={L} colors={[TOY_INK, TOY_INK]} start={at + 6} dur={land - at - 6} seed={beat.index * 101 + 7} width={T} height={T} />
                </div>
              ) : (
                <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, L), color: TOY_INK, transform: `scale(${(0.9 + 0.1 * bounce(f, land, 8)).toFixed(3)})` }}>{letter}</div>
              )}
            </Slab>
          </Drop>
        </Placed>
      )}
      <Block k={k} text={c.head} at={letter ? land + 6 : at + STAG} maxW={COL.w - 20} base={Math.round(112 * look.typeScale)} min={48} maxLines={4} maxH={headMaxH} color={k.ink} extrudeColor={exOf(k)} />
      <Deck k={k} text={c.sub} at={(letter ? land : at) + U + 8} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// logo — the channel's name as toy letters landing under three blocks, the
// handle under it.
// ---------------------------------------------------------------------------
const Logo: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const at = enterAt + 2;
  const nameAt = logoName(at);
  const base = Math.round(128 * look.typeScale);
  const ex = depthFor(k, base);
  const name = fitOne(k, "display", CHANNEL_NAME, COL.w - exW(ex) * 2, base);
  const handle = beat.content.handle ? fitOne(k, "copy", beat.content.handle, COL.w, 48) : null;
  return (
    <Column align="center" gap={40}>
      <CubeRow k={k} s={50} colors={[look.toys[0], look.toys[1], look.toys[2]]} ats={[at, at + STAG, at + STAG * 2]} gap={18} />
      <div style={{ ...typeCss(name.spec, name.size), color: k.ink, textShadow: extrude(depthFor(k, name.size), look.side, exOf(k)), ...dropping(k.f, nameAt, U, 120) }}>{name.text}</div>
      {handle && <div style={{ ...typeCss(handle.spec, handle.size), color: k.soft, ...dropping(k.f, nameAt + STAG * 3, U, 50) }}>{handle.text}</div>}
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
