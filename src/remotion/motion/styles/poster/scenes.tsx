// styles/poster/scenes.tsx — one renderer per beat kind for the Poster style.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, beat.answerLetter, the scene's own numbers, option letters,
// list ordinals, the channel name, ALERT_LABEL and the chrome words in
// look.ts (VS, VIA, /). It chooses only HOW to show them. Every oversized
// background element is one of those too: the scene's index, its answer
// letter, or its icon.
//
// LAYOUT: everything readable sits in the column (x 90..990, y 288..1286).
// Heights are computed from font metrics before anything is drawn, so a
// scene knows how tall its stack is: a short stack (wide faces, few words)
// is set low and the scene's figure takes the band above it; a tall stack is
// centred with the figure ghosted behind.
//
// OBJECTS (art.tsx), current plans only: the scene's library object takes
// the figure's band — the hook's hero, the icon's object and the accent of
// a slam or payoff are drawn flat in that text-free band (inside the
// column, left of the rail) in place of the oversized figure; a scene with
// an object asks for the band even when the look has no figure. A tall
// stack leaves no band: no object, the figure ghosts behind as before. A
// card's accent sits in the free band above its label. Versus objects sit
// in each half's free room (above the top side, below the bottom one, on
// that half's colours). Ornaments, one per scene: a stamp gets a bold arrow
// beside its seal, a slam with no figure a bar under its words.
import React from "react";
import { useCurrentFrame } from "remotion";
import type { Face } from "../../engine/fonts";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import { barLabelAt } from "../../engine/plan";
import { ALERT_LABEL, CHANNEL_NAME, SAFE } from "../../engine/safe";
import { fitLines } from "../../engine/text";
import { prog } from "../../engine/timeline";
import type { BeatKind, NumberParts, SceneCtx } from "../../engine/types";
import {
  Body,
  COL_H,
  CapLine,
  Column,
  Gap,
  Giant,
  Kicker,
  LABEL_TRACK,
  LabelLines,
  RULE,
  Seal,
  Slab,
  Tag,
  TypeBlock,
  W,
  X0,
  Y0,
  Y1,
  bodySpec,
  boxColors,
  boxLast,
  ease,
  emW,
  facesOf,
  fitBlock,
  fitCap,
  fitInCircle,
  fitOneLine,
  formatValue,
  inU,
  kickerSpec,
  labelSpec,
  tagH,
  up,
  wipeClip,
  type BodySpec,
  type KickerSpec,
  type Zone,
} from "./kit";
import { STAG, U, VERSUS_HALF_AT, WIPE, dialIndexAt, dialSteps, invert, invertsAt, schemeFor, type PosterLook, type Scheme } from "./look";
import { Field, Wipe, barColor, wipeDir, wipeP } from "./stage";
import { LibraryShape, PosterObject, PosterOrnament, art } from "./art";

type Ctx = SceneCtx<PosterLook>;

// --- The object library ---------------------------------------------------------
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
/** A right-aligned item's margin from the column's right edge to the rail. */
const RAIL_GAP = X0 + W - RIGHT;
const saltFor = (ctx: Ctx, slot: number) => slotSalt(ctx.look.kindSalt, ctx.beat.index, slot);

/** A library object in a size x size box on scheme `sc`. */
const Thing: React.FC<{ ctx: Ctx; sc: Scheme; id: string; size: number; at: number; slot: number; variant?: number; style?: React.CSSProperties }> = ({ ctx, sc, id, size, at, slot, variant, style }) => {
  const sl = saltFor(ctx, slot);
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0, pointerEvents: "none", ...style }}>
      <PosterObject look={ctx.look} id={id} size={size} variant={variant ?? treatmentPick(sl, art.treatments.length)} at={at} salt={sl} risk={ctx.beat.risk} scheme={sc} />
    </div>
  );
};

/** The scene's one library ornament in a w x h box on scheme `sc`. */
const Orn: React.FC<{ ctx: Ctx; sc: Scheme; role: OrnamentRole; w: number; h: number; at: number; style?: React.CSSProperties }> = ({ ctx, sc, role, w, h, at, style }) => {
  const sl = saltFor(ctx, SLOT_ORNAMENT);
  return (
    <div style={{ position: "relative", width: w, height: h, flexShrink: 0, pointerEvents: "none", ...style }}>
      <PosterOrnament look={ctx.look} role={role} w={w} h={h} variant={variantPick(sl, art.ornaments[role])} at={at} salt={sl} scheme={sc} />
    </div>
  );
};

/** The scene's main object under the current planner (null otherwise). */
const useMain = (ctx: Ctx): string | null => {
  const current = React.useContext(CurrentPlanContext);
  return current ? ctx.beat.objects.main : null;
};

/** The library object as the scene's oversized figure behind the text, in
 * the ghost colour (ink clears 7:1 on it) — the legacy Giant's icon
 * geometry and slide, the object's own silhouette. */
const GhostObject: React.FC<{ id: string; s: Scheme; p: number }> = ({ id, s, p }) => {
  if (!s.ghost) return null;
  const size = 980;
  return (
    <div style={{ position: "absolute", left: SAFE.W - size + 170, top: 1560 - size, transform: p >= 1 ? undefined : `translateX(${(1 - p) * 560}px)` }}>
      <LibraryShape id={id} size={size} color={s.ghost} />
    </div>
  );
};

/** The main object drawn flat in a figure band, inside the column: right
 * of a left-aligned stack (left of the rail), centred over a centred one;
 * 150..520 px, nothing when the band is smaller. */
const BandObject: React.FC<{ ctx: Ctx; sc: Scheme; id: string; zone: Zone; at: number }> = ({ ctx, sc, id, zone, at }) => {
  const top = Math.max(zone.top, Y0);
  const zh = zone.bottom - top;
  const size = Math.floor(Math.min(zh, 520));
  if (size < 150) return null;
  const left = ctx.look.align === "centre" ? X0 + (W - size) / 2 : RIGHT - size;
  return <Thing ctx={ctx} sc={sc} id={id} size={size} at={at} slot={SLOT_MAIN} style={{ position: "absolute", left, top: top + (zh - size) / 2 }} />;
};

const useKit = ({ beat, look }: Ctx) => {
  const frame = useCurrentFrame();
  const { display, label } = facesOf(look);
  return { frame, display, label, s: schemeFor(look, beat.index), c: beat.content, ts: look.typeScale, align: look.align, from: look.enter };
};

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Base size of the secondary line, px. */
const SUB = 48;
const KICK_GAP = 34;
const SUB_GAP = 44;

const kPart = (k: KickerSpec | null) => (k ? k.h + KICK_GAP : 0);
const subPart = (b: BodySpec | null) => (b ? b.h + SUB_GAP : 0);

// --- Placement ----------------------------------------------------------------
interface Placement {
  top: number;
  bottom: number;
  justify: "center" | "flex-end";
  /** Text-free band for the scene's figure, when the stack is short. */
  zone: Zone | null;
}

/** Where a stack of height h goes. With a figure to show and room to show
 * it, the stack sits low and the figure gets the band above; otherwise the
 * stack is centred in the column. */
const place = (h: number, figure: boolean, need = 400): Placement => {
  const free = COL_H - h;
  if (figure && free >= need) {
    const bottom = Y1 - 84;
    return { top: Y0, bottom, justify: "flex-end", zone: { top: Y0 - 44, bottom: bottom - h - 60 } };
  }
  return { top: Y0, bottom: Y1, justify: "center", zone: null };
};

/** Which figure a scene with no number of its own shows, per look. */
const figureOf = (look: PosterLook, s: Scheme): "icon" | "numeral" | null =>
  look.giant === "icon" ? "icon" : look.giant === "numeral" && s.ghost ? "numeral" : null;

const SceneGiant: React.FC<{ ctx: Ctx; s: Scheme; at: number; f: Face; zone: Zone | null }> = ({ ctx, s, at, f, zone }) => {
  const frame = useCurrentFrame();
  const { beat, look } = ctx;
  const main = useMain(ctx);
  const fig = figureOf(look, s);
  if (!fig) return null;
  const p = prog(frame, at, at + WIPE, ease);
  if (fig === "icon" && main && !zone) return <GhostObject id={main} s={s} p={p} />;
  return fig === "icon" ? <Giant icon={beat.icon} f={f} s={s} p={p} zone={zone} /> : <Giant text={String(beat.index + 1)} f={f} s={s} p={p} zone={zone} />;
};

