// styles/neon/scenes.tsx — one renderer per beat kind for the Neon style.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, the answer letter (morphing out of the engine's WITHHELD
// mark), list ordinals, option letters, the channel name, the engine's alert
// label and this style's two chrome words (VIA, VS). It chooses only HOW to
// show them — never copy, numbers or verdicts. Meters draw script numbers
// only.
//
// LEGIBILITY: display lines are lit tubes (light cores on the dark wall);
// body copy is painted, and sits on a dense plate whenever it is small.
import React from "react";
import { rgba } from "../../engine/color";
import { IconMorph, ParticleMorph } from "../../engine/fx";
import { WITHHELD, barLabelAt } from "../../engine/plan";
import { CHANNEL_NAME } from "../../engine/safe";
import { textWidth } from "../../engine/text";
import type { Beat, BeatKind, SceneCtx as EngineCtx } from "../../engine/types";
import {
  COL,
  Column,
  Label,
  Paint,
  Plate,
  STAG,
  Sign,
  SignText,
  Tube,
  U,
  Wash,
  arrive,
  clamp,
  coreAt,
  decimalsOf,
  fitBlock,
  fitOne,
  fitRole,
  formatLike,
  formatValue,
  ignite,
  keyWordIndex,
  numShape,
  ring,
  roleOf,
  roundRect,
  sideOf,
  travel,
  tubeCss,
  typeCss,
  useKit,
  type Kit,
} from "./kit";
import { PLATE_PAD_X, PLATE_PAD_Y, UNDER_H, signLayout } from "./layout";
import { plateOf, tubesOf, type NeonLook } from "./look";

type Ctx = EngineCtx<NeonLook>;

const LETTERS = "ABCD";

/** Scene's three tubes: main, second, accent (look.ts). */
const tubesFor = (look: NeonLook, beat: Beat) => tubesOf(look, beat.index);

// Landing times, scene-local, shared with the sound cues (index.ts). `at` is
// the scene's first frame of entrance (enterAt + 2).
/** ticker: the frame the count settles on the script's number. */
export const tickerSettle = (dur: number, at: number) => at + 4 + clamp(Math.round(dur * 0.34), U * 2, U * 4);
/** versus: the frame the second side ignites. */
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
  return {
    t0,
    t1,
    stepLen,
    segmented,
    lastAt: segmented ? t0 + (n - 1) * stepLen : t1,
  };
};
/** stamp: the frame the call-to-action sign ignites. */
export const stampLand = (at: number, hasCard: boolean) => (hasCard ? at + U + STAG : at);
/** reveal: the frame the answer letter ignites (after the sparks land). */
export const revealLand = (at: number, letter: boolean) => (letter ? at + 6 + 20 : at + STAG);
/** logo: the frame the channel name ignites. */
export const logoName = (at: number) => at + U;

/** A meter's share: a percentage or an "n / max" rating reads on its own
 * scale; any other number fills the tube. */
function meterShare(value: number, suffix: string): number {
  if (suffix === "%" && value >= 0 && value <= 100) return value / 100;
  const m = suffix.match(/^\/\s*(\d[\d,]*(?:\.\d+)?)$/);
  if (m) {
    const max = parseFloat(m[1].replace(/,/g, ""));
    if (max > 0 && value >= 0 && value <= max) return value / max;
  }
  return 1;
}

/** A straight tube from x0 to x1 (drawn share `draw`), centred in a box of
 * height h. */
const Bar: React.FC<{
  k: Kit;
  w: number;
  h: number;
  tube: string;
  i: number;
  draw: number;
  stroke: number;
  gain?: number;
  style?: React.CSSProperties;
}> = ({ k, w, h, tube, i, draw, stroke, gain, style }) => (
  <Tube k={k} d={`M ${stroke / 2} ${h / 2} H ${Math.max(stroke / 2 + 0.01, w - stroke / 2)}`} w={w} h={h} tube={tube} stroke={stroke} i={i} draw={draw} gain={gain} style={style} />
);

/** A tube circle of diameter d. */
const Circle: React.FC<{
  k: Kit;
  d: number;
  tube: string;
  i: number;
  draw?: number;
  stroke?: number;
  gain?: number;
  style?: React.CSSProperties;
}> = ({ k, d, tube, i, draw = 1, stroke = 4, gain, style }) => {
  const r = d / 2 - stroke * 2;
  return <Tube k={k} d={`M ${d / 2} ${d / 2 - r} A ${r} ${r} 0 1 1 ${d / 2 - 0.01} ${d / 2 - r}`} w={d} h={d} tube={tube} stroke={stroke} i={i} draw={draw} gain={gain} style={style} />;
};

/** A painted deck on its plate, laid out by the caller's fit. */
const Deck: React.FC<{
  k: Kit;
  text: string;
  at: number;
  tube: string;
  maxW?: number;
  align?: "left" | "center";
  style?: React.CSSProperties;
}> = ({ k, text, at, tube, maxW = COL.w, align = "center", style }) => {
  if (!text) return null;
  const fit = fitRole(k, "label", text, {
    maxW: maxW - PLATE_PAD_X * 2 - 6,
    base: 40,
    min: 28,
    maxLines: 3,
  });
  return (
    <Plate k={k} at={at} tube={tube} pad={`${PLATE_PAD_Y}px ${PLATE_PAD_X}px`} radius={24} style={style}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: align === "center" ? "center" : "flex-start",
        }}
      >
        {fit.lines.map((ln, i) => (
          <div key={i} style={{ ...typeCss(fit.spec, fit.size), color: k.pal.paint }}>
            {ln}
          </div>
        ))}
      </div>
    </Plate>
  );
};

