// styles/brutal/scenes.tsx — one renderer per beat kind for Brutal.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, the answer letter (the engine's WITHHELD mark until the
// reveal), list ordinals, option letters, the channel name, the engine's
// alert label and this style's two chrome words (VIA, VS). It chooses only
// HOW to show them — never copy, numbers or verdicts. Cards, stickers,
// arrows, quote marks and stars are shapes, never words.
//
// LAYOUT: a left-aligned column of outlined cards on the ground. Every
// headline sits in a card; decks and notes sit beside them on the ground.
//
// OBJECTS (art.tsx): the column is a flex column, so free space is computed
// from the fitted heights (COL.h minus every card, sticker and deck) and an
// object is added only when that room holds it. The hook's hero (in the
// bento hook's colour block, else a row under its card) and the accent of a
// card, slam or payoff (a row under everything), right-aligned left of the
// rail; the icon's object in place of its card; list rows at the card's
// right end when every row keeps its words (else the object takes the ink
// ordinal tile's place and the ordinal is a sticker on its corner); versus
// sides at their card's right end. Under the current planner the scene's
// one library ornament: the payoff, stamp arrows and logo star are swapped
// in their boxes; a slam without an object gets a squiggle under its words
// and a card a tape frame on its card. Legacy renders keep every old mark.
import React from "react";
import { IconMorph, SplitFlap, flapSpec, splitFlapLockAt } from "../../engine/fx";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { WITHHELD, barLabelAt } from "../../engine/plan";
import { hash } from "../../engine/rng";
import { ALERT_LABEL, CHANNEL_NAME, SAFE } from "../../engine/safe";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import { textWidth } from "../../engine/text";
import { EASE, prog } from "../../engine/timeline";
import type { Beat, BeatKind, SceneCtx as EngineCtx } from "../../engine/types";
import {
  Arrow,
  Block,
  COL,
  Card,
  Column,
  INK,
  LINE,
  Lines,
  Quote,
  SLAM,
  STAG,
  Star,
  Sticker,
  U,
  WHITE,
  blockCss,
  cardW,
  clamp,
  decimalsOf,
  fillOf,
  fitBlock,
  fitOne,
  fitRole,
  formatLike,
  formatValue,
  keyWordIndex,
  numShape,
  pressAt,
  roleOf,
  slamCss,
  slamP,
  typeCss,
  useKit,
  type Fitted,
  type Kit,
} from "./kit";
import { art } from "./art";
import type { BrutalLook } from "./look";

type Ctx = EngineCtx<BrutalLook>;

const LETTERS = "ABCD";

// ---------------------------------------------------------------------------
// The object library
// ---------------------------------------------------------------------------
const Obj = art.Object;
const OrnArt = art.Ornament;
const N_TREAT = art.treatments.length;
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
/** A right-aligned row's margin from the column's right edge to the rail. */
const RAIL_GAP = COL.x + COL.w - RIGHT;
const saltFor = (look: BrutalLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);
/** Gap above an object row and beside an object, px. */
const OBJ_GAP = 28;

/** A library object in a size x size box, a flex item (style places it).
 * `salt` overrides the slot's (a list draws every row alike). */
const Thing: React.FC<{ look: BrutalLook; beat: Beat; id: string; size: number; at: number; slot: number; variant?: number; salt?: number; style?: React.CSSProperties }> = ({ look, beat, id, size, at, slot, variant, salt, style }) => {
  const sl = salt ?? saltFor(look, beat, slot);
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0, pointerEvents: "none", ...style }}>
      <Obj look={look} id={id} size={size} variant={variant ?? treatmentPick(sl, N_TREAT)} at={at} salt={sl} risk={beat.risk} />
    </div>
  );
};

/** The scene's one library ornament in a w x h box (relative unless style
 * says otherwise). */
const Orn: React.FC<{ look: BrutalLook; beat: Beat; role: OrnamentRole; w: number; h: number; at: number; style?: React.CSSProperties }> = ({ look, beat, role, w, h, at, style }) => {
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
/** ticker: the frame the last flap locks. */
export const tickerSettle = (dur: number, at: number, number: string) => at + STAG + splitFlapLockAt(dur, number);
/** versus: the frame the second card lands. */
export const versusSecond = (dur: number, at: number) => at + clamp(Math.round(dur * 0.22), U * 2, U * 6);
/** gates: first card and the gap between cards (the last lands by ~40%). */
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
export const stampLand = (at: number, hasCard: boolean) => (hasCard ? at + U * 2 : at + STAG) + SLAM;
/** reveal: the frame the answer letter slams in. */
export const revealLand = (at: number, letter: boolean) => (letter ? at + U * 4 : at + STAG);
/** logo: the frame the channel name's card lands. */
export const logoName = (at: number) => at + STAG + SLAM;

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
/** A sticker's height in the column, with its overlap onto the card below. */
const KICK_H = 76;
/** Card padding, px. */
const PAD_Y = 30;
const PAD_X = 38;
/** Extra top padding on a card a sticker overlaps. */
const TAG_PAD = 22;

/** The deck: copy in ink on the ground. */
const Deck: React.FC<{ k: Kit; text: string; at: number; maxW?: number; style?: React.CSSProperties }> = ({ k, text, at, maxW = COL.w, style }) => {
  if (!text) return null;
  const fit = fitRole(k, "copy", text, { maxW, base: 42, min: 28, maxLines: 3 });
  return <Lines k={k} fit={fit} at={at} style={style} />;
};

/** A label sticker that overlaps the top edge of the card under it. It is
 * slapped on once that card has landed (`at` is the scene's entrance; the
 * first card starts at most two staggers later). */
const Tag: React.FC<{ k: Kit; text: string; at: number; dark?: boolean; flip?: boolean }> = ({ k, text, at, dark, flip }) =>
  text ? <Sticker k={k} text={text} at={at + STAG * 2 + SLAM} dark={dark} tilt={flip ? k.look.tilt : -k.look.tilt} style={{ marginBottom: -20, marginLeft: 18, position: "relative", zIndex: 2 }} /> : null;

/** An outlined track with a fill block growing to `share` (a meter). */
const Meter: React.FC<{ k: Kit; W: number; share: number; at: number; dur: number; fill: string }> = ({ k, W, share, at, dur, fill }) => {
  const H = 52;
  const g = prog(k.f, at, at + Math.max(1, dur), EASE.out);
  const inner = W - LINE * 2;
  const w = Math.round(inner * share * g);
  return (
    <div style={{ width: W, height: H, boxSizing: "border-box", border: `${LINE}px solid ${INK}`, borderRadius: Math.min(k.look.radius, H / 2), background: WHITE, overflow: "hidden", position: "relative", ...slamCss(k, at - SLAM) }}>
      {w > 0 && <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: w, background: fill, borderRight: w < inner ? `${LINE}px solid ${INK}` : undefined, boxSizing: "border-box" }} />}
    </div>
  );
};