// ---------------------------------------------------------------------------
// hook — a justified block headline, one line knocked out of an accent block.
// The headline, its tag, the block and the figure have landed before frame 0
// (the cover); only the deck arrives after it.
// ---------------------------------------------------------------------------
const HookScene: React.FC<Ctx> = (ctx) => {
  const { beat, look, enterAt } = ctx;
  const { frame, display, label, s, c, ts, align, from } = useKit(ctx);
  const tagText = beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "";
  const hero = useMain(ctx);
  const figure = look.giant !== "none" || Boolean(hero);
  const spec = React.useMemo(() => {
    const k = kickerSpec(tagText, look, label, W, beat.alert);
    const deck = bodySpec(c.sub, label, { maxW: W, base: Math.round(52 * ts), maxLines: 3 });
    const maxH = COL_H - kPart(k) - subPart(deck);
    const head = fitBlock(c.head, display, { maxW: W, maxH: Math.min(maxH, 780), maxLines: look.width === "wide" ? 6 : 5, maxCap: 350 * ts, boxed: boxLast });
    const pl = place(kPart(k) + (head?.height ?? 0) + subPart(deck), figure);
    return { k, deck, head, pl };
  }, [tagText, c.sub, c.head, look, label, display, ts, beat.alert, figure]);
  const { pl } = spec;
  const alertTag = beat.alert && s.accentBody ? { bg: s.accent, fg: s.onAccent } : undefined;
  return (
    <Field s={s} look={look} beat={beat}>
      {hero && pl.zone ? (
        <BandObject ctx={ctx} sc={s} id={hero} zone={pl.zone} at={enterAt + 2} />
      ) : hero && look.giant !== "none" ? (
        <GhostObject id={hero} s={s} p={prog(frame, enterAt, enterAt + WIPE, ease)} />
      ) : (
        look.giant !== "none" && <Giant icon={beat.icon} f={display} s={s} p={prog(frame, enterAt, enterAt + WIPE, ease)} zone={pl.zone} />
      )}
      <Column align={align} top={pl.top} bottom={pl.bottom} justify={pl.justify}>
        <Kicker k={spec.k} f={label} s={s} at={enterAt} align={align} bg={alertTag?.bg} fg={alertTag?.fg} />
        {spec.k && <Gap h={KICK_GAP} />}
        <TypeBlock b={spec.head} f={display} s={s} at={enterAt + STAG} align={align} from={from} />
        {spec.deck && <Gap h={SUB_GAP} />}
        <Body b={spec.deck} f={label} color={s.ink} at={Math.max(enterAt + 3 * U, 4)} align={align} from={from} />
      </Column>
    </Field>
  );
};

// ---------------------------------------------------------------------------
// ticker — the number on a row of split-flap cards spanning the measure.
// Cards count up to the script's digits and lock left to right; the settled
// string is the script's own, formatting included.
// ---------------------------------------------------------------------------
interface FlapSpec {
  /** Digit font size. */
  size: number;
  cells: { ch: string; digit: boolean; w: number }[];
  ch: number;
  gap: number;
  sym: string;
  suffix: string;
  lead: string;
  unit: number;
  unitGap: number;
  width: number;
}

const CURRENCY = /[$€£¥]\s*$/;

function flapSpec(num: NumberParts, f: Face, wide: boolean, maxW: number, maxH: number): FlapSpec {
  const cur = num.prefix.match(CURRENCY);
  const sym = cur ? cur[0].trim() : "";
  const lead = up((cur ? num.prefix.slice(0, cur.index) : num.prefix).trim());
  const suffix = up(num.suffix.trim());
  const toks = (num.number.match(/\d|\D/g) ?? []).map((ch) => ({ ch, digit: /\d/.test(ch) }));
  // Everything in em of the digit size, then solved for the measure.
  const cw = f.m.dig / (wide ? 0.86 : 0.74);
  const widths = toks.map((t) => (t.digit ? cw : Math.max(emW(t.ch, f) * 1.7, cw * 0.34)));
  const gap = cw * 0.07;
  const unitK = 0.5;
  const unitGap = cw * 0.16;
  const unitsEm = (sym ? emW(sym, f) * unitK + unitGap : 0) + (suffix ? emW(suffix, f) * unitK + unitGap : 0);
  const rowEm = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, toks.length - 1) + unitsEm;
  const chEm = Math.max(f.m.cap / 0.64, cw * 1.3);
  const size = Math.max(1, Math.min(maxW / rowEm, maxH / chEm));
  return {
    size,
    cells: toks.map((t, i) => ({ ...t, w: widths[i] * size })),
    ch: chEm * size,
    gap: gap * size,
    sym,
    suffix,
    lead,
    unit: unitK * size,
    unitGap: unitGap * size,
    width: rowEm * size,
  };
}

/** One card of the board. While it flips, the card is split across the
 * middle: the upper half shows this frame's glyph and the lower half the
 * previous frame's, so the halves disagree for a frame (the flap). Once the
 * digit locks the split closes and the card is one solid block. */
const FlapCard: React.FC<{ top: string; bottom: string; f: Face; size: number; w: number; h: number; bg: string; fg: string; ground: string; p: number; open: boolean }> = ({
  top,
  bottom,
  f,
  size,
  w,
  h,
  bg,
  fg,
  ground,
  p,
  open,
}) => {
  const capH = f.m.cap * size;
  const y = (h - capH) / 2;
  const split = open ? Math.max(3, Math.round(h * 0.022)) : 0;
  const half = (h - split) / 2;
  const glyph = (ch: string, shift: number) => (
    <div style={{ position: "absolute", left: 0, top: y - shift }}>
      <CapLine text={ch} f={f} size={size} color={fg} width={w} align="centre" />
    </div>
  );
  const notch = Math.max(4, Math.round(w * 0.05));
  return (
    <div style={{ position: "relative", width: w, height: h, flexShrink: 0, clipPath: wipeClip(p, "top") }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: w, height: half + (open ? 0 : 1), background: bg, overflow: "hidden" }}>{glyph(top, 0)}</div>
      <div style={{ position: "absolute", left: 0, top: half + split, width: w, height: half, background: bg, overflow: "hidden" }}>{glyph(bottom, half + split)}</div>
      {open && <div style={{ position: "absolute", left: 0, top: half - notch, width: notch, height: split + 2 * notch, background: ground }} />}
      {open && <div style={{ position: "absolute", right: 0, top: half - notch, width: notch, height: split + 2 * notch, background: ground }} />}
    </div>
  );
};

const TickerScene: React.FC<Ctx> = (ctx) => {
  const { beat, look, enterAt } = ctx;
  const { frame, display, label, s, c, ts, align, from } = useKit(ctx);
  const num = c.num;
  const figure = !!figureOf(look, s);
  const wide = look.width === "wide";
  const spec = React.useMemo(() => {
    const k = kickerSpec(c.kicker, look, label);
    const sub = bodySpec(c.sub, label, { maxW: W, base: Math.round(SUB * ts), maxLines: 3 });
    const fixed = kPart(k) + subPart(sub);
    const lead = num ? up(num.prefix.replace(CURRENCY, "").trim()) : "";
    const leadCap = 72 * ts;
    const leadH = lead ? leadCap + 24 : 0;
    const flap0 = num ? flapSpec(num, display, wide, W, 540 * ts) : null;
    const rest = fitBlock(c.head, display, { maxW: W, maxH: Math.min(300, (COL_H - fixed) * 0.4), maxLines: 3, maxCap: flap0 ? Math.max(120, flap0.ch * 1.15) : 300 });
    const restH = rest ? rest.height + 30 : 0;
    const flap = num ? flapSpec(num, display, wide, W, Math.max(80, Math.min(540 * ts, COL_H - fixed - restH - leadH))) : null;
    const pl = place(fixed + leadH + (flap?.ch ?? 0) + restH, figure);
    return { k, sub, rest, flap, lead, leadCap, pl };
  }, [c.kicker, c.sub, c.head, num, look, label, display, ts, wide, figure]);

  const { flap, pl } = spec;
  const digits = flap ? flap.cells.filter((x) => x.digit).length : 0;
  // Cards lock left to right; the last by about a third of the scene.
  const first = enterAt + 12;
  const last = Math.max(first, Math.min(first + (digits - 1) * 3, enterAt + Math.round(beat.dur * 0.4) - 8));
  const settleOf = (j: number) => (digits <= 1 ? first : Math.round(first + ((last - first) * j) / (digits - 1)));
  const shown = (target: number, settle: number, f: number) => {
    if (f >= settle) return target;
    const left = Math.ceil((settle - f) / 2);
    return (((target - left) % 10) + 10) % 10;
  };
  let d = -1;
  return (
    <Field s={s} look={look} beat={beat}>
      <SceneGiant ctx={ctx} s={s} at={enterAt} f={display} zone={pl.zone} />
      <Column align={align} top={pl.top} bottom={pl.bottom} justify={pl.justify}>
        <Kicker k={spec.k} f={label} s={s} at={enterAt} align={align} />
        {spec.k && <Gap h={KICK_GAP} />}
        {spec.lead && (
          <>
            <CapLine text={spec.lead} f={display} size={spec.leadCap / display.m.cap} color={s.ink} width={W} align={align} p={inU(frame, enterAt + STAG)} from={from} />
            <Gap h={24} />
          </>
        )}
        {flap && (
          <div style={{ display: "flex", flexWrap: "nowrap", alignItems: "flex-start", height: flap.ch, flexShrink: 0 }}>
            {flap.sym && (
              <div style={{ marginRight: flap.unitGap }}>
                <CapLine text={flap.sym} f={display} size={flap.unit} color={s.accentInk} width={Math.ceil(emW(flap.sym, display) * flap.unit) + 2} p={inU(frame, enterAt + STAG)} />
              </div>
            )}
            {flap.cells.map((cell, i) => {
              const p = inU(frame, enterAt + STAG + i * STAG);
              const common = { f: display, size: flap.size, w: cell.w, h: flap.ch, bg: s.ink, fg: s.ground, ground: s.ground, p };
              if (!cell.digit)
                return (
                  <div key={i} style={{ marginLeft: i ? flap.gap : 0 }}>
                    <FlapCard top={cell.ch} bottom={cell.ch} open={frame < last + 2} {...common} />
                  </div>
                );
              d++;
              const settle = settleOf(d);
              const target = Number(cell.ch);
              return (
                <div key={i} style={{ marginLeft: i ? flap.gap : 0 }}>
                  <FlapCard top={String(shown(target, settle, frame))} bottom={String(shown(target, settle, frame - 1))} open={frame < settle + 2} {...common} />
                </div>
              );
            })}
            {flap.suffix && (
              <div style={{ marginLeft: flap.unitGap }}>
                <CapLine text={flap.suffix} f={display} size={flap.unit} color={s.accentInk} width={Math.ceil(emW(flap.suffix, display) * flap.unit) + 2} p={inU(frame, enterAt + U)} />
              </div>
            )}
          </div>
        )}
        {spec.rest && <Gap h={30} />}
        <TypeBlock b={spec.rest} f={display} s={s} at={enterAt + U} align={align} from={from} />
        {spec.sub && <Gap h={SUB_GAP} />}
        <Body b={spec.sub} f={label} color={s.ink} at={enterAt + U + 2 * STAG} align={align} from={from} />
      </Column>
    </Field>
  );
};