// ---------------------------------------------------------------------------
// hook / slam / card / payoff — a sign on the wall (layout.ts). The hook may
// carry a tube frame or an underline; the slam lights its key word in a
// second colour; the card is a lightbox; the payoff underlines itself.
// ---------------------------------------------------------------------------
const SignScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const l = signLayout(look, beat)!;
  const at = enterAt + 2;
  const [t1, t2, t3] = tubesFor(look, beat);
  const tube = beat.kind === "hook" && beat.alert ? pal.alert : beat.kind === "card" && beat.tone === "alert" ? pal.alert : t1;
  const center = l.align === "center";
  const headAt = at + (l.label ? STAG : 0);
  const n = l.head.lines.length;
  const headCy = l.headTop + l.head.height / 2;
  const key = beat.kind === "slam" ? keyWordIndex(beat.content.head) : -1;
  const x = (w: number) => (center ? 540 - w / 2 : l.frame ? l.frame.x + 54 : COL.x);
  const frameI = ignite(f, at, 211) * k.power;
  return (
    <>
      <Wash k={k} tube={tube} at={at} y={headCy} />
      {l.frame && beat.kind === "card" && (
        <div
          style={{
            position: "absolute",
            left: l.frame.x,
            top: l.frame.y,
            width: l.frame.w,
            height: l.frame.h,
            borderRadius: 30,
            background: rgba(plateOf(pal), 0.82),
            border: `3px solid ${coreAt(pal, tube, frameI)}`,
            boxShadow: frameI > 0.01 ? `0 0 12px ${rgba(tube, 0.8 * frameI)}, 0 0 40px ${rgba(tube, 0.35 * frameI)}, inset 0 0 40px ${rgba(tube, 0.18 * frameI)}` : undefined,
            opacity: arrive(f, at - 2, U),
          }}
        />
      )}
      {l.frame && beat.kind === "hook" && (
        <Tube
          k={k}
          d={roundRect(l.frame.w, l.frame.h, 34, 6)}
          w={l.frame.w}
          h={l.frame.h}
          tube={t2}
          stroke={4}
          i={frameI}
          draw={travel(f, at, at + U * 2)}
          style={{ position: "absolute", left: l.frame.x, top: l.frame.y }}
        />
      )}
      {l.label && (
        <div
          style={{
            position: "absolute",
            top: l.labelTop,
            left: center ? 0 : x(0),
            width: center ? 1080 : undefined,
            display: "flex",
            justifyContent: center ? "center" : "flex-start",
          }}
        >
          <Label k={k} text={l.label} at={at} tube={beat.alert && beat.kind === "hook" ? pal.alert : t2} maxW={COL.w - 120} />
        </div>
      )}
      <div
        style={{
          position: "absolute",
          top: l.headTop,
          left: center ? 0 : l.headX,
          width: center ? 1080 : undefined,
        }}
      >
        <Sign
          k={k}
          lines={l.head.lines}
          spec={l.head.spec}
          size={l.head.size}
          tube={tube}
          at={headAt}
          align={l.align}
          main
          hollow={l.hollow}
          keyWord={key}
          keyTube={key >= 0 ? t2 : undefined}
          salt={beat.index * 17}
        />
      </div>
      {l.underlineY !== null &&
        (() => {
          const w = Math.min(COL.w, Math.max(260, l.head.width * 0.8));
          const h = UNDER_H;
          return (
            <Tube
              k={k}
              d={`M 6 ${h * 0.7} C ${w * 0.3} ${h * 0.1}, ${w * 0.55} ${h * 0.95}, ${w - 6} ${h * 0.25}`}
              w={w}
              h={h}
              tube={t3}
              stroke={4.5}
              i={ignite(f, headAt + n * STAG, 77) * k.power}
              draw={travel(f, headAt + n * STAG, headAt + n * STAG + U * 2)}
              style={{ position: "absolute", top: l.underlineY, left: x(w) }}
            />
          );
        })()}
      {l.sub && (
        <div
          style={{
            position: "absolute",
            top: l.subTop,
            left: center ? 0 : COL.x,
            width: center ? 1080 : undefined,
            display: "flex",
            justifyContent: center ? "center" : "flex-start",
          }}
        >
          <Plate k={k} at={headAt + n * STAG + STAG} tube={t3} w={l.subW} pad={`${PLATE_PAD_Y}px ${PLATE_PAD_X}px`} radius={24}>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: center ? "center" : "flex-start",
              }}
            >
              {l.sub.lines.map((ln, i) => (
                <div
                  key={i}
                  style={{
                    ...typeCss(l.sub!.spec, l.sub!.size),
                    color: pal.paint,
                  }}
                >
                  {ln}
                </div>
              ))}
            </div>
          </Plate>
        </div>
      )}
    </>
  );
};

