// styles/blueprint/scenes.tsx — one drawing per beat kind.
//
// GROUNDING: a scene prints only beat.content (filled by the engine's planner
// from the scene's own script fields), bar labels through barLabelAt, the
// answer letter, list ordinals / option letters, the channel name, the
// engine's ALERT_LABEL, the scene index / total and this style's
// CHROME_WORDS (look.ts). Dimension lines, rulers and protractors are drawn
// UNNUMBERED unless the number is the script's own (content.num /
// content.count / content.data). No invented measurements, scales,
// coordinates, codes or dates — decoration here is strokes only.
//
// Every scene: strokes draw on, rules extend, leaders grow, then type sets;
// everything is in place by ~40% of the scene and then holds.
import React from "react";
import { useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import { faceCss } from "../../engine/fonts";
import { ICONS } from "../../engine/icons";
import { barLabelAt } from "../../engine/plan";
import { clamp, hash } from "../../engine/rng";
import { ALERT_LABEL, CHANNEL_NAME, SAFE } from "../../engine/safe";
import { textWidth } from "../../engine/text";
import type { Beat, BeatKind, SceneCtx } from "../../engine/types";
import {
  Arc,
  Bubble,
  COL,
  Cross,
  DASH,
  Dim,
  Display,
  Draw,
  IconParts,
  Ink,
  Kicker,
  Leader,
  Ln,
  Mono,
  Poly,
  RegMark,
  Ruler,
  STAG,
  Sub,
  Term,
  UNIT,
  W,
  baselineIn,
  countNum,
  countTo,
  facesOf,
  fitBlock,
  fitLine,
  fitMono,
  fitSub,
  hatchFill,
  lin,
  numText,
  polar,
  pr,
  rectPts,
  type Block,
  type P2,
} from "./kit";
import { BlueprintObject, BlueprintOrnament, art } from "./art";
import { titleBlockRect, type BlueprintLook } from "./look";

type Ctx = SceneCtx<BlueprintLook>;

// --- The object library ---------------------------------------------------------
// Current plans only (CurrentPlanContext): H the hook's elevation becomes the
// library object; I the icon beat's exploded wireframe becomes it; V each
// versus view carries its side's object at its right end when the words keep
// their size and line count; A an accent object — in a card's locator ring,
// standing on a slam's rule, inside a payoff's finished box. One ornament:
// a leader pointing at the stamp.
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
const saltFor = (look: BlueprintLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);

/** A library object in a size x size box at frame position (x, y). */
const Thing: React.FC<{ look: BlueprintLook; beat: Beat; id: string; x: number; y: number; size: number; at: number; slot: number; variant?: number; o?: number }> = ({ look, beat, id, x, y, size, at, slot, variant, o }) => {
  const sl = saltFor(look, beat, slot);
  return (
    <div style={{ position: "absolute", left: Math.round(x), top: Math.round(y), width: size, height: size, pointerEvents: "none", opacity: o }}>
      <BlueprintObject look={look} id={id} size={size} variant={variant ?? treatmentPick(sl, art.treatments.length)} at={at} salt={sl} risk={beat.risk} />
    </div>
  );
};

/** The scene's one library ornament in a w x h box at frame position (x, y). */
const Orn: React.FC<{ look: BlueprintLook; beat: Beat; role: OrnamentRole; x: number; y: number; w: number; h: number; at: number }> = ({ look, beat, role, x, y, w, h, at }) => {
  const sl = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <div style={{ position: "absolute", left: Math.round(x), top: Math.round(y), width: w, height: h, pointerEvents: "none" }}>
      <BlueprintOrnament look={look} role={role} w={w} h={h} variant={variantPick(sl, art.ornaments[role])} at={at} salt={sl} />
    </div>
  );
};

/** Frames after a scene's start at which its first strokes begin. The camera
 * is still arriving then, so the view is seen being drawn as it slides in. */
export const ARRIVE = 5;
/** View label centre line. */
const KICK_Y = 330;
const TRACK = 0.004;
const LEAD = 1.27;

const useScene = (ctx: Ctx) => {
  const f = useCurrentFrame();
  const { look, beat, enterAt } = ctx;
  return { f, look, beat, c: beat.content, p: look.palette, fc: facesOf(look), k: look.typeScale, t0: enterAt < 0 ? enterAt : ARRIVE };
};

/** First content line under the view label (or where the label would be). */
const topOf = (kicker: string, withLabel = 404, bare = 336) => (kicker ? withLabel : bare);

/** A solid plate that lets a label interrupt the line it sits on. */
const Plate: React.FC<{ x: number; y: number; w: number; h: number; color: string; o?: number }> = ({ x, y, w, h, color, o = 1 }) =>
  o <= 0 ? null : <div style={{ position: "absolute", left: x, top: y, width: w, height: h, background: color, opacity: o }} />;

// ---------------------------------------------------------------------------
// hook — the headline in a construction box, measured by unnumbered
// dimension lines, with the subject drawn as a small elevation beside the
// deck. Box, headline, label, figure and deck are settled before frame 0
// (the cover); the side dimension and the figure's annotations follow.
// ---------------------------------------------------------------------------
const HookScene: React.FC<Ctx> = (ctx) => {
  const { f, look, beat, c, p, fc, k, t0 } = useScene(ctx);
  const flip = look.flip;
  const head = c.head.toUpperCase();
  const boxL = flip ? 150 : 90;
  const boxR = flip ? 990 : 930;
  const padX = 36;
  const padY = 58;
  const block = fitBlock(head, fc.display, { maxW: boxR - boxL - padX * 2, maxH: 560, cap: 158 * k, maxLines: head.split(/\s+/).length > 5 ? 4 : 3, track: TRACK, lead: LEAD });
  const kicker = beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "";
  const boxH = block.inkH + padY * 2;
  const paths = ICONS[beat.icon] ?? ICONS.node;

  // The subject's elevation goes inside the box when a short headline leaves
  // room beside it, otherwise in the lower row next to the deck.
  const inFig = Math.min(boxR - padX - (boxL + padX + block.w) - 48, boxH - 60, 350);
  const figInside = inFig >= 220;
  const topAnchored = 470;
  const lowFig = Math.min(300, COL.b - (topAnchored + boxH + 76) - 14);
  const figBelow = !figInside && lowFig >= 170;
  const boxT = c.sub || figBelow ? topAnchored : Math.round(clamp(810 - boxH / 2, topAnchored, 640));
  const boxB = boxT + boxH;
  const ov = 26;
  const dimY = boxT - 68;
  const dimX = flip ? boxL - 48 : boxR + 48;
  const lowTop = boxB + 76;
  const hasFig = figInside || figBelow;
  const figS = figInside ? inFig : lowFig;
  const figX = figInside ? boxR - padX - figS + 10 : COL.r - figS - (flip ? 0 : 56);
  const figY = figInside ? boxT + (boxH - figS) / 2 : lowTop + 4;
  const subX = boxL + (look.handNote ? 84 : 0);
  const sub = fitSub(c.sub, look, fc, { maxW: (figBelow ? figX - 50 : COL.r - 30) - subX, maxLines: 4, maxH: COL.b - lowTop - 30, cap: 46 });
  const subY = lowTop + (sub.hand ? 2 : 24);

  // The cover (frame 0) carries box, headline, label, figure and deck. The
  // side dimension, the figure's annotations and the note's arrow follow it.
  const late = (d: number) => Math.max(t0 + d, 3);
  const subAt = t0 + 26;
  const tArrow = pr(f, late(40), UNIT);
  const edge = (i: number) => pr(f, t0 + 2 + i * STAG, UNIT * 1.5);
  const hatch = pr(f, t0 + 22, UNIT);
  const hs = 88 * hatch;
  const hatchLeft = flip || figInside;
  const cornerX = hatchLeft ? boxL : boxR;
  const dir = hatchLeft ? 1 : -1;
  const noteMid = subY + sub.block.pitch / 2;
  const figCx = figX + figS / 2;
  const figCy = figY + figS / 2;
  const groundY = figY + figS * 0.95;
  const tGround = pr(f, late(46), UNIT);
  const tAxis = pr(f, late(50), UNIT * 1.5);
  // H: the library object in the elevation's place (drawn for the cover).
  const heroId = React.useContext(CurrentPlanContext) && hasFig ? beat.objects.main : null;

  return (
    <>
      <Ink>
        {/* construction box: four lines that overshoot their corners */}
        <Ln x1={boxL - ov} y1={boxT} x2={boxR + ov} y2={boxT} t={edge(0)} c={p.ink} w={W.med} />
        <Ln x1={boxL} y1={boxT - ov} x2={boxL} y2={boxB + ov} t={edge(1)} c={p.ink} w={W.med} />
        <Ln x1={boxR + ov} y1={boxB} x2={boxL - ov} y2={boxB} t={edge(2)} c={p.ink} w={W.med} />
        <Ln x1={boxR} y1={boxB + ov} x2={boxR} y2={boxT - ov} t={edge(3)} c={p.ink} w={W.med} />
        {/* section corner */}
        {hatch > 0 && (
          <g>
            <path d={`M${cornerX} ${boxT}L${cornerX + dir * hs} ${boxT}L${cornerX} ${boxT + hs}Z`} fill={hatchFill("accent")} />
            <line x1={cornerX + dir * hs} y1={boxT} x2={cornerX} y2={boxT + hs} stroke={p.accent} strokeWidth={W.hair} />
          </g>
        )}
        {/* width before the cover, height just after it: measured, never numbered */}
        <Dim x1={boxL} y1={dimY} x2={boxR} y2={dimY} t={pr(f, t0 + 14, UNIT)} te={pr(f, t0 + 8, UNIT)} ext={68 - ov - 8} side={1} c={p.accent} end={look.dimEnd} sweep={false} />
        <Dim x1={dimX} y1={boxT} x2={dimX} y2={boxB} t={pr(f, late(40), UNIT * 1.5)} te={pr(f, late(36), UNIT)} ext={48 - ov - 8} side={flip ? -1 : 1} c={p.accent} end={look.dimEnd} />
        {/* lettering baselines */}
        {block.lines.map((_, i) => {
          const y = boxT + padY + i * block.pitch + block.cap + 13;
          return <Ln key={i} x1={boxL + padX} y1={y} x2={figInside ? boxL + padX + block.w : boxR - padX} y2={y} t={pr(f, t0 + 12 + i * STAG, UNIT)} c={p.line} w={1.5} o={0.5} />;
        })}
        {/* the subject as an elevation: drawn for the cover, annotated after it */}
        {hasFig && (
          <g>
            {!heroId && <IconParts paths={paths} x={figX} y={figY} size={figS} t={(i) => pr(f, t0 + 20 + i * 4, UNIT * 1.5)} color={() => p.ink} w={5} />}
            {figBelow && <Ln x1={figX - 8} y1={groundY} x2={figX + figS + 8} y2={groundY} t={tGround} from="mid" c={p.accent} w={W.thin} />}
            {figBelow && tGround > 0 && <rect x={figCx - (figS / 2 + 8) * tGround} y={groundY + 2} width={(figS + 16) * tGround} height={18} fill={hatchFill("accent")} />}
            {!heroId && <Ln x1={figCx} y1={figY - 18} x2={figCx} y2={figBelow ? groundY + 34 : figY + figS + 18} t={tAxis} from="mid" c={p.accent} w={W.hair} dash={DASH.centre} march={-f * 0.3} />}
            {figInside && !heroId && <Ln x1={figX - 18} y1={figCy} x2={figX + figS + 18} y2={figCy} t={tAxis} from="mid" c={p.accent} w={W.hair} dash={DASH.centre} march={-f * 0.3} />}
          </g>
        )}
        {/* the note's arrow, or the label's lead-in rule */}
        {sub.hand && sub.block.h > 0 && (
          <g>
            <Draw d={`M${boxL + 68} ${noteMid}C${boxL + 34} ${noteMid + 4} ${boxL + 26} ${noteMid - 22} ${boxL + 30} ${boxB + 20}`} t={tArrow} c={p.accent} w={W.thin} />
            <Term x={boxL + 30} y={boxB + 16} ang={-86} kind="arrow" c={p.accent} t={clamp((tArrow - 0.8) * 5)} s={0.8} />
          </g>
        )}
        {!sub.hand && sub.block.h > 0 && <Ln x1={boxL} y1={lowTop} x2={boxL + 110} y2={lowTop} t={tArrow} c={p.accent} w={W.med} />}
      </Ink>
      {heroId && <Thing look={look} beat={beat} id={heroId} x={figX} y={figY} size={figS} at={ctx.enterAt + 2} slot={SLOT_MAIN} />}
      <Kicker text={kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} color={beat.alert ? p.alert : undefined} mark={beat.alert ? p.alert : undefined} />
      <Display block={block} f={fc.display} x={boxL + padX} y={boxT + padY} color={p.ink} frame={f} at={t0 + 18} />
      <Sub fit={sub} fc={fc} look={look} x={subX} y={subY} frame={f} at={subAt} />
    </>
  );
};