/** Frame at which a ticker's last card locks (for the sound cue). */
export const tickerLockAt = (dur: number, number: string): number => {
  const digits = (number.match(/\d/g) ?? []).length;
  return Math.max(12, Math.min(12 + (digits - 1) * 3, Math.round(dur * 0.4) - 8));
};

// ---------------------------------------------------------------------------
// dial — huge numerals; the whole frame inverts as the count moves (thinned
// to stay under the flash limit: see dialSteps).
// ---------------------------------------------------------------------------
const DialScene: React.FC<Ctx> = (ctx) => {
  const { beat, look, enterAt } = ctx;
  const { frame, display, label, s, c, ts, align, from } = useKit(ctx);
  const steps = React.useMemo(() => dialSteps(beat), [beat]);
  const spec = React.useMemo(() => {
    const k = kickerSpec(c.kicker, look, label);
    const cap = fitBlock(c.head, display, { maxW: W, maxH: 230, maxLines: 3, maxCap: 120 * ts });
    const capH = cap ? cap.height + 40 : 0;
    const values = steps.map((x) => String(x.value));
    const suffix = up(c.count?.suffix ?? "");
    const room = Math.min(680, COL_H - kPart(k) - capH);
    // One size for every value, so the numeral never jumps scale.
    const unitK = 0.32;
    const widestEm = Math.max(1e-6, ...values.map((v) => emW(v, display)));
    const size = Math.max(1, Math.min(room / display.m.cap, W / ((widestEm + (suffix ? emW(suffix, display) * unitK + 0.06 : 0)) * 1.004)));
    return { k, cap, suffix, size, boxW: Math.ceil(widestEm * size) + 4, unit: size * unitK };
  }, [c.kicker, c.head, c.count, steps, look, label, display, ts]);

  const content = (sc: Scheme, value: string, prev: string | null, q: number) => (
    <Column align={align}>
      <Kicker k={spec.k} f={label} s={sc} at={enterAt} align={align} />
      {spec.k && <Gap h={KICK_GAP} />}
      {value !== "" && (
        <div style={{ display: "flex", flexWrap: "nowrap", alignItems: "flex-end", flexShrink: 0 }}>
          <div style={{ position: "relative", width: spec.boxW, height: display.m.cap * spec.size }}>
            {prev !== null && q < 1 && (
              <div style={{ position: "absolute", left: 0, top: 0 }}>
                <CapLine text={prev} f={display} size={spec.size} color={sc.ink} width={spec.boxW} align={align} p={1 - q} from="above" tight />
              </div>
            )}
            <div style={{ position: "absolute", left: 0, top: 0 }}>
              <CapLine text={value} f={display} size={spec.size} color={sc.ink} width={spec.boxW} align={align} p={prev !== null ? q : inU(frame, enterAt + STAG)} tight />
            </div>
          </div>
          {spec.suffix && (
            <div style={{ marginLeft: spec.size * 0.06 }}>
              <CapLine text={spec.suffix} f={display} size={spec.unit} color={sc.accentInk} width={Math.ceil(emW(spec.suffix, display) * spec.unit) + 2} p={inU(frame, enterAt + U)} />
            </div>
          )}
        </div>
      )}
      {spec.cap && value !== "" && <Gap h={40} />}
      <TypeBlock b={spec.cap} f={display} s={sc} at={enterAt + U} align={align} from={from} />
    </Column>
  );

  if (!steps.length) return <Field s={s} look={look} beat={beat}>{content(s, "", null, 1)}</Field>;

  const i = dialIndexAt(steps, frame);
  // First step of the run that shares this field.
  let g = i;
  while (g > 0 && steps[g - 1].inverted === steps[i].inverted) g--;
  const cur = steps[i].inverted ? invert(s) : s;
  const before = steps[i].inverted ? s : invert(s);
  // A value swaps by mask inside its field when there is time to see it.
  const swaps = i > g && beat.dur / steps.length >= U;
  const q = swaps ? inU(frame, steps[i].at) : 1;
  return (
    <>
      {g > 0 && (
        <Field s={before} look={look} beat={beat}>
          {content(before, String(steps[g - 1].value), null, 1)}
        </Field>
      )}
      <Wipe p={g > 0 ? wipeP(frame, steps[g].at) : 1} dir={wipeDir(look, beat.index + g)} bar={g > 0 ? barColor(look, before, cur) : ""}>
        <Field s={cur} look={look} beat={beat}>
          {content(cur, String(steps[i].value), swaps ? String(steps[i - 1].value) : null, q)}
        </Field>
      </Wipe>
    </>
  );
};

// ---------------------------------------------------------------------------
// versus — the frame split into two colour halves.
// ---------------------------------------------------------------------------
const Bullet: React.FC<{ color: string; size: number }> = ({ color, size }) => <div style={{ width: size, height: size, background: color, flexShrink: 0 }} />;