// ---------------------------------------------------------------------------
// ticker — the number as a sign, counting up; a meter tube under it.
// ---------------------------------------------------------------------------
const Ticker: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const [t1, t2, t3] = tubesFor(look, beat);
  const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  const at = enterAt + 2;
  const settle = tickerSettle(beat.dur, at);
  const shape = numShape(num.number);
  const e = arrive(f, at + 4, settle - at - 4);
  const shown = f >= settle || !shape ? num.number : formatLike(shape.value * e, shape);
  const share = shape ? meterShare(shape.value, num.suffix) : 1;
  const sym = (num.prefix.match(/[$€£¥]\s*$/) ?? [""])[0].trim();
  const lead = num.prefix.replace(/[$€£¥]\s*$/, "").trim();
  const bigSuffix = /^(%|x|×)$/.test(num.suffix);
  const sufRatio = bigSuffix ? 0.8 : 0.42;
  const numSpec = roleOf(k, "num");
  const em = (s: string, ratio = 1) => (s ? textWidth(s, numSpec.face.m, 100, numSpec.track, true) * ratio : 0);
  const sufGap = num.suffix && !bigSuffix ? 16 : 4;
  const emTotal = em(sym) + em(num.number) + (num.suffix ? em(num.suffix, sufRatio) : 0);
  const size = Math.max(1, Math.min(Math.round(260 * look.typeScale), Math.floor(((COL.w - sufGap) * 100) / Math.max(1, emTotal))));
  const pulse = ring(f, settle, 0.14);
  const i = ignite(f, at, beat.index * 7) * k.power;
  const gain = k.hum + 0.5 * pulse;
  const meterW = COL.w;
  return (
    <>
      <Wash k={k} tube={t1} at={at} y={COL.cy - 40} />
      <Column align="center" justify="center" gap={34}>
        <Label k={k} text={c.kicker} at={at} tube={t2} />
        {lead && <Paint k={k} text={lead} at={at + STAG} maxW={COL.w} base={42} min={30} maxLines={1} color={pal.mute} align="center" />}
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "center",
          }}
        >
          {sym && (
            <div
              style={{
                ...typeCss(numSpec, size),
                ...tubeCss(pal, t1, i, size, false, gain),
              }}
            >
              {sym}
            </div>
          )}
          <div
            style={{
              ...typeCss(numSpec, size),
              ...tubeCss(pal, t1, i, size, false, gain),
            }}
          >
            {shown}
          </div>
          {num.suffix && (
            <div
              style={{
                ...typeCss(numSpec, Math.round(size * sufRatio)),
                ...tubeCss(pal, t2, ignite(f, at + STAG, 19) * k.power, size * sufRatio, false, gain),
                marginLeft: sufGap,
              }}
            >
              {num.suffix}
            </div>
          )}
        </div>
        <div style={{ position: "relative", width: meterW, height: 34 }}>
          <Bar k={k} w={meterW} h={34} tube={t3} i={0} draw={1} stroke={8} style={{ position: "absolute", inset: 0, opacity: 0.6 }} />
          <Bar
            k={k}
            w={Math.max(20, meterW * share * e)}
            h={34}
            tube={t3}
            i={ignite(f, at + 4, 29) * k.power}
            draw={1}
            stroke={8}
            gain={1 + 0.4 * pulse}
            style={{ position: "absolute", left: 0, top: 0 }}
          />
        </div>
        <SignText k={k} text={c.head} at={at + STAG * 3} maxW={COL.w} base={Math.round(72 * look.typeScale)} min={40} maxLines={2} tube={t2} align="center" salt={beat.index * 5} />
        <Deck k={k} text={c.sub} at={at + STAG * 5} tube={t3} />
      </Column>
    </>
  );
};