// ---------------------------------------------------------------------------
// hook / slam / card / payoff
// ---------------------------------------------------------------------------
const SignScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const main = current ? beat.objects.main : null;
  const c = beat.content;
  const kind = beat.kind;
  const at = enterAt + 2;
  const label = kind === "hook" ? (beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "") : c.kicker;
  const alertish = (kind === "hook" && beat.alert) || (kind === "card" && beat.tone === "alert");
  const base = Math.round({ hook: 112, slam: 128, card: 84, payoff: 96 }[kind as "hook" | "slam" | "card" | "payoff"] * look.typeScale);
  const W = cardW(k);
  const innerW = W - PAD_X * 2 - LINE * 2;
  const fill = kind === "hook" ? k.fills[0] : kind === "slam" ? WHITE : fillOf(k, beat.index, kind === "payoff" ? 2 : 0);
  const cardAt = at + (label ? STAG : 0);
  const impact = cardAt + SLAM;
  const labelH = label ? KICK_H : 0;
  const shell = PAD_Y * 2 + LINE * 2 + k.sy;

  // The bento hook: the headline card over a row of a deck card and a
  // colour block with a star. Without a deck it is the plain card.
  if (kind === "hook" && look.hook === "bento" && c.sub) {
    const blockW = 220;
    const deckW = W - blockW - 28 - Math.abs(k.sx);
    const sub = fitRole(k, "copy", c.sub, { maxW: deckW - PAD_X * 2 - LINE * 2, base: 42, min: 28, maxLines: 4 });
    const rowH = Math.max(blockW, sub.height + shell);
    const head = fitBlock(k, "display", c.head, { maxW: innerW, base, min: 44, maxLines: 5 }, COL.h - labelH - rowH - shell - 40);
    return (
      <Column gap={0}>
        <Tag k={k} text={label} at={at} dark={alertish} />
        <Card k={k} fill={fill} at={cardAt} W={W} pad={`${PAD_Y + (label ? TAG_PAD : 0)}px ${PAD_X}px ${PAD_Y}px`}>
          <Lines k={k} fit={head} />
        </Card>
        <div style={{ display: "flex", alignItems: "stretch", gap: 28, marginTop: 22 }}>
          <Card k={k} at={cardAt + U} W={deckW} pad={`${PAD_Y - 4}px ${PAD_X}px`} style={{ display: "flex" }} inner={{ display: "flex", alignItems: "center" }}>
            <Lines k={k} fit={sub} />
          </Card>
          <Card k={k} fill={k.fills[1]} at={cardAt + U + STAG} W={blockW - Math.abs(k.sx)} pad="0" inner={{ height: "100%", minHeight: blockW - Math.abs(k.sx), display: "flex", alignItems: "center", justifyContent: "center" }}>
            {main ? (
              <Thing look={look} beat={beat} id={main} size={Math.round((blockW - Math.abs(k.sx) - LINE * 2) * 0.8)} at={at} slot={SLOT_MAIN} />
            ) : (
              <Star k={k} size={Math.round((blockW - Math.abs(k.sx)) * 0.62)} fill={WHITE} style={{ transform: `rotate(${(k.f * 0.6).toFixed(2)}deg)` }} />
            )}
          </Card>
        </div>
      </Column>
    );
  }

  if (kind === "payoff") {
    const A = 120;
    const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w - A - 34, base: 46, min: 30, maxLines: 3 }) : null;
    const head = fitBlock(k, "display", c.head, { maxW: innerW, base, min: 44, maxLines: 5 }, COL.h - labelH - shell - Math.max(sub?.height ?? 0, A) - 70);
    const usedP = labelH + shell + (label ? TAG_PAD : 0) + head.height + 30 + Math.max(sub?.height ?? 0, Math.round(A * 0.72));
    const objP = main ? rowObject(usedP, 130, 200) : 0;
    return (
      <Column gap={0}>
        <Tag k={k} text={label} at={at} />
        <Card k={k} fill={fill} at={cardAt} W={W} pad={`${PAD_Y + (label ? TAG_PAD : 0)}px ${PAD_X}px ${PAD_Y}px`}>
          <Lines k={k} fit={head} />
        </Card>
        <div style={{ display: "flex", alignItems: "center", gap: 34, marginTop: 30 }}>
          {current ? (
            <Orn look={look} beat={beat} role="pointer" w={A} h={Math.round(A * 0.72)} at={impact + STAG} />
          ) : (
            <div style={{ ...slamCss(k, impact + STAG) }}>
              <Arrow k={k} size={A} fill={k.fills[1]} />
            </div>
          )}
          {sub && <Lines k={k} fit={sub} at={impact + STAG * 2} />}
        </div>
        {objP > 0 && main && <Thing look={look} beat={beat} id={main} size={objP} at={impact + STAG * 3} slot={SLOT_MAIN} style={{ alignSelf: "flex-end", marginRight: RAIL_GAP, marginTop: OBJ_GAP }} />}
      </Column>
    );
  }

  // card, slam, and the plain hook: the headline in one card, the deck in
  // the card under it (card, hook) or on the ground below (slam).
  const subIn = kind !== "slam";
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: subIn ? innerW : COL.w, base: kind === "card" ? 40 : 44, min: 28, maxLines: 3 }) : null;
  const subH = sub ? sub.height + (subIn ? 22 : 36) : 0;
  const head = fitBlock(k, "display", c.head, { maxW: innerW, base, min: 40, maxLines: 5 }, COL.h - labelH - shell - subH - 30);
  const key = kind === "slam" ? keyWordIndex(c.head) : -1;
  const keyAt = impact + U;
  // The card's own height (border box) and what the column holds.
  const cardH = PAD_Y * 2 + (label ? TAG_PAD : 0) + LINE * 2 + head.height + (sub && subIn ? 22 + sub.height : 0);
  const used = labelH + cardH + k.sy + (sub && !subIn ? 36 + sub.height : 0);
  // H (plain hook) and A (card, slam): a row under everything.
  const obj = main ? rowObject(used, kind === "hook" ? 150 : 130, kind === "hook" ? 240 : 200) : 0;
  const objAt = kind === "hook" ? at : keyAt + STAG;
  // A slam with no object: a squiggle under its words (the deck, else the card).
  const ulW = Math.round(Math.min(520, sub && !subIn ? sub.width : W * 0.6));
  const squiggle = current && kind === "slam" && !obj && COL.h - used >= 10 + 44 + 12;
  // A card without a label sticker (it sits on the card's top-left
  // corner): tape over its card's corners.
  const tape = current && kind === "card" && !label;
  return (
    <Column gap={0}>
      <Tag k={k} text={label} at={at} dark={alertish} />
      <Card
        k={k}
        fill={fill}
        at={cardAt}
        W={W}
        pad={`${PAD_Y + (label ? TAG_PAD : 0)}px ${PAD_X}px ${PAD_Y}px`}
        presses={key >= 0 ? [keyAt + SLAM] : []}
        inner={tape ? { position: "relative" } : undefined}
      >
        <Lines k={k} fit={head} keyWord={key} keyFill={k.fills[0]} keyAt={keyAt} />
        {sub && subIn && <Lines k={k} fit={sub} style={{ marginTop: 22 }} />}
        {tape && <Orn look={look} beat={beat} role="frame" w={W} h={cardH} at={impact + STAG} style={{ position: "absolute", left: -LINE, top: -LINE }} />}
      </Card>
      {sub && !subIn && <Lines k={k} fit={sub} at={keyAt + STAG} style={{ marginTop: 36 }} />}
      {squiggle && <Orn look={look} beat={beat} role="underline" w={ulW} h={44} at={keyAt + STAG * 2} style={{ marginTop: 10 }} />}
      {obj > 0 && main && <Thing look={look} beat={beat} id={main} size={obj} at={objAt} slot={SLOT_MAIN} style={{ alignSelf: "flex-end", marginRight: RAIL_GAP, marginTop: OBJ_GAP }} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// ticker — the number on a row of flap cards inside an outlined card,
// counting up and locking left to right (the card presses as the last one
// locks); a meter fills for a share.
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
  const W = cardW(k);
  const pad = 28;
  const innerW = W - pad * 2 - LINE * 2;
  const maxH = Math.round(250 * look.typeScale);
  const flap = flapSpec(num, spec.face, false, innerW, maxH, false);
  const cardAt = at + (c.kicker ? STAG : 0);
  // The scene's ornament: an accent at the card's right end when the board
  // leaves it room (the board never moves for it).
  const current = React.useContext(CurrentPlanContext);
  const ACC = Math.round(Math.min(150, flap.ch));
  const accent = current && innerW - flap.width >= ACC + 40 && ACC >= 80;
  return (
    <Column gap={0}>
      <Tag k={k} text={c.kicker} at={at} />
      {flap.lead && <Block k={k} role="copy" text={flap.lead} at={cardAt} maxW={COL.w} base={44} min={30} maxLines={1} style={{ marginBottom: 18, marginTop: c.kicker ? 30 : 0 }} />}
      <Card k={k} at={cardAt} W={W} pad={`${pad + (c.kicker && !flap.lead ? TAG_PAD : 0)}px ${pad}px ${pad}px`} presses={[settle]} inner={accent ? { position: "relative" } : undefined}>
        <SplitFlap num={num} face={spec.face.key} maxW={innerW} maxH={maxH} bg={fillOf(k, beat.index)} fg={INK} ground={WHITE} unitColor={INK} at={cardAt} dur={beat.dur} u={U} upper={false} />
        {accent && <Orn look={look} beat={beat} role="accent" w={ACC} h={ACC} at={settle} style={{ position: "absolute", right: pad, top: `calc(50% - ${ACC / 2}px)` }} />}
      </Card>
      {share < 1 && (
        <div style={{ marginTop: 26 }}>
          <Meter k={k} W={W} share={share} at={cardAt + U} dur={settle - cardAt - U} fill={fillOf(k, beat.index, 1)} />
        </div>
      )}
      <Block k={k} text={c.head} at={cardAt + STAG * 3} maxW={COL.w} base={Math.round(70 * look.typeScale)} min={36} maxLines={2} style={{ marginTop: 34 }} />
      <Deck k={k} text={c.sub} at={cardAt + STAG * 5} style={{ marginTop: 18 }} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// dial — a count: the number in a card steps through each value and a
// square slams on (and presses) as each lands.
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
  const spec = roleOf(k, "num");
  const W = cardW(k);
  const sufSize = 72;
  const sufW = suffix ? textWidth(suffix, spec.face.m, sufSize, spec.track) + 24 : 0;
  const one = fitOne(k, "num", widest, W - PAD_X * 2 - LINE * 2 - sufW, Math.round(240 * look.typeScale));
  const cardAt = at + (c.kicker ? STAG : 0);
  const Q = segmented ? Math.min(64, Math.floor((COL.w - 10 - (n - 1) * 14) / n)) : 0;
  return (
    <Column gap={0}>
      <Tag k={k} text={c.kicker} at={at} />
      <Card k={k} fill={fillOf(k, beat.index)} at={cardAt} W={W} pad={`${PAD_Y + (c.kicker ? TAG_PAD : 0)}px ${PAD_X}px ${PAD_Y}px`}>
        <div style={{ display: "flex", alignItems: "baseline" }}>
          <div style={{ ...typeCss(spec, one.size), color: INK }}>{val}</div>
          {suffix && <div style={{ ...typeCss(spec, sufSize), color: INK, marginLeft: 24 }}>{suffix}</div>}
        </div>
      </Card>
      {segmented ? (
        <div style={{ display: "flex", gap: 14, marginTop: 30 }}>
          {Array.from({ length: n }, (_, j) => {
            const land = t0 + j * stepLen;
            const on = f >= land;
            const press = pressAt(f, [Math.ceil(land)]);
            return (
              <div
                key={j}
                style={{
                  width: Q,
                  height: Q,
                  boxSizing: "border-box",
                  border: `5px solid ${INK}`,
                  borderRadius: Math.min(k.look.radius, 12),
                  background: on ? k.fills[0] : WHITE,
                  boxShadow: `${(Math.sign(k.sx) * 6 * (1 - press)).toFixed(2)}px ${(6 * (1 - press)).toFixed(2)}px 0 0 ${INK}`,
                  transform: press > 0 ? `translate(${(Math.sign(k.sx) * 6 * press).toFixed(2)}px, ${(6 * press).toFixed(2)}px)` : undefined,
                  ...(f < cardAt + STAG ? { visibility: "hidden" } : null),
                }}
              />
            );
          })}
        </div>
      ) : (
        <div style={{ marginTop: 30 }}>
          <Meter k={k} W={W} share={1} at={t0} dur={t1 - t0} fill={k.fills[0]} />
        </div>
      )}
      <Deck k={k} text={c.head} at={cardAt + STAG * 3} style={{ marginTop: 34 }} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// versus — two cards in two fills, a VS sticker slapped across the seam;
// the second card lands after the first.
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
  const W = cardW(k);
  const innerW = W - PAD_X * 2 - LINE * 2;
  const seam = both ? 56 : 0;
  const shell = (PAD_Y - 4) * 2 + LINE * 2 + k.sy;
  const labelH = 54;
  const sideMaxH = Math.floor((COL.h - (c.kicker ? KICK_H : 0) - seam) / (both ? 2 : 1)) - shell - labelH;
  const fitSide = (s: { label: string; body: string }, maxW = innerW) => (s.body ? fitBlock(k, "display", s.body, { maxW, base: Math.round(80 * look.typeScale), min: 36, maxLines: 4 }, sideMaxH) : null);
  // V: an object at each card's right end, both or neither, one size: the
  // body narrows for it only when it keeps its size (a line more is fine:
  // sideMaxH still bounds it). The object reaches 10 px into the padding.
  const sideIds = current && both ? beat.objects.sides : null;
  const VS0 = 160;
  const sideW = innerW - VS0 - OBJ_GAP;
  const fA0 = hasA ? fitSide(c.left) : null;
  const fB0 = hasB ? fitSide(c.right) : null;
  const fA1 = sideIds && fA0 ? fitSide(c.left, sideW) : null;
  const fB1 = sideIds && fB0 ? fitSide(c.right, sideW) : null;
  const contentH = (sd: { label: string }, fit: Fitted | null) => (sd.label ? Math.round(30 * 1.25) + (fit ? 12 : 0) : 0) + (fit ? fit.height : 0);
  const okA = !fA0 || (fA1 && fA1.size === fA0.size);
  const okB = !fB0 || (fB1 && fB1.size === fB0.size);
  const vsS = sideIds && okA && okB ? Math.floor(Math.min(VS0, contentH(c.left, fA1) + 20, contentH(c.right, fB1) + 20)) : 0;
  const vsObj = vsS >= 110;
  const fitA = vsObj ? fA1 : fA0;
  const fitB = vsObj ? fB1 : fB0;
  const sideTreat = treatmentPick(saltFor(look, beat, slotItem(0)), N_TREAT);
  const side = (s: { label: string; body: string }, fit: Fitted | null, t0: number, fill: string, tagged = false, j: 0 | 1 = 0) => {
    const lab = s.label ? fitOne(k, "sticker", s.label, innerW, 30) : null;
    const words = (
      <>
        {lab && <div style={{ ...typeCss(lab.spec, lab.size), color: INK, marginBottom: fit ? 12 : 0 }}>{lab.text}</div>}
        {fit && <Lines k={k} fit={fit} />}
      </>
    );
    return (
      <Card k={k} fill={fill} at={t0} W={W} pad={`${PAD_Y - 4 + (tagged ? TAG_PAD : 0)}px ${PAD_X}px ${PAD_Y - 4}px`} inner={vsObj ? { display: "flex", alignItems: "center", gap: OBJ_GAP } : undefined}>
        {vsObj && sideIds ? (
          <>
            <div style={{ flex: 1, minWidth: 0 }}>{words}</div>
            <Thing look={look} beat={beat} id={sideIds[j]} size={vsS} at={t0 + SLAM} slot={slotItem(j)} variant={sideTreat} style={{ marginTop: -10, marginBottom: -10 }} />
          </>
        ) : (
          words
        )}
      </Card>
    );
  };
  const vs = fitOne(k, "sticker", "VS", 120, 46);
  const D = 118;
  return (
    <Column gap={0}>
      <Tag k={k} text={c.kicker} at={at} />
      {hasA && side(c.left, fitA, at + (c.kicker ? STAG : 0), fillOf(k, beat.index), Boolean(c.kicker), 0)}
      {both && (
        <div style={{ position: "relative", height: seam - k.sy, width: W, zIndex: 3 }}>
          <div
            style={{
              position: "absolute",
              left: W / 2 - D / 2,
              top: (seam - k.sy) / 2 - D / 2,
              width: D,
              height: D,
              boxSizing: "border-box",
              borderRadius: "50%",
              border: `${LINE}px solid ${INK}`,
              background: INK,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              ...typeCss(vs.spec, vs.size),
              color: WHITE,
              boxShadow: `${Math.sign(k.sx) * 6}px 6px 0 0 ${k.fills[0]}`,
              visibility: k.f < bAt + SLAM ? "hidden" : undefined,
              transform: `rotate(${-look.tilt * 2}deg) scale(${(1 + (1 - slamP(k.f, bAt + SLAM)) * 0.7).toFixed(4)})`,
            }}
          >
            VS
          </div>
        </div>
      )}
      {hasB && side(c.right, fitB, bAt, fillOf(k, beat.index, 1), Boolean(c.kicker) && !hasA, 1)}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// gates — a list as cards, each in its own fill with its ordinal on a solid
// ink tile; cards slam in one after another.
// ---------------------------------------------------------------------------
const Gates: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const { first, step } = gatesPace(beat.dur, at, n, Boolean(c.kicker));
  const base = Math.round((n <= 1 ? 84 : n === 2 ? 74 : n === 3 ? 66 : n === 4 ? 58 : 50) * look.typeScale);
  const gap = n <= 3 ? 26 : n === 4 ? 18 : 12;
  const T = n <= 3 ? 76 : n === 4 ? 66 : 56;
  const W = cardW(k);
  const padY = n <= 3 ? 22 : 16;
  const textW = W - PAD_X * 2 - LINE * 2 - T - 26;
  const shell = padY * 2 + LINE * 2 + k.sy;
  const rowMaxH = Math.floor((COL.h - (c.kicker ? KICK_H : 0) - (n - 1) * gap) / Math.max(1, n)) - shell;
  const spec = roleOf(k, "num");
  const ord = Math.round(T * 0.5);
  const fitAt = (it: string, w: number) => fitBlock(k, "display", it, { maxW: w, base, min: 30, maxLines: n <= 2 ? 4 : 2 }, Math.max(T, rowMaxH));
  const fits0 = items.map((it) => fitAt(it, textW));
  // L: an object (T + 12, reaching 6 px into the card's padding) at each
  // card's right end when every row keeps its size and line count beside
  // it; else the object takes the ink ordinal tile's place (T) and the
  // ordinal is a small ink sticker on its corner. Words never change. Every
  // row draws alike (one salt).
  const ids = current && beat.objects.items && beat.objects.items.length === items.length ? beat.objects.items : null;
  const OS = T + 12;
  const rightW = textW - OS - 24;
  const fits1 = ids ? items.map((it) => fitAt(it, rightW)) : null;
  const atRight = Boolean(fits1 && fits1.every((ft, j) => ft.size === fits0[j].size && ft.lines.length === fits0[j].lines.length));
  const fits = atRight && fits1 ? fits1 : fits0;
  const rowSalt = saltFor(look, beat, slotItem(0));
  // In the tile's place the object reaches E px into the card's padding on
  // every side (the words keep their box) and the ordinal is an ink badge
  // on its top-left corner.
  const E = Math.min(24, padY - 4);
  const BD = Math.max(40, Math.round(T * 0.62));
  return (
    <Column gap={0}>
      <Tag k={k} text={c.kicker} at={at} />
      {items.map((_, j) => {
        const t0 = first + j * step;
        const fit = fits[j];
        const lineH = fit.size * fit.spec.lh;
        const top = Math.max(0, (lineH - T) / 2);
        const tile = ids && !atRight ? (
          <div style={{ position: "relative", width: T, height: T, flexShrink: 0, marginTop: top }}>
            <Thing look={look} beat={beat} id={ids[j]} size={T + E * 2} at={t0 + SLAM} slot={slotItem(j)} salt={rowSalt} style={{ position: "absolute", left: -E, top: -E }} />
            <div style={{ position: "absolute", left: -E - 4, top: -E - 4, width: BD, height: BD, borderRadius: "50%", background: INK, color: WHITE, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, Math.round(BD * 0.6)), transform: `rotate(${-look.tilt}deg)`, visibility: k.f >= t0 + SLAM ? "visible" : "hidden" }}>{j + 1}</div>
          </div>
        ) : (
          <div style={{ width: T, height: T, flexShrink: 0, marginTop: top, borderRadius: Math.min(k.look.radius, 12), background: INK, color: WHITE, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, ord) }}>{j + 1}</div>
        );
        return (
          <Card key={j} k={k} fill={fillOf(k, beat.index, j)} at={t0} W={W} pad={`${padY + (j === 0 && c.kicker ? TAG_PAD : 0)}px ${PAD_X}px ${padY}px`} style={{ marginTop: j ? gap : 0 }} inner={{ display: "flex", alignItems: "flex-start", gap: 26 }}>
            {tile}
            <Lines k={k} fit={fit} />
            {ids && atRight && <Thing look={look} beat={beat} id={ids[j]} size={OS} at={t0 + SLAM} slot={slotItem(j)} salt={rowSalt} style={{ marginLeft: "auto", alignSelf: "center", marginTop: -6, marginBottom: -6 }} />}
          </Card>
        );
      })}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// options — identical white cards with letter tiles. NEUTRAL BY CONTRACT:
// every row is drawn the same at every frame (one size, one fill, one
// motion on a uniform stagger).
// ---------------------------------------------------------------------------
const Options: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const T = 72;
  const W = cardW(k);
  const padY = 16;
  const textW = W - PAD_X * 2 - LINE * 2 - T - 26;
  const want = Math.round((n <= 2 ? 72 : n === 3 ? 64 : 58) * look.typeScale);
  const sizeAt = (w: number) => Math.min(...items.map((it) => fitRole(k, "display", it, { maxW: w, base: want, min: 28, maxLines: 2 }).size), want);
  const fitsAt = (w: number, sz: number) => items.map((it) => fitRole(k, "display", it, { maxW: w, base: sz, min: sz, maxLines: 2 }));
  const size = sizeAt(textW);
  const fits0 = fitsAt(textW, size);
  // L: an object at each option's right end only when the options keep
  // their one size and every line count beside it. NEUTRAL: every option's
  // object is drawn the same way (one salt, one size, the rows' stagger).
  const ids = current && beat.objects.items && beat.objects.items.length === items.length ? beat.objects.items : null;
  const OS = T + 12;
  const optW = textW - OS - 24;
  const fits1 = ids && sizeAt(optW) === size ? fitsAt(optW, size) : null;
  const rows = fits1 && fits1.every((ft, j) => ft.lines.length === fits0[j].lines.length) ? ids : null;
  const fits = rows && fits1 ? fits1 : fits0;
  const rowSalt = saltFor(look, beat, slotItem(0));
  const h = Math.max(T, ...fits.map((x) => Math.round(x.height)));
  const first = at + STAG * 3;
  const rowGap = n <= 3 ? 22 : 16;
  const rowH = h + padY * 2 + LINE * 2 + k.sy;
  const promptMaxH = COL.h - n * rowH - (n - 1) * rowGap - (c.kicker ? KICK_H : 0) - 60;
  const spec = roleOf(k, "num");
  return (
    <Column gap={0}>
      {c.kicker && <Sticker k={k} text={c.kicker} at={at} style={{ marginBottom: 20 }} />}
      <Block k={k} text={c.head} at={at + STAG} maxW={COL.w} base={Math.round(80 * look.typeScale)} min={40} maxLines={3} maxH={promptMaxH} style={{ marginBottom: 30 }} />
      {items.map((_, j) => (
        <Card key={j} k={k} at={first + j * U} W={W} pad={`${padY}px ${PAD_X}px`} style={{ marginTop: j ? rowGap : 0 }} inner={{ height: rowH - k.sy, display: "flex", alignItems: "center", gap: 26 }}>
          <div style={{ width: T, height: T, flexShrink: 0, boxSizing: "border-box", border: `5px solid ${INK}`, borderRadius: Math.min(k.look.radius, 12), background: WHITE, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, 38), color: INK }}>{LETTERS[j]}</div>
          <Lines k={k} fit={fits[j]} />
          {rows && <Thing look={look} beat={beat} id={rows[j]} size={OS} at={first + j * U + SLAM} slot={slotItem(j)} salt={rowSalt} style={{ marginLeft: "auto", marginTop: -6, marginBottom: -6 }} />}
        </Card>
      ))}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// bars — outlined columns with hard shadows rising from an ink baseline
// (the leader in the accent fill, the rest white), values on top, labels
// underneath; when labels are too long for columns, bars run along rows.
// A withheld leader's name lands on a fill block when revealed.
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
  const grow = clamp(Math.round(beat.dur * 0.3), U * 3, U * 5);
  const P = Math.floor(COL.w / Math.max(1, n));
  const labelsOf = (j: number) => [barLabelAt(beat, j, 0), j === beat.leader && beat.leaderLabel ? beat.leaderLabel : ""].filter(Boolean);
  const colLabel = Math.min(n <= 3 ? 40 : 34, ...data.flatMap((_, j) => labelsOf(j).map((s) => fitOne(k, "copy", s, P - 24, 40).size)));
  const columns = n <= 5 && colLabel >= 26;
  const valuePx = (s: number) => Math.max(...data.map((d) => textWidth(formatValue(d.value), spec.face.m, s, spec.track, true)));
  const kickH = c.kicker ? 70 : 0;
  const subFit = c.sub ? fitRole(k, "copy", c.sub, { maxW: COL.w, base: 40, min: 28, maxLines: 2 }) : null;
  const subH = subFit ? subFit.height + 40 : 0;
  const subAt = first + n * STAG + STAG * 2;
  const fillFor = (j: number) => (j === beat.leader ? k.fills[0] : WHITE);
  const sx = Math.sign(k.sx) * 8;

  const labelEl = (j: number, one: { size: number; text: string; spec: ReturnType<typeof roleOf> }, t0: number) => {
    const named = j === beat.leader && reveal >= 0 && f >= reveal;
    const pad = Math.max(4, Math.round(one.size * 0.14));
    const s = named ? 1 + (1 - slamP(f, reveal)) * 0.3 : 1;
    return (
      <div style={{ ...typeCss(one.spec, one.size), color: INK, ...(named ? { ...blockCss(k, k.fills[1], pad), transform: `scale(${s.toFixed(4)})` } : null), visibility: f < t0 ? "hidden" : undefined }}>{one.text}</div>
    );
  };
  const valueOf = (v: number, g: number) => (g >= 1 ? formatValue(v) : formatLike(v * g, { decimals: decimalsOf(v), grouped: true }));

  if (columns) {
    const valSize = Math.floor(Math.min(n <= 3 ? 50 : 42, ((P - 16) * 42) / Math.max(1, valuePx(42))));
    const cw = Math.min(160, Math.floor(P * 0.6));
    const labelH = Math.ceil(colLabel * 1.3) + 30;
    const valH = Math.ceil(valSize * 1.1) + 14;
    const Hmax = Math.max(160, Math.min(620, COL.h - kickH - subH - labelH - valH - 10));
    const baseY = valH + Hmax;
    return (
      <Column gap={0}>
        {c.kicker && <Sticker k={k} text={c.kicker} at={at} style={{ marginBottom: 26 }} />}
        <div style={{ position: "relative", width: COL.w, height: baseY + labelH }}>
          {data.map((d, j) => {
            const t0 = first + j * STAG;
            const g = prog(f, t0 + 2, t0 + 2 + grow, EASE.out);
            const target = Math.max(24, Math.round((Math.abs(d.value) / max) * Hmax));
            const hNow = Math.round(target * g);
            const label = fitOne(k, "copy", barLabelAt(beat, j, f), P - 24, colLabel);
            const cx = j * P + P / 2;
            return (
              <React.Fragment key={j}>
                {hNow > 0 && (
                  <div
                    style={{
                      position: "absolute",
                      left: cx - cw / 2,
                      top: baseY - hNow,
                      width: cw,
                      height: hNow + LINE / 2,
                      boxSizing: "border-box",
                      border: `${LINE}px solid ${INK}`,
                      borderBottom: "none",
                      borderRadius: `${Math.min(k.look.radius, 12)}px ${Math.min(k.look.radius, 12)}px 0 0`,
                      background: fillFor(j),
                      boxShadow: `${sx}px 0 0 0 ${INK}`,
                    }}
                  />
                )}
                <div style={{ position: "absolute", left: j * P, width: P, top: baseY - hNow - valH, height: valH, display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 10, visibility: g > 0 ? "visible" : "hidden" }}>
                  <div style={{ ...typeCss(spec, valSize), color: INK }}>{valueOf(d.value, g)}</div>
                </div>
                <div style={{ position: "absolute", left: j * P, width: P, top: baseY + 24, display: "flex", justifyContent: "center" }}>{labelEl(j, label, t0)}</div>
              </React.Fragment>
            );
          })}
          <div style={{ position: "absolute", left: 0, top: baseY, width: COL.w, height: LINE, background: INK, ...slamCss(k, at + 2, 0, 0) }} />
        </div>
        {subFit && <Lines k={k} fit={subFit} at={subAt} style={{ marginTop: 40 }} />}
      </Column>
    );
  }

  const m =
    n <= 2
      ? { bh: 60, label: 50, val: 54, gap: 44 }
      : n === 3
        ? { bh: 54, label: 46, val: 50, gap: 36 }
        : n === 4
          ? { bh: 46, label: 42, val: 46, gap: 28 }
          : { bh: 38, label: 36, val: 40, gap: 20 };
  const valW = valuePx(m.val) + 34 + Math.abs(sx);
  const reach = COL.w - valW;
  return (
    <Column gap={0}>
      {c.kicker && <Sticker k={k} text={c.kicker} at={at} style={{ marginBottom: 34 }} />}
      {data.map((d, j) => {
        const t0 = first + j * STAG;
        const g = prog(f, t0 + 2, t0 + 2 + grow, EASE.out);
        // A floor of 1.6x the bar's height: a shorter rounded bar reads as a 0.
        const target = Math.max(Math.round(m.bh * 1.6), Math.round((Math.abs(d.value) / max) * reach));
        const label = fitOne(k, "copy", barLabelAt(beat, j, f), COL.w - 20, m.label);
        const len = Math.round(target * g);
        return (
          <div key={j} style={{ alignSelf: "stretch", marginTop: j ? m.gap : 0 }}>
            <div style={{ display: "flex", marginBottom: 14 }}>{labelEl(j, label, t0)}</div>
            <div style={{ position: "relative", height: m.bh + 8 }}>
              {len > 0 && (
                <div style={{ position: "absolute", left: 0, top: 0, width: len, height: m.bh, boxSizing: "border-box", border: `${LINE}px solid ${INK}`, borderRadius: Math.min(k.look.radius, m.bh / 2), background: fillFor(j), boxShadow: `${sx}px 8px 0 0 ${INK}` }} />
              )}
              <div style={{ position: "absolute", left: len + Math.abs(sx) + 20, top: m.bh / 2 - m.val * 0.5, ...typeCss(spec, m.val), color: INK, visibility: g > 0 ? "visible" : "hidden" }}>{valueOf(d.value, g)}</div>
            </div>
          </div>
        );
      })}
      {subFit && <Lines k={k} fit={subFit} at={subAt} style={{ marginTop: 44 }} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// icon — a square card in a fill: a stock shape redrawn into the subject's
// icon (solid ink with a white icon for a risk).
// ---------------------------------------------------------------------------
const SHAPES = ["bolt", "node", "globe"];

const Icon: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const main = current ? beat.objects.main : null;
  const c = beat.content;
  const at = enterAt + 2;
  const T = 270;
  const ICON = Math.round(T * 0.56);
  const pool = SHAPES.filter((d) => d !== beat.icon);
  const from = pool[Math.floor(hash(look.kindSalt + 3, beat.index) * pool.length) % pool.length];
  const cardAt = at + (c.kicker ? STAG : 0);
  const morphAt = cardAt + SLAM + U;
  const inv = beat.risk;
  const headMaxH = COL.h - T - k.sy - 40 - (c.kicker ? KICK_H : 0) - (c.sub ? 170 : 0);
  return (
    <Column gap={0}>
      <Tag k={k} text={c.kicker} at={at} dark={inv} />
      {main ? (
        // I: the library object takes the card's place (and its room).
        // The label sticker overlaps what is under it by 20 px: the object
        // drops clear of it in the same height.
        <Thing look={look} beat={beat} id={main} size={T - (c.kicker ? 24 : 0)} at={cardAt} slot={SLOT_MAIN} style={{ marginTop: c.kicker ? 24 : 0, marginBottom: k.sy }} />
      ) : (
        <Card k={k} fill={inv ? INK : fillOf(k, beat.index)} at={cardAt} W={T} pad="0" inner={{ height: T, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: ICON, height: ICON }}>
            <IconMorph from={from} to={beat.icon} color={inv ? WHITE : INK} strokeWidth={2.6} start={morphAt} dur={U * 2} size={ICON} />
          </div>
        </Card>
      )}
      <Block k={k} text={c.head} at={cardAt + STAG * 3} maxW={COL.w} base={Math.round(80 * look.typeScale)} min={40} maxLines={3} maxH={headMaxH} style={{ marginTop: 36 }} />
      <Deck k={k} text={c.sub} at={cardAt + STAG * 6} style={{ marginTop: 18 }} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the sourced sentence in a white card under a fat quote mark,
// the source on a sticker under it.
// ---------------------------------------------------------------------------
const Excerpt: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const c = beat.content;
  const at = enterAt + 2;
  const W = cardW(k);
  const textW = W - PAD_X * 2 - LINE * 2;
  const subFit = c.sub ? fitRole(k, "copy", c.sub, { maxW: textW, base: 36, min: 26, maxLines: 3 }) : null;
  const Qs = 92;
  const headMaxH = COL.h - Qs - 24 - PAD_Y * 2 - LINE * 2 - k.sy - (c.kicker ? KICK_H : 0) - (subFit ? 22 + subFit.height : 0) - (c.via ? 96 : 0) - 30;
  const head = fitBlock(k, "copy", c.head, { maxW: textW, base: Math.round(58 * look.typeScale), min: 32, maxLines: 7 }, headMaxH);
  const cardAt = at + (c.kicker ? STAG : 0);
  const end = cardAt + SLAM + U;
  return (
    <Column gap={0}>
      <Tag k={k} text={c.kicker} at={at} />
      <Card k={k} at={cardAt} W={W} pad={`${PAD_Y + (c.kicker ? TAG_PAD : 0)}px ${PAD_X}px ${PAD_Y}px`}>
        <Quote k={k} size={Qs} fill={fillOf(k, beat.index)} style={{ marginBottom: 24 }} />
        <Lines k={k} fit={head} />
        {subFit && <Lines k={k} fit={subFit} style={{ marginTop: 22 }} />}
      </Card>
      {c.via && <Sticker k={k} text={`VIA ${c.via}`} at={end} fill={fillOf(k, beat.index, 1)} tilt={look.tilt} style={{ marginTop: 30, marginLeft: 18 }} />}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action as a big button in the accent fill with a hard
// shadow; it presses into the shadow twice after it lands.
// ---------------------------------------------------------------------------
const Stamp: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const c = beat.content;
  const at = enterAt + 2;
  const hasCard = Boolean(c.head || c.sub);
  const land = stampLand(at, hasCard);
  const W = cardW(k);
  const A = 96;
  const padX = 40;
  const badge = fitRole(k, "display", c.badge, { maxW: W - padX * 2 - LINE * 2 - A - 34, base: hasCard ? 66 : 80, min: 32, maxLines: 3 });
  return (
    <Column gap={54}>
      {hasCard && (
        <div style={{ alignSelf: "stretch" }}>
          <Block k={k} text={c.head} at={at + STAG} maxW={COL.w} base={Math.round(80 * look.typeScale)} min={36} maxLines={4} />
          {c.sub && <Block k={k} role="copy" text={c.sub} at={at + STAG * 4} maxW={COL.w} base={42} min={28} maxLines={3} style={{ marginTop: c.head ? 22 : 0 }} />}
        </div>
      )}
      {c.badge && (
        <Card k={k} fill={k.fills[0]} at={land - SLAM} W={W} pad={`34px ${padX}px`} presses={[land + U + 4, land + U * 4]} inner={{ display: "flex", alignItems: "center", gap: 34 }}>
          {current ? <Orn look={look} beat={beat} role="pointer" w={A} h={Math.round(A * 0.72)} at={land} /> : <Arrow k={k} size={A} fill={WHITE} />}
          <Lines k={k} fit={badge} />
        </Card>
      )}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// reveal — the answer letter in a card: the withheld mark sits there until
// the letter slams in over it and the card presses.
// ---------------------------------------------------------------------------
const Reveal: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const letter = beat.answerLetter;
  const land = revealLand(at, Boolean(letter));
  const T = 240;
  const spec = roleOf(k, "num");
  const L = Math.round(150 * Math.min(1, (T - 60) / Math.max(1, textWidth("W", spec.face.m, 150, spec.track, true))));
  const wSize = Math.floor(Math.min(96, ((T - 60) * 100) / Math.max(1, textWidth(WITHHELD, spec.face.m, 100, spec.track, true))));
  const cardAt = at + (c.kicker ? STAG : 0);
  const headMaxH = COL.h - (letter ? T + k.sy + 40 : 0) - (c.kicker ? KICK_H : 0) - (c.sub ? 170 : 0);
  const s = 1 + (1 - slamP(f, land)) * 0.8;
  return (
    <Column gap={0}>
      <Tag k={k} text={c.kicker} at={at} />
      {letter && (
        <Card k={k} fill={k.fills[0]} at={cardAt} W={T} pad="0" presses={[land + SLAM]} inner={{ height: T, position: "relative" }}>
          {f < land && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, wSize), color: INK }}>{WITHHELD}</div>}
          {f >= land && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, L), color: INK, transform: `scale(${s.toFixed(4)})` }}>{letter}</div>}
        </Card>
      )}
      <Block k={k} text={c.head} at={letter ? land + 6 : cardAt} maxW={COL.w} base={Math.round(100 * look.typeScale)} min={44} maxLines={4} maxH={headMaxH} style={{ marginTop: letter ? 36 : 0 }} />
      <Deck k={k} text={c.sub} at={(letter ? land : at) + U + 8} style={{ marginTop: 18 }} />
    </Column>
  );
};

// ---------------------------------------------------------------------------
// logo — the channel's name in the accent card under a turning starburst,
// the handle on a sticker.
// ---------------------------------------------------------------------------
const Logo: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const current = React.useContext(CurrentPlanContext);
  const at = enterAt + 2;
  const nameAt = logoName(at);
  const W = cardW(k);
  const name = fitOne(k, "display", CHANNEL_NAME, W - PAD_X * 2 - LINE * 2, Math.round(104 * look.typeScale));
  return (
    <Column align="center" gap={0}>
      {current ? (
        <Orn look={look} beat={beat} role="accent" w={150} h={150} at={nameAt + STAG} style={{ marginBottom: -40, zIndex: 2 }} />
      ) : (
        <div style={{ ...slamCss(k, nameAt + STAG), marginBottom: -40, position: "relative", zIndex: 2 }}>
          <Star k={k} size={150} fill={k.fills[1]} style={{ transform: `rotate(${(k.f * 0.8).toFixed(2)}deg)` }} />
        </div>
      )}
      <Card k={k} fill={k.fills[0]} at={nameAt - SLAM} pad={`44px ${PAD_X}px 40px`}>
        <div style={{ ...typeCss(name.spec, name.size), color: INK }}>{name.text}</div>
      </Card>
      {beat.content.handle && <Sticker k={k} text={beat.content.handle} at={nameAt + U} fill={WHITE} size={38} role="copy" tilt={look.tilt} style={{ marginTop: 26 }} />}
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
