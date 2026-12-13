// styles/glass/scenes.tsx — one renderer per beat kind for the Glass style.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, the answer letter, list ordinals, option letters, the channel
// name, the engine's alert label and this style's two chrome words (VIA,
// VS). It chooses only HOW to show them — never copy, numbers or verdicts.
// Rings, bars and gauges draw script numbers only; ticks are unlabelled.
//
// CONTRAST: body text and labels always sit on glass (a pane, a pill, a
// disc). Only display type of 80px and up is ever set straight on the
// fields, and those blocks carry `min: 80`.
//
// OBJECTS (art.tsx), current plans only, at the mid depth the style keeps
// for one object: the hook's hero is drawn into the orb tucked behind the
// slab's shoulder (its line art raised into the part that clears the
// glass); the icon beat's orb becomes the library object; list rows (gates,
// options) carry their objects at the pill's right end when the rows keep
// their one size and line count beside them; versus panes each carry their
// side's object at the right end, both or neither, one size. Ornaments, one
// per scene: a light-sweep underline under a slam's headline, a soft arrow
// at the call-to-action pill, a glass chip in a card's free corner.
import React from "react";
import { rgba } from "../../engine/color";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { barLabelAt } from "../../engine/plan";
import { ALERT_LABEL, CHANNEL_NAME, SAFE } from "../../engine/safe";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import { textWidth } from "../../engine/text";
import type { Beat, BeatKind, SceneCtx as EngineCtx } from "../../engine/types";
import { GlassObject, GlassOrnament, art } from "./art";
import {
  Bloom, CamContext, COL, Column, Depth, LineIcon, Lines, Orb, OrbGlow, Pane, Ring, STAG, Sweep, Tag, U,
  arrive, blockH, clamp, decimalsOf, enter, fitBlock, fitFew, fitOne, fitRole, formatLike, formatValue, glassEdge, glassFill, numShape, outsidePane, ring, roleOf, travel, typeCss, useKit,
  type Kit,
} from "./kit";
import { TONE_GLOW, type GlassLook } from "./look";

type Ctx = EngineCtx<GlassLook>;

const LETTERS = "ABCD";

// --- The object library ---------------------------------------------------------
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
const saltFor = (look: GlassLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);

/** A library object in a size x size box. */
const Thing: React.FC<{ look: GlassLook; beat: Beat; id: string; size: number; at: number; slot: number; variant?: number; salt?: number; style?: React.CSSProperties }> = ({ look, beat, id, size, at, slot, variant, salt, style }) => {
  const sl = salt ?? saltFor(look, beat, slot);
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0, pointerEvents: "none", ...style }}>
      <GlassObject look={look} id={id} size={size} variant={variant ?? treatmentPick(sl, art.treatments.length)} at={at} salt={sl} risk={beat.risk} />
    </div>
  );
};

/** The scene's one library ornament in a w x h box. */
const Orn: React.FC<{ look: GlassLook; beat: Beat; role: OrnamentRole; w: number; h: number; at: number; style?: React.CSSProperties }> = ({ look, beat, role, w, h, at, style }) => {
  const sl = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <div style={{ position: "relative", width: w, height: h, flexShrink: 0, pointerEvents: "none", ...style }}>
      <GlassOrnament look={look} role={role} w={w} h={h} variant={variantPick(sl, art.ornaments[role])} at={at} salt={sl} />
    </div>
  );
};

// Landing times, scene-local, shared with the sound cues (index.ts) so a cue
// can never drift from the motion it marks. `at` is the scene's first frame
// of entrance (enterAt + 2).
/** ticker: the frame the count settles on the script's number. */
export const tickerSettle = (dur: number, at: number) => at + 4 + clamp(Math.round(dur * 0.34), U * 2, U * 3);
/** versus: the frame the second pane starts to arrive. */
export const versusSecond = (dur: number, at: number) => at + clamp(Math.round(dur * 0.2), U + 4, U * 3);
/** gates: first pill and the gap between pills (the last one has landed by
 * about 40% of the scene). */
export const gatesPace = (dur: number, at: number, n: number, kicker: boolean) => {
  const first = at + (kicker ? STAG * 2 : 0);
  const step = n > 1 ? clamp(Math.floor((dur * 0.42 - U - first) / (n - 1)), STAG, U * 2) : 0;
  return { first, step };
};
/** dial: when the count starts and ends, and the frame of the last value. */
export const dialPace = (dur: number, at: number, n: number) => {
  const t0 = at + 6;
  const t1 = Math.max(t0 + n * 4, dur - 14);
  const stepLen = (t1 - t0) / n;
  const segmented = n >= 2 && n <= 13;
  return { t0, t1, stepLen, segmented, lastAt: segmented ? t0 + (n - 1) * stepLen : t1 };
};
/** stamp: the frame the call-to-action pill lands. */
export const stampLand = (at: number, hasCard: boolean) => (hasCard ? at + U : at);
/** logo: the frame the channel name starts to sharpen in. */
export const logoName = (at: number) => at + U + 4;
const sideOf = (look: GlassLook) => (look.align === "center" ? "center" : "flex-start");

/** A share of the camera drift for an element inside the column layer
 * (which already moves at depth 1): negative = further away. */
const useShift = (z: number, dy = 0) => {
  const cam = React.useContext(CamContext);
  return `translate3d(${(cam.x * z).toFixed(2)}px, ${(cam.y * z + dy).toFixed(2)}px, 0)`;
};

/** A hairline that draws itself. */
const Rule: React.FC<{ k: Kit; at: number; align?: "left" | "center"; colour?: string }> = ({ k, at, align = "left", colour }) => (
  <div style={{ alignSelf: "stretch", height: 1.5, background: colour ?? rgba(k.pal.ink, k.pal.dark ? 0.18 : 0.16), transformOrigin: align === "center" ? "center" : "left", transform: `scaleX(${arrive(k.f, at, U * 1.5).toFixed(4)})` }} />
);

/** An orb tucked behind the top edge of a pane (the parent box must be the
 * pane's own size). Sharp where it clears the glass; inside, only its glow
 * comes through. */
const TuckedOrb: React.FC<{ k: Kit; at: number; w: number; radius: number; size: number; peek: number; out: number; right: boolean; tint?: string; tint2?: string; hero?: { id: string; at: number } }> = ({ k, at, w, radius, size, peek, out, right, tint, tint2, hero }) => {
  const move = useShift(-0.6, Math.sin((k.f + 40) / 46) * 8);
  const e = enter(k.f, at, { rise: 36, from: 0.86, blur: 10, dur: U * 1.5 });
  const glow = size * 1.9;
  const edge = right ? "right" : "left";
  return (
    <>
      <div style={{ position: "absolute", top: -peek - (glow - size) / 2, [edge]: -out - (glow - size) / 2, transform: move, opacity: e.opacity }}>
        <OrbGlow pal={k.pal} size={glow} colour={tint} />
      </div>
      <div style={{ position: "absolute", inset: 0, clipPath: outsidePane(w, radius) }}>
        <div style={{ position: "absolute", top: -peek, [edge]: -out, transform: move }}>
          <div style={e}>
            <Orb pal={k.pal} size={size} glow={0} tint={tint} tint2={tint2}>
              {/* The hero's line art, raised into the cap that clears the pane. */}
              {hero && (
                <div style={{ transform: `translateY(${Math.round(peek / 2 - size / 2 + 6)}px)` }}>
                  <LineIcon name={hero.id} size={Math.round(Math.min(size * 0.42, peek * 0.62))} color={k.pal.dark ? "#ffffff" : k.pal.ink} draw={travel(k.f, hero.at, hero.at + U)} width={1.7} />
                </div>
              )}
            </Orb>
          </div>
        </div>
      </div>
    </>
  );
};