// ---------------------------------------------------------------------------
// dial — a countdown: the number dims and relights on each value; a row of
// marquee bulbs goes out one by one.
// ---------------------------------------------------------------------------
const Dial: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const [t1, t2, t3] = tubesFor(look, beat);
  const at = enterAt + 2;
  const from = Math.round(c.count?.from ?? 0);
  const to = Math.round(c.count?.to ?? 0);
  const suffix = c.count?.suffix ?? "";
  const n = Math.abs(to - from) + 1;
  const dir = to >= from ? 1 : -1;
  const { t0, t1: tEnd, stepLen, segmented, lastAt } = dialPace(beat.dur, at, n);
  const idx = f < t0 ? 0 : Math.min(n - 1, Math.floor((f - t0) / stepLen));
  const t = clamp((f - t0) / Math.max(1, tEnd - t0));
  const val = segmented ? from + dir * idx : Math.round(from + (to - from) * t);
  const changeAt = segmented && idx > 0 ? t0 + idx * stepLen : at;
  // A value change dips the tube (never off), then it holds.
  const dip = segmented && idx > 0 ? 1 - 0.45 * clamp(1 - (f - changeAt) / 4) : 1;
  const i = ignite(f, at, beat.index * 3) * k.power * dip;
  const widest = [String(from), String(to)].sort((a, b) => b.length - a.length)[0];
  const numSpec = roleOf(k, "num");
  const sufSize = 90;
  const sufW = suffix ? textWidth(suffix, numSpec.face.m, sufSize, numSpec.track) + 16 : 0;
  const one = fitOne(k, "num", widest, COL.w - sufW, Math.round(330 * look.typeScale));
  const bulbs = segmented ? n : 0;
  const bulbD = bulbs > 9 ? 34 : 46;
  return (
    <>
      <Wash k={k} tube={t1} at={at} y={COL.cy - 60} />
      <Column align="center" justify="center" gap={40}>
        <Label k={k} text={c.kicker} at={at} tube={t2} />
        <div style={{ display: "flex", alignItems: "baseline" }}>
          <div
            style={{
              ...typeCss(numSpec, one.size),
              ...tubeCss(pal, t1, i, one.size, false, k.hum + 0.4 * ring(f, lastAt, 0.12)),
            }}
          >
            {val}
          </div>
          {suffix && (
            <div
              style={{
                ...typeCss(numSpec, sufSize),
                ...tubeCss(pal, t2, ignite(f, at + STAG, 11) * k.power, sufSize),
                marginLeft: 16,
              }}
            >
              {suffix}
            </div>
          )}
        </div>
        {bulbs > 0 ? (
          <div style={{ display: "flex", gap: bulbs > 9 ? 16 : 22 }}>
            {Array.from({ length: bulbs }, (_, j) => {
              // Lit bulbs: the values still to come (a countdown empties the row).
              const on = j >= idx ? ignite(f, at + STAG + j, 300 + j) * k.power : 0;
              return (
                <div
                  key={j}
                  style={{
                    width: bulbD,
                    height: bulbD,
                    borderRadius: "50%",
                    background: coreAt(pal, t3, on),
                    boxShadow: on > 0.01 ? `0 0 10px ${rgba(t3, 0.9 * on)}, 0 0 26px ${rgba(t3, 0.45 * on)}` : `inset 0 0 0 2px ${rgba(t3, 0.3)}`,
                  }}
                />
              );
            })}
          </div>
        ) : (
          <div style={{ position: "relative", width: COL.w, height: 34 }}>
            <Bar k={k} w={COL.w} h={34} tube={t3} i={0} draw={1} stroke={8} style={{ position: "absolute", inset: 0, opacity: 0.6 }} />
            <Bar k={k} w={Math.max(20, COL.w * (1 - t))} h={34} tube={t3} i={ignite(f, at + 4, 9) * k.power} draw={1} stroke={8} style={{ position: "absolute", left: 0, top: 0 }} />
          </div>
        )}
        {c.head && <Deck k={k} text={c.head} at={at + STAG * 3} tube={t2} />}
      </Column>
    </>
  );
};

// ---------------------------------------------------------------------------
// versus — two signs on two plates; the second lights later, VS between.
// ---------------------------------------------------------------------------
const Versus: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const [t1, t2, t3] = tubesFor(look, beat);
  const at = enterAt + 2;
  const hasA = Boolean(c.left.label || c.left.body);
  const hasB = Boolean(c.right.label || c.right.body);
  const both = hasA && hasB;
  const bAt = both ? versusSecond(beat.dur, at) : at;
  const padX = 46;
  const innerW = COL.w - padX * 2;
  const vsH = both ? 96 : 0;
  const sideMaxH = both ? Math.floor((COL.h - (c.kicker ? 70 : 0) - vsH - 2 * (70 + 46)) / 2) : COL.h - (c.kicker ? 70 : 0) - 160;
  const side = (s: { label: string; body: string }, t0: number, tube: string, salt: number) => (
    <Plate k={k} at={t0} tube={tube} w={COL.w} pad={`36px ${padX}px 40px`} radius={28}>
      <Label k={k} text={s.label} at={t0 + STAG} tube={tube} maxW={innerW} style={{ marginBottom: s.body ? 18 : 0 }} />
      <SignText k={k} text={s.body} at={t0 + STAG * 2} maxW={innerW} base={Math.round(84 * look.typeScale)} min={40} maxLines={4} maxH={sideMaxH} tube={tube} salt={salt} />
    </Plate>
  );
  const vsI = ignite(f, bAt - STAG, 61) * k.power;
  const vs = fitOne(k, "display", "VS", 200, 64);
  return (
    <>
      <Wash k={k} tube={t1} at={at} y={COL.cy - 260} strength={0.8} />
      {both && <Wash k={k} tube={t2} at={bAt} y={COL.cy + 260} strength={0.8} />}
      <Column align="center" justify="center" gap={0}>
        <Label k={k} text={c.kicker} at={at} tube={t3} style={{ alignSelf: sideOf(look), marginBottom: 30 }} />
        {hasA && side(c.left, at, t1, 3)}
        {both && (
          <div
            style={{
              height: vsH,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                ...typeCss(vs.spec, vs.size),
                ...tubeCss(pal, t3, vsI, vs.size),
              }}
            >
              VS
            </div>
          </div>
        )}
        {hasB && side(c.right, bAt, t2, 9)}
      </Column>
    </>
  );
};