const VersusScene: React.FC<Ctx> = (ctx) => {
  const { beat, look, enterAt } = ctx;
  const { frame, display, label, s, c, ts, align, from } = useKit(ctx);
  const current = React.useContext(CurrentPlanContext);
  const spec = React.useMemo(() => {
    const k = kickerSpec(c.kicker, look, label);
    const kp = k ? k.h + 30 : 0;
    const splitY = Math.round(Y0 + kp + (COL_H - kp) / 2);
    const vsSize = Math.max(84, 76 / display.m.cap);
    const vsCap = vsSize * display.m.cap;
    const vsW = Math.ceil(emW("VS", display) * vsSize) + 56;
    const vsH = Math.round(vsCap + 56);
    const zoneH = (COL_H - kp) / 2 - vsH / 2 - 26 - 28;
    const side = (lab: string, body: string) => {
      const l = labelSpec(lab, label, Math.round(34 * ts), W - 44, 2);
      const lh = l ? l.h + 26 : 0;
      const b = fitBlock(body, display, { maxW: W, maxH: zoneH - lh, maxLines: 4, maxCap: 230 * ts });
      return { l, b, h: lh + (b ? b.height : 0) - (l && !b ? 26 : 0) };
    };
    return { k, kp, splitY, vsSize, vsCap, vsW, vsH, zoneH, left: side(c.left.label, c.left.body), right: side(c.right.label, c.right.body) };
  }, [c.kicker, c.left, c.right, look, label, display, ts]);
  const { left, right, splitY, vsW, vsH } = spec;
  const half = enterAt + VERSUS_HALF_AT;
  const vs = boxColors(s, spec.vsSize);
  const sideView = (x: typeof left, ink: string, at: number) => (
    <>
      {x.l && (
        <div style={{ display: "flex", flexWrap: "nowrap", alignItems: "flex-start", gap: 18, flexShrink: 0, clipPath: wipeClip(inU(frame, at), "left") }}>
          <Bullet color={ink} size={Math.round(x.l.capH)} />
          <LabelLines spec={x.l} f={label} color={ink} width={x.l.w + 6} />
        </div>
      )}
      {x.l && x.b && <Gap h={26} />}
      <TypeBlock b={x.b} f={display} s={s} color={ink} at={at + STAG} align={align} from={from} />
    </>
  );
  const topZone = { top: Y0 + spec.kp, bottom: splitY - vsH / 2 - 26 };
  const botZone = { top: splitY + vsH / 2 + 26, bottom: Y1 - 28 };
  // V: one object per half in the room its side leaves (above the top side,
  // below the bottom one, away from the VS block on the split), both or
  // neither, one size; each on its half's colours.
  const sideIds = current && (c.left.label || c.left.body) && (c.right.label || c.right.body) ? beat.objects.sides : null;
  const VS_GAP = 30;
  const roomOf = (zone: { top: number; bottom: number }, x: typeof left) => zone.bottom - zone.top - x.h - VS_GAP;
  const vsS = sideIds ? Math.floor(Math.min(220, roomOf(topZone, left), roomOf(botZone, right))) : 0;
  const vsObj = vsS >= 110 ? sideIds : null;
  const sideTreat = treatmentPick(saltFor(ctx, slotItem(0)), art.treatments.length);
  const objStyle: React.CSSProperties = { alignSelf: align === "centre" ? "center" : "flex-end", marginRight: align === "centre" ? 0 : RAIL_GAP };
  return (
    <Field s={s} look={look} beat={beat}>
      {/* The lower half: an ink field from the split to the bottom edge. */}
      <div style={{ position: "absolute", left: 0, top: splitY, width: SAFE.W, height: SAFE.H - splitY }}>
        <Slab color={s.ink} p={prog(frame, half, half + WIPE, ease)} from="bottom" />
      </div>
      <div style={{ position: "absolute", left: align === "centre" ? X0 + (W - vsW) / 2 : X0 + W - vsW, top: splitY - vsH / 2, width: vsW, height: vsH, background: vs.bg, clipPath: wipeClip(inU(frame, enterAt + U), "left") }}>
        <div style={{ position: "absolute", left: 28, top: (vsH - spec.vsCap) / 2 }}>
          <CapLine text="VS" f={display} size={spec.vsSize} color={vs.fg} width={vsW - 56} align="centre" />
        </div>
      </div>
      <Column align={align} justify="flex-start">
        <Kicker k={spec.k} f={label} s={s} at={enterAt} align={align} />
      </Column>
      <Column align={align} top={topZone.top} bottom={topZone.bottom}>
        {vsObj && <Thing ctx={ctx} sc={s} id={vsObj[0]} size={vsS} at={enterAt + U} slot={slotItem(0)} variant={sideTreat} style={{ ...objStyle, marginBottom: VS_GAP }} />}
        {sideView(left, s.ink, enterAt + STAG)}
      </Column>
      <Column align={align} top={botZone.top} bottom={botZone.bottom}>
        {sideView(right, s.ground, half + U)}
        {vsObj && <Thing ctx={ctx} sc={invert(s)} id={vsObj[1]} size={vsS} at={half + 2 * U} slot={slotItem(1)} variant={sideTreat} style={{ ...objStyle, marginTop: VS_GAP }} />}
      </Column>
    </Field>
  );
};

// ---------------------------------------------------------------------------
// gates / options — full-width rows stacking like a tracklist.
// gates: each row is marked by its block running the length of the row.
// options: lettered, and NEUTRAL BY CONTRACT: every row is drawn the same at
// every frame (one uniform stagger, no mark, no order of emphasis), and the
// beat carries nothing about which is right.
// ---------------------------------------------------------------------------
interface RowsSpec {
  h: number;
  gap: number;
  cell: number;
  textX: number;
  textW: number;
  size: number;
  rows: string[][];
  markSize: number;
}

function rowsSpec(items: string[], marks: string[], f: Face, availH: number): RowsSpec {
  const n = Math.max(1, items.length);
  const gap = 14;
  const h = Math.max(60, Math.min(n === 1 ? 440 : 216, Math.floor((availH - gap * (n - 1)) / n)));
  const cell = Math.min(h, 168);
  const textX = cell + 30;
  const textW = W - textX - 20;
  const cap = f.m.cap;
  const maxLines = h >= 320 ? 5 : h >= 190 ? 3 : 2;
  // One size for every row: the largest at which each item fits its row.
  let size = (h * 0.42) / cap;
  let rows: string[][] = [];
  for (let guard = 0; guard < 80; guard++) {
    rows = [];
    let ok = true;
    for (const it of items) {
      const fit = fitLines(up(it), f.m, { maxW: textW, base: size, min: size, maxLines });
      const lines = fit.lines.length;
      const stack = lines * cap * fit.size + (lines - 1) * cap * fit.size * 0.3;
      if (fit.size < Math.floor(size) || lines > maxLines || stack > h * 0.78) ok = false;
      rows.push(fit.lines);
    }
    if (ok || size <= 22) break;
    size *= 0.95;
  }
  size = Math.floor(size);
  const widest = Math.max(1e-6, ...marks.map((m) => emW(m, f)));
  const markSize = Math.min((cell * 0.5) / cap, (cell - 36) / widest);
  return { h, gap, cell, textX, textW, size, rows, markSize };
}

const RowText: React.FC<{ lines: string[]; f: Face; size: number; color: string; width: number; p: number; from: PosterLook["enter"] }> = ({ lines, f, size, color, width, p, from }) => {
  const capH = f.m.cap * size;
  const pitch = capH * 1.3;
  return (
    <div style={{ position: "relative", width, height: (lines.length - 1) * pitch + capH }}>
      {lines.map((l, i) => (
        <div key={i} style={{ position: "absolute", left: 0, top: i * pitch }}>
          <CapLine text={l} f={f} size={size} color={color} width={width} p={p} from={from} />
        </div>
      ))}
    </div>
  );
};

const Rows: React.FC<{ ctx: Ctx; marks: string[]; fills: boolean; prompt: string }> = ({ ctx, marks, fills, prompt }) => {
  const { beat, look, enterAt } = ctx;
  const { frame, display, label, s, c, ts, align, from } = useKit(ctx);
  const items = c.items;
  const n = items.length;
  const spec = React.useMemo(() => {
    const k = kickerSpec(c.kicker, look, label);
    const pr = bodySpec(prompt, label, { maxW: W, base: Math.round(SUB * ts), maxLines: 2 });
    const rs = rowsSpec(items, marks, display, COL_H - kPart(k) - subPart(pr));
    return { k, pr, rs };
  }, [c.kicker, prompt, items, marks, look, label, display, ts]);
  const { rs } = spec;
  const inAt = (i: number) => enterAt + 2 * STAG + i * STAG;
  // gates: once the rows are in, each is marked in turn.
  const t0 = Math.max(inAt(n - 1) + U + 6, enterAt + Math.round(beat.dur * 0.22));
  const step = Math.max(U, Math.min(22, Math.round((beat.dur * 0.62 - t0) / Math.max(1, n))));
  const rowBody = (i: number, ink: string, cellBg: string, cellFg: string, p: number) => (
    <>
      <div style={{ position: "absolute", left: 0, top: (rs.h - rs.cell) / 2, width: rs.cell, height: rs.cell, background: cellBg, clipPath: wipeClip(p, "left") }}>
        <div style={{ position: "absolute", left: 0, top: (rs.cell - display.m.cap * rs.markSize) / 2 }}>
          <CapLine text={marks[i]} f={display} size={rs.markSize} color={cellFg} width={rs.cell} align="centre" />
        </div>
      </div>
      <div style={{ position: "absolute", left: rs.textX, top: 0, height: rs.h, display: "flex", alignItems: "center" }}>
        <RowText lines={rs.rows[i] ?? []} f={display} size={rs.size} color={ink} width={rs.textW} p={inU(frame, inAt(i) + STAG)} from={from} />
      </div>
    </>
  );
  return (
    <Field s={s} look={look} beat={beat}>
      <Column align={align}>
        <Kicker k={spec.k} f={label} s={s} at={enterAt} align={align} />
        {spec.k && <Gap h={KICK_GAP} />}
        {items.map((_, i) => {
          const p = inU(frame, inAt(i));
          const fill = fills ? inU(frame, t0 + i * step, 2) : 0;
          return (
            <React.Fragment key={i}>
              {i > 0 && <Gap h={rs.gap} />}
              <div style={{ position: "relative", width: W, height: rs.h, flexShrink: 0 }}>
                {/* baseline rule */}
                <div style={{ position: "absolute", left: 0, bottom: 0, width: W, height: 4 }}>
                  <Slab color={s.ink} p={p} from="left" />
                </div>
                {rowBody(i, s.ink, s.ink, s.ground, p)}
                {fill > 0 && (
                  <div style={{ position: "absolute", inset: 0, background: s.ink, clipPath: wipeClip(fill, "left") }}>{rowBody(i, s.ground, s.ink, s.ground, 1)}</div>
                )}
              </div>
            </React.Fragment>
          );
        })}
        {spec.pr && <Gap h={SUB_GAP} />}
        <Body b={spec.pr} f={label} color={s.ink} at={inAt(n) + STAG} align={align} from={from} />
      </Column>
    </Field>
  );
};