// ---------------------------------------------------------------------------
// hook — a large slab, the headline, one light sweep. Settled by frame 0.
// ---------------------------------------------------------------------------
const Hook: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const at = enterAt;
  const padX = 64;
  const innerW = COL.w - padX * 2;
  const label = beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "";
  const left = look.align === "left";
  const beadMove = useShift(0.9);
  // The slab stays under 700px, so the orb on its shoulder clears the chrome.
  const headBase = Math.round(152 * look.typeScale);
  const deckOpts = (base: number) => ({ maxW: innerW, base, min: Math.min(base, 32), maxLines: 3 });
  const budget = (deck: number) => 700 - 124 - (label ? 62 : 0) - (c.sub ? 66 + deck : 0);
  let deckBase = 44;
  let deckH = blockH(k, "body", c.sub, deckOpts(deckBase));
  // A headline squeezed by a long deck: the deck steps down with it, so the
  // headline stays about twice its size.
  const squeezed = fitBlock(k, "display", c.head, { maxW: innerW, base: headBase, maxLines: 4 }, budget(deckH));
  if (c.sub && squeezed.size < deckBase * 2) {
    deckBase = clamp(Math.round(squeezed.size / 2), 36, 44);
    deckH = blockH(k, "body", c.sub, deckOpts(deckBase));
  }
  const headMaxH = budget(deckH);
  const current = React.useContext(CurrentPlanContext);
  const hero = current && beat.objects.main ? { id: beat.objects.main, at: enterAt + 2 } : undefined;
  return (
    <Column align="center" justify="center">
      <div style={{ position: "relative", width: COL.w }}>
        {/* Mid depth: an orb behind the slab's shoulder, on the side the text does not start (H: holding the hero). */}
        <TuckedOrb k={k} at={at - 4} w={COL.w} radius={look.radius} size={320} peek={218} out={36} right={left} hero={hero} tint={hero && beat.risk ? pal.alert : undefined} />
        <Pane k={k} at={at} w={COL.w} pad={`60px ${padX}px 64px`} sweepAt={Math.max(3, at + 8)}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: sideOf(look) }}>
            {label && (
              <Tag k={k} at={at + STAG} text={label} bare dot={beat.alert ? pal.alert : pal.accent} color={beat.alert ? pal.alert : pal.ink} maxW={innerW} style={{ marginBottom: 28 }} />
            )}
            <Lines k={k} role="display" text={c.head} at={at + STAG * 2} maxW={innerW} base={headBase} maxLines={4} maxH={headMaxH} align={look.align} />
            {c.sub && (
              <>
                <div style={{ height: 36 }} />
                <Rule k={k} at={at + STAG * 4} align={look.align} />
                <div style={{ height: 30 }} />
                <Lines k={k} role="body" text={c.sub} at={at + STAG * 5} maxW={innerW} base={deckBase} min={Math.min(deckBase, 32)} maxLines={3} color={pal.mute} align={look.align} />
              </>
            )}
          </div>
        </Pane>
        {/* Near depth: a small bead in front of the slab's far corner. */}
        <div style={{ position: "absolute", bottom: -32, [left ? "left" : "right"]: -24, transform: beadMove }}>
          <div style={enter(f, at + STAG * 3, { rise: 30, from: 0.8, blur: 8 })}>
            <Orb pal={pal} size={88} tint={pal.accent2} glow={0.5} />
          </div>
        </div>
      </div>
    </Column>
  );
};

// ---------------------------------------------------------------------------
// ticker — a number counting smoothly inside a ring gauge.
// ---------------------------------------------------------------------------
/** Share of the ring a settled number lights: a percentage or an "n / max"
 * rating reads on its own scale; any other number completes the ring. */
function gaugeShare(value: number, suffix: string): number {
  if (suffix === "%" && value >= 0 && value <= 100) return value / 100;
  const m = suffix.match(/^\/\s*(\d[\d,]*(?:\.\d+)?)$/);
  if (m) {
    const max = parseFloat(m[1].replace(/,/g, ""));
    if (max > 0 && value >= 0 && value <= max) return value / max;
  }
  return 1;
}