// ---------------------------------------------------------------------------
// ticker — a dimension line grows to the script's value while the number
// counts up on it.
// ---------------------------------------------------------------------------
export const TICKER_COUNT = 30;

const TickerScene: React.FC<Ctx> = (ctx) => {
  const { f, look, c, p, fc, k, t0 } = useScene(ctx);
  const D = fc.display;
  const num = c.num;
  const numStr = num?.number ?? "";
  const pre = (num?.prefix ?? "").trim();
  const suf = (num?.suffix ?? "").trim();
  const R = 0.42;
  const gapEm = 0.07;
  const w1 = (s: string, tab = false) => textWidth(s, D.m, 1, 0, tab);
  const unit = w1(numStr, true) + (pre ? R * w1(pre) + gapEm : 0) + (suf ? R * w1(suf) + gapEm : 0);
  const alone = !c.head && !c.sub;
  const size = Math.max(8, Math.floor(Math.min(((alone ? 320 : 240) * k) / D.m.cap, COL.w / Math.max(unit, 0.01))));
  const cap = D.m.cap * size;
  const rowW = (size * unit) / 1.03;

  const rest = fitBlock(c.head.toUpperCase(), D, { maxW: COL.w, maxH: 250, cap: Math.min(96 * k, cap * 0.6), maxLines: 2, track: TRACK, lead: LEAD });
  const sub = fitSub(c.sub, look, fc, { maxW: 800, maxLines: 3, cap: 36 });

  const dimGap = 66;
  const restGap = 72;
  const subGap = 58;
  const groupH = cap + dimGap + 42 + (rest.h ? restGap + rest.inkH : 0) + (sub.block.h ? subGap + sub.block.h : 0);
  const numTop = Math.round(clamp(830 - groupH / 2, 440, 660));
  const base = numTop + cap;
  const dimY = base + dimGap;
  const restTop = dimY + 42 + restGap;
  const subTop = (rest.h ? restTop + rest.inkH : dimY + 42) + subGap;

  const countAt = t0 + 10;
  const pc = pr(f, countAt, TICKER_COUNT);
  const shown = countTo(numStr, pc);
  const rowTop = base - baselineIn(D, size, size);
  const settle = countAt + TICKER_COUNT - 4;
  // The measured height: an unnumbered dimension on the free side.
  const sideX = COL.l + rowW + 44;
  const showSide = sideX < COL.r - 6;

  return (
    <>
      <Ink>
        <Dim x1={COL.l} y1={dimY} x2={COL.l + rowW} y2={dimY} t={pc} te={pr(f, t0 + 4, UNIT)} ext={dimGap - 18} side={-1} c={p.accent} end={look.dimEnd} />
        <Ruler x={COL.l} y={dimY + 16} len={rowW} t={pc} c={p.line} />
        {showSide && <Dim x1={sideX} y1={numTop} x2={sideX} y2={base} t={pr(f, settle, UNIT)} te={pr(f, settle - 4, UNIT)} ext={26} side={1} c={p.line} end={look.dimEnd} />}
      </Ink>
      <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} />
      {numStr && (
        <div
          style={{
            ...faceCss(D),
            position: "absolute",
            left: COL.l,
            top: rowTop,
            width: rowW + 8,
            height: size,
            lineHeight: `${size}px`,
            display: "flex",
            alignItems: "baseline",
            whiteSpace: "nowrap",
            fontSize: size,
            color: p.ink,
            clipPath: pc >= 1 ? undefined : `inset(-20% ${Math.max(0, rowW * (1 - pc) - 4)}px -20% -10px)`,
            opacity: pc <= 0 ? 0 : 1,
          }}
        >
          {pre && <span style={{ fontSize: size * R, marginRight: size * gapEm, color: p.dim }}>{pre}</span>}
          <span style={{ fontVariantNumeric: "tabular-nums" }}>{shown}</span>
          {suf && <span style={{ fontSize: size * R, marginLeft: size * gapEm, color: p.accent }}>{suf}</span>}
        </div>
      )}
      <Display block={rest} f={D} x={COL.l} y={restTop} color={p.ink} frame={f} at={settle - 8} />
      <Sub fit={sub} fc={fc} look={look} x={COL.l + (sub.hand ? 8 : 0)} y={subTop} frame={f} at={settle} />
    </>
  );
};

// ---------------------------------------------------------------------------
// dial — a protractor. One tick per count step when the script's range is
// small; the pointer clicks along the scale and the swept arc fills behind
// it. The scale carries no numbers: the only number is the script's count.
// ---------------------------------------------------------------------------
export function dialTiming(beat: Beat): { start: number; end: number; steps: number; stepped: boolean } {
  const cnt = beat.content.count;
  const from = cnt?.from ?? 0;
  const to = cnt?.to ?? 0;
  const steps = Math.abs(to - from);
  const stepped = Number.isInteger(from) && Number.isInteger(to) && steps >= 1 && steps <= 12;
  const start = ARRIVE + 18;
  const end = Math.max(start + 10, beat.dur - (stepped && steps <= 4 ? 6 : 20));
  return { start, end, steps, stepped };
}

const decimalsOf = (v: number) => {
  const s = String(v);
  return s.includes(".") && !s.includes("e") ? s.length - s.indexOf(".") - 1 : 0;
};