const GatesScene: React.FC<Ctx> = (ctx) => {
  const n = ctx.beat.content.items.length;
  const marks = React.useMemo(() => Array.from({ length: n }, (_, i) => pad2(i + 1)), [n]);
  return <Rows ctx={ctx} marks={marks} fills prompt="" />;
};

const LETTERS = ["A", "B", "C", "D"];
const OptionsScene: React.FC<Ctx> = (ctx) => <Rows ctx={ctx} marks={LETTERS} fills={false} prompt={ctx.beat.content.head} />;

// ---------------------------------------------------------------------------
// bars — thick flat bars from the left edge of the frame, values inside.
// Labels print only through barLabelAt: a ranking's leader reads "???" until
// its frame, and the flip is the scene's one accent.
// ---------------------------------------------------------------------------
/** Outline weight of a hollow bar, px. */
const HOLLOW = 8;

const BarsScene: React.FC<Ctx> = (ctx) => {
  const { beat, look, enterAt } = ctx;
  const { frame, display, label, s, c, ts, align, from } = useKit(ctx);
  const data = c.data;
  const n = data.length;
  const spec = React.useMemo(() => {
    const k = kickerSpec(c.kicker, look, label);
    const sub = bodySpec(c.sub, label, { maxW: W, base: Math.round(SUB * ts), maxLines: 2 });
    const avail = COL_H - kPart(k) - subPart(sub);
    const labSize = Math.round(32 * ts);
    const labCap = label.m.cap * labSize;
    const labGap = 14;
    const rowGap = 30;
    const bh = Math.max(64, Math.min(136, Math.floor((avail - rowGap * Math.max(0, n - 1)) / Math.max(1, n) - labCap - labGap)));
    const max = Math.max(1e-9, ...data.map((d) => Math.abs(d.value)));
    const widths = data.map((d) => Math.max(10, (Math.abs(d.value) / max) * W));
    const texts = data.map((d) => formatValue(d.value, d.value));
    const pad = 20;
    // One value size for the chart: as large as the bar allows, shrunk until
    // every value fits either inside its bar or beside it.
    let size = Math.max(80, (bh * 0.58) / display.m.cap);
    if (size * display.m.cap > bh - 22) size = (bh - 22) / display.m.cap;
    let inside: boolean[] = [];
    for (let guard = 0; guard < 60; guard++) {
      inside = texts.map((t, i) => emW(t, display) * size + 2 * pad <= widths[i]);
      const fits = texts.every((t, i) => inside[i] || widths[i] + 16 + emW(t, display) * size <= W);
      if (fits || size <= 30) break;
      size *= 0.94;
    }
    return { k, sub, labSize, labCap, labGap, rowGap, bh, widths, texts, size, inside, pad };
  }, [c.kicker, c.sub, data, n, look, label, display, ts]);
  const named = beat.withholdUntil >= 0 && frame >= beat.withholdUntil;
  const flip = beat.withholdUntil >= 0 ? frame - beat.withholdUntil : -1;
  const capH = display.m.cap * spec.size;
  return (
    <Field s={s} look={look} beat={beat}>
      <Column align={align}>
        <Kicker k={spec.k} f={label} s={s} at={enterAt} align={align} />
        {spec.k && <Gap h={KICK_GAP} />}
        {data.map((dp, i) => {
          const at = enterAt + 2 * STAG + i * STAG;
          const g = prog(frame, at, at + WIPE, ease);
          const lead = i === beat.leader;
          // The leader's bar takes the accent when the value on it is large
          // enough to read there (display type, 80px+). Where the palette has
          // no colour to spare, the leader stays solid and the rest are drawn
          // hollow.
          const leadCol = boxColors(s, beat.leader >= 0 && spec.inside[beat.leader] ? spec.size : 80);
          const hollow = !lead && beat.leader >= 0 && leadCol.bg === s.ink;
          const col = lead ? leadCol : hollow ? { bg: s.ground, fg: s.ink } : { bg: s.ink, fg: s.ground };
          const w = spec.widths[i];
          const value = formatValue(dp.value * g, dp.value);
          const withheld = lead && beat.withholdUntil >= 0;
          const text = up(barLabelAt(beat, i, frame));
          const masked = up(dp.label);
          const labSize = (t: string) => fitOneLine(t, label.m, { maxW: W, base: spec.labSize, trackingEm: LABEL_TRACK });
          const q = withheld && named ? inU(frame, beat.withholdUntil) : 0;
          return (
            <React.Fragment key={i}>
              {i > 0 && <Gap h={spec.rowGap} />}
              <div style={{ position: "relative", width: W, height: spec.labCap, flexShrink: 0 }}>
                {withheld && named ? (
                  <>
                    {q < 1 && (
                      <div style={{ position: "absolute", left: 0, top: 0 }}>
                        <CapLine text={masked} f={label} size={labSize(masked)} color={s.ink} width={W} tracking={LABEL_TRACK} p={1 - q} from="above" />
                      </div>
                    )}
                    <div style={{ position: "absolute", left: 0, top: 0 }}>
                      <CapLine text={text} f={label} size={labSize(text)} color={s.ink} width={W} tracking={LABEL_TRACK} p={q} />
                    </div>
                  </>
                ) : (
                  <CapLine text={text} f={label} size={labSize(text)} color={s.ink} width={W} tracking={LABEL_TRACK} p={inU(frame, at)} from={from} />
                )}
              </div>
              <Gap h={spec.labGap} />
              <div style={{ position: "relative", width: W, height: spec.bh, flexShrink: 0 }}>
                {/* The bar starts at the frame's left edge, not the column's. */}
                <div
                  style={{
                    position: "absolute",
                    left: -X0,
                    top: 0,
                    width: (X0 + w) * g,
                    height: spec.bh,
                    background: col.bg,
                    overflow: "hidden",
                    boxSizing: "border-box",
                    borderStyle: "solid",
                    borderColor: s.ink,
                    borderWidth: hollow ? `${HOLLOW}px ${HOLLOW}px ${HOLLOW}px 0` : 0,
                  }}
                >
                  {spec.inside[i] && (
                    <div style={{ position: "absolute", right: spec.pad - (hollow ? HOLLOW : 0), top: (spec.bh - capH) / 2 - (hollow ? HOLLOW : 0) }}>
                      <CapLine text={value} f={display} size={spec.size} color={col.fg} width={Math.ceil(emW(spec.texts[i], display) * spec.size) + 4} align="right" />
                    </div>
                  )}
                  {withheld && flip >= 0 && flip < U + STAG && (
                    <div style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", background: col.fg, clipPath: `inset(0 ${((1 - inU(flip, 0)) * 100).toFixed(2)}% 0 ${(inU(flip, STAG) * 100).toFixed(2)}%)` }} />
                  )}
                </div>
                {!spec.inside[i] && (
                  <div style={{ position: "absolute", left: w + 16, top: (spec.bh - capH) / 2 }}>
                    <CapLine text={value} f={display} size={spec.size} color={s.ink} width={Math.ceil(emW(spec.texts[i], display) * spec.size) + 4} p={inU(frame, at + STAG)} from={from} />
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
        {spec.sub && <Gap h={SUB_GAP} />}
        <Body b={spec.sub} f={label} color={s.ink} at={enterAt + U + n * STAG} align={align} from={from} />
      </Column>
    </Field>
  );
};

// ---------------------------------------------------------------------------
// icon — a large filled silhouette, cropped by the frame edge, above the
// statement.
// ---------------------------------------------------------------------------
const IconScene: React.FC<Ctx> = (ctx) => {
  const { beat, look, enterAt } = ctx;
  const { frame, display, label, s, c, ts, align, from } = useKit(ctx);
  const main = useMain(ctx);
  const spec = React.useMemo(() => {
    const k = kickerSpec(c.kicker, look, label);
    const sub = bodySpec(c.sub, label, { maxW: W, base: Math.round(SUB * ts), maxLines: 3 });
    // Keep at least 400px of the column for the silhouette.
    const maxH = Math.max(160, COL_H - kPart(k) - subPart(sub) - 84 - 60 - 400);
    const head = fitBlock(c.head, display, { maxW: W, maxH, maxLines: 5, maxCap: 250 * ts });
    const pl = place(kPart(k) + (head?.height ?? 0) + subPart(sub), true, 300);
    return { k, sub, head, pl };
  }, [c.kicker, c.sub, c.head, look, label, display, ts]);
  const { pl } = spec;
  return (
    <Field s={s} look={look} beat={beat}>
      {main && pl.zone ? (
        <BandObject ctx={ctx} sc={s} id={main} zone={pl.zone} at={enterAt + 2} />
      ) : main ? (
        <GhostObject id={main} s={s} p={prog(frame, enterAt, enterAt + WIPE, ease)} />
      ) : (
        <Giant icon={beat.icon} f={display} s={s} p={prog(frame, enterAt, enterAt + WIPE, ease)} zone={pl.zone} />
      )}
      <Column align={align} top={pl.top} bottom={pl.bottom} justify={pl.justify}>
        <Kicker k={spec.k} f={label} s={s} at={enterAt + STAG} align={align} />
        {spec.k && <Gap h={KICK_GAP} />}
        <TypeBlock b={spec.head} f={display} s={s} at={enterAt + 2 * STAG} align={align} from={from} />
        {spec.sub && <Gap h={SUB_GAP} />}
        <Body b={spec.sub} f={label} color={s.ink} at={enterAt + U + STAG} align={align} from={from} />
      </Column>
    </Field>
  );
};

// ---------------------------------------------------------------------------
// card / excerpt — a tilted label slapped onto the field.
// card: a solid label (accent / alert tones change its colour or add a hazard
//       band). excerpt: an outlined clipping with a heavy bar and its source.
// ---------------------------------------------------------------------------
const LABEL_W = 936;
const LABEL_PAD = 54;

/** Scale and extra turn of a label as it slaps down (lands in one unit). */
const slap = (frame: number, at: number, tilt: number): { transform: string; visible: boolean } => {
  const p = inU(frame, at);
  return { transform: `rotate(${(tilt * (1 + (1 - p) * 1.6)).toFixed(3)}deg) scale(${(1 + (1 - p) * 0.22).toFixed(4)})`, visible: frame >= at };
};

const Hazard: React.FC<{ width: number; height: number; color: string }> = ({ width, height, color }) => {
  const stripe = 26;
  const count = Math.ceil(width / (stripe * 2)) + 2;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width, height, overflow: "hidden" }}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} style={{ position: "absolute", left: i * stripe * 2 - stripe, top: 0, width: stripe, height, background: color, transform: "skewX(-32deg)" }} />
      ))}
    </div>
  );
};