const Ticker: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  const at = enterAt + 2;
  const settle = tickerSettle(beat.dur, at);
  const shape = numShape(num.number);
  const e = arrive(f, at + 4, settle - at - 4);
  const done = f >= settle;
  const shown = done || !shape ? num.number : formatLike(shape.value * e, shape);
  const share = shape ? gaugeShare(shape.value, num.suffix) : 1;

  // Prefix: a currency sign rides the number; any words sit above it.
  const sym = (num.prefix.match(/[$€£¥]\s*$/) ?? [""])[0].trim();
  const lead = num.prefix.replace(/[$€£¥]\s*$/, "").trim();
  const bigSuffix = /^(%|x|×)$/.test(num.suffix);
  const sufRatio = bigSuffix ? 1 : 0.46;

  const SIZE = COL.w - 20;
  const STROKE = 20;
  const discD = SIZE - 2 * (30 + STROKE + 12);
  const maxW = discD - 124;
  const numSpec = roleOf(k, "num");
  const em = (s: string, ratio = 1) => (s ? textWidth(s, numSpec.face.m, 100, numSpec.track, true) * ratio : 0);
  const emTotal = em(sym) + em(num.number) + (num.suffix ? em(num.suffix, sufRatio) : 0);
  const sufGap = num.suffix && !bigSuffix ? 14 : 0;
  const size = Math.max(1, Math.min(Math.round(250 * look.typeScale), Math.floor(((maxW - sufGap) * 100) / Math.max(1, emTotal))));
  const pulse = ring(f, settle, 0.12);
  return (
    <Column align="center" justify="center" gap={0}>
      <div style={{ position: "relative", width: SIZE, height: SIZE, flexShrink: 0, ...enter(f, at, { rise: 24, blur: 12 }) }}>
        <Ring pal={pal} id={`gl-tick-${beat.index}`} size={SIZE} stroke={STROKE} value={e * share} form={look.gauge} ticks={look.gauge === "arc" ? 45 : 60} glow={pulse} shown={arrive(f, at, U * 2)} style={{ position: "absolute", inset: 0 }} />
        <div
          style={{
            position: "absolute",
            left: (SIZE - discD) / 2,
            top: (SIZE - discD) / 2,
            width: discD,
            height: discD,
            borderRadius: "50%",
            overflow: "hidden",
            background: glassFill(pal),
            ...glassEdge(pal),
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 16,
          }}
        >
          <Sweep pal={pal} f={f} at={settle - 4} dir={look.sweepDir} />
          <Tag k={k} at={at + STAG} text={c.kicker} bare color={pal.mute} maxW={discD - 280} />
          {lead && <Lines k={k} role="body" text={lead} at={at + STAG} maxW={maxW} base={40} maxLines={1} color={pal.mute} align="center" />}
          <div style={{ position: "relative", display: "flex", alignItems: "baseline", justifyContent: "center", transform: `scale(${(1 + 0.02 * pulse).toFixed(4)})` }}>
            {sym && <div style={{ ...typeCss(numSpec, size), color: pal.ink }}>{sym}</div>}
            <div style={{ ...typeCss(numSpec, size), color: pal.ink }}>{shown}</div>
            {num.suffix && <div style={{ ...typeCss(numSpec, Math.round(size * sufRatio)), color: bigSuffix ? pal.ink : pal.mute, marginLeft: sufGap }}>{num.suffix}</div>}
          </div>
          <Lines k={k} role="display" text={c.head} at={at + STAG * 3} maxW={discD - 220} base={clamp(Math.round(size * 0.46), 40, Math.round(66 * look.typeScale))} min={34} maxLines={2} align="center" color={pal.accent} style={{ position: "relative" }} />
        </div>
      </div>
      {c.sub && (
        <Pane k={k} at={at + STAG * 4} pill pad="20px 42px" style={{ marginTop: look.gauge === "arc" ? -104 : -30 }}>
          <Lines k={k} role="body" text={c.sub} at={at + STAG * 5} maxW={COL.w - 220} base={38} min={28} maxLines={2} align="center" />
        </Pane>
      )}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// dial — a countdown as a ring: one segment per value, switching off.
// ---------------------------------------------------------------------------
const Dial: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const from = Math.round(c.count?.from ?? 0);
  const to = Math.round(c.count?.to ?? 0);
  const suffix = c.count?.suffix ?? "";
  const n = Math.abs(to - from) + 1;
  const dir = to >= from ? 1 : -1;
  const { t0, t1, stepLen, segmented, lastAt } = dialPace(beat.dur, at, n);
  const idx = f < t0 ? 0 : Math.min(n - 1, Math.floor((f - t0) / stepLen));
  const t = clamp((f - t0) / Math.max(1, t1 - t0));
  const val = segmented ? from + dir * idx : Math.round(from + (to - from) * t);
  const changeAt = segmented && idx > 0 ? t0 + idx * stepLen : at + STAG;
  const SIZE = 640;
  const STROKE = 28;
  const widest = [String(from), String(to)].sort((a, b) => b.length - a.length)[0];
  const numSpec = roleOf(k, "num");
  const sufSize = 84;
  const sufW = suffix ? textWidth(suffix, numSpec.face.m, sufSize, numSpec.track) + 14 : 0;
  const one = fitOne(k, "num", widest, SIZE - STROKE * 2 - 150 - sufW, Math.round(310 * look.typeScale));
  return (
    <Column align="center" justify="center" gap={30}>
      <Tag k={k} at={at} text={c.kicker} dot={pal.accent} />
      <div style={{ position: "relative", width: SIZE, height: SIZE, flexShrink: 0, ...enter(f, at, { rise: 24, blur: 12 }) }}>
        <Ring pal={pal} id={`gl-dial-${beat.index}`} size={SIZE} stroke={STROKE} form={look.gauge} value={segmented ? 0 : dir < 0 ? 1 - t : t} segments={segmented ? n : 0} lit={dir < 0 ? n - idx : idx + 1} glow={ring(f, lastAt, 0.1)} shown={arrive(f, at, U * 2)} style={{ position: "absolute", inset: 0 }} />
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ display: "flex", alignItems: "baseline", ...(segmented ? enter(f, changeAt, { rise: 18, blur: 8, from: 0.94, dur: 8 }) : null) }}>
            <div style={{ ...typeCss(numSpec, one.size), color: pal.ink, textShadow: `0 4px 40px ${rgba(pal.dark ? pal.shadow : "#ffffff", 0.5)}` }}>{val}</div>
            {suffix && <div style={{ ...typeCss(numSpec, sufSize), color: pal.ink, marginLeft: 14 }}>{suffix}</div>}
          </div>
        </div>
      </div>
      {c.head && (
        <Pane k={k} at={at + STAG * 2} pad="26px 46px" radius={Math.min(look.radius, 44)}>
          <Lines k={k} role="display" text={c.head} at={at + STAG * 3} maxW={COL.w - 160} base={Math.round(60 * look.typeScale)} min={34} maxLines={3} align="center" />
        </Pane>
      )}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// versus — two panes; the second lifts forward while the first recedes.
// ---------------------------------------------------------------------------
const Versus: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const hasA = Boolean(c.left.label || c.left.body);
  const hasB = Boolean(c.right.label || c.right.body);
  const both = hasA && hasB;
  const bAt = both ? versusSecond(beat.dur, at) : at;
  const lift = both ? arrive(f, bAt + 4, U * 1.5) : 0;
  const rec = both ? travel(f, bAt, bAt + U * 2) : 0;
  const PW = both ? 772 : COL.w;
  const padX = 50;
  const innerW = PW - padX * 2;
  const base = Math.round(96 * look.typeScale);
  // Each side gets its share of the column (labels, padding and the overlap taken off).
  const sideMaxH = both ? Math.floor((COL.h - (c.kicker ? 80 : 0) + 34 - 210 - 2 * 46) / 2) : COL.h - (c.kicker ? 80 : 0) - 140;
  // V: each pane carries its side's object at its right end, in the room its
  // words leave when they keep their size and line count beside it; both
  // or neither, one size, one treatment.
  const sideIds = React.useContext(CurrentPlanContext) && both ? beat.objects.sides : null;
  const fitAt = (sd: { label: string; body: string }, w: number) => {
    const body = sd.body ? fitBlock(k, "display", sd.body, { maxW: w, base, min: 40, maxLines: 4 }, sideMaxH) : null;
    const label = sd.label ? fitOne(k, "caps", sd.label, w, 26) : null;
    return { body, label, h: (label ? Math.round(26 * 1.2) + (body ? 18 : 0) : 0) + (body?.height ?? 0) };
  };
  const keeps = (a: ReturnType<typeof fitAt>, b: ReturnType<typeof fitAt>) =>
    (!a.body || (b.body !== null && b.body.size === a.body.size && b.body.lines.length === a.body.lines.length)) && (!a.label || (b.label !== null && b.label.size === a.label.size && b.label.text === a.label.text));
  const full = [fitAt(c.left, innerW), fitAt(c.right, innerW)];
  const VS_GAP = 30;
  const vsS = sideIds ? Math.floor(Math.min(170, full[0].h, full[1].h)) : 0;
  const narrowW = innerW - vsS - VS_GAP;
  const vsObj = vsS >= 100 && sideIds && keeps(full[0], fitAt(c.left, narrowW)) && keeps(full[1], fitAt(c.right, narrowW)) ? sideIds : null;
  const sideW = vsObj ? narrowW : innerW;
  const sideTreat = treatmentPick(saltFor(look, beat, slotItem(0)), art.treatments.length);
  const sideThing = (j: 0 | 1, t0: number, padTop: number) =>
    vsObj && <Thing look={look} beat={beat} id={vsObj[j]} size={vsS} at={t0 + U} slot={slotItem(j)} variant={sideTreat} style={{ position: "absolute", right: padX, top: padTop + (full[j].h - vsS) / 2 }} />;
  const side = (s: { label: string; body: string }, t0: number, accent: boolean) => (
    <>
      <Tag k={k} at={t0 + STAG} text={s.label} bare color={accent ? pal.accent : pal.mute} maxW={sideW} style={{ marginBottom: s.body ? 18 : 0 }} />
      <Lines k={k} role="display" text={s.body} at={t0 + STAG * 2} maxW={sideW} base={base} min={40} maxLines={4} maxH={sideMaxH} />
    </>
  );
  return (
    <Column align="center" justify="center" gap={34}>
      <Tag k={k} at={at} text={c.kicker} dot={pal.accent} style={{ alignSelf: sideOf(look) }} />
      <div style={{ position: "relative", width: COL.w, display: "flex", flexDirection: "column" }}>
        {hasA && (
          <Pane k={k} at={at} w={PW} pad={`44px ${padX}px ${both ? 70 : 48}px`} recede={rec} style={{ alignSelf: "flex-start", transformOrigin: "0% 0%" }}>
            {side(c.left, at, false)}
            {sideThing(0, at, 44)}
          </Pane>
        )}
        {hasB && (
          <div style={{ position: "relative", alignSelf: both ? "flex-end" : "flex-start", marginTop: both ? -34 : 0, zIndex: 2 }}>
            {both && (
              <div style={{ position: "absolute", right: 20, top: -104, ...enter(f, bAt - STAG, { rise: 16, from: 0.8, blur: 6 }) }}>
                <div style={{ width: 88, height: 88, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: glassFill(pal, "neutral", pal.glass, 0.8), ...glassEdge(pal, 0, true) }}>
                  <div style={{ ...typeCss(roleOf(k, "caps"), 26), color: pal.ink, marginRight: `-${look.pairing.caps}em` }}>VS</div>
                </div>
              </div>
            )}
            <Pane k={k} at={bAt} w={PW} pad={`46px ${padX}px 50px`} tone="accent" lift={lift} sweepAt={bAt + 8} style={{ transformOrigin: "100% 100%" }}>
              {side(c.right, bAt, true)}
              {sideThing(1, bAt, 46)}
            </Pane>
          </div>
        )}
      </div>
    </Column>
  );
};