// ---------------------------------------------------------------------------
// gates — rows that light one after another: a lit ordinal, painted text.
// ---------------------------------------------------------------------------
const Gates: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const [t1, t2] = tubesFor(look, beat);
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const { first, step } = gatesPace(beat.dur, at, n, Boolean(c.kicker));
  const base = Math.round((n <= 1 ? 80 : n === 2 ? 72 : n === 3 ? 64 : n === 4 ? 56 : 48) * look.typeScale);
  const gap = n <= 3 ? 24 : n === 4 ? 18 : 14;
  const chip = n <= 3 ? 86 : 70;
  const padX = 30;
  const textW = COL.w - padX * 2 - chip - 30 - 6;
  const rowMaxH = Math.floor((COL.h - (c.kicker ? 70 : 0) - (n - 1) * gap) / Math.max(1, n)) - 56;
  const numSpec = roleOf(k, "num");
  return (
    <>
      <Wash k={k} tube={t1} at={at} strength={0.8} />
      <Column align="center" justify="center" gap={gap}>
        <Label k={k} text={c.kicker} at={at} tube={t2} style={{ alignSelf: sideOf(look), marginBottom: 12 }} />
        {items.map((it, j) => {
          const t0 = first + j * step;
          const fit = fitBlock(k, "display", it, { maxW: textW, base, min: 30, maxLines: n <= 2 ? 5 : 2 }, rowMaxH);
          const i = ignite(f, t0 + 2, 400 + j) * k.power;
          const ord = Math.round(chip * 0.5);
          return (
            <Plate key={j} k={k} at={t0} tube={t1} w={COL.w} pad={`22px ${padX}px`} radius={26}>
              <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
                <div
                  style={{
                    position: "relative",
                    width: chip,
                    height: chip,
                    flexShrink: 0,
                  }}
                >
                  <Circle k={k} d={chip} tube={t1} i={i} stroke={3.5} style={{ position: "absolute", inset: 0 }} />
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <div
                      style={{
                        ...typeCss(numSpec, ord),
                        ...tubeCss(pal, t1, i, ord),
                      }}
                    >
                      {j + 1}
                    </div>
                  </div>
                </div>
                <div>
                  {fit.lines.map((ln, li) => (
                    <div
                      key={li}
                      style={{
                        ...typeCss(fit.spec, fit.size),
                        color: pal.paint,
                      }}
                    >
                      {ln}
                    </div>
                  ))}
                </div>
              </div>
            </Plate>
          );
        })}
      </Column>
    </>
  );
};

// ---------------------------------------------------------------------------
// options — lettered rows. NEUTRAL BY CONTRACT: every row is drawn the same
// at every frame (one size, one height, one colour, a uniform stagger).
// ---------------------------------------------------------------------------
const Options: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const [t1, t2, t3] = tubesFor(look, beat);
  const items = c.items;
  const n = items.length;
  const at = enterAt + 2;
  const chip = 80;
  const padX = 30;
  const textW = COL.w - padX * 2 - chip - 30 - 6;
  const want = Math.round((n <= 2 ? 68 : n === 3 ? 62 : 54) * look.typeScale);
  const size = Math.min(
    ...items.map(
      (it) =>
        fitRole(k, "display", it, {
          maxW: textW,
          base: want,
          min: 30,
          maxLines: 2,
        }).size,
    ),
    want,
  );
  const fits = items.map((it) =>
    fitRole(k, "display", it, {
      maxW: textW,
      base: size,
      min: size,
      maxLines: 2,
    }),
  );
  const h = Math.max(chip, ...fits.map((x) => Math.round(x.height)));
  const first = at + STAG * 2;
  const rowGap = n <= 3 ? 22 : 18;
  const rowH = h + 44 + 6;
  const promptMaxH = COL.h - n * rowH - n * rowGap - (c.kicker ? 46 + rowGap : 0) - 20;
  const letter = roleOf(k, "num");
  return (
    <>
      <Wash k={k} tube={t1} at={at} strength={0.8} />
      <Column align="center" justify="center" gap={rowGap}>
        <Label k={k} text={c.kicker} at={at} tube={t2} style={{ alignSelf: sideOf(look) }} />
        <SignText
          k={k}
          text={c.head}
          at={at + STAG}
          maxW={COL.w}
          base={Math.round(96 * look.typeScale)}
          min={56}
          maxLines={3}
          maxH={promptMaxH}
          tube={t1}
          align={look.align}
          main
          salt={beat.index}
          style={{ alignSelf: sideOf(look), marginBottom: 12 }}
        />
        {items.map((_, j) => {
          const fit = fits[j];
          const i = ignite(f, first + j * STAG + 2, 500) * k.power;
          return (
            <Plate key={j} k={k} at={first + j * STAG} tube={t3} w={COL.w} pad={`22px ${padX}px`} radius={26}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 30,
                  height: h,
                }}
              >
                <div
                  style={{
                    position: "relative",
                    width: chip,
                    height: chip,
                    flexShrink: 0,
                  }}
                >
                  <Circle k={k} d={chip} tube={t3} i={i} stroke={3.5} style={{ position: "absolute", inset: 0 }} />
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <div
                      style={{
                        ...typeCss(letter, 40),
                        ...tubeCss(pal, t3, i, 40),
                      }}
                    >
                      {LETTERS[j]}
                    </div>
                  </div>
                </div>
                <div>
                  {fit.lines.map((ln, li) => (
                    <div
                      key={li}
                      style={{
                        ...typeCss(fit.spec, fit.size),
                        color: pal.paint,
                      }}
                    >
                      {ln}
                    </div>
                  ))}
                </div>
              </div>
            </Plate>
          );
        })}
      </Column>
    </>
  );
};