const CardScene: React.FC<Ctx> = (ctx) => {
  const { beat, look, enterAt } = ctx;
  const { frame, display, label, s, c, ts, from } = useKit(ctx);
  const inner = LABEL_W - 2 * LABEL_PAD;
  // The accent carries a whole label only when body text reads on it;
  // otherwise the tone is a band along the label's top edge.
  const solidAccent = beat.tone === "accent" && s.accentBody && s.accent !== s.ink;
  // Two-colour palettes have no third colour for that band: the label gets
  // an inset keyline instead.
  const keyline = beat.tone === "accent" && !solidAccent && s.accent === s.ink;
  const band = beat.tone === "alert" || (beat.tone === "accent" && !solidAccent && !keyline) ? 34 : 0;
  const spec = React.useMemo(() => {
    const k = labelSpec(c.kicker, label, Math.round(30 * ts), inner - 60);
    const sub = bodySpec(c.sub, label, { maxW: inner, base: Math.round(44 * ts), maxLines: 3 });
    const kh = k ? k.h + 22 + 6 + 30 : 0;
    const sh = sub ? sub.h + 38 : 0;
    const head = fitBlock(c.head, display, { maxW: inner, maxH: COL_H - 150 - kh - sh - band - 2 * LABEL_PAD, maxLines: 6, maxCap: 270 * ts });
    const h = band + LABEL_PAD + kh + (head?.height ?? 0) + sh + LABEL_PAD + 6;
    return { k, sub, head, h, kh };
  }, [c.kicker, c.sub, c.head, label, display, ts, inner, band]);
  const tilt = (beat.index % 2 ? 1 : -1) * look.tilt;
  const at = enterAt + STAG;
  const sl = slap(frame, at, tilt);
  // A: the accent object in the free band above the label (the label is
  // centred; its tilt and slap need 40 px), left of the rail; it lands
  // after the label. The figure behind steps aside for it.
  const main = useMain(ctx);
  const band0 = (COL_H - spec.h) / 2;
  const accS = main ? Math.floor(Math.min(240, band0 - 40)) : 0;
  const acc = accS >= 130;
  const bg = solidAccent ? s.accent : s.ink;
  const fg = solidAccent ? s.onAccent : s.ground;
  const bandColor = s.accent !== bg ? s.accent : fg;
  const cs: Scheme = { ...s, ink: fg, ground: bg };
  const top = Y0 + (COL_H - spec.h) / 2;
  return (
    <Field s={s} look={look} beat={beat}>
      {acc && main ? (
        <Thing ctx={ctx} sc={s} id={main} size={accS} at={at + U + STAG} slot={SLOT_MAIN} style={{ position: "absolute", left: RIGHT - accS, top: Y0 + (band0 - 40 - accS) / 2 }} />
      ) : (
        <SceneGiant ctx={ctx} s={s} at={enterAt} f={display} zone={null} />
      )}
      {sl.visible && (
        <div style={{ position: "absolute", left: (SAFE.W - LABEL_W) / 2, top, width: LABEL_W, height: spec.h, background: bg, transform: sl.transform }}>
          {beat.tone === "alert" && <Hazard width={LABEL_W} height={band} color={bandColor} />}
          {band > 0 && beat.tone === "accent" && <div style={{ position: "absolute", left: 0, top: 0, width: LABEL_W, height: band, background: bandColor }} />}
          {keyline && <div style={{ position: "absolute", inset: 16, border: `6px solid ${fg}`, boxSizing: "border-box" }} />}
          <div style={{ position: "absolute", left: LABEL_PAD, top: band + LABEL_PAD, width: inner, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
            {spec.k && (
              <>
                <div style={{ display: "flex", flexWrap: "nowrap", width: inner, justifyContent: "space-between", alignItems: "flex-start" }}>
                  <LabelLines spec={spec.k} f={label} color={fg} width={spec.k.w + 6} p={inU(frame, at + U)} from={from} />
                  {/* the label's punched hole */}
                  <div style={{ width: 28, height: 28, borderRadius: 14, background: s.ground, flexShrink: 0, marginTop: -4 }} />
                </div>
                <Gap h={22} />
                <div style={{ position: "relative", width: inner, height: 6 }}>
                  <Slab color={fg} p={inU(frame, at + U)} from="left" />
                </div>
                <Gap h={30} />
              </>
            )}
            <TypeBlock b={spec.head} f={display} s={cs} at={at + U} align="left" from={from} box={{ bg: fg, fg: bg }} />
            {spec.sub && <Gap h={38} />}
            <Body b={spec.sub} f={label} color={fg} at={at + 2 * U} align="left" from={from} />
          </div>
        </div>
      )}
    </Field>
  );
};

const ExcerptScene: React.FC<Ctx> = (ctx) => {
  const { beat, look, enterAt } = ctx;
  const { frame, display, label, s, c, ts, from } = useKit(ctx);
  const BORDER = 10;
  const BAR = 30;
  const inner = LABEL_W - 2 * LABEL_PAD - BAR - 30;
  const spec = React.useMemo(() => {
    const k = labelSpec(c.kicker, label, Math.round(30 * ts), inner);
    const sub = bodySpec(c.sub, label, { maxW: inner, base: Math.round(44 * ts), maxLines: 3 });
    const via = labelSpec(c.via ? `VIA ${c.via}` : "", label, Math.round(30 * ts), inner - 40, 1);
    const kh = k ? k.h + 34 : 0;
    const sh = sub ? sub.h + 38 : 0;
    const vh = via ? tagH(via) / 2 + 14 : 0;
    const head = fitBlock(c.head, display, { maxW: inner, maxH: COL_H - 130 - kh - sh - vh - 2 * LABEL_PAD, maxLines: 7, maxCap: 230 * ts });
    const h = LABEL_PAD + kh + (head?.height ?? 0) + sh + LABEL_PAD + vh + 6;
    return { k, sub, via, head, h };
  }, [c.kicker, c.sub, c.head, c.via, label, display, ts, inner]);
  // Tilted against the cards, so two labels in a row never sit alike.
  const tilt = (beat.index % 2 ? -1 : 1) * look.tilt * 0.8;
  const at = enterAt + STAG;
  const sl = slap(frame, at, tilt);
  const top = Y0 + (COL_H - spec.h) / 2;
  return (
    <Field s={s} look={look} beat={beat}>
      <SceneGiant ctx={ctx} s={s} at={enterAt} f={display} zone={null} />
      {sl.visible && (
        <div style={{ position: "absolute", left: (SAFE.W - LABEL_W) / 2, top, width: LABEL_W, height: spec.h, background: s.ground, border: `${BORDER}px solid ${s.ink}`, boxSizing: "border-box", transform: sl.transform }}>
          <div style={{ position: "absolute", left: LABEL_PAD - BORDER, top: LABEL_PAD - BORDER, width: BAR, bottom: LABEL_PAD - BORDER + (spec.via ? tagH(spec.via) / 2 + 14 : 0) }}>
            <Slab color={s.accent !== s.ground ? s.accent : s.ink} p={inU(frame, at + STAG, 2)} from="top" />
          </div>
          <div style={{ position: "absolute", left: LABEL_PAD - BORDER + BAR + 30, top: LABEL_PAD - BORDER, width: inner, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
            {spec.k && (
              <>
                <LabelLines spec={spec.k} f={label} color={s.ink} width={spec.k.w + 6} p={inU(frame, at + U)} from={from} />
                <Gap h={34} />
              </>
            )}
            <TypeBlock b={spec.head} f={display} s={s} at={at + U} align="left" from={from} />
            {spec.sub && <Gap h={38} />}
            <Body b={spec.sub} f={label} color={s.ink} at={at + 2 * U} align="left" from={from} />
          </div>
          {spec.via && (
            <div style={{ position: "absolute", right: LABEL_PAD - BORDER, bottom: -BORDER - tagH(spec.via) / 2 }}>
              <Tag spec={spec.via} f={label} bg={s.ink} fg={s.ground} p={inU(frame, at + 2 * U)} />
            </div>
          )}
        </div>
      )}
    </Field>
  );
};

// ---------------------------------------------------------------------------
// slam — one word per line.
// ---------------------------------------------------------------------------
const SlamScene: React.FC<Ctx> = (ctx) => {
  const { beat, look, enterAt } = ctx;
  const { display, label, s, c, ts, align, from } = useKit(ctx);
  const main = useMain(ctx);
  const current = React.useContext(CurrentPlanContext);
  const figure = !!figureOf(look, s) || Boolean(main);
  const spec = React.useMemo(() => {
    const k = kickerSpec(c.kicker, look, label);
    const sub = bodySpec(c.sub, label, { maxW: W, base: Math.round(SUB * ts), maxLines: 3 });
    const head = fitBlock(c.head, display, { maxW: W, maxH: Math.min(COL_H - kPart(k) - subPart(sub), 820), maxLines: 7, maxCap: 300 * ts, perWord: true, spread: 1.5 });
    const pl = place(kPart(k) + (head?.height ?? 0) + subPart(sub), figure);
    return { k, sub, head, pl };
  }, [c.kicker, c.sub, c.head, look, label, display, ts, figure]);
  const { pl } = spec;
  const lines = spec.head?.lines.length ?? 0;
  // Each word is a hit: half a unit apart while there are few of them.
  const stagger = lines <= 5 ? U / 2 : STAG;
  const wordsDone = enterAt + STAG + lines * stagger + STAG;
  // A: the accent object in the figure band. With no band (a tall stack)
  // and no figure, a bar under the words when the column has room.
  const stackH = kPart(spec.k) + (spec.head?.height ?? 0) + subPart(spec.sub);
  const bar = current && !pl.zone && !figureOf(look, s) && COL_H - stackH >= 36 + 30 + 24;
  return (
    <Field s={s} look={look} beat={beat}>
      {main && pl.zone ? <BandObject ctx={ctx} sc={s} id={main} zone={pl.zone} at={wordsDone} /> : <SceneGiant ctx={ctx} s={s} at={enterAt} f={display} zone={pl.zone} />}
      <Column align={align} top={pl.top} bottom={pl.bottom} justify={pl.justify}>
        <Kicker k={spec.k} f={label} s={s} at={enterAt} align={align} />
        {spec.k && <Gap h={KICK_GAP} />}
        <TypeBlock b={spec.head} f={display} s={s} at={enterAt + STAG} align={align} from={from} stagger={stagger} />
        {spec.sub && <Gap h={SUB_GAP} />}
        <Body b={spec.sub} f={label} color={s.ink} at={wordsDone} align={align} from={from} />
        {bar && <Gap h={36} />}
        {bar && <Orn ctx={ctx} sc={s} role="underline" w={Math.round(Math.min(460, W * 0.5))} h={30} at={wordsDone + U} />}
      </Column>
    </Field>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action on a circular seal.
// ---------------------------------------------------------------------------
/** Frame (after enterAt) at which the seal lands. */
export const SEAL_AT = 2 * U;

const StampScene: React.FC<Ctx> = (ctx) => {
  const { beat, look, enterAt } = ctx;
  const { frame, display, label, s, c, ts, align, from } = useKit(ctx);
  const current = React.useContext(CurrentPlanContext);
  const spec = React.useMemo(() => {
    const sub = bodySpec(c.sub, label, { maxW: W, base: Math.round(SUB * ts), maxLines: 2 });
    const hasSeal = !!c.badge.trim();
    const head = fitBlock(c.head, display, { maxW: W, maxH: hasSeal ? 330 : 700, maxLines: 4, maxCap: 260 * ts });
    const above = (head ? head.height : 0) + (sub ? (head ? 40 : 0) + sub.h + 10 : 0);
    const room = COL_H - above - (above ? 60 : 0);
    const r = hasSeal ? Math.max(150, Math.min(above ? 300 : 380, room / 2)) : 0;
    const fit = hasSeal ? fitInCircle(c.badge, display, r * 0.8) : null;
    return { sub, head, r, fit, above, h: above + (r ? (above ? 60 : 0) + 2 * r : 0) };
  }, [c.sub, c.head, c.badge, label, display, ts]);
  const { r, fit } = spec;
  const at = enterAt + SEAL_AT;
  const p = inU(frame, at);
  // The seal takes the accent when its type is large enough to read there.
  const big = !!fit && fit.size >= 80;
  const accent = s.shape === s.accent && s.accent !== s.ink && (s.accentBody || big);
  const bg = accent ? s.accent : s.ink;
  const fg = accent ? s.onAccent : s.ground;
  const textH = fit ? (fit.lines.length - 1) * fit.pitch + fit.capH : 0;
  const textW = fit ? Math.ceil(Math.max(...fit.lines.map((l) => emW(l, display) * fit.size))) + 8 : 0;
  const sealEl =
    r > 0 && fit ? (
      <div style={{ position: "relative", width: 2 * r, height: 2 * r, flexShrink: 0, alignSelf: align === "centre" ? "center" : "flex-end", visibility: frame >= at ? "visible" : "hidden", transform: `scale(${(1 + (1 - p) * 0.5).toFixed(4)})` }}>
        <Seal r={r} color={bg} turn={frame * 0.14} />
        <div style={{ position: "absolute", left: r - textW / 2, top: r - textH / 2, width: textW, height: textH, transform: `rotate(${(look.tilt * (1 + (1 - p) * 2)).toFixed(3)}deg)` }}>
          {fit.lines.map((l, i) => (
            <div key={i} style={{ position: "absolute", left: 0, top: i * fit.pitch }}>
              <CapLine text={l} f={display} size={fit.size} color={fg} width={textW} align="centre" />
            </div>
          ))}
        </div>
      </div>
    ) : null;
  // A bold arrow beside a right-hung seal when the measure leaves room.
  const arrowW = Math.round(Math.min(260, W - 2 * r - 80));
  const pointer = current && align !== "centre" && sealEl !== null && arrowW >= 160;
  return (
    <Field s={s} look={look} beat={beat}>
      <Column align={align}>
        <TypeBlock b={spec.head} f={display} s={s} at={enterAt} align={align} from={from} />
        {spec.head && spec.sub && <Gap h={40} />}
        <Body b={spec.sub} f={label} color={s.ink} at={enterAt + U} align={align} from={from} />
        {spec.above > 0 && r > 0 && <Gap h={60} />}
        {sealEl &&
          (pointer ? (
            // The scene's ornament: a bold arrow at the seal, on its left.
            <div style={{ alignSelf: "stretch", display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 40 }}>
              <Orn ctx={ctx} sc={s} role="pointer" w={arrowW} h={Math.round(arrowW * 0.5)} at={at + U} />
              {sealEl}
            </div>
          ) : (
            sealEl
          ))}
      </Column>
    </Field>
  );
};

// ---------------------------------------------------------------------------
// reveal / payoff — on a colour inversion. The kicker holds the frame alone
// for half a second; then the whole field inverts and the line lands on it.
// ---------------------------------------------------------------------------
const Flip: React.FC<{ ctx: Ctx; post: (s: Scheme, at: number) => React.ReactNode }> = ({ ctx, post }) => {
  const { beat, look, enterAt } = ctx;
  const { frame, display, s, c, ts, align, from } = useKit(ctx);
  const inv = invertsAt(beat);
  const pre = React.useMemo(() => fitBlock(inv >= 0 ? c.kicker : "", display, { maxW: W, maxH: 620, maxLines: 4, maxCap: 300 * ts }), [inv, c.kicker, display, ts]);
  if (inv < 0)
    return (
      <Field s={s} look={look} beat={beat}>
        {post(s, enterAt)}
      </Field>
    );
  const before = invert(s);
  return (
    <>
      <Field s={before} look={look} beat={beat}>
        <Column align={align}>
          <TypeBlock b={pre} f={display} s={before} at={enterAt + STAG} align={align} from={from} />
        </Column>
      </Field>
      <Wipe p={wipeP(frame, inv)} dir={wipeDir(look, beat.index + 1)} bar={barColor(look, before, s)}>
        <Field s={s} look={look} beat={beat}>
          {post(s, inv + STAG)}
        </Field>
      </Wipe>
    </>
  );
};

const RevealScene: React.FC<Ctx> = (ctx) => {
  const { beat, look } = ctx;
  const { frame, display, label, s, c, ts, align, from } = useKit(ctx);
  const letter = beat.answerLetter;
  const CELL = 196;
  const spec = React.useMemo(() => {
    const k = kickerSpec(c.kicker, look, label);
    const sub = bodySpec(c.sub, label, { maxW: W, base: Math.round(SUB * ts), maxLines: 3 });
    const cellH = letter ? CELL + 32 : 0;
    const head = fitBlock(c.head, display, { maxW: W, maxH: Math.min(560, COL_H - kPart(k) - subPart(sub) - cellH), maxLines: 4, maxCap: 340 * ts });
    const figure = letter ? look.giant !== "none" && !!s.ghost : !!figureOf(look, s);
    const pl = place(kPart(k) + cellH + (head?.height ?? 0) + subPart(sub), figure);
    return { k, sub, head, pl };
  }, [c.kicker, c.sub, c.head, look, label, display, ts, letter, s]);
  const { pl } = spec;
  const cellSize = fitCap(letter || "A", display, CELL * 0.7, CELL * 0.54);
  const cell = boxColors(s, cellSize);
  return (
    <Flip
      ctx={ctx}
      post={(sc, at) => (
        <>
          {letter && look.giant !== "none" ? (
            <Giant text={letter} f={display} s={sc} p={prog(frame, at, at + WIPE, ease)} zone={pl.zone} />
          ) : (
            <SceneGiant ctx={ctx} s={sc} at={at} f={display} zone={pl.zone} />
          )}
          <Column align={align} top={pl.top} bottom={pl.bottom} justify={pl.justify}>
            <Kicker k={spec.k} f={label} s={sc} at={at} align={align} />
            {spec.k && <Gap h={KICK_GAP} />}
            {letter && (
              <>
                <div style={{ position: "relative", width: CELL, height: CELL, background: cell.bg, flexShrink: 0, clipPath: wipeClip(inU(frame, at), "left") }}>
                  <div style={{ position: "absolute", left: 0, top: (CELL - display.m.cap * cellSize) / 2 }}>
                    <CapLine text={letter} f={display} size={cellSize} color={cell.fg} width={CELL} align="centre" p={inU(frame, at + STAG)} />
                  </div>
                </div>
                <Gap h={32} />
              </>
            )}
            <TypeBlock b={spec.head} f={display} s={sc} at={at + STAG} align={align} from={from} />
            {spec.sub && <Gap h={SUB_GAP} />}
            <Body b={spec.sub} f={label} color={sc.ink} at={at + U + STAG} align={align} from={from} />
          </Column>
        </>
      )}
    />
  );
};

const PayoffScene: React.FC<Ctx> = (ctx) => {
  const { look } = ctx;
  const { display, label, s, c, ts, align, from } = useKit(ctx);
  const main = useMain(ctx);
  const figure = !!figureOf(look, s) || Boolean(main);
  const spec = React.useMemo(() => {
    const k = kickerSpec(c.kicker, look, label);
    const sub = bodySpec(c.sub, label, { maxW: W, base: Math.round(SUB * ts), maxLines: 3 });
    const head = fitBlock(c.head, display, { maxW: W, maxH: Math.min(760, COL_H - kPart(k) - subPart(sub)), maxLines: look.width === "wide" ? 6 : 5, maxCap: 330 * ts, boxed: boxLast });
    const pl = place(kPart(k) + (head?.height ?? 0) + subPart(sub), figure);
    return { k, sub, head, pl };
  }, [c.kicker, c.sub, c.head, look, label, display, ts, figure]);
  const { pl } = spec;
  return (
    <Flip
      ctx={ctx}
      post={(sc, at) => (
        <>
          {main && pl.zone ? <BandObject ctx={ctx} sc={sc} id={main} zone={pl.zone} at={at + U + STAG} /> : <SceneGiant ctx={ctx} s={sc} at={at} f={display} zone={pl.zone} />}
          <Column align={align} top={pl.top} bottom={pl.bottom} justify={pl.justify}>
            <Kicker k={spec.k} f={label} s={sc} at={at} align={align} />
            {spec.k && <Gap h={KICK_GAP} />}
            <TypeBlock b={spec.head} f={display} s={sc} at={at + STAG} align={align} from={from} />
            {spec.sub && <Gap h={SUB_GAP} />}
            <Body b={spec.sub} f={label} color={sc.ink} at={at + U + STAG} align={align} from={from} />
          </Column>
        </>
      )}
    />
  );
};

// ---------------------------------------------------------------------------
// logo — the channel name in block type.
// ---------------------------------------------------------------------------
/** A one-line label in its own case (the handle). */
const labelSpec0 = (text: string, f: Face, base: number): { text: string; size: number } | null => {
  const t = text.trim();
  return t ? { text: t, size: fitOneLine(t, f.m, { maxW: W, base }) } : null;
};

/** Frame (after enterAt) at which the name's block lands. */
export const LOGO_AT = U;

const LogoScene: React.FC<Ctx> = (ctx) => {
  const { beat, look, enterAt } = ctx;
  const { frame, display, label, s, c, ts, align, from } = useKit(ctx);
  const spec = React.useMemo(() => {
    const name = fitBlock(CHANNEL_NAME, display, { maxW: W, maxH: 640, maxLines: 2, maxCap: 360 * ts, boxed: boxLast });
    const handle = labelSpec0(c.handle, label, Math.round(46 * ts));
    return { name, handle };
  }, [c.handle, display, label, ts]);
  const at = enterAt + LOGO_AT;
  return (
    <Field s={s} look={look} beat={beat} bare>
      <Column align={align}>
        <div style={{ position: "relative", width: spec.name?.width ?? W, height: RULE, flexShrink: 0 }}>
          <Slab color={s.ink} p={inU(frame, enterAt, 2)} from="left" />
        </div>
        <Gap h={40} />
        <TypeBlock b={spec.name} f={display} s={s} at={at} align={align} from={from} stagger={U / 2} />
        {spec.handle && (
          <>
            <Gap h={44} />
            <CapLine text={spec.handle.text} f={label} size={spec.handle.size} color={s.ink} width={W} align={align} mixed p={inU(frame, at + 2 * U)} from={from} />
          </>
        )}
      </Column>
    </Field>
  );
};

export const SCENES: Record<BeatKind, React.FC<Ctx>> = {
  hook: HookScene,
  ticker: TickerScene,
  dial: DialScene,
  versus: VersusScene,
  gates: GatesScene,
  options: OptionsScene,
  bars: BarsScene,
  icon: IconScene,
  card: CardScene,
  excerpt: ExcerptScene,
  slam: SlamScene,
  stamp: StampScene,
  reveal: RevealScene,
  payoff: PayoffScene,
  logo: LogoScene,
};