// ---------------------------------------------------------------------------
// gates — pills that fill as they land.
// ---------------------------------------------------------------------------
const Gates: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const { first, step } = gatesPace(beat.dur, at, n, Boolean(c.kicker));
  const base = Math.round((n <= 1 ? 84 : n === 2 ? 76 : n === 3 ? 68 : n === 4 ? 58 : 50) * look.typeScale);
  const minH = n <= 3 ? 164 : n === 4 ? 132 : 112;
  const gap = n <= 3 ? 26 : n === 4 ? 20 : 16;
  const chip = n <= 3 ? 84 : 66;
  const padX = n <= 3 ? 38 : 32;
  const textW = COL.w - padX * 2 - chip - 30;
  const ordinal = roleOf(k, "num");
  const rowMaxH = Math.floor((COL.h - (c.kicker ? 74 : 0) - (n - 1) * gap) / Math.max(1, n)) - 60;
  // L: an object at each pill's right end (left of the rail) when every row
  // keeps its size and line count beside it; one size, one treatment.
  const fitRow = (it: string, w: number) => fitBlock(k, "display", it, { maxW: w, base, min: 30, maxLines: n <= 2 ? 5 : 2 }, rowMaxH);
  const ids = React.useContext(CurrentPlanContext) && beat.objects.items && beat.objects.items.length === n ? beat.objects.items : null;
  const RS = Math.min(n <= 3 ? 120 : 96, minH - 40);
  const rowW = RIGHT - COL.x - RS - 24 - (padX + chip + 30);
  const fits0 = items.map((it) => fitRow(it, textW));
  const fits1 = ids ? items.map((it) => fitRow(it, rowW)) : null;
  const rows = ids && fits1 && fits1.every((ft, j) => ft.size === fits0[j].size && ft.lines.length === fits0[j].lines.length) ? ids : null;
  const rowTreat = treatmentPick(saltFor(look, beat, slotItem(0)), art.treatments.length);
  return (
    <Column align="center" justify="center" gap={gap}>
      <Tag k={k} at={at} text={c.kicker} dot={pal.accent} style={{ alignSelf: sideOf(look), marginBottom: 14 }} />
      {items.map((it, i) => {
        const t0 = first + i * step;
        const fit = rows && fits1 ? fits1[i] : fits0[i];
        const h = Math.max(minH, Math.round(fit.height + 60));
        const fill = travel(f, t0 + 4, t0 + 4 + U * 1.5);
        const lit = fill > 0.1;
        const pop = ring(f, t0 + 8, 0.2);
        return (
          <div key={i} style={{ position: "relative", width: COL.w, height: h, flexShrink: 0, ...enter(f, t0, { rise: 24, blur: 12 }) }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: Math.min(h / 2, 74), overflow: "hidden", background: glassFill(pal, "neutral", pal.glass, 0.8), ...glassEdge(pal) }}>
              {/* The fill: an accent wash that crosses the pill as it lands. */}
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${(fill * 100).toFixed(2)}%`, background: `linear-gradient(90deg, ${rgba(pal.accent2, pal.fill)} 0%, ${rgba(pal.accent, pal.fill)} 100%)` }} />
            </div>
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", gap: 30, padding: `0 ${padX}px` }}>
              <div
                style={{
                  width: chip,
                  height: chip,
                  borderRadius: "50%",
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: lit ? `linear-gradient(135deg, ${pal.accent}, ${pal.accent2})` : "transparent",
                  boxShadow: lit ? `0 0 ${Math.round(16 + 22 * pop)}px ${rgba(pal.accent, 0.5)}` : `inset 0 0 0 2px ${rgba(pal.ink, 0.42)}`,
                  transform: `scale(${(1 + 0.08 * pop).toFixed(4)})`,
                }}
              >
                <div style={{ ...typeCss(ordinal, Math.round(chip * 0.46)), color: lit ? pal.onAccent : pal.ink }}>{i + 1}</div>
              </div>
              <div>
                {fit.lines.map((ln, li) => (
                  <div key={li} style={{ ...typeCss(fit.spec, fit.size), color: pal.ink }}>
                    {ln}
                  </div>
                ))}
              </div>
            </div>
            {rows && <Thing look={look} beat={beat} id={rows[i]} size={RS} at={t0 + 8} slot={slotItem(i)} variant={rowTreat} style={{ position: "absolute", left: RIGHT - COL.x - RS, top: (h - RS) / 2 }} />}
          </div>
        );
      })}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// options — unfilled lettered pills. NEUTRAL BY CONTRACT: every row is drawn
// the same at every frame (one size, one height, one treatment, a uniform
// stagger). The beat carries nothing about which one is right.
// ---------------------------------------------------------------------------
const Options: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const chip = 80;
  const padX = 34;
  const textW = COL.w - padX * 2 - chip - 30;
  const want = Math.round((n <= 2 ? 72 : n === 3 ? 66 : 58) * look.typeScale);
  // One size and one height for every row: the smallest fit wins.
  const sizeAt = (w: number) => Math.min(...items.map((it) => fitRole(k, "display", it, { maxW: w, base: want, min: 30, maxLines: 2 }).size), want);
  const fitsAt = (w: number, sz: number) => items.map((it) => fitRole(k, "display", it, { maxW: w, base: sz, min: sz, maxLines: 2 }));
  const size = sizeAt(textW);
  const fits0 = fitsAt(textW, size);
  // L: an object at each option's right end only when the options keep
  // their one size and every line count beside it. NEUTRAL: every option's
  // object is drawn the same way (one salt, one size, the rows' stagger).
  const ids = React.useContext(CurrentPlanContext) && beat.objects.items && beat.objects.items.length === n ? beat.objects.items : null;
  const OS = n <= 3 ? 104 : 92;
  const optW = RIGHT - COL.x - OS - 24 - (padX + chip + 30);
  const fits1 = ids && sizeAt(optW) === size ? fitsAt(optW, size) : null;
  const rows = ids && fits1 && fits1.every((ft, j) => ft.lines.length === fits0[j].lines.length) ? ids : null;
  const fits = rows && fits1 ? fits1 : fits0;
  const rowSalt = saltFor(look, beat, slotItem(0));
  const h = Math.max(n <= 3 ? 150 : 132, ...fits.map((x) => Math.round(x.height + 56)));
  const first = at + STAG * 2;
  const letter = roleOf(k, "num");
  const rowGap = n <= 3 ? 24 : 20;
  const promptMaxH = COL.h - n * h - n * rowGap - (c.kicker ? 46 + rowGap : 0) - 14;
  return (
    <Column align="center" justify="center" gap={rowGap}>
      <Tag k={k} at={at} text={c.kicker} dot={pal.accent} style={{ alignSelf: sideOf(look) }} />
      <Lines k={k} role="display" text={c.head} at={at + STAG} maxW={COL.w} base={Math.round(104 * look.typeScale)} min={80} maxLines={3} maxH={promptMaxH} align={look.align} blur={10} rise={24} shadow style={{ alignSelf: sideOf(look), marginBottom: 14 }} />
      {items.map((_, i) => {
        const fit = fits[i];
        return (
          <div key={i} style={{ position: "relative", width: COL.w, height: h, flexShrink: 0, ...enter(f, first + i * STAG, { rise: 24, blur: 12 }) }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: Math.min(h / 2, 76), background: glassFill(pal, "neutral", pal.glass, 0.8), ...glassEdge(pal) }} />
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", gap: 30, padding: `0 ${padX}px` }}>
              <div style={{ width: chip, height: chip, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `inset 0 0 0 2px ${rgba(pal.ink, 0.46)}` }}>
                <div style={{ ...typeCss(letter, 38), color: pal.ink }}>{LETTERS[i]}</div>
              </div>
              <div>
                {fit.lines.map((ln, li) => (
                  <div key={li} style={{ ...typeCss(fit.spec, fit.size), color: pal.ink }}>
                    {ln}
                  </div>
                ))}
              </div>
            </div>
            {rows && <Thing look={look} beat={beat} id={rows[i]} size={OS} at={first + i * STAG + 6} slot={slotItem(i)} salt={rowSalt} style={{ position: "absolute", left: RIGHT - COL.x - OS, top: (h - OS) / 2 }} />}
          </div>
        );
      })}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// bars — rounded bars with value pills on one chart pane.
// ---------------------------------------------------------------------------
const Bars: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const data = c.data;
  const n = data.length;
  const at = enterAt + 2;
  const padX = 50;
  const innerW = COL.w - padX * 2;
  const m = n <= 2 ? { bh: 76, label: 44, val: 46, gap: 52 } : n === 3 ? { bh: 68, label: 42, val: 44, gap: 44 } : n === 4 ? { bh: 60, label: 38, val: 40, gap: 34 } : { bh: 52, label: 34, val: 36, gap: 26 };
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1e-9);
  const numSpec = roleOf(k, "num");
  const pillPad = Math.round(m.bh * 0.36);
  const pillW = Math.max(...data.map((d) => textWidth(formatValue(d.value), numSpec.face.m, m.val, numSpec.track, true))) + pillPad * 2;
  const maxBar = innerW - pillW - 14;
  const named = beat.withholdUntil >= 0 && f >= beat.withholdUntil;
  const reveal = beat.withholdUntil >= 0 ? beat.withholdUntil : -1;
  const first = at + STAG * 3;
  const grow = clamp(Math.round(beat.dur * 0.3), U, U * 2);
  return (
    <Column align="center" justify="center">
      <Pane k={k} at={at} w={COL.w} pad={`50px ${padX}px 52px`} sweepAt={reveal >= 0 ? reveal : at + 8}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <Tag k={k} at={at + STAG} text={c.kicker} bare dot={pal.accent} color={pal.mute} maxW={innerW} style={{ marginBottom: 36 }} />
          {data.map((d, i) => {
            const t0 = first + i * STAG;
            const g = arrive(f, t0, grow);
            const lead = i === beat.leader;
            const target = Math.max(m.bh, (Math.abs(d.value) / max) * maxBar);
            const w = m.bh + (target - m.bh) * g;
            const value = g >= 1 ? formatValue(d.value) : formatLike(d.value * g, { decimals: decimalsOf(d.value), grouped: true });
            const label = fitOne(k, "body", barLabelAt(beat, i, f), innerW, m.label);
            const flip = lead && reveal >= 0;
            const glow = flip ? ring(f, reveal, 0.08) : 0;
            return (
              <div key={i} style={{ width: innerW, marginTop: i ? m.gap : 0, ...enter(f, t0, { rise: 14, blur: 0, from: 1 }) }}>
                <div style={{ ...typeCss(label.spec, label.size), color: lead && named ? pal.accent : pal.ink, marginBottom: 12, ...(flip && named ? enter(f, reveal, { rise: 12, blur: 8, from: 1 }) : null) }}>{label.text}</div>
                <div style={{ position: "relative", height: m.bh, borderRadius: m.bh / 2, background: rgba(pal.ink, pal.dark ? 0.09 : 0.08) }}>
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 0,
                      width: w,
                      height: m.bh,
                      borderRadius: m.bh / 2,
                      background: lead ? `linear-gradient(90deg, ${pal.accent2}, ${pal.accent})` : rgba(pal.ink, pal.dark ? 0.5 : 0.42),
                      boxShadow: lead ? `0 0 ${Math.round(18 + 30 * glow)}px ${rgba(pal.accent, 0.35 + 0.4 * glow)}, inset 0 1.5px 0 ${rgba("#ffffff", 0.5)}` : `inset 0 1.5px 0 ${rgba("#ffffff", pal.dark ? 0.3 : 0.6)}`,
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      left: w + 14,
                      top: 0,
                      height: m.bh,
                      minWidth: pillW,
                      padding: `0 ${pillPad}px`,
                      boxSizing: "border-box",
                      borderRadius: m.bh / 2,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: glassFill(pal, "neutral", pal.glass, 0.5),
                      border: `1.5px solid ${rgba(lead ? pal.accent : pal.edge, lead ? 0.6 : pal.dark ? 0.2 : 0.8)}`,
                    }}
                  >
                    <div style={{ ...typeCss(numSpec, m.val), color: pal.ink }}>{value}</div>
                  </div>
                </div>
              </div>
            );
          })}
          {c.sub && (
            <>
              <div style={{ height: 38 }} />
              <Rule k={k} at={first + n * STAG} />
              <div style={{ height: 24 }} />
              <Lines k={k} role="body" text={c.sub} at={first + n * STAG + STAG} maxW={innerW} base={34} min={26} maxLines={2} color={pal.mute} />
            </>
          )}
        </div>
      </Pane>
    </Column>
  );
};

// ---------------------------------------------------------------------------
// icon — the subject's line icon inside a glass orb, set into a pane.
// ---------------------------------------------------------------------------
const Icon: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const ORB = 296;
  const padX = 58;
  const innerW = COL.w - padX * 2;
  const center = look.align === "center";
  const tint = beat.risk ? pal.alert : pal.accent;
  const orbMove = useShift(0.7, Math.sin((f + 20) / 44) * 6);
  const draw = travel(f, at + 6, at + 6 + U * 2);
  const main = React.useContext(CurrentPlanContext) ? beat.objects.main : null;
  const subH = blockH(k, "body", c.sub, { maxW: innerW, base: 40, min: 28, maxLines: 3 });
  const headMaxH = COL.h - Math.round(ORB * 0.56) - (Math.round(ORB * 0.44) + 40) - 60 - (c.kicker ? 54 : 0) - (c.sub ? 58 + subH : 0);
  return (
    <Column align="center" justify="center">
      <div style={{ position: "relative", width: COL.w, paddingTop: ORB * 0.56 }}>
        <Pane k={k} at={at + STAG} w={COL.w} pad={`${Math.round(ORB * 0.44) + 40}px ${padX}px 60px`} sweepAt={at + STAG + 8}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: sideOf(look) }}>
            <Tag k={k} at={at + STAG * 2} text={c.kicker} bare color={pal.ink} maxW={innerW} style={{ marginBottom: 20 }} />
            <Lines k={k} role="display" text={c.head} at={at + STAG * 3} maxW={innerW} base={Math.round(100 * look.typeScale)} min={44} maxLines={4} maxH={headMaxH} align={look.align} />
            {c.sub && (
              <>
                <div style={{ height: 30 }} />
                <Rule k={k} at={at + STAG * 5} align={look.align} />
                <div style={{ height: 26 }} />
                <Lines k={k} role="body" text={c.sub} at={at + STAG * 6} maxW={innerW} base={40} min={28} maxLines={3} color={pal.mute} align={look.align} />
              </>
            )}
          </div>
        </Pane>
        {/* The orb rides in front of the pane's top edge (I: the library object in its place). */}
        <div style={{ position: "absolute", top: 0, left: center ? (COL.w - ORB) / 2 : padX - 8, transform: orbMove }}>
          {main ? (
            <Thing look={look} beat={beat} id={main} size={ORB} at={at} slot={SLOT_MAIN} />
          ) : (
            <div style={enter(f, at, { rise: 30, from: 0.84, blur: 10, dur: U * 1.5 })}>
              <Orb pal={pal} size={ORB} tint={tint} glow={0.8}>
                <LineIcon name={beat.icon} size={Math.round(ORB * 0.46)} color={pal.dark ? "#ffffff" : pal.ink} draw={draw} width={1.6} />
              </Orb>
            </div>
          )}
        </div>
      </div>
    </Column>
  );
};

// ---------------------------------------------------------------------------
// card — a tall pane, tinted by tone, the statement set low like a poster.
// ---------------------------------------------------------------------------
const Card: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const tone = beat.tone === "alert" ? "alert" : beat.tone === "accent" ? "accent" : "neutral";
  const colour = tone === "alert" ? pal.alert : pal.accent;
  const PW = COL.w;
  const padX = 62;
  const innerW = PW - padX * 2;
  const glowMove = useShift(-0.6);
  const right = look.align === "left";
  const headBase = Math.round(124 * look.typeScale);
  // Tall like a poster when the statement fills it; a short statement gets
  // a shorter pane, never a mostly empty one.
  const subH = blockH(k, "body", c.sub, { maxW: innerW, base: 40, min: 28, maxLines: 3 });
  const headMaxH = COL.h - 128 - (c.kicker ? 76 : 36) - 44 - (c.sub ? 60 + subH : 0);
  const headH = fitBlock(k, "display", c.head, { maxW: innerW, base: headBase, min: 46, maxLines: 5 }, headMaxH).height;
  const minH = clamp(Math.round(headH + (c.sub ? 300 : 210)), 380, 560);
  // The scene's ornament: a glass chip in the card's free top corner (a
  // left-set card; the kicker must leave it room).
  const CHIP = 76;
  const kickW = c.kicker ? fitOne(k, "caps", c.kicker, innerW, 26).width : 0;
  const chipOn = React.useContext(CurrentPlanContext) && look.align === "left" && Math.max(84, kickW) + 40 + CHIP <= innerW;
  return (
    <Column align={look.align} justify="center">
      <div style={{ position: "relative", width: PW }}>
        {/* Mid depth: the tone as a light behind the card's far shoulder. */}
        <div style={{ position: "absolute", top: -260, [right ? "right" : "left"]: -300, transform: glowMove, opacity: arrive(f, at, U * 2) }}>
          <OrbGlow pal={pal} size={860} colour={colour} strength={tone === "neutral" ? 0.6 : TONE_GLOW} />
        </div>
        <Pane k={k} at={at} w={PW} pad={`62px ${padX}px 66px`} tone={tone} sweepAt={at + 8}>
          {chipOn && <Orn look={look} beat={beat} role="accent" w={CHIP} h={CHIP} at={at + U} style={{ position: "absolute", right: padX, top: 48 }} />}
          <div style={{ display: "flex", flexDirection: "column", alignItems: sideOf(look), justifyContent: "space-between", minHeight: minH }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: sideOf(look), gap: 26, alignSelf: "stretch" }}>
              <div style={{ width: 84, height: 10, borderRadius: 5, background: tone === "alert" ? pal.alert : `linear-gradient(90deg, ${pal.accent2}, ${pal.accent})`, boxShadow: `0 0 18px ${rgba(colour, 0.6)}`, transformOrigin: look.align === "center" ? "center" : "left", transform: `scaleX(${arrive(f, at + STAG, U * 1.5).toFixed(4)})` }} />
              <Tag k={k} at={at + STAG} text={c.kicker} bare color={pal.ink} maxW={innerW} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: sideOf(look), alignSelf: "stretch", marginTop: 44 }}>
              <Lines k={k} role="display" text={c.head} at={at + STAG * 2} maxW={innerW} base={headBase} min={46} maxLines={5} maxH={headMaxH} align={look.align} />
              {c.sub && (
                <>
                  <div style={{ height: 32 }} />
                  <Rule k={k} at={at + STAG * 4} align={look.align} colour={rgba(colour, 0.5)} />
                  <div style={{ height: 26 }} />
                  <Lines k={k} role="body" text={c.sub} at={at + STAG * 5} maxW={innerW} base={40} min={28} maxLines={3} align={look.align} />
                </>
              )}
            </div>
          </div>
        </Pane>
      </div>
    </Column>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the script's sourced sentence on a sheet, a second sheet behind
// it, credited to the domain the script carries.
// ---------------------------------------------------------------------------
const Excerpt: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const padX = 58;
  const innerW = COL.w - padX * 2;
  const barW = 8;
  const textW = innerW - barW - 30;
  const back = enter(f, at, { rise: 30, blur: 10 });
  const backMove = useShift(-0.5);
  const barP = travel(f, at + STAG * 2, at + STAG * 2 + U * 2);
  const subH = blockH(k, "body", c.sub, { maxW: innerW, base: 42, min: 28, maxLines: 3 });
  const headMaxH = COL.h - 120 - (c.kicker ? 62 : 0) - (c.sub ? 34 + subH : 0) - (c.via ? 96 : 0) - 30;
  return (
    <Column align="center" justify="center">
      <div style={{ position: "relative", width: COL.w }}>
        {/* Mid depth: the sheet underneath. */}
        <div style={{ position: "absolute", inset: 0, transform: backMove }}>
          <div style={{ position: "absolute", inset: 0, opacity: back.opacity, filter: back.filter, transform: `${back.transform ?? ""} translate3d(-10px, -30px, 0) rotate(-2.6deg) scale(0.97)`, transformOrigin: "20% 100%" }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: look.radius, background: glassFill(pal, "neutral", pal.glass, 0.7), ...glassEdge(pal), opacity: 0.6 }} />
          </div>
        </div>
        <Pane k={k} at={at + STAG} w={COL.w} pad={`62px ${padX}px 58px`} sweepAt={at + STAG + 8}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
            <Tag k={k} at={at + STAG * 2} text={c.kicker} bare color={pal.mute} maxW={innerW} style={{ marginBottom: 30 }} />
            <div style={{ display: "flex", gap: 30, alignSelf: "stretch" }}>
              <div style={{ width: barW, borderRadius: barW / 2, flexShrink: 0, background: `linear-gradient(180deg, ${pal.accent}, ${pal.accent2})`, boxShadow: `0 0 16px ${rgba(pal.accent, 0.55)}`, transformOrigin: "top", transform: `scaleY(${barP.toFixed(4)})` }} />
              <Lines k={k} role="display" text={c.head} at={at + STAG * 3} maxW={textW} base={Math.round(94 * look.typeScale)} min={40} maxLines={6} maxH={headMaxH} />
            </div>
            {c.sub && <Lines k={k} role="body" text={c.sub} at={at + STAG * 6} maxW={innerW} base={42} min={28} maxLines={3} color={pal.mute} style={{ marginTop: 34 }} />}
            {c.via && (
              <>
                <div style={{ height: 34 }} />
                <Rule k={k} at={at + STAG * 7} />
                <div style={{ height: 24 }} />
                <Tag k={k} at={at + STAG * 8} text={`VIA ${c.via}`} bare dot={pal.accent} color={pal.accent} maxW={innerW} />
              </>
            )}
          </div>
        </Pane>
      </div>
    </Column>
  );
};

// ---------------------------------------------------------------------------
// slam — free type, the key word filled with the accent gradient. The key
// word is chosen by rule (a number token, else the longest word).
// ---------------------------------------------------------------------------
const Slam: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const ringIn = arrive(f, at, U * 2);
  const right = look.align === "left";
  const subH = blockH(k, "body", c.sub, { maxW: COL.w - 120, base: 40, min: 28, maxLines: 3 });
  const headMaxH = COL.h - (c.kicker ? 82 : 0) - (c.sub ? 36 + 50 + subH : 0);
  // The scene's ornament: a light-sweep underline under the headline when
  // the column has room for it (the column's gap above, 24 px, and slack).
  const headFit = fitBlock(k, "display", c.head, { maxW: COL.w, base: Math.round(178 * look.typeScale), min: 80, maxLines: 5 }, headMaxH);
  const used = (c.kicker ? 82 : 0) + headFit.height + (c.sub ? 36 + 50 + subH : 0);
  const underW = Math.round(Math.min(headFit.width, 520));
  const under = React.useContext(CurrentPlanContext) && c.head && COL.h - used >= 36 + 24 + 40 && underW >= 200;
  return (
    <>
      {/* Mid depth: a large hoop of glass behind the type. */}
      <Depth z={0.4}>
        <div
          style={{
            position: "absolute",
            width: 880,
            height: 880,
            top: COL.cy - 520,
            [right ? "right" : "left"]: -330,
            borderRadius: "50%",
            border: `2px solid ${rgba(pal.edge, pal.dark ? 0.28 : 0.85)}`,
            background: `radial-gradient(circle, ${rgba(pal.accent, 0)} 58%, ${rgba(pal.accent, pal.dark ? 0.14 : 0.2)} 70%, ${rgba(pal.accent, 0)} 71%)`,
            boxShadow: `inset 0 0 60px ${rgba(pal.accent, pal.dark ? 0.16 : 0.22)}, 0 0 80px ${rgba(pal.accent, pal.dark ? 0.14 : 0.2)}`,
            opacity: ringIn,
            transform: `scale(${(0.92 + 0.08 * ringIn).toFixed(4)}) translate3d(0, ${(Math.sin((f + 10) / 50) * 8).toFixed(2)}px, 0)`,
          }}
        />
      </Depth>
      <Column align={look.align} justify="center" gap={36}>
        <Tag k={k} at={at} text={c.kicker} dot={pal.accent} />
        <Lines k={k} role="display" text={c.head} at={at + STAG} maxW={COL.w} base={Math.round(178 * look.typeScale)} min={80} maxLines={5} maxH={headMaxH} align={look.align} keyWord shadow blur={10} rise={24} />
        {under && <Orn look={look} beat={beat} role="underline" w={underW} h={24} at={at + STAG * (1 + headFit.lines.length) + U} />}
        {c.sub && (
          <Pane k={k} at={at + STAG * 5} pad="24px 40px" radius={Math.min(look.radius, 40)}>
            <Lines k={k} role="body" text={c.sub} at={at + STAG * 6} maxW={COL.w - 120} base={40} min={28} maxLines={3} align={look.align} />
          </Pane>
        )}
      </Column>
    </>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action as a pill with a pulse ring, set into the
// question's pane.
// ---------------------------------------------------------------------------
const Stamp: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const hasCard = Boolean(c.head || c.sub);
  const padX = 58;
  const innerW = COL.w - padX * 2;
  const land = stampLand(at, hasCard);
  const badge = fitRole(k, "caps", c.badge, { maxW: COL.w - 200, base: hasCard ? 40 : 52, min: 26, maxLines: 3 });
  const oneLine = badge.lines.length <= 1;
  const r = oneLine ? 999 : 46;
  // The scene's ornament: a soft arrow at the pill from its left, clear of
  // the pulse rings (they spread 50 px), when the pill leaves the room.
  const pillW = badge.width + 2 * (oneLine ? 62 : 54);
  const ARROW_GAP = 64;
  const arrowW = Math.round(Math.min(220, (COL.w - pillW) / 2 - ARROW_GAP - 8));
  const arrow = React.useContext(CurrentPlanContext) && c.badge && arrowW >= 140;
  // Three pulses, then rest.
  const pulses = [0, 1, 2].map((j) => {
    const start = land + 8 + j * U * 2;
    if (start + U * 2.5 > beat.dur - 10) return -1;
    const t = (f - start) / (U * 2.5);
    return t > 0 && t < 1 ? t : -1;
  });
  return (
    <Column align="center" justify="center" gap={0}>
      {hasCard && (
        <Pane k={k} at={at} w={COL.w} pad={`62px ${padX}px ${c.badge ? 112 : 62}px`} sweepAt={at + 8}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <Lines k={k} role="display" text={c.head} at={at + STAG} maxW={innerW} base={Math.round(112 * look.typeScale)} min={46} maxLines={4} align="center" />
            {c.sub && <Lines k={k} role="body" text={c.sub} at={at + STAG * 4} maxW={innerW} base={42} min={28} maxLines={3} color={pal.mute} align="center" style={{ marginTop: c.head ? 28 : 0 }} />}
          </div>
        </Pane>
      )}
      {c.badge && (
        <div style={{ position: "relative", marginTop: hasCard ? -58 : 0, zIndex: 2, ...enter(f, land, { rise: 24, from: 0.9, blur: 10 }) }}>
          {arrow && <Orn look={look} beat={beat} role="pointer" w={arrowW} h={Math.round(arrowW * 0.42)} at={land + U} style={{ position: "absolute", left: -(arrowW + ARROW_GAP), top: "50%", marginTop: -Math.round(arrowW * 0.21) }} />}
          {pulses.map((t, j) =>
            t < 0 ? null : (
              <div key={j} style={{ position: "absolute", inset: -(6 + t * 44), borderRadius: oneLine ? 999 : r + 6 + t * 44, border: `2.5px solid ${rgba(pal.accent, 0.75 * (1 - t) * (1 - t))}`, pointerEvents: "none" }} />
            ),
          )}
          <div
            style={{
              position: "relative",
              borderRadius: r,
              padding: oneLine ? "30px 62px" : "32px 54px",
              background: `linear-gradient(100deg, ${pal.accent} 0%, ${pal.accent2} 100%)`,
              boxShadow: `inset 0 1.5px 0 ${rgba("#ffffff", 0.55)}, 0 22px 54px -14px ${rgba(pal.accent, pal.dark ? 0.55 : 0.6)}, 0 6px 16px ${rgba(pal.shadow, 0.3)}`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              overflow: "hidden",
            }}
          >
            <Sweep pal={{ ...pal, dark: false }} f={f} at={land + 8} dir={look.sweepDir} />
            {badge.lines.map((ln, i) => (
              <div key={i} style={{ position: "relative", ...typeCss(badge.spec, badge.size), color: pal.onAccent, marginRight: `-${look.pairing.caps}em` }}>
                {ln}
              </div>
            ))}
          </div>
        </div>
      )}
    </Column>
  );
};

// ---------------------------------------------------------------------------
// reveal — the answer: the one filled pill, opening with a soft bloom.
// ---------------------------------------------------------------------------
const Reveal: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const padX = 54;
  const chip = beat.answerLetter ? 156 : 0;
  const gap = chip ? 40 : 0;
  const textW = COL.w - padX * 2 - chip - gap;
  const subH = blockH(k, "body", c.sub, { maxW: COL.w - 130, base: 40, min: 28, maxLines: 3 });
  const headMaxH = COL.h - (c.kicker ? 80 : 0) - 112 - (c.sub ? 34 + 54 + subH : 0);
  const fit = fitFew(k, "display", c.head, { maxW: textW, base: Math.round(150 * look.typeScale), min: 48, maxLines: 4 }, headMaxH);
  const h = Math.max(chip ? 248 : 220, Math.round(fit.height + 112));
  const letter = roleOf(k, "num");
  const pop = ring(f, at + STAG + 6, 0.16);
  return (
    <>
      <Depth z={0.5}>
        <Bloom pal={pal} f={f} at={at} size={1500} x={540} y={COL.cy - 10} />
      </Depth>
      <Column align="center" justify="center" gap={34}>
        <Tag k={k} at={at} text={c.kicker} dot={pal.accent} />
        <Pane k={k} at={at + STAG} w={COL.w} pad={`0 ${padX}px`} tone="fill" radius={Math.min(h / 2, Math.max(look.radius, 76))} sweepAt={at + STAG + 8} lift={arrive(f, at + STAG, U * 2) * 0.6}>
          <div style={{ height: h, display: "flex", alignItems: "center", justifyContent: chip || look.align === "left" ? "flex-start" : "center", gap }}>
            {chip > 0 && (
              <div style={{ width: chip, height: chip, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: `linear-gradient(135deg, ${pal.accent}, ${pal.accent2})`, boxShadow: `inset 0 2px 0 ${rgba("#ffffff", 0.5)}, 0 0 ${Math.round(30 + 40 * pop)}px ${rgba(pal.accent, 0.6)}`, transform: `scale(${(1 + 0.06 * pop).toFixed(4)})`, ...(f < at + STAG * 2 ? { opacity: 0 } : null) }}>
                <div style={{ ...typeCss(letter, 92), color: pal.onAccent }}>{beat.answerLetter}</div>
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", alignItems: chip || look.align === "left" ? "flex-start" : "center" }}>
              {fit.lines.map((ln, i) => (
                <div key={i} style={{ ...typeCss(fit.spec, fit.size), color: pal.ink, ...enter(f, at + STAG * (3 + i), { rise: 16, blur: 0, from: 1 }) }}>
                  {ln}
                </div>
              ))}
            </div>
          </div>
        </Pane>
        {c.sub && (
          <Pane k={k} at={at + STAG * 5} pad="26px 42px" radius={Math.min(look.radius, 40)}>
            <Lines k={k} role="body" text={c.sub} at={at + STAG * 6} maxW={COL.w - 130} base={40} min={28} maxLines={3} align="center" />
          </Pane>
        )}
      </Column>
    </>
  );
};

// ---------------------------------------------------------------------------
// payoff — the closing line over a rising horizon of glass, with a bloom.
// ---------------------------------------------------------------------------
const Payoff: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const at = enterAt + 2;
  const D = 2300;
  const Y0 = 1010;
  const rise = arrive(f, at, U * 2);
  return (
    <>
      <Depth z={0.45}>
        <Bloom pal={pal} f={f} at={at + 4} size={1300} x={540} y={Y0 + 10} strength={0.9} />
        <div
          style={{
            position: "absolute",
            left: 540 - D / 2,
            top: Y0,
            width: D,
            height: D,
            borderRadius: "50%",
            background: glassFill(pal, "neutral", pal.glass, 1),
            border: `2px solid ${rgba(pal.edge, pal.dark ? 0.3 : 0.9)}`,
            boxShadow: `inset 0 3px 0 ${rgba(pal.dark ? pal.accent : "#ffffff", 0.85)}, inset 0 40px 90px -20px ${rgba(pal.accent, pal.dark ? 0.4 : 0.35)}, 0 -18px 90px ${rgba(pal.accent, pal.dark ? 0.34 : 0.4)}`,
            opacity: clamp(rise * 1.4),
            transform: `translate3d(0, ${((1 - rise) * 70).toFixed(2)}px, 0)`,
          }}
        />
      </Depth>
      <Column align="center" justify="center" gap={38} style={{ height: Y0 - COL.top - 40 }}>
        <Tag k={k} at={at + STAG} text={c.kicker} dot={pal.accent} />
        <Lines k={k} role="display" text={c.head} at={at + STAG * 2} maxW={COL.w} base={Math.round(132 * look.typeScale)} min={80} maxLines={5} maxH={Y0 - COL.top - 40 - (c.kicker ? 84 : 0)} align="center" shadow blur={10} rise={24} />
      </Column>
      {c.sub && (
        <Depth z={1}>
          <div style={{ position: "absolute", left: COL.x, width: COL.w, top: Y0 + 46, display: "flex", justifyContent: "center" }}>
            <Pane k={k} at={at + STAG * 6} pad="24px 42px" radius={Math.min(look.radius, 40)}>
              <Lines k={k} role="body" text={c.sub} at={at + STAG * 7} maxW={COL.w - 130} base={40} min={28} maxLines={3} align="center" />
            </Pane>
          </div>
        </Depth>
      )}
    </>
  );
};

// ---------------------------------------------------------------------------
// logo — an orb that resolves into the channel name.
// ---------------------------------------------------------------------------
const Logo: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const at = enterAt + 2;
  const BIG = 440;
  const SMALL = 190;
  const t = travel(f, at + 10, at + 10 + U * 2);
  const scale = 1 + (SMALL / BIG - 1) * t;
  const drop = (1 - t) * 150;
  const nameAt = logoName(at);
  const orbMove = useShift(0.6, drop + Math.sin(f / 40) * 5 * t);
  return (
    <>
      <Depth z={0.5}>
        <Bloom pal={pal} f={f} at={at} size={1400} x={540} y={COL.cy - 130} strength={0.85} />
      </Depth>
      <Column align="center" justify="center" gap={40}>
        <div style={{ width: BIG, height: SMALL, position: "relative", flexShrink: 0 }}>
          <div style={{ position: "absolute", left: 0, top: (SMALL - BIG) / 2, transform: orbMove }}>
            <div style={enter(f, at, { rise: 30, from: 0.82, blur: 12, dur: U * 1.5 })}>
              <div style={{ transform: `scale(${scale.toFixed(4)})` }}>
                <Orb pal={pal} size={BIG} glow={1} />
              </div>
            </div>
          </div>
        </div>
        <Lines k={k} role="display" text={CHANNEL_NAME} at={nameAt} maxW={COL.w} base={Math.round(150 * look.typeScale)} min={80} maxLines={1} align="center" shadow blur={12} rise={24} />
        <Tag k={k} at={nameAt + STAG * 3} text={beat.content.handle} size={34} role="body" />
      </Column>
    </>
  );
};

export const SCENES: Record<BeatKind, React.FC<Ctx>> = {
  hook: Hook,
  ticker: Ticker,
  dial: Dial,
  versus: Versus,
  gates: Gates,
  options: Options,
  bars: Bars,
  icon: Icon,
  card: Card,
  excerpt: Excerpt,
  slam: Slam,
  stamp: Stamp,
  reveal: Reveal,
  payoff: Payoff,
  logo: Logo,
};