// ---------------------------------------------------------------------------
// bars — tubes as bars on a plate; the leader in the main colour.
// ---------------------------------------------------------------------------
const Bars: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const [t1, t2, t3] = tubesFor(look, beat);
  const data = c.data;
  const n = data.length;
  const at = enterAt + 2;
  const padX = 44;
  const innerW = COL.w - padX * 2 - 6;
  const m =
    n <= 2
      ? { bh: 44, stroke: 14, label: 44, val: 44, gap: 48 }
      : n === 3
        ? { bh: 40, stroke: 13, label: 42, val: 42, gap: 40 }
        : n === 4
          ? { bh: 36, stroke: 12, label: 38, val: 38, gap: 30 }
          : { bh: 32, stroke: 10, label: 34, val: 34, gap: 22 };
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1e-9);
  const numSpec = roleOf(k, "num");
  const valW = Math.max(...data.map((d) => textWidth(formatValue(d.value), numSpec.face.m, m.val, numSpec.track, true))) + 22;
  const maxBar = innerW - valW;
  const reveal = beat.withholdUntil;
  const named = reveal >= 0 && f >= reveal;
  const first = at + STAG * 3;
  const grow = clamp(Math.round(beat.dur * 0.3), U * 2, U * 3);
  return (
    <>
      <Wash k={k} tube={t1} at={at} strength={0.7} />
      <Column align="center" justify="center">
        <Plate k={k} at={at} tube={t3} w={COL.w} pad={`44px ${padX}px 46px`} radius={30}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
            }}
          >
            <Label k={k} text={c.kicker} at={at + STAG} tube={t2} maxW={innerW} style={{ marginBottom: 34 }} />
            {data.map((d, j) => {
              const t0 = first + j * STAG;
              const g = arrive(f, t0, grow);
              const lead = j === beat.leader;
              const tube = lead ? t1 : t3;
              const target = Math.max(m.stroke * 2, (Math.abs(d.value) / max) * maxBar);
              const w = m.stroke * 2 + (target - m.stroke * 2) * g;
              const value =
                g >= 1
                  ? formatValue(d.value)
                  : formatLike(d.value * g, {
                      decimals: decimalsOf(d.value),
                      grouped: true,
                    });
              const label = fitOne(k, "label", barLabelAt(beat, j, f), innerW, m.label);
              const flip = lead && reveal >= 0;
              // The leader's name lights as a tube when it is revealed.
              const nameI = flip && named ? ignite(f, reveal, 801) * k.power : 0;
              const i = ignite(f, t0, 600 + j) * k.power * (lead ? 1 : 0.72);
              return (
                <div
                  key={j}
                  style={{
                    width: innerW,
                    marginTop: j ? m.gap : 0,
                    opacity: arrive(f, t0, U),
                  }}
                >
                  <div
                    style={{
                      ...typeCss(label.spec, label.size),
                      ...(nameI > 0 ? tubeCss(pal, t1, nameI, label.size) : { color: pal.paint }),
                      marginBottom: 10,
                    }}
                  >
                    {label.text}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      height: m.bh,
                    }}
                  >
                    <Bar k={k} w={w} h={m.bh} tube={tube} i={i} draw={1} stroke={m.stroke} gain={flip && named ? 1 + 0.5 * ring(f, reveal, 0.1) : 1} />
                    <div
                      style={{
                        ...typeCss(numSpec, m.val),
                        color: lead ? coreAt(pal, t1, 1) : pal.paint,
                        marginLeft: 18,
                      }}
                    >
                      {value}
                    </div>
                  </div>
                </div>
              );
            })}
            {c.sub && <Paint k={k} text={c.sub} at={first + n * STAG + STAG} maxW={innerW} base={34} min={26} maxLines={2} color={pal.mute} style={{ marginTop: 36 }} />}
          </div>
        </Plate>
      </Column>
    </>
  );
};

// ---------------------------------------------------------------------------
// icon — a ring of tube; a bolt that bends into the subject's icon.
// ---------------------------------------------------------------------------
const MORPH_LAYERS: [number, number, "tube" | "core"][] = [
  [3.6, 0.22, "tube"],
  [1.8, 0.7, "tube"],
  [1, 1, "core"],
];