const DialScene: React.FC<Ctx> = (ctx) => {
  const { f, look, beat, c, p, fc, k, t0 } = useScene(ctx);
  const D = fc.display;
  const cnt = c.count;
  const from = cnt?.from ?? 0;
  const to = cnt?.to ?? 0;
  const suffix = cnt?.suffix ?? "";
  const head = fitBlock(c.head.toUpperCase(), D, { maxW: 840, maxH: 220, cap: 74 * k, maxLines: 3, track: TRACK, lead: LEAD });
  const R = 392;
  const cx = COL.cx;
  const top = topOf(c.kicker, 430, 360);
  const groupH = R + 34 + (head.h ? 78 + head.inkH : 0);
  const arcTop = Math.round(top + Math.max(0, (COL.b - top - groupH) / 2));
  const by = arcTop + R;

  const { start, end, steps, stepped } = dialTiming(beat);
  const u = lin(f, start, end - start);
  let frac = 1;
  let text = String(to);
  if (cnt && steps > 0) {
    if (stepped) {
      const per = (end - start) / (steps + 1);
      const idx = Math.min(steps, Math.floor(u * (steps + 1)));
      const move = idx === 0 ? 0 : pr(f, start + idx * per, Math.min(8, per * 0.6));
      frac = idx === 0 ? 0 : (idx - 1 + move) / steps;
      text = String(from + Math.sign(to - from) * idx);
    } else {
      frac = u;
      text = u >= 1 ? String(to) : (from + (to - from) * u).toFixed(Math.max(decimalsOf(from), decimalsOf(to)));
    }
  }
  const ang = 180 + 180 * frac;

  // Scale: built once the arc has swept past each tick.
  const tArc = pr(f, t0, UNIT * 2);
  const N = stepped ? steps : 36;
  const minor = stepped && steps <= 6 ? 5 : 1;
  let ticks = "";
  let majors = "";
  for (let j = 0; j <= N * minor; j++) {
    const fr = j / (N * minor);
    if (fr > tArc + 0.001) break;
    const major = stepped ? j % minor === 0 : j % 6 === 0;
    const a = 180 + 180 * fr;
    const [x1, y1] = polar(cx, by, R - 6, a);
    const [x2, y2] = polar(cx, by, R - (major ? 50 : 26), a);
    const seg = `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
    if (major) majors += seg;
    else ticks += seg;
  }
  const [nx1, ny1] = polar(cx, by, R + 34, ang);
  const [nx2, ny2] = polar(cx, by, R - 92, ang);
  const tNeedle = pr(f, t0 + 12, UNIT);

  const wide = [String(from), String(to)].sort((a, b) => b.length - a.length)[0];
  const SR = 0.4;
  const w1 = (s: string) => textWidth(s, D.m, 1, 0, true);
  const unitW = w1(wide) + (suffix ? SR * w1(suffix) + 0.06 : 0);
  const size = Math.max(8, Math.floor(Math.min((168 * k) / D.m.cap, 350 / Math.max(unitW, 0.01))));
  const numBase = by - 64;
  const tNum = pr(f, t0 + 12, UNIT);
  const done = u >= 1;

  return (
    <>
      <Ink>
        <Arc cx={cx} cy={by} r={R} a0={180} a1={360} t={tArc} c={p.ink} w={W.med} />
        <Arc cx={cx} cy={by} r={R - 62} a0={180} a1={360} t={pr(f, t0 + 4, UNIT * 2)} c={p.line} w={1.5} />
        {ticks && <path d={ticks} stroke={p.line} strokeWidth={W.hair} />}
        {majors && <path d={majors} stroke={p.ink} strokeWidth={W.thin} />}
        <Ln x1={cx - R - 46} y1={by} x2={cx + R + 46} y2={by} t={pr(f, t0 + 2, UNIT * 1.5)} from="mid" c={p.ink} w={W.med} />
        <Arc cx={cx} cy={by} r={30} a0={180} a1={360} t={pr(f, t0 + 8, UNIT)} c={p.line} w={W.hair} />
        <Cross x={cx} y={by} s={16} c={p.ink} t={pr(f, t0 + 8, UNIT)} />
        {/* swept arc + pointer */}
        {cnt && frac > 0 && <Arc cx={cx} cy={by} r={R + 18} a0={180} a1={ang} c={p.accent} w={W.obj} />}
        {cnt && tNeedle > 0 && (
          <g opacity={tNeedle}>
            <line x1={nx1} y1={ny1} x2={nx2} y2={ny2} stroke={p.accent} strokeWidth={W.med} />
            <Term x={nx2} y={ny2} ang={ang + 180} kind="arrow" c={p.accent} s={1.1} />
          </g>
        )}
      </Ink>
      <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} />
      {cnt && (
        <div
          style={{
            ...faceCss(D),
            position: "absolute",
            left: 0,
            width: 1080,
            top: numBase - baselineIn(D, size, size),
            height: size,
            lineHeight: `${size}px`,
            display: "flex",
            justifyContent: "center",
            alignItems: "baseline",
            whiteSpace: "nowrap",
            fontSize: size,
            fontVariantNumeric: "tabular-nums",
            color: done ? p.accent : p.ink,
            opacity: tNum,
          }}
        >
          <span>{text}</span>
          {suffix && <span style={{ fontSize: size * SR, marginLeft: size * 0.06 }}>{suffix}</span>}
        </div>
      )}
      <Display block={head} f={D} x={cx} y={by + 78} align="center" color={p.ink} frame={f} at={t0 + 16} />
    </>
  );
};

// ---------------------------------------------------------------------------
// versus — two elevations either side of a centre line, tied together by
// projection lines. The first is drawn in hidden-line dashes, the second in
// full object weight.
// ---------------------------------------------------------------------------
const VersusScene: React.FC<Ctx> = (ctx) => {
  const { f, look, beat, c, p, fc, k, t0 } = useScene(ctx);
  const D = fc.display;
  const top = topOf(c.kicker, 410, 340);
  const sides = [c.left, c.right];
  const has = sides.map((s) => !!(s.label || s.body));
  const both = has[0] && has[1];
  const mid = Math.round((top + COL.b) / 2);
  const gap = 52;
  const span = (i: number): [number, number] => (both ? (i === 0 ? [top, mid - gap] : [mid + gap, COL.b]) : [top + 140, COL.b - 140]);
  const x0 = COL.l;
  const x1 = COL.r;
  const padX = 44;

  const lay = (bodyW: number) =>
    sides.map((s, i) => {
      const [y0, y1] = span(i);
      const lab = fitMono(s.label, fc.label, { maxW: 640, cap: 25, track: 0.1 });
      const labW = lab.w + 36;
      const body = fitBlock(s.body.toUpperCase(), D, { maxW: bodyW, maxH: y1 - y0 - 96, cap: 92 * k, maxLines: 4, track: TRACK, lead: LEAD });
      const yc = (y0 + y1) / 2 + (lab.h ? 10 : 0);
      return { y0, y1, lab, labW, body, yc };
    });
  const layout0 = lay(x1 - x0 - padX * 2);
  // V: each view's object at its right end (left of the rail, clear of the
  // hatched corner), when both bodies keep their size and line count beside
  // it; one size, one treatment, the hidden-line view's object dimmed.
  const sideIds = React.useContext(CurrentPlanContext) && both ? beat.objects.sides : null;
  const vsS = sideIds ? Math.floor(Math.min(170, ...layout0.map((L) => L.y1 - L.y0 - 180))) : 0;
  const layout1 = vsS >= 100 ? lay(RIGHT - vsS - 24 - (x0 + padX)) : null;
  const vsObj = layout1 && layout1.every((L, i) => L.body.size === layout0[i].body.size && L.body.lines.length === layout0[i].body.lines.length) ? sideIds : null;
  const layout = vsObj && layout1 ? layout1 : layout0;
  const sideTreat = treatmentPick(saltFor(look, beat, slotItem(0)), art.treatments.length);
  const at = [t0 + 6, t0 + 12];

  return (
    <>
      <Ink>
        {both && <Ln x1={36} y1={mid} x2={1044} y2={mid} t={pr(f, t0, UNIT * 1.5)} from="mid" c={p.accent} w={W.hair} dash={DASH.centre} march={-f * 0.35} />}
        {layout.map((L, i) => {
          if (!has[i]) return null;
          const solid = i === 1 || !both;
          const t = pr(f, at[i], UNIT * 2);
          return (
            <g key={i}>
              <Poly pts={rectPts(x0, L.y0, x1, L.y1)} closed t={t} c={solid ? p.ink : p.dim} w={solid ? W.med : W.thin} dash={solid ? undefined : DASH.hidden} />
              {solid && t >= 1 && (
                <g opacity={pr(f, at[i] + UNIT * 2, UNIT)}>
                  <path d={`M${x1} ${L.y1}L${x1 - 78} ${L.y1}L${x1} ${L.y1 - 78}Z`} fill={hatchFill("accent")} />
                  <line x1={x1 - 78} y1={L.y1} x2={x1} y2={L.y1 - 78} stroke={p.accent} strokeWidth={W.hair} />
                </g>
              )}
            </g>
          );
        })}
        {/* projection lines between the two views */}
        {both &&
          [x0, x1].map((x, j) => (
            <Ln key={j} x1={x} y1={layout[0].y1 + 8} x2={x} y2={layout[1].y0 - 8} t={pr(f, t0 + 20 + j * STAG, UNIT)} c={p.line} w={1.5} dash={DASH.fine} />
          ))}
      </Ink>
      <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} />
      {layout.map((L, i) => {
        if (!has[i]) return null;
        const solid = i === 1 || !both;
        return (
          <React.Fragment key={i}>
            {L.lab.h > 0 && <Plate x={x0 + 30} y={L.y0 - 8} w={L.labW} h={16} color={p.bg} o={pr(f, at[i] + 4, 4)} />}
            <Mono block={L.lab} f={fc.label} x={x0 + 48} y={L.y0 - L.lab.pitch / 2} color={solid ? p.accent : p.dim} frame={f} at={at[i] + 6} />
            <Display block={L.body} f={D} x={x0 + padX} y={L.yc - L.body.inkH / 2} color={solid ? p.ink : p.dim} frame={f} at={at[i] + 12} />
            {vsObj && <Thing look={look} beat={beat} id={vsObj[i]} x={RIGHT - vsS} y={L.yc - vsS / 2} size={vsS} at={at[i] + 12} slot={slotItem(i)} variant={sideTreat} o={solid ? undefined : 0.6} />}
          </React.Fragment>
        );
      })}
      {both && <Bubble cx={COL.cx} cy={mid} r={40} t={pr(f, t0 + 4, UNIT)} tt={pr(f, t0 + 10, 8)} text="VS" f={D} c={p.accent} fill={p.bg} />}
    </>
  );
};

// ---------------------------------------------------------------------------
// gates — numbered callout bubbles on a centre-line spine, each with a
// leader to its item.
// ---------------------------------------------------------------------------
const GatesScene: React.FC<Ctx> = (ctx) => {
  const { f, look, c, p, fc, k, t0 } = useScene(ctx);
  const items = c.items;
  const n = items.length;
  const top = topOf(c.kicker, 400, 336);
  const avail = COL.b - top;
  const rowH = Math.min(n === 1 ? 460 : 250, avail / Math.max(1, n));
  const y0 = top + (avail - rowH * n) / 2;
  const r = n >= 5 ? 36 : n >= 4 ? 42 : 48;
  const spineX = COL.l + r + 4;
  const textX = spineX + r + 70;
  const step = Math.max(3, Math.min(8, Math.floor(26 / Math.max(1, n))));
  const raw = items.map((it) => fitBlock(it.toUpperCase(), fc.display, { maxW: COL.r - textX, maxH: rowH - 56, cap: (n === 1 ? 92 : 80) * k, maxLines: n === 1 ? 5 : 2, track: TRACK, lead: LEAD }));
  // One size for the whole list.
  const cap = Math.min(...raw.map((b) => b.cap), 400);
  const blocks: Block[] = items.map((it) => fitBlock(it.toUpperCase(), fc.display, { maxW: COL.r - textX, maxH: rowH - 56, cap, maxLines: n === 1 ? 5 : 2, track: TRACK, lead: LEAD }));
  const cy = (i: number) => y0 + rowH * i + rowH / 2;
  return (
    <>
      <Ink>
        {n > 0 && <Ln x1={spineX} y1={cy(0) - r - 50} x2={spineX} y2={cy(n - 1) + r + 50} t={pr(f, t0, UNIT * 1.5)} c={p.line} w={W.hair} dash={DASH.centre} march={-f * 0.35} />}
        {items.map((_, i) => {
          const at = t0 + 6 + i * step;
          const y = cy(i);
          const under = y + blocks[i].inkH / 2 + 26;
          return (
            <g key={i}>
              <Leader pts={[[textX - 14, y], [spineX + r, y]]} t={pr(f, at + 6, UNIT)} c={p.accent} end={look.dimEnd === "dot" ? "dot" : "arrow"} />
              <Ln x1={textX} y1={under} x2={COL.r} y2={under} t={pr(f, at + 10, UNIT * 1.5)} c={p.line} w={1.5} o={0.6} />
            </g>
          );
        })}
      </Ink>
      <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} />
      {items.map((_, i) => {
        const at = t0 + 6 + i * step;
        const y = cy(i);
        return (
          <React.Fragment key={i}>
            <Bubble cx={spineX} cy={y} r={r} t={pr(f, at, UNIT)} tt={pr(f, at + 6, 8)} text={String(i + 1)} f={fc.display} c={p.accent} fill={p.bg} />
            <Display block={blocks[i]} f={fc.display} x={textX} y={y - blocks[i].inkH / 2} color={p.ink} frame={f} at={at + 10} />
          </React.Fragment>
        );
      })}
    </>
  );
};

// ---------------------------------------------------------------------------
// options — lettered callout bubbles branching off one trunk. Every row is
// drawn identically at every frame (uniform stagger only): the beat carries
// no answer and nothing here marks one.
// ---------------------------------------------------------------------------
const LETTERS = "ABCD";

const OptionsScene: React.FC<Ctx> = (ctx) => {
  const { f, look, c, p, fc, k, t0 } = useScene(ctx);
  const D = fc.display;
  const items = c.items.slice(0, 4);
  const n = items.length;
  const top = topOf(c.kicker, 414, 344);
  const prompt = fitBlock(c.head.toUpperCase(), D, { maxW: COL.w - 40, maxH: 190, cap: 82 * k, maxLines: 2, track: TRACK, lead: LEAD });
  const listTop = prompt.h ? top + prompt.inkH + 64 : top;
  const avail = COL.b - listTop;
  const rowH = Math.min(196, avail / Math.max(1, n));
  const y0 = listTop + Math.min(40, (avail - rowH * n) / 2);
  const r = Math.min(46, rowH * 0.27);
  const trunkX = COL.l + 14;
  const bx = trunkX + 50 + r;
  const boxL = bx + r + 30;
  const boxR = COL.r;
  const boxH = rowH - 36;
  const fitOne = (it: string, cap: number) => fitBlock(it.toUpperCase(), D, { maxW: boxR - boxL - 60, maxH: boxH - 40, cap, maxLines: 2, track: TRACK, lead: LEAD });
  const cap = Math.min(...items.map((it) => fitOne(it, 74 * k).cap), 400);
  const blocks = items.map((it) => fitOne(it, cap));
  const cy = (i: number) => y0 + rowH * i + rowH / 2;
  const trunkTop = prompt.h ? top + prompt.inkH + 26 : y0 + 6;
  const step = 4;
  return (
    <>
      <Ink>
        {n > 0 && (
          <g>
            <Ln x1={trunkX} y1={trunkTop} x2={trunkX} y2={cy(n - 1)} t={pr(f, t0 + 4, UNIT * 2)} c={p.accent} w={W.thin} />
            <circle cx={trunkX} cy={trunkTop} r={9 * pr(f, t0 + 2, 8)} fill={p.accent} />
          </g>
        )}
        {items.map((_, i) => {
          const at = t0 + 10 + i * step;
          const y = cy(i);
          return (
            <g key={i}>
              <Ln x1={trunkX} y1={y} x2={bx - r} y2={y} t={pr(f, at, 8)} c={p.accent} w={W.thin} />
              <Ln x1={bx + r} y1={y} x2={boxL} y2={y} t={pr(f, at + 8, 6)} c={p.accent} w={W.thin} />
              <Poly pts={rectPts(boxL, y - boxH / 2, boxR, y + boxH / 2)} closed t={pr(f, at + 8, UNIT * 1.5)} c={p.ink} w={W.thin} />
            </g>
          );
        })}
      </Ink>
      <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} />
      <Display block={prompt} f={D} x={COL.l} y={top} color={p.ink} frame={f} at={t0 + 4} />
      {items.map((_, i) => {
        const at = t0 + 10 + i * step;
        const y = cy(i);
        return (
          <React.Fragment key={i}>
            <Bubble cx={bx} cy={y} r={r} t={pr(f, at + 2, UNIT)} tt={pr(f, at + 8, 8)} text={LETTERS[i]} f={D} c={p.accent} fill={p.bg} />
            <Display block={blocks[i]} f={D} x={boxL + 30} y={y - blocks[i].inkH / 2} color={p.ink} frame={f} at={at + 14} />
          </React.Fragment>
        );
      })}
    </>
  );
};

// ---------------------------------------------------------------------------
// bars — hatched bars from a datum line, against an UNNUMBERED tick ruler;
// each bar carries its own script value. Labels only through barLabelAt: a
// withheld ranking leader reads "???" until its frame.
// ---------------------------------------------------------------------------
export const BARS_GROW = 24;

const BarsScene: React.FC<Ctx> = (ctx) => {
  const { f, look, beat, c, p, fc, t0 } = useScene(ctx);
  const D = fc.display;
  const data = c.data;
  const n = data.length;
  const top = topOf(c.kicker, 400, 336);
  const sub = fitSub(c.sub, look, fc, { maxW: COL.w - 20, maxLines: 2, cap: 32 });
  const rulerMax = COL.b - (sub.block.h ? sub.block.h + 50 : 0) - 40;
  const rowH = Math.min(178, (rulerMax - top) / Math.max(1, n));
  const y0 = top + Math.max(0, (rulerMax - top - rowH * n) / 2);
  const rulerY = y0 + rowH * n + 4;
  const labH = 56;
  const barH = clamp(rowH - labH - 30, 30, 76);
  const valSize = (barH * 0.78) / D.m.cap;
  const texts = data.map((d) => numText(d.value));
  const vw = texts.map((t) => textWidth(t, D.m, valSize, 0, true));
  const negMax = Math.max(0, ...data.map((d) => -d.value));
  let s0 = Infinity;
  data.forEach((d, i) => {
    if (d.value > 0) s0 = Math.min(s0, (COL.w - 22 - vw[i]) / (negMax + d.value));
  });
  if (!Number.isFinite(s0)) s0 = negMax > 0 ? (COL.w * 0.5) / negMax : 0;
  const negLen = negMax > 0 ? Math.max(8, negMax * s0) : 0;
  let s = Infinity;
  data.forEach((d, i) => {
    if (d.value > 0) s = Math.min(s, (COL.w - negLen - 22 - vw[i]) / d.value);
  });
  if (!Number.isFinite(s)) s = s0;
  const axisX = COL.l + negLen;
  const withheld = beat.withholdUntil >= 0;
  const named = withheld && f >= beat.withholdUntil;
  const tFlip = withheld ? pr(f, beat.withholdUntil, UNIT) : 0;
  const step = Math.max(2, Math.min(5, Math.floor(16 / Math.max(1, n))));

  return (
    <>
      <Ink>
        <Ln x1={COL.l} y1={rulerY} x2={COL.r} y2={rulerY} t={pr(f, t0, UNIT * 1.5)} c={p.line} w={W.hair} />
        <Ruler x={COL.l} y={rulerY} len={COL.w} t={pr(f, t0 + 2, UNIT * 2)} c={p.line} />
        <Ln x1={axisX} y1={rulerY + 26} x2={axisX} y2={y0 + 14} t={pr(f, t0 + 2, UNIT * 1.5)} c={p.ink} w={W.med} />
        {data.map((d, i) => {
          const at = t0 + 8 + i * step;
          const g = pr(f, at, BARS_GROW);
          if (g <= 0) return null;
          const lead = i === beat.leader;
          const len = Math.max(5, Math.abs(d.value) * s) * g;
          const dirX = d.value < 0 ? -1 : 1;
          const by = y0 + rowH * i + labH;
          const xe = axisX + dirX * len;
          const col = lead ? p.accent : p.ink;
          return (
            <g key={i}>
              <rect x={Math.min(axisX, xe)} y={by} width={len} height={barH} fill={hatchFill(lead ? "accent" : "ink")} />
              <path d={`M${axisX} ${by}H${xe}V${by + barH}H${axisX}`} stroke={col} strokeWidth={lead ? W.med : W.thin} />
              {lead && tFlip > 0 && <Poly pts={rectPts(Math.min(axisX, xe) - 10, by - 10, Math.max(axisX, xe) + 10, by + barH + 10)} closed t={tFlip} c={p.accent} w={W.hair} />}
            </g>
          );
        })}
      </Ink>
      <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} />
      {data.map((d, i) => {
        const at = t0 + 8 + i * step;
        const g = pr(f, at, BARS_GROW);
        const lead = i === beat.leader;
        const label = barLabelAt(beat, i, f).toUpperCase();
        // Right of the axis, always: the axis line runs through every label
        // row, so a label set left of it is struck through. (Positive-only
        // charts: axisX = COL.l, unchanged.)
        const labX = axisX + 18;
        const lab = fitMono(label, fc.label, { maxW: COL.r - labX, cap: 27, track: 0.08 });
        const labAt = lead && named ? beat.withholdUntil : at;
        const len = Math.max(5, Math.abs(d.value) * s) * g;
        const ry = y0 + rowH * i;
        const vx = d.value < 0 ? axisX + 18 : axisX + len + 18;
        return (
          <React.Fragment key={i}>
            <Mono block={lab} f={fc.label} x={labX} y={ry + (labH - lab.pitch) / 2 + 2} color={lead && (named || !withheld) ? p.accent : p.dim} frame={f} at={labAt} dur={10} />
            {g > 0 && (
              <div
                style={{
                  ...faceCss(D),
                  position: "absolute",
                  left: vx,
                  top: ry + labH,
                  height: barH,
                  lineHeight: `${barH}px`,
                  whiteSpace: "nowrap",
                  fontSize: valSize,
                  fontVariantNumeric: "tabular-nums",
                  color: lead ? p.accent : p.ink,
                  opacity: clamp(g * 4),
                }}
              >
                {countNum(d.value, g)}
              </div>
            )}
          </React.Fragment>
        );
      })}
      <Sub fit={sub} fc={fc} look={look} x={COL.l + (sub.hand ? 8 : 0)} y={rulerY + 54} frame={f} at={t0 + 26} />
    </>
  );
};

// ---------------------------------------------------------------------------
// icon — the scene's line icon as an exploded wireframe: the assembly is
// drawn, then its parts separate along an axis.
// ---------------------------------------------------------------------------
const IconScene: React.FC<Ctx> = (ctx) => {
  const { f, look, beat, c, p, fc, k, t0 } = useScene(ctx);
  const D = fc.display;
  const paths = ICONS[beat.icon] ?? ICONS.node;
  const n = paths.length;
  const top = topOf(c.kicker, 392, 330);
  const sub = fitSub(c.sub, look, fc, { maxW: 820, maxLines: 2, cap: 34 });
  const subH = sub.block.h ? sub.block.h + 46 : 0;
  const words = c.head.split(/\s+/).filter(Boolean).length;
  const S = words > 9 ? 236 : 316;
  const figH = S + 150;
  const head = fitBlock(c.head.toUpperCase(), D, { maxW: COL.w, maxH: COL.b - top - figH - 56 - subH, cap: 96 * k, maxLines: 6, track: TRACK, lead: LEAD });
  const groupH = figH + (head.h ? 56 + head.inkH : 0) + subH;
  const gTop = top + Math.max(0, (COL.b - top - groupH) / 2);
  const fx = COL.cx;
  const fy = gTop + figH / 2;
  const ax: P2 = look.flip ? [-0.87, -0.5] : [0.87, -0.5];
  const spread = S * (n >= 4 ? 0.24 : 0.32);
  const ex = pr(f, t0 + 16, UNIT * 1.5);
  const slot = (i: number) => (n === 1 ? 0.5 : i - (n - 1) / 2);
  const off = (i: number): P2 => [ax[0] * spread * slot(i) * ex, ax[1] * spread * slot(i) * ex];
  const reach = spread * (n === 1 ? 0.5 : (n - 1) / 2) + S * 0.64;
  const tAxis = pr(f, t0 + 14, UNIT * 1.5);
  const headTop = gTop + figH + 56;
  const col = (i: number) => (beat.risk && i === n - 1 ? p.alert : p.ink);
  // I: the library object in the wireframe's place.
  const main = React.useContext(CurrentPlanContext) ? beat.objects.main : null;
  if (main) {
    return (
      <>
        <Thing look={look} beat={beat} id={main} x={fx - S / 2} y={fy - S / 2} size={S} at={t0} slot={SLOT_MAIN} />
        <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} />
        <Display block={head} f={D} x={COL.cx} y={headTop} align="center" color={p.ink} frame={f} at={t0 + 20} />
        <Sub fit={sub} fc={fc} look={look} x={COL.cx} y={headTop + head.inkH + 46} align="center" frame={f} at={t0 + 30} />
      </>
    );
  }
  return (
    <>
      <Ink>
        <Ln x1={fx - ax[0] * reach} y1={fy - ax[1] * reach} x2={fx + ax[0] * reach} y2={fy + ax[1] * reach} t={tAxis} from="mid" c={p.accent} w={W.hair} dash={DASH.centre} march={-f * 0.35} />
        <Term x={fx + ax[0] * reach} y={fy + ax[1] * reach} ang={(Math.atan2(ax[1], ax[0]) * 180) / Math.PI} kind="arrow" c={p.accent} t={clamp((tAxis - 0.8) * 5)} />
        <Term x={fx - ax[0] * reach} y={fy - ax[1] * reach} ang={(Math.atan2(-ax[1], -ax[0]) * 180) / Math.PI} kind="arrow" c={p.accent} t={clamp((tAxis - 0.8) * 5)} />
        {/* where the assembly sat */}
        <IconParts paths={paths} x={fx - S / 2} y={fy - S / 2} size={S} t={() => (ex > 0.05 ? 1 : 0)} color={() => p.line} w={1.5} o={0.5 * ex} />
        {n === 1 && <IconParts paths={paths} x={fx - S / 2} y={fy - S / 2} size={S} t={() => (ex > 0 ? 1 : 0)} color={() => p.dim} w={W.hair} offset={() => [-ax[0] * spread * 0.5 * ex, -ax[1] * spread * 0.5 * ex]} />}
        <IconParts paths={paths} x={fx - S / 2} y={fy - S / 2} size={S} t={(i) => pr(f, t0 + i * 3, UNIT * 1.5)} color={col} w={W.med} offset={off} />
        <Cross x={fx} y={fy} s={14} c={p.accent} t={pr(f, t0 + 18, UNIT)} />
      </Ink>
      <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} />
      <Display block={head} f={D} x={COL.cx} y={headTop} align="center" color={p.ink} frame={f} at={t0 + 20} />
      <Sub fit={sub} fc={fc} look={look} x={COL.cx} y={headTop + head.inkH + 46} align="center" frame={f} at={t0 + 30} />
    </>
  );
};

// ---------------------------------------------------------------------------
// card — a circled detail: a small dashed locator, two tangent projection
// lines, and the enlarged detail ring that holds the statement.
// ---------------------------------------------------------------------------
const CardScene: React.FC<Ctx> = (ctx) => {
  const { f, look, beat, c, p, fc, k, t0 } = useScene(ctx);
  const D = fc.display;
  const tone = beat.tone === "alert" ? p.alert : beat.tone === "accent" ? p.accent : p.ink;
  const top = topOf(c.kicker, 396, 330);
  const sub = fitSub(c.sub, look, fc, { maxW: 800, maxLines: 2, cap: 34 });
  const subH = sub.block.h ? sub.block.h + 40 : 0;
  const R = Math.min(410, (COL.b - top - subH) / 2);
  const flip = look.flip;
  const cx = flip ? 524 : 556;
  const cy = top + R + (subH ? 0 : Math.max(0, (COL.b - top - R * 2) / 2));
  let head = fitBlock("", D, { maxW: 10, cap: 10, maxLines: 1 });
  for (const hf of [0.5, 0.72, 0.94, 1.14, 1.3]) {
    const maxH = R * hf;
    const b = fitBlock(c.head.toUpperCase(), D, { maxW: 2 * Math.sqrt(R * R - (maxH / 2) ** 2) - 56, maxH, cap: 98 * k, maxLines: 6, track: TRACK, lead: LEAD });
    if (b.lines.length && b.size > head.size) head = b;
  }
  // locator + its two outer tangents to the detail ring. A: with an object
  // the locator grows to hold it — the subject, enlarged into the statement.
  const main = React.useContext(CurrentPlanContext) ? beat.objects.main : null;
  const sr = main ? 72 : 46;
  const sx = flip ? COL.r - sr - 2 : COL.l + sr + 2;
  const sy = top + sr + 2;
  const d = Math.hypot(cx - sx, cy - sy);
  const phi = Math.atan2(cy - sy, cx - sx);
  const al = Math.acos(clamp((sr - R) / Math.max(d, 1), -1, 1));
  const tan = [1, -1].map((sg) => {
    const a = phi + sg * al;
    return { a: [sx + sr * Math.cos(a), sy + sr * Math.sin(a)] as P2, b: [cx + R * Math.cos(a), cy + R * Math.sin(a)] as P2 };
  });
  const tag = fitMono("DETAIL", fc.label, { maxW: 300, cap: 22, track: 0.16 });
  const tagW = tag.w + 40;
  const tRing = pr(f, t0 + 8, UNIT * 2);
  return (
    <>
      <Ink>
        <Arc cx={sx} cy={sy} r={sr} t={pr(f, t0, UNIT)} c={tone} w={W.thin} dash={DASH.fine} />
        {!main && <Cross x={sx} y={sy} s={12} c={tone} t={pr(f, t0 + 4, 8)} />}
        {tan.map((l, i) => (
          <Ln key={i} x1={l.a[0]} y1={l.a[1]} x2={l.b[0]} y2={l.b[1]} t={pr(f, t0 + 4 + i * STAG, UNIT * 1.5)} c={p.line} w={W.hair} />
        ))}
        <Arc cx={cx} cy={cy} r={R} a0={flip ? -45 : 225} a1={flip ? -45 + 360 : 225 + 360} t={tRing} c={tone} w={W.obj} />
        <Arc cx={cx} cy={cy} r={R - 16} a0={flip ? -45 : 225} a1={flip ? -45 - 360 : 225 - 360} t={pr(f, t0 + 12, UNIT * 2)} c={p.line} w={1.5} />
      </Ink>
      {main && <Thing look={look} beat={beat} id={main} x={sx - Math.round(sr * 0.7)} y={sy - Math.round(sr * 0.7)} size={Math.round(sr * 1.4)} at={t0 + 4} slot={SLOT_MAIN} />}
      <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} to={flip ? COL.r - sr * 2 - 30 : COL.r} x={COL.l + (flip ? 0 : c.kicker ? sr * 2 + 26 : 0)} />
      <Plate x={cx - tagW / 2} y={cy + R - 12} w={tagW} h={24} color={p.bg} o={pr(f, t0 + 22, 4)} />
      <Mono block={tag} f={fc.label} x={cx} y={cy + R - tag.pitch / 2} align="center" color={tone === p.ink ? p.accent : tone} frame={f} at={t0 + 24} />
      <Display block={head} f={D} x={cx} y={cy - head.inkH / 2} align="center" color={p.ink} frame={f} at={t0 + 20} />
      <Sub fit={sub} fc={fc} look={look} x={cx} y={cy + R + 40} align="center" frame={f} at={t0 + 30} />
    </>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the sourced sentence as a portion cut out of a longer document:
// held between two break lines, its source circled by hand.
// ---------------------------------------------------------------------------
const breakLine = (y: number, jogX: number): P2[] => [
  [44, y],
  [jogX - 26, y],
  [jogX - 10, y - 20],
  [jogX + 12, y + 20],
  [jogX + 28, y],
  [1036, y],
];

const ExcerptScene: React.FC<Ctx> = (ctx) => {
  const { f, look, beat, c, p, fc, k, t0 } = useScene(ctx);
  const D = fc.display;
  const top = topOf(c.kicker, 420, 356);
  const via = c.via ? fitMono(`VIA ${c.via}`, fc.label, { maxW: 560, cap: 25, track: 0.08 }) : fitMono("", fc.label, { maxW: 10, cap: 10 });
  const viaH = via.h ? 104 : 0;
  const sub = fitSub(c.sub, look, fc, { maxW: via.h ? COL.w - via.w - 130 : COL.w - 40, maxLines: 3, cap: 34 });
  const below = Math.max(viaH, sub.block.h ? sub.block.h + 24 : 0);
  const textX = COL.l + 44;
  const padY = 58;
  const head = fitBlock(c.head.toUpperCase(), D, { maxW: COL.r - textX, maxH: COL.b - top - padY * 2 - (below ? below + 36 : 0), cap: 88 * k, maxLines: 7, track: TRACK, lead: LEAD });
  const blockH = head.inkH + padY * 2;
  const free = COL.b - top - blockH - (below ? below + 36 : 0);
  const y1 = Math.round(top + Math.max(0, free / 2));
  const y2 = y1 + blockH;
  const jog1 = 300 + Math.round(hash(look.kindSalt, beat.index) * 380);
  const jog2 = 1080 - jog1;
  const rowY = y2 + 36;
  // the circled source
  const vx = COL.r - via.w - 44;
  const vcx = vx + via.w / 2;
  const vcy = rowY + 48;
  const rx = via.w / 2 + 38;
  const ry = 44;
  const loop = `M${vcx - rx * 0.86} ${vcy - ry * 0.62}C${vcx - rx * 0.3} ${vcy - ry * 1.28} ${vcx + rx * 1.1} ${vcy - ry * 1.2} ${vcx + rx} ${vcy + ry * 0.05}C${vcx + rx * 0.92} ${vcy + ry * 1.2} ${vcx - rx * 0.9} ${vcy + ry * 1.25} ${vcx - rx} ${vcy + ry * 0.1}C${vcx - rx * 1.04} ${vcy - ry * 0.55} ${vcx - rx * 0.6} ${vcy - ry * 1.0} ${vcx - rx * 0.2} ${vcy - ry * 1.02}`;
  const tText = t0 + 14;
  return (
    <>
      <Ink>
        <Poly pts={breakLine(y1, jog1)} t={pr(f, t0, UNIT * 1.5)} c={p.ink} w={W.thin} join="round" />
        <Poly pts={breakLine(y2, jog2).reverse()} t={pr(f, t0 + 4, UNIT * 1.5)} c={p.ink} w={W.thin} join="round" />
        <Ln x1={COL.l} y1={y1 + padY - 8} x2={COL.l} y2={y2 - padY + 8} t={pr(f, t0 + 8, UNIT * 1.5)} c={p.accent} w={W.obj} />
        {/* the document continues either side of the cut */}
        <Ln x1={textX} y1={y1 - 26} x2={textX + 560} y2={y1 - 26} t={pr(f, t0 + 10, UNIT)} c={p.line} w={W.hair} dash={DASH.hidden} o={0.6} />
        {via.h > 0 && <Draw d={loop} t={pr(f, tText + 22, UNIT * 1.5)} c={p.accent} w={W.thin} />}
      </Ink>
      <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} />
      <Display block={head} f={D} x={textX} y={y1 + padY} color={p.ink} frame={f} at={tText} stagger={head.lines.length > 4 ? 1 : STAG} />
      <Mono block={via} f={fc.label} x={vx} y={vcy - via.pitch / 2} color={p.ink} frame={f} at={tText + 16} />
      <Sub fit={sub} fc={fc} look={look} x={COL.l + (sub.hand ? 8 : 0)} y={rowY + 14} frame={f} at={tText + 18} />
    </>
  );
};

// ---------------------------------------------------------------------------
// slam — stencil caps standing on a heavy rule.
// ---------------------------------------------------------------------------
const SlamScene: React.FC<Ctx> = (ctx) => {
  const { f, look, beat, c, p, fc, k, t0 } = useScene(ctx);
  const D = fc.display;
  const top = topOf(c.kicker, 420, 350);
  const sub = fitSub(c.sub, look, fc, { maxW: 820, maxLines: 3, cap: 36 });
  const subH = sub.block.h ? sub.block.h + 64 : 0;
  const head = fitBlock(c.head.toUpperCase(), D, { maxW: COL.w, maxH: COL.b - top - subH - 70, cap: 204 * k, maxLines: 5, track: TRACK, lead: 1.24 });
  const groupH = head.inkH + 46 + 24 + subH;
  const capTop = Math.round(top + Math.max(0, (COL.b - top - groupH) * 0.45));
  const ruleY = capTop + head.inkH + 46;
  // Stencil bridge: one slit through the upper third of every cap line.
  const slitY = head.capTop + head.cap * 0.33;
  const slitH = Math.max(4, Math.round(head.cap * 0.05));
  const mask = `linear-gradient(to bottom, #000 0, #000 ${slitY}px, transparent ${slitY}px, transparent ${slitY + slitH}px, #000 ${slitY + slitH}px)`;
  const tRule = pr(f, t0, UNIT * 1.5);
  // A: the object standing on the rule at its right end, beside the lines it
  // would sit next to (each keeps 40 px clear of it), never above the label.
  const main = React.useContext(CurrentPlanContext) ? beat.objects.main : null;
  let standS = 0;
  if (main) {
    for (let S = 220; S >= 110; S -= 10) {
      const yTop = ruleY - 12 - S;
      if (yTop < top) continue;
      const clear = head.lines.every((_, i) => {
        const l0 = capTop + i * head.pitch - 16;
        const l1 = capTop + i * head.pitch + head.cap + 16;
        return l1 < yTop || l0 > ruleY - 12 || COL.l + head.widths[i] + 40 <= RIGHT - S;
      });
      if (clear) {
        standS = S;
        break;
      }
    }
  }
  return (
    <>
      {standS > 0 && main && <Thing look={look} beat={beat} id={main} x={RIGHT - standS} y={ruleY - 12 - standS} size={standS} at={t0 + 8} slot={SLOT_MAIN} />}
      <Ink>
        <Ln x1={36} y1={ruleY} x2={COL.r} y2={ruleY} t={tRule} c={p.ink} w={12} />
        <Ln x1={COL.l} y1={ruleY + 20} x2={COL.r} y2={ruleY + 20} t={pr(f, t0 + 4, UNIT * 1.5)} c={p.accent} w={W.thin} />
        <Ruler x={COL.l} y={ruleY + 20} len={COL.w} t={pr(f, t0 + 8, UNIT * 2)} c={p.line} step={22} />
        {head.lines.map((_, i) => {
          const y = capTop + i * head.pitch - 14;
          return <Ln key={i} x1={COL.l} y1={y} x2={COL.l + head.widths[i]} y2={y} t={pr(f, t0 + 6 + i * STAG, UNIT)} c={p.line} w={1.5} o={0.6} />;
        })}
      </Ink>
      <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} />
      <Display block={head} f={D} x={COL.l} y={capTop} color={p.ink} frame={f} at={t0 + 10} lineStyle={{ WebkitMaskImage: mask, maskImage: mask }} />
      <Sub fit={sub} fc={fc} look={look} x={COL.l + (sub.hand ? 8 : 0)} y={ruleY + 24 + 64} frame={f} at={t0 + 26} />
    </>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action pressed into a revision-stamp frame (cells
// drawn empty: no codes, no dates). The one element that is pressed rather
// than drawn; it lands once, without overshoot, and holds.
// ---------------------------------------------------------------------------
export const STAMP_AT = 20;

const StampScene: React.FC<Ctx> = (ctx) => {
  const { f, look, beat, c, p, fc, k, t0 } = useScene(ctx);
  const D = fc.display;
  const top = topOf("", 0, 350);
  const head = fitBlock(c.head.toUpperCase(), D, { maxW: COL.w, maxH: 300, cap: 100 * k, maxLines: 3, track: TRACK, lead: LEAD });
  const sub = fitSub(c.sub, look, fc, { maxW: 800, maxLines: 2, cap: 34 });
  const solo = !head.h;
  const badge = fitBlock(c.badge.toUpperCase(), D, { maxW: 700, maxH: solo ? 380 : 270, cap: (solo ? 132 : 110) * k, maxLines: 3, track: 0.02, lead: 1.24 });
  const stripH = 46;
  const padX = 50;
  const padY = 44;
  const sw = Math.min(COL.w - 40, Math.max(badge.w + padX * 2, 420));
  const sh = badge.inkH + padY * 2 + stripH;
  const subH = sub.block.h ? sub.block.h + 70 : 0;
  const groupH = (head.h ? head.inkH + 110 : 0) + sh + subH;
  const gTop = top + Math.max(0, (COL.b - top - groupH) * 0.46);
  const sy = gTop + (head.h ? head.inkH + 110 : 0);
  const sx = COL.cx - sw / 2;
  const tilt = look.flip ? 4 : -5;
  const at = t0 + STAMP_AT;
  const press = pr(f, at, 8);
  const scale = 1.12 - 0.12 * press;
  const cellW = sw / 3;
  // A leader pointing at the stamp, when the column leaves room left of it.
  const room = sx - COL.l - 28;
  const leadW = Math.min(220, room);
  const lead = React.useContext(CurrentPlanContext) && leadW >= 140;
  return (
    <>
      {lead && <Orn look={look} beat={beat} role="pointer" x={sx - 28 - leadW} y={sy + sh / 2 - 30} w={leadW} h={60} at={at + 8} />}
      <Ink>
        {head.h > 0 && <Ln x1={COL.l} y1={gTop + head.inkH + 34} x2={COL.r} y2={gTop + head.inkH + 34} t={pr(f, t0 + 4, UNIT * 1.5)} c={p.line} w={W.hair} />}
        {/* registration ticks where the stamp will land */}
        <Cross x={sx - 14} y={sy - 14} s={12} c={p.line} t={pr(f, t0 + 6, UNIT)} />
        <Cross x={sx + sw + 14} y={sy + sh + 14} s={12} c={p.line} t={pr(f, t0 + 8, UNIT)} />
      </Ink>
      <Display block={head} f={D} x={COL.l} y={gTop} color={p.ink} frame={f} at={t0 + 6} />
      {press > 0 && (
        <div style={{ position: "absolute", left: sx, top: sy, width: sw, height: sh, transform: `rotate(${tilt}deg) scale(${scale})`, opacity: clamp(press * 3) }}>
          <svg width={sw} height={sh} viewBox={`0 0 ${sw} ${sh}`} fill="none" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
            <rect x={0} y={0} width={sw} height={sh} fill={rgba(p.plate, 0.6)} />
            <rect x={0} y={0} width={sw} height={sh} stroke={p.accent} strokeWidth={W.obj} />
            <rect x={11} y={11} width={sw - 22} height={sh - 22} stroke={p.accent} strokeWidth={W.hair} />
            <line x1={11} y1={stripH + 11} x2={sw - 11} y2={stripH + 11} stroke={p.accent} strokeWidth={W.hair} />
            <line x1={cellW} y1={11} x2={cellW} y2={stripH + 11} stroke={p.accent} strokeWidth={W.hair} />
            <line x1={cellW * 2} y1={11} x2={cellW * 2} y2={stripH + 11} stroke={p.accent} strokeWidth={W.hair} />
            <path d={`M${cellW / 2 - 13} ${stripH + 1}L${cellW / 2} ${21}L${cellW / 2 + 13} ${stripH + 1}Z`} stroke={p.accent} strokeWidth={W.hair} />
            <rect x={cellW + 2} y={13} width={cellW - 4} height={stripH - 4} fill={hatchFill("accent")} />
            <circle cx={cellW * 2.5} cy={stripH / 2 + 11} r={11} stroke={p.accent} strokeWidth={W.hair} />
            <path d={`M${cellW * 2.5 - 18} ${stripH / 2 + 11}h36M${cellW * 2.5} ${stripH / 2 - 7}v36`} stroke={p.accent} strokeWidth={1.5} />
          </svg>
          <div style={{ position: "absolute", left: 0, width: sw, top: stripH + padY - badge.capTop, display: "flex", flexDirection: "column", alignItems: "center" }}>
            {badge.lines.map((line, i) => (
              <div key={i} style={{ ...faceCss(D), whiteSpace: "nowrap", height: badge.pitch, lineHeight: `${badge.pitch}px`, fontSize: badge.size, letterSpacing: `${badge.track}em`, color: p.accent }}>
                {line}
              </div>
            ))}
          </div>
        </div>
      )}
      <Sub fit={sub} fc={fc} look={look} x={COL.cx} y={sy + sh + 70} align="center" frame={f} at={at + 10} />
    </>
  );
};

// ---------------------------------------------------------------------------
// reveal — the drawing completing: a dashed construction outline is inked
// over in full weight, the answer sets inside, and (quiz) its letter sits in
// the same callout bubble the options used.
// ---------------------------------------------------------------------------
export const REVEAL_AT = 20;

const RevealScene: React.FC<Ctx> = (ctx) => {
  const { f, look, beat, c, p, fc, k, t0 } = useScene(ctx);
  const D = fc.display;
  const top = topOf(c.kicker, 430, 360);
  const letter = beat.answerLetter;
  const sub = fitSub(c.sub, look, fc, { maxW: 780, maxLines: 4, cap: 36 });
  const subH = sub.block.h ? sub.block.h + 86 : 0;
  const br = 62;
  const padX = 48;
  const padY = 66;
  const padTop = letter ? 98 : padY;
  const head = fitBlock(c.head.toUpperCase(), D, { maxW: COL.w - padX * 2, maxH: COL.b - top - subH - padY - padTop - (letter ? br : 0), cap: 190 * k, maxLines: 4, track: TRACK, lead: 1.24 });
  const boxH = head.inkH + padY + padTop;
  const groupH = boxH + subH + (letter ? br : 0);
  const y0 = Math.round(top + (letter ? br : 0) + Math.max(0, (COL.b - top - groupH) * 0.42));
  const y1 = y0 + boxH;
  const x0 = COL.l;
  const x1 = COL.r;
  const at = t0 + REVEAL_AT;
  const tInk = pr(f, t0 + 10, UNIT * 2);
  const under = y0 + padTop + head.inkH + 22;
  const lastW = head.widths[head.widths.length - 1] ?? 0;
  const tU = pr(f, at + 14, UNIT);
  const noteX = x0 + 76;
  const subY = y1 + 86;
  return (
    <>
      <Ink>
        {/* construction first, then the finished line over it */}
        <Poly pts={rectPts(x0, y0, x1, y1)} closed t={pr(f, t0, UNIT * 1.5)} c={p.line} w={W.hair} dash={DASH.hidden} />
        <Poly pts={rectPts(x0, y0, x1, y1)} closed t={tInk} c={p.accent} w={W.obj} />
        {tInk >= 1 && (
          <g opacity={pr(f, t0 + 10 + UNIT * 2, UNIT)}>
            <path d={`M${x1} ${y1}L${x1 - 96} ${y1}L${x1} ${y1 - 96}Z`} fill={hatchFill("accent")} />
          </g>
        )}
        {/* the answer underlined twice */}
        <Ln x1={x0 + padX} y1={under} x2={x0 + padX + lastW} y2={under} t={tU} c={p.accent} w={W.med} />
        <Ln x1={x0 + padX} y1={under + 14} x2={x0 + padX + lastW * 0.72} y2={under + 14} t={pr(f, at + 18, UNIT)} c={p.accent} w={W.hair} />
        {sub.block.h > 0 && <Leader pts={[[x0 + 34, y1 + 14], [x0 + 34, subY + sub.block.pitch / 2], [noteX - 14, subY + sub.block.pitch / 2]]} t={pr(f, at + 16, UNIT)} c={p.accent} end="arrow" />}
        <RegMark x={x1 - 2} y={y0 + 2} r={13} c={p.line} t={pr(f, t0 + 6, UNIT)} />
      </Ink>
      <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} />
      <Display block={head} f={D} x={x0 + padX} y={y0 + padTop} color={p.ink} frame={f} at={at} />
      {letter && <Bubble cx={x0 + br + 14} cy={y0 - 8} r={br} t={pr(f, t0 + 12, UNIT)} tt={pr(f, at, 8)} text={letter} f={D} c={p.accent} fill={p.bg} w={W.obj} />}
      <Sub fit={sub} fc={fc} look={look} x={noteX} y={subY} frame={f} at={at + 20} />
    </>
  );
};

// ---------------------------------------------------------------------------
// payoff — the drawing completing: the hook's construction box comes back
// finished — heavy corner brackets, both dimensions closed, a double rule
// under the closing line.
// ---------------------------------------------------------------------------
const PayoffScene: React.FC<Ctx> = (ctx) => {
  const { f, look, beat, c, p, fc, k, t0 } = useScene(ctx);
  const D = fc.display;
  const flip = look.flip;
  const top = topOf(c.kicker, 470, 400);
  const x0 = flip ? 150 : 90;
  const x1 = flip ? 990 : 930;
  const padX = 40;
  const padY = 60;
  const sub = fitSub(c.sub, look, fc, { maxW: 780, maxLines: 3, cap: 36 });
  const subH = sub.block.h ? sub.block.h + 96 : 40;
  const head = fitBlock(c.head.toUpperCase(), D, { maxW: x1 - x0 - padX * 2, maxH: COL.b - top - subH - padY * 2, cap: 150 * k, maxLines: 5, track: TRACK, lead: LEAD });
  const boxH = head.inkH + padY * 2;
  const y0 = Math.round(top + Math.max(0, (COL.b - top - boxH - subH) * 0.42));
  const y1 = y0 + boxH;
  const arm = 84;
  const dimY = y0 - 62;
  const dimX = flip ? x0 - 48 : x1 + 48;
  const corners: P2[][] = [
    [[x0, y0 + arm], [x0, y0], [x0 + arm, y0]],
    [[x1 - arm, y0], [x1, y0], [x1, y0 + arm]],
    [[x1, y1 - arm], [x1, y1], [x1 - arm, y1]],
    [[x0 + arm, y1], [x0, y1], [x0, y1 - arm]],
  ];
  const ruleY = y1 + 40;
  // A: the object inside the finished box, right of the closing line.
  const main = React.useContext(CurrentPlanContext) ? beat.objects.main : null;
  const objR = Math.min(x1 - padX, RIGHT);
  const objS = main ? Math.floor(Math.min(240, boxH - 60, objR - (x0 + padX + head.w) - 48)) : 0;
  return (
    <>
      {main && objS >= 110 && <Thing look={look} beat={beat} id={main} x={objR - objS} y={y0 + (boxH - objS) / 2} size={objS} at={t0 + 16} slot={SLOT_MAIN} />}
      <Ink>
        <Poly pts={rectPts(x0, y0, x1, y1)} closed t={pr(f, t0, UNIT * 1.5)} c={p.line} w={W.hair} dash={DASH.hidden} />
        {corners.map((pts, i) => (
          <Poly key={i} pts={pts} t={pr(f, t0 + 8 + i * STAG, UNIT)} c={p.ink} w={W.obj} cap="square" />
        ))}
        <Dim x1={x0} y1={dimY} x2={x1} y2={dimY} t={pr(f, t0 + 14, UNIT * 1.5)} te={pr(f, t0 + 10, UNIT)} ext={44} side={1} c={p.accent} end={look.dimEnd} />
        <Dim x1={dimX} y1={y0} x2={dimX} y2={y1} t={pr(f, t0 + 18, UNIT * 1.5)} te={pr(f, t0 + 14, UNIT)} ext={30} side={flip ? -1 : 1} c={p.accent} end={look.dimEnd} />
        <Ln x1={x0} y1={ruleY} x2={x1} y2={ruleY} t={pr(f, t0 + 26, UNIT * 1.5)} c={p.ink} w={W.med} />
        <Ln x1={x0} y1={ruleY + 14} x2={x1} y2={ruleY + 14} t={pr(f, t0 + 28, UNIT * 1.5)} c={p.ink} w={W.hair} />
        <Cross x={(x0 + x1) / 2} y={y0} s={12} c={p.accent} t={pr(f, t0 + 20, UNIT)} />
        <Cross x={(x0 + x1) / 2} y={y1} s={12} c={p.accent} t={pr(f, t0 + 22, UNIT)} />
      </Ink>
      <Kicker text={c.kicker} look={look} fc={fc} frame={f} at={t0} y={KICK_Y} />
      <Display block={head} f={D} x={x0 + padX} y={y0 + padY} color={p.ink} frame={f} at={t0 + 16} />
      <Sub fit={sub} fc={fc} look={look} x={x0 + (sub.hand ? 10 : 0)} y={ruleY + 14 + 42} frame={f} at={t0 + 32} />
    </>
  );
};

// ---------------------------------------------------------------------------
// logo — the sheet's title block grows off its corner into the channel name.
// ---------------------------------------------------------------------------
export const LOGO_AT = 24;

const LogoScene: React.FC<Ctx> = (ctx) => {
  const { f, look, beat, c, p, fc, t0 } = useScene(ctx);
  const D = fc.display;
  const tb = titleBlockRect(look);
  const big = { x: COL.l, y: 560, w: COL.w, h: 500 };
  const g = pr(f, t0, UNIT * 2);
  const mixv = (a: number, b: number) => a + (b - a) * g;
  const x = mixv(tb.x, big.x);
  const y = mixv(tb.y, big.y);
  const w = mixv(tb.w, big.w);
  const h = mixv(tb.h, big.h);
  const rowA = 96;
  const rowC = 116;
  const yA = big.y + rowA;
  const yC = big.y + big.h - rowC;
  const split = big.x + 420;
  const split2 = big.x + big.w - 150;
  const name = fitLine(CHANNEL_NAME, D, { maxW: big.w - 96, cap: (yC - yA) * 0.56, track: 0.03 });
  const nameBlock: Block = { size: name.size, lines: [CHANNEL_NAME], pitch: Math.round(name.cap * 1.3), cap: name.cap, w: name.w, widths: [name.w], h: Math.round(name.cap * 1.3), capTop: baselineIn(D, name.size, Math.round(name.cap * 1.3)) - name.cap, inkH: name.cap, track: 0.03 };
  const sheet = fitMono(`SHEET ${beat.index + 1} OF ${beat.total}`, fc.label, { maxW: 380, cap: 26, track: 0.12 });
  const handle = fitBlock(c.handle, fc.label, { maxW: split2 - big.x - 80, cap: 34, maxLines: 1, track: 0.04, lead: 1.75 });
  const tDiv = (i: number) => pr(f, t0 + 16 + i * STAG, UNIT);
  const n = Math.min(beat.total, 12);
  const at = t0 + LOGO_AT;
  return (
    <>
      <Ink>
        {/* final registration: centre lines through the block, edge to edge */}
        <Ln x1={36} y1={big.y + big.h / 2} x2={1044} y2={big.y + big.h / 2} t={pr(f, t0 + 10, UNIT * 2)} from="mid" c={p.accent} w={W.hair} dash={DASH.centre} march={-f * 0.35} />
        <Ln x1={COL.cx} y1={big.y - 150} x2={COL.cx} y2={big.y + big.h + 150} t={pr(f, t0 + 12, UNIT * 2)} from="mid" c={p.accent} w={W.hair} dash={DASH.centre} march={-f * 0.35} />
        <rect x={x} y={y} width={w} height={h} fill={rgba(p.plate, 0.55 + 0.41 * g)} stroke={p.ink} strokeWidth={W.med + (W.obj - W.med) * g} />
        <Ln x1={big.x} y1={yA} x2={big.x + big.w} y2={yA} t={tDiv(0)} c={p.ink} w={W.thin} />
        <Ln x1={big.x} y1={yC} x2={big.x + big.w} y2={yC} t={tDiv(1)} c={p.ink} w={W.thin} />
        <Ln x1={split} y1={big.y} x2={split} y2={yA} t={tDiv(2)} c={p.ink} w={W.hair} />
        <Ln x1={split2} y1={big.y} x2={split2} y2={yA} t={tDiv(3)} c={p.ink} w={W.hair} />
        <Ln x1={split2} y1={yC} x2={split2} y2={big.y + big.h} t={tDiv(3)} c={p.ink} w={W.hair} />
        {tDiv(3) >= 1 && <rect x={split2 + 3} y={yC + 3} width={big.x + big.w - split2 - 7} height={rowC - 7} fill={hatchFill("accent")} opacity={pr(f, t0 + 30, UNIT)} />}
        <RegMark x={(split2 + big.x + big.w) / 2} y={big.y + rowA / 2} r={15} c={p.accent} t={pr(f, t0 + 26, UNIT)} />
        {Array.from({ length: n }, (_, i) => {
          const t = pr(f, t0 + 24 + i, 8);
          return t > 0 ? <rect key={i} x={split + 34 + i * 26} y={big.y + rowA / 2 - 8} width={16} height={16} fill={p.accent} stroke={p.accent} strokeWidth={1.5} opacity={t} /> : null;
        })}
        {/* the name, measured: unnumbered */}
        <Dim x1={big.x} y1={big.y - 54} x2={big.x + big.w} y2={big.y - 54} t={pr(f, at + 6, UNIT * 1.5)} te={pr(f, at + 2, UNIT)} ext={34} side={1} c={p.accent} end={look.dimEnd} />
      </Ink>
      <Mono block={sheet} f={fc.label} x={big.x + 34} y={big.y + (rowA - sheet.pitch) / 2} color={p.dim} frame={f} at={t0 + 22} />
      <Display block={nameBlock} f={D} x={COL.cx} y={(yA + yC) / 2 - name.cap / 2} align="center" color={p.ink} frame={f} at={at} dur={UNIT * 1.5} />
      <Mono block={handle} f={fc.label} x={big.x + 40} y={yC + (rowC - handle.pitch) / 2} color={p.accent} frame={f} at={at + 10} />
    </>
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