const Icon: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const [t1, t2, t3] = tubesFor(look, beat);
  const tube = beat.risk ? pal.alert : t1;
  const at = enterAt + 2;
  const D = 380;
  const ICON = Math.round(D * 0.5);
  const ringI = ignite(f, at, 71) * k.power;
  const iconI = ignite(f, at + STAG * 2, 73) * k.power;
  const from = beat.icon === "bolt" ? "node" : "bolt";
  const morphAt = at + U + 4;
  const headMaxH = COL.h - D - 40 - (c.kicker ? 70 : 0) - (c.sub ? 220 : 0);
  return (
    <>
      <Wash k={k} tube={tube} at={at} y={COL.top + (c.kicker ? 70 : 0) + D / 2 + 60} />
      <Column align="center" justify="center" gap={36}>
        <Label k={k} text={c.kicker} at={at} tube={t2} />
        <div style={{ position: "relative", width: D, height: D, flexShrink: 0 }}>
          <Circle k={k} d={D} tube={t3} i={ringI} stroke={5} draw={travel(f, at, at + U * 2)} style={{ position: "absolute", inset: 0 }} />
          <div
            style={{
              position: "absolute",
              left: (D - ICON) / 2,
              top: (D - ICON) / 2,
              width: ICON,
              height: ICON,
            }}
          >
            {iconI > 0.01 &&
              MORPH_LAYERS.map(([mul, a, which], j) => (
                <div key={j} style={{ position: "absolute", inset: 0 }}>
                  <IconMorph
                    from={from}
                    to={beat.icon}
                    color={which === "core" ? coreAt(pal, tube, iconI) : rgba(tube, Math.min(1, a * iconI * k.hum))}
                    strokeWidth={1.5 * mul}
                    start={morphAt}
                    dur={U * 2}
                    size={ICON}
                  />
                </div>
              ))}
          </div>
        </div>
        <SignText
          k={k}
          text={c.head}
          at={at + STAG * 3}
          maxW={COL.w}
          base={Math.round(92 * look.typeScale)}
          min={44}
          maxLines={3}
          maxH={headMaxH}
          tube={tube}
          align="center"
          main
          salt={beat.index * 3}
        />
        <Deck k={k} text={c.sub} at={at + STAG * 5} tube={t3} />
      </Column>
    </>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the sourced sentence painted on a lightbox, a tube rule beside it.
// ---------------------------------------------------------------------------
const Excerpt: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const [t1, t2, t3] = tubesFor(look, beat);
  const at = enterAt + 2;
  const padX = 52;
  const innerW = COL.w - padX * 2 - 6;
  const barW = 16;
  const textW = innerW - barW - 30;
  const subH = c.sub
    ? fitRole(k, "label", c.sub, {
        maxW: innerW,
        base: 40,
        min: 28,
        maxLines: 3,
      }).height
    : 0;
  const headMaxH = COL.h - 110 - (c.kicker ? 64 : 0) - (c.sub ? 32 + subH : 0) - (c.via ? 80 : 0) - 20;
  const head = fitBlock(
    k,
    "display",
    c.head,
    {
      maxW: textW,
      base: Math.round(84 * look.typeScale),
      min: 38,
      maxLines: 6,
    },
    headMaxH,
  );
  const barI = ignite(f, at + STAG * 2, 91) * k.power;
  return (
    <>
      <Wash k={k} tube={t1} at={at} strength={0.8} />
      <Column align="center" justify="center">
        <Plate k={k} at={at} tube={t3} w={COL.w} pad={`52px ${padX}px 50px`} radius={30} tint={0.04}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
            }}
          >
            <Label k={k} text={c.kicker} at={at + STAG} tube={t2} maxW={innerW} style={{ marginBottom: 28 }} />
            <div style={{ display: "flex", gap: 30, alignSelf: "stretch" }}>
              <Tube
                k={k}
                d={`M ${barW / 2} ${barW / 2} V ${Math.max(barW, head.height) - barW / 2}`}
                w={barW}
                h={Math.max(barW, head.height)}
                tube={t1}
                stroke={6}
                i={barI}
                draw={travel(f, at + STAG * 2, at + STAG * 2 + U * 2)}
              />
              <div>
                {head.lines.map((ln, i) => (
                  <div
                    key={i}
                    style={{
                      ...typeCss(head.spec, head.size),
                      color: pal.paint,
                      opacity: arrive(f, at + STAG * (3 + i), U),
                    }}
                  >
                    {ln}
                  </div>
                ))}
              </div>
            </div>
            {c.sub && <Paint k={k} text={c.sub} at={at + STAG * 6} maxW={innerW} base={40} min={28} maxLines={3} color={pal.mute} style={{ marginTop: 32 }} />}
            {c.via && <Label k={k} text={`VIA ${c.via}`} at={at + STAG * 7} tube={t1} maxW={innerW} style={{ marginTop: 34 }} />}
          </div>
        </Plate>
      </Column>
    </>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action as an "open"-style sign in its own tube frame.
// The glow swells three times; the sign never blinks off.
// ---------------------------------------------------------------------------
const Stamp: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const [t1, t2, t3] = tubesFor(look, beat);
  const at = enterAt + 2;
  const hasCard = Boolean(c.head || c.sub);
  const land = stampLand(at, hasCard);
  const badge = fitRole(k, "caps", c.badge, {
    maxW: COL.w - 140,
    base: hasCard ? 56 : 72,
    min: 30,
    maxLines: 3,
  });
  const swell = [0, 1, 2].reduce((s, j) => {
    const start = land + U + j * U * 3;
    return start + U * 2 > beat.dur - 10 ? s : s + Math.sin(Math.PI * clamp((f - start) / (U * 2)));
  }, 0);
  const i = ignite(f, land, 13) * k.power;
  const bw = Math.ceil(badge.width) + 120;
  const bh = Math.ceil(badge.height) + 84;
  return (
    <>
      <Wash k={k} tube={t1} at={land} y={COL.cy + 120} strength={1 + 0.3 * swell} />
      <Column align="center" justify="center" gap={56}>
        {hasCard && (
          <Plate k={k} at={at} tube={t3} w={COL.w} pad="44px 48px" radius={30}>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              <SignText k={k} text={c.head} at={at + STAG} maxW={COL.w - 102} base={Math.round(88 * look.typeScale)} min={40} maxLines={4} tube={t2} align="center" salt={5} />
              {c.sub && <Paint k={k} text={c.sub} at={at + STAG * 3} maxW={COL.w - 102} base={40} min={28} maxLines={3} color={pal.paint} align="center" style={{ marginTop: c.head ? 24 : 0 }} />}
            </div>
          </Plate>
        )}
        {c.badge && (
          <div
            style={{
              position: "relative",
              width: bw,
              height: bh,
              flexShrink: 0,
            }}
          >
            <Tube k={k} d={roundRect(bw, bh, Math.min(bh / 2, 60), 8)} w={bw} h={bh} tube={t1} stroke={5} i={i} gain={1 + 0.35 * swell} style={{ position: "absolute", inset: 0 }} />
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {badge.lines.map((ln, j) => (
                <div
                  key={j}
                  style={{
                    ...typeCss(badge.spec, badge.size),
                    ...tubeCss(pal, t1, ignite(f, land + STAG * (j + 1), 17 + j) * k.power, badge.size * 1.4, false, 1 + 0.35 * swell),
                    marginRight: `-${badge.spec.track}em`,
                  }}
                >
                  {ln}
                </div>
              ))}
            </div>
          </div>
        )}
      </Column>
    </>
  );
};

// ---------------------------------------------------------------------------
// reveal — the answer: sparks out of the withheld mark settle into the
// answer letter, which then ignites; the answer lights under it.
// ---------------------------------------------------------------------------
const Reveal: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const c = beat.content;
  const [t1, t2, t3] = tubesFor(look, beat);
  const at = enterAt + 2;
  const letter = beat.answerLetter;
  const D = letter ? 320 : 0;
  const land = revealLand(at, Boolean(letter));
  const numSpec = roleOf(k, "num");
  const L = 190;
  const li = ignite(f, land, 23) * k.power;
  const headMaxH = COL.h - (letter ? D + 40 : 0) - (c.kicker ? 70 : 0) - (c.sub ? 220 : 0);
  return (
    <>
      <Wash k={k} tube={t1} at={at} strength={1.1} />
      <Column align="center" justify="center" gap={38}>
        <Label k={k} text={c.kicker} at={at} tube={t2} />
        {letter && (
          <div style={{ position: "relative", width: D, height: D, flexShrink: 0 }}>
            <Circle k={k} d={D} tube={t3} i={ignite(f, at, 29) * k.power} stroke={5} draw={travel(f, at, at + U * 2)} style={{ position: "absolute", inset: 0 }} />
            {f < land ? (
              <div style={{ position: "absolute", inset: 0 }}>
                <ParticleMorph
                  from={WITHHELD}
                  to={letter}
                  face={numSpec.face.key}
                  size={L}
                  colors={[rgba(t3, 0.9), coreAt(pal, t1, 1)]}
                  start={at + 6}
                  dur={land - at - 6}
                  seed={beat.index * 101 + 7}
                  width={D}
                  height={D}
                />
              </div>
            ) : (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div
                  style={{
                    ...typeCss(numSpec, L),
                    ...tubeCss(pal, t1, li, L, false, k.hum + 0.5 * ring(f, land + IGNITE_DONE, 0.12)),
                  }}
                >
                  {letter}
                </div>
              </div>
            )}
          </div>
        )}
        <SignText
          k={k}
          text={c.head}
          at={letter ? land + STAG : at + STAG}
          maxW={COL.w}
          base={Math.round(124 * look.typeScale)}
          min={48}
          maxLines={4}
          maxH={headMaxH}
          tube={t1}
          align="center"
          main={!letter}
          salt={beat.index * 11}
        />
        <Deck k={k} text={c.sub} at={(letter ? land : at) + STAG * 4} tube={t3} />
      </Column>
    </>
  );
};
const IGNITE_DONE = 6;

// ---------------------------------------------------------------------------
// logo — the channel's name as the big sign, framed; the handle painted.
// ---------------------------------------------------------------------------
const Logo: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const [t1, t2, t3] = tubesFor(look, beat);
  const at = enterAt + 2;
  const nameAt = logoName(at);
  const name = fitOne(k, "display", CHANNEL_NAME, COL.w - 140, Math.round(150 * look.typeScale));
  const w = Math.ceil(name.width) + 130;
  const h = Math.ceil(name.size * name.spec.lh) + 110;
  const i = ignite(f, at, 37) * k.power;
  return (
    <>
      <Wash k={k} tube={t1} at={at} strength={1.2} />
      <Column align="center" justify="center" gap={46}>
        <div style={{ position: "relative", width: w, height: h, flexShrink: 0 }}>
          <Tube k={k} d={roundRect(w, h, 44, 8)} w={w} h={h} tube={t2} stroke={4.5} i={i} draw={travel(f, at, at + U * 2)} style={{ position: "absolute", inset: 0 }} />
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Sign k={k} lines={[name.text]} spec={name.spec} size={name.size} tube={t1} at={nameAt} align="center" main hollow={look.form === "outline"} salt={41} />
          </div>
        </div>
        <Paint k={k} text={beat.content.handle} at={nameAt + STAG * 3} maxW={COL.w} base={44} min={30} maxLines={1} color={pal.paint} align="center" />
        <div
          style={{
            width: 180,
            height: 20,
            opacity: arrive(f, nameAt + STAG * 4, U),
          }}
        >
          <Tube k={k} d="M 4 10 H 176" w={180} h={20} tube={t3} stroke={4} i={ignite(f, nameAt + STAG * 4, 43) * k.power} />
        </div>
      </Column>
    </>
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
