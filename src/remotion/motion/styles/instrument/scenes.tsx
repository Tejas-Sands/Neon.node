// styles/instrument/scenes.tsx — scene renderers for the Instrument style.
//
// GROUNDING: a renderer prints only beat.content (filled by the engine's
// planner from the scene's own script fields) plus this style's chrome
// labels (look.ts CHROME_WORDS), the channel name and the scene index. It
// chooses only HOW to show them — it never authors copy, numbers or verdicts.
//
// OBJECTS (art.tsx), current plans only — a legacy plan renders exactly as
// before: the hook's hero joins the column under the words when the column
// has room for it; the icon beat's drawn icon becomes the library object;
// each versus card carries its side's object at its right end when both
// bodies keep their size and line count beside it. One ornament per scene:
// a tick ruler under a slam with room, a blip in a card's header.
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { barLabelAt } from "../../engine/plan";
import { ALERT_LABEL } from "../../engine/safe";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import type { Beat, BeatKind, SceneCtx as EngineCtx } from "../../engine/types";
import { InstrumentObject, InstrumentOrnament, art } from "./art";
import { fontsOf, type DisplayFont } from "./fonts";
import { GlitchBlock, ParticleHero } from "./fx";
import { Card, Check, DrawIcon, Kicker, Slam, Stamp, Ticker, Typer, backOut, fitLines, hitEnv, prog } from "./kit";
import { CHANNEL_NAME, clamp, hash, labelFor, type ExplainerLook } from "./look";

type SceneCtx = EngineCtx<ExplainerLook>;

const pad2 = (n: number) => String(n).padStart(2, "0");

// Content column: above the caption band (captions sit at bottom 25%) and
// below the HUD/chip zone, inside IG's right-rail safe width.
const Column: React.FC<{ children: React.ReactNode; gap?: number; top?: string; bottom?: string }> = ({ children, gap = 34, top = "15%", bottom = "33%" }) => (
  <AbsoluteFill style={{ top, bottom, height: "auto", alignItems: "center", justifyContent: "center", flexDirection: "column", gap, padding: "0 90px" }}>
    {children}
  </AbsoluteFill>
);

const glitchAmt = (f: number, at: number) => hitEnv(f, [at, at + 14, at + 30], 0.22) * 0.8;

// --- The object library ---------------------------------------------------------
/** The Column's box: 15%..67% of the frame, gaps between children. */
const COL_H = 1920 * (1 - 0.15 - 0.33);
const saltFor = (look: ExplainerLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);

/** Height of a Slam (fitted exactly as Slam fits it). */
const slamH = (text: string, font: DisplayFont, base: number, maxLines: number, maxW = 860) => {
  const fit = fitLines(text.toUpperCase(), maxW, base, maxLines, font.charW);
  return fit.lines.length * fit.size * font.lineHeight;
};
/** Height of a Typer, pessimistic: mono advance 0.62em + 0.06em tracking,
 * whole words, line height 1.35. */
const typerH = (text: string, size = 30, maxW = 820) => {
  if (!text) return 0;
  const cw = size * 0.68;
  let lines = 1;
  let cur = 0;
  for (const w of text.trim().split(/\s+/)) {
    const ww = w.length * cw;
    if (cur && cur + cw + ww > maxW) {
      lines++;
      cur = ww;
    } else cur += (cur ? cw : 0) + ww;
  }
  return lines * size * 1.35;
};
/** A Kicker's line box, pessimistic across the mono faces. */
const kickH = (size = 26) => size * 1.5;

/** A library object in a size x size box. */
const Thing: React.FC<{ look: ExplainerLook; beat: Beat; id: string; size: number; at: number; slot: number; variant?: number; style?: React.CSSProperties }> = ({ look, beat, id, size, at, slot, variant, style }) => {
  const sl = saltFor(look, beat, slot);
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0, pointerEvents: "none", ...style }}>
      <InstrumentObject look={look} id={id} size={size} variant={variant ?? treatmentPick(sl, art.treatments.length)} at={at} salt={sl} risk={beat.risk} />
    </div>
  );
};

/** The scene's one library ornament in a w x h box. */
const Orn: React.FC<{ look: ExplainerLook; beat: Beat; role: OrnamentRole; w: number; h: number; at: number; style?: React.CSSProperties }> = ({ look, beat, role, w, h, at, style }) => {
  const sl = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <div style={{ position: "relative", width: w, height: h, flexShrink: 0, pointerEvents: "none", ...style }}>
      <InstrumentOrnament look={look} role={role} w={w} h={h} variant={variantPick(sl, art.ornaments[role])} at={at} salt={sl} />
    </div>
  );
};

// ---------------------------------------------------------------------------

const HookScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const head = c.head;
  const sub = c.sub;
  const kicker = beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : labelFor(beat, look);
  // H: the hero joins the column under the words when the column has room.
  const heroId = React.useContext(CurrentPlanContext) ? beat.objects.main : null;
  const base = Math.round(190 * look.typeScale);
  const used = kickH() + slamH(head, display, base, 3) + (sub ? 34 + typerH(sub, 32) : 0);
  const heroS = heroId ? Math.min(260, Math.floor(COL_H - used - 34 - 40)) : 0;
  return (
    <>
      <ParticleHero kind={look.hero} accent={pal.accent} ink={pal.ink} alert={pal.alert} size={980} glow={0.28} cy={760} />
      <Column>
        <Kicker mono={mono} color={pal.alert} size={26}>
          <span style={{ opacity: 0.5 + 0.5 * Math.round((Math.sin(f / 5) + 1) / 2) }}>●</span> {kicker}
        </Kicker>
        <GlitchBlock amt={glitchAmt(f, enterAt)} style={look.glitch} seed={look.kindSalt}>
          <Slam text={head} at={enterAt} font={display} pal={pal} entrance={look.entrance} base={base} maxLines={3} />
        </GlitchBlock>
        <Typer text={sub} at={Math.max(0, enterAt + 12)} mono={mono} pal={pal} size={32} />
        {heroId && heroS >= 150 && <Thing look={look} beat={beat} id={heroId} size={heroS} at={enterAt + 2} slot={SLOT_MAIN} />}
      </Column>
    </>
  );
};

const TickerScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const dur = beat.dur;
  const parts = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  const settle = Math.min(Math.round(dur * 0.35), 42);
  const line = prog(f, settle, settle + 20);
  return (
    <Column gap={28}>
      <Kicker mono={mono} color={pal.hud}>{c.kicker || labelFor(beat, look)}</Kicker>
      <GlitchBlock amt={hitEnv(f, [enterAt], 0.3) * 0.6} style={look.glitch} seed={look.kindSalt + 3}>
        <Ticker parts={parts} at={enterAt} settle={settle} font={display} pal={pal} size={Math.round(300 * look.typeScale)} />
      </GlitchBlock>
      <div style={{ width: 620 * line, height: 3, background: pal.accent, boxShadow: `0 0 18px ${pal.accent}` }} />
      {parts.rest && <Slam text={parts.rest} at={enterAt + 8} font={display} pal={pal} entrance={look.entrance} base={Math.round(96 * look.typeScale)} maxLines={2} />}
      <Typer text={c.sub} at={settle} mono={mono} pal={pal} />
    </Column>
  );
};

const DialScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const dur = beat.dur;
  const from = c.count?.from ?? 0;
  const to = c.count?.to ?? 0;
  const suffix = c.count?.suffix ?? "";
  const t = prog(f, enterAt + 6, Math.max(enterAt + 12, dur - 20), (x) => x);
  const val = Math.round(interpolate(t, [0, 1], [from, to]));
  const R = 200;
  const C = 2 * Math.PI * R;
  const done = t >= 1;
  return (
    <Column>
      <Kicker mono={mono} color={pal.hud}>{c.kicker || labelFor(beat, look)}</Kicker>
      <div style={{ position: "relative", width: 480, height: 480, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg width={480} height={480} style={{ position: "absolute", inset: 0 }}>
          <circle cx={240} cy={240} r={R} stroke={pal.hud} strokeOpacity={0.25} strokeWidth={10} fill="none" />
          <circle cx={240} cy={240} r={R} stroke={done ? pal.accent : pal.ink} strokeWidth={10} fill="none" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - t)} transform="rotate(-90 240 240)" style={{ filter: `drop-shadow(0 0 14px ${pal.accent})` }} />
        </svg>
        <div style={{ whiteSpace: "nowrap", fontFamily: mono.family, fontWeight: mono.strongWeight, fontSize: 120, color: done ? pal.accent : pal.ink, fontVariantNumeric: "tabular-nums" }}>
          {val}
          {suffix && <span style={{ fontSize: 50, marginLeft: 8 }}>{suffix}</span>}
        </div>
      </div>
      <Slam text={c.head} at={enterAt + 6} font={display} pal={pal} entrance={look.entrance} base={Math.round(90 * look.typeScale)} maxLines={2} />
    </Column>
  );
};

const VersusScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const aIn = prog(f, enterAt, enterAt + 10, backOut);
  const bAt = enterAt + 16;
  const bIn = prog(f, bAt, bAt + 10, backOut);
  const dimA = prog(f, bAt + 6, bAt + 16);
  // V: each card carries its side's object at its right end, one size, both
  // or neither — only when both bodies keep their size and line count in
  // the narrower measure and both labels clear the object.
  const vb = Math.round(84 * look.typeScale);
  const both = !!(c.left.label || c.left.body) && !!(c.right.label || c.right.body);
  const ids = React.useContext(CurrentPlanContext) && both && beat.objects.sides ? beat.objects.sides : null;
  const sideTreat = treatmentPick(saltFor(look, beat, slotItem(0)), art.treatments.length);
  const textH = (label: string, body: string) => (label ? kickH(24) + (body ? 14 : 0) : 0) + (body ? slamH(body, display, vb, 2, 740) : 0);
  const vsS = ids ? Math.min(170, Math.floor(Math.min(textH(c.left.label, c.left.body), textH(c.right.label, c.right.body)) + 16)) : 0;
  const narrow = 740 - vsS - 24;
  const holds = (label: string, body: string) => {
    if (label.length * 24 * 0.8 > narrow) return false;
    if (!body) return true;
    const a = fitLines(body.toUpperCase(), 740, vb, 2, display.charW);
    const b = fitLines(body.toUpperCase(), narrow, vb, 2, display.charW);
    return a.size === b.size && a.lines.length === b.lines.length;
  };
  const vsOn = !!ids && vsS >= 100 && holds(c.left.label, c.left.body) && holds(c.right.label, c.right.body);
  const side = (label: string, body: string, tone: "quiet" | "accent", inP: number, dim: number, from: number, k: 0 | 1, at: number) => (
    <div style={{ transform: `translateX(${(1 - inP) * from}px)`, opacity: clamp(inP * 2) }}>
      <Card pal={pal} tone={tone} dim={dim}>
        <div style={{ position: "relative" }}>
          {label && <Kicker mono={mono} color={tone === "accent" ? pal.accent : pal.hud} size={24}>{label}</Kicker>}
          {body && (
            <div style={{ marginTop: label ? 14 : 0 }}>
              <Slam text={body} at={-100} font={display} pal={pal} entrance="scale" maxW={vsOn ? narrow : 740} base={vb} maxLines={2} align="left" />
            </div>
          )}
          {vsOn && ids && <Thing look={look} beat={beat} id={ids[k]} size={vsS} at={at} slot={slotItem(k)} variant={sideTreat} style={{ position: "absolute", right: 0, top: "50%", marginTop: -vsS / 2 }} />}
        </div>
      </Card>
    </div>
  );
  return (
    <Column gap={26}>
      <Kicker mono={mono} color={pal.hud}>{c.kicker || labelFor(beat, look)}</Kicker>
      {side(c.left.label, c.left.body, "quiet", aIn, dimA, -260, 0, enterAt)}
      <GlitchBlock amt={hitEnv(f, [bAt - 4], 0.3)} style={look.glitch} seed={look.kindSalt + 5}>
        <div style={{ whiteSpace: "nowrap", fontFamily: display.family, fontWeight: display.weight, fontSize: 64, color: pal.alert, letterSpacing: display.tracking, opacity: clamp(prog(f, enterAt + 8, enterAt + 14) * 2) }}>VS</div>
      </GlitchBlock>
      {side(c.right.label, c.right.body, "accent", bIn, 0, 260, 1, bAt)}
    </Column>
  );
};

const GatesScene: React.FC<SceneCtx> = ({ beat, look, beatFrames, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const dur = beat.dur;
  const items = c.items;
  const n = items.length;
  let step = Math.max(12, Math.floor((dur * 0.62) / Math.max(1, n)));
  if (beatFrames && beatFrames > 4) step = Math.max(1, Math.round(step / beatFrames)) * beatFrames;
  const start = enterAt + 10;
  const done = items.filter((_, i) => f >= start + i * step + 8).length;
  return (
    <Column gap={22}>
      <Kicker mono={mono} color={pal.hud}>{c.kicker || labelFor(beat, look)}</Kicker>
      {items.map((it, i) => {
        const at = start + i * step;
        const inP = prog(f, at - 8, at + 2, backOut);
        const ck = prog(f, at, at + 10);
        const on = f >= at + 8;
        const fit = fitLines(it.toUpperCase(), 600, Math.round(64 * look.typeScale), 2, display.charW, 30);
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 26, width: 840, padding: "18px 26px", borderRadius: 20,
            border: `2px solid ${on ? pal.accent : pal.hud + "55"}`, background: `${pal.panel}e6`,
            boxShadow: on ? `0 0 40px ${pal.accent}33` : undefined,
            transform: `translateY(${(1 - inP) * 40}px)`, opacity: clamp(inP * 1.5) }}>
            <div style={{ fontFamily: mono.family, fontWeight: mono.strongWeight, fontSize: 30, color: on ? pal.accent : pal.mute, whiteSpace: "nowrap" }}>{pad2(i + 1)}</div>
            <div style={{ flex: 1 }}>
              {fit.lines.map((ln, li) => (
                <div key={li} style={{ whiteSpace: "nowrap", fontFamily: display.family, fontWeight: display.weight, fontSize: fit.size, lineHeight: display.lineHeight, letterSpacing: display.tracking, color: pal.ink }}>{ln.join(" ")}</div>
              ))}
            </div>
            <Check size={64} color={pal.accent} draw={ck} />
          </div>
        );
      })}
      <div style={{ display: "flex", alignItems: "center", gap: 14, fontFamily: mono.family, fontWeight: mono.strongWeight, fontSize: 30, color: done === n ? pal.accent : pal.mute, whiteSpace: "nowrap" }}>
        {done} OF {n} {done === n && <Check size={40} color={pal.accent} />}
      </div>
    </Column>
  );
};

const BarsScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const data = c.data;
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1);
  const lead = beat.leader;
  // A withheld ranking leader reads "???" until its reveal frame (the planner
  // masks it; barLabelAt unmasks it), then takes the accent.
  const named = beat.withholdUntil >= 0 && f >= beat.withholdUntil;
  const decimals = (v: number) => (Number.isInteger(v) ? 0 : 1);
  return (
    <Column gap={26}>
      <Kicker mono={mono} color={pal.hud}>{c.kicker || labelFor(beat, look)}</Kicker>
      {data.map((d, i) => {
        const at = enterAt + 8 + i * 7;
        const g = prog(f, at, at + 24);
        const w = (Math.abs(d.value) / max) * 560 * g;
        const isLead = i === lead;
        return (
          <div key={i} style={{ width: 840 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8, whiteSpace: "nowrap" }}>
              <span style={{ fontFamily: mono.family, fontWeight: mono.weight, fontSize: 28, color: isLead && named ? pal.accent : pal.ink, letterSpacing: "0.06em", textTransform: "uppercase", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 560 }}>{barLabelAt(beat, i, f)}</span>
              <span style={{ fontFamily: display.family, fontWeight: display.weight, fontSize: 52, color: isLead ? pal.accent : pal.ink, fontVariantNumeric: "tabular-nums" }}>{(d.value * g).toFixed(decimals(d.value))}</span>
            </div>
            <div style={{ height: 26, borderRadius: 13, background: `${pal.hud}22` }}>
              <div style={{ width: w, height: 26, borderRadius: 13, background: isLead ? pal.accent : pal.ink, boxShadow: isLead ? `0 0 26px ${pal.accent}` : undefined }} />
            </div>
          </div>
        );
      })}
      <Typer text={c.sub} at={enterAt + 20} mono={mono} pal={pal} />
    </Column>
  );
};

const IconScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const dur = beat.dur;
  const draw = prog(f, enterAt, enterAt + 26, (x) => x);
  const crackAt = Math.round(dur * 0.42);
  const crack = beat.risk ? prog(f, crackAt, crackAt + 10) : 0;
  const shake = beat.risk ? hitEnv(f, [crackAt], 0.25) * 10 : 0;
  // I: the library object in the drawn icon's place.
  const main = React.useContext(CurrentPlanContext) ? beat.objects.main : null;
  return (
    <Column gap={30}>
      <Kicker mono={mono} color={pal.hud}>{c.kicker || labelFor(beat, look)}</Kicker>
      <div style={{ transform: `translate(${(hash(f, 1) - 0.5) * shake}px, ${(hash(f, 2) - 0.5) * shake}px) scale(${1 + 0.02 * Math.sin(f / 14)})` }}>
        {main ? (
          <Thing look={look} beat={beat} id={main} size={300} at={enterAt} slot={SLOT_MAIN} />
        ) : (
          <DrawIcon name={beat.icon} size={300} color={pal.ink} alert={pal.alert} draw={draw} crack={crack} glow={0.6 + crack} />
        )}
      </div>
      <Slam text={c.head} at={enterAt + 6} font={display} pal={pal} entrance={look.entrance} base={Math.round(120 * look.typeScale)} maxLines={3} />
      <Typer text={c.sub} at={enterAt + 18} mono={mono} pal={pal} />
    </Column>
  );
};

const CardScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const inP = prog(f, enterAt, enterAt + 12, backOut);
  const detail = c.sub;
  const tone = beat.tone === "alert" ? "alert" : "accent";
  const toneColor = tone === "alert" ? pal.alert : pal.accent;
  const blip = !!React.useContext(CurrentPlanContext);
  return (
    <Column>
      <div style={{ transform: `translateY(${(1 - inP) * 120}px) rotateX(${(1 - inP) * 30}deg)`, opacity: clamp(inP * 2) }}>
        <Card pal={pal} tone={tone}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <Kicker mono={mono} color={toneColor} size={24}>{c.kicker || labelFor(beat, look)}</Kicker>
            {blip ? (
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <Orn look={look} beat={beat} role="accent" w={28} h={28} at={enterAt + 10} />
                <Kicker mono={mono} color={pal.mute} size={22}>{pad2(beat.index + 1)} / {pad2(beat.total)}</Kicker>
              </div>
            ) : (
              <Kicker mono={mono} color={pal.mute} size={22}>{pad2(beat.index + 1)} / {pad2(beat.total)}</Kicker>
            )}
          </div>
          <div style={{ marginTop: 18 }}>
            <Slam text={c.head} at={enterAt + 6} font={display} pal={pal} entrance={look.entrance} maxW={760} base={Math.round(112 * look.typeScale)} maxLines={3} align="left" />
          </div>
          {detail && (
            <div style={{ marginTop: 18, borderTop: `1.5px solid ${pal.hud}44`, paddingTop: 16 }}>
              <Typer text={`→ ${detail}`} at={enterAt + 14} mono={mono} pal={pal} size={28} maxW={760} align="left" />
            </div>
          )}
        </Card>
      </div>
    </Column>
  );
};

const SlamScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  // A tick ruler under the headline when the column has room for it.
  const sb = Math.round(170 * look.typeScale);
  const sfit = fitLines(c.head.toUpperCase(), 860, sb, 4, display.charW);
  const ruleW = Math.min(560, Math.round(Math.max(0, ...sfit.lines.map((l) => l.join(" ").length)) * display.charW * sfit.size));
  const room = COL_H - kickH() - slamH(c.head, display, sb, 4) - (c.sub ? 34 + typerH(c.sub) : 0) - 34;
  const ruler = !!React.useContext(CurrentPlanContext) && room >= 24 + 34 + 20 && ruleW >= 200;
  return (
    <Column>
      <Kicker mono={mono} color={pal.hud}>{c.kicker || labelFor(beat, look)}</Kicker>
      <GlitchBlock amt={hitEnv(f, [enterAt], 0.28) * 0.7} style={look.glitch} seed={look.kindSalt + 9}>
        <Slam text={c.head} at={enterAt} font={display} pal={pal} entrance={look.entrance} base={sb} maxLines={4} />
      </GlitchBlock>
      {ruler && <Orn look={look} beat={beat} role="underline" w={ruleW} h={24} at={enterAt + 10} />}
      <Typer text={c.sub} at={enterAt + 14} mono={mono} pal={pal} />
    </Column>
  );
};

const StampScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const word = c.badge;
  return (
    <Column gap={60}>
      <Kicker mono={mono} color={pal.hud}>{labelFor(beat, look)}</Kicker>
      {c.head && <Slam text={c.head} at={enterAt} font={display} pal={pal} entrance={look.entrance} base={Math.round(130 * look.typeScale)} maxLines={3} />}
      {c.sub && <Typer text={c.sub} at={Math.max(0, enterAt + 8)} mono={mono} pal={pal} />}
      <Stamp at={enterAt + 12} text={word} font={display} color={pal.accent} bg={pal.bg} rotate={look.stampTilt} />
    </Column>
  );
};

const PayoffScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const form = prog(f, enterAt - 10, enterAt + 30);
  const head = c.head;
  return (
    <>
      <ParticleHero kind={look.hero} accent={pal.accent} ink={pal.ink} alert={pal.alert} size={660} cy={560} burst={(1 - form) * 0.8} glow={0.95} pulse={hitEnv(f, [enterAt + 30], 0.1)} />
      <Column top="47%" bottom="29%" gap={22}>
        <Kicker mono={mono} color={pal.accent}>{c.kicker || labelFor(beat, look)}</Kicker>
        <Slam text={head} at={enterAt + 8} font={display} pal={pal} entrance={look.entrance} base={Math.round(120 * look.typeScale)} maxLines={3} />
        <Typer text={c.sub} at={enterAt + 20} mono={mono} pal={pal} />
      </Column>
    </>
  );
};

const LogoScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const form = prog(f, enterAt, enterAt + 36);
  const handle = beat.content.handle;
  return (
    <>
      <ParticleHero kind={look.hero} accent={pal.accent} ink={pal.ink} alert={pal.alert} size={820} cy={700} burst={(1 - form) * 1.2} glow={1} />
      <Column top="48%" bottom="28%" gap={20}>
        <Slam text={CHANNEL_NAME} at={enterAt + 16} font={display} pal={pal} entrance={look.entrance} base={Math.round(150 * look.typeScale)} maxLines={1} />
        {handle && <Kicker mono={mono} color={pal.accent} size={30} style={{ textTransform: "none", opacity: prog(f, enterAt + 26, enterAt + 34) }}>{handle}</Kicker>}
      </Column>
    </>
  );
};

// Quiz options. NEUTRAL BY CONTRACT: every row is drawn the same — no check,
// no accent, no order of emphasis — and the beat carries nothing about which
// one is right (the planner strips it). The answer exists only in the reveal.
const OptionsScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const start = enterAt + 8;
  return (
    <Column gap={22}>
      <Kicker mono={mono} color={pal.hud}>{c.kicker || labelFor(beat, look)}</Kicker>
      {c.items.map((it, i) => {
        const at = start + i * 4;
        const inP = prog(f, at, at + 10, backOut);
        const fit = fitLines(it.toUpperCase(), 620, Math.round(68 * look.typeScale), 2, display.charW, 30);
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 28, width: 840, padding: "20px 26px", borderRadius: 20,
            border: `2px solid ${pal.hud}88`, background: `${pal.panel}e6`,
            transform: `translateX(${(1 - inP) * (i % 2 ? 60 : -60)}px)`, opacity: clamp(inP * 1.5) }}>
            <div style={{ width: 76, height: 76, borderRadius: 18, border: `2px solid ${pal.hud}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
              fontFamily: mono.family, fontWeight: mono.strongWeight, fontSize: 40, color: pal.ink, whiteSpace: "nowrap" }}>{"ABCD"[i]}</div>
            <div style={{ flex: 1 }}>
              {fit.lines.map((ln, li) => (
                <div key={li} style={{ whiteSpace: "nowrap", fontFamily: display.family, fontWeight: display.weight, fontSize: fit.size, lineHeight: display.lineHeight, letterSpacing: display.tracking, color: pal.ink }}>{ln.join(" ")}</div>
              ))}
            </div>
          </div>
        );
      })}
      <Typer text={c.head} at={Math.max(0, start + 14)} mono={mono} pal={pal} />
    </Column>
  );
};

// The answer / the number-one reveal: the one accent-coloured headline.
const RevealScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const at = enterAt + 4;
  const badge = prog(f, at, at + 10, backOut);
  const line = prog(f, at + 10, at + 28);
  return (
    <Column gap={30}>
      <Kicker mono={mono} color={pal.hud}>{c.kicker || labelFor(beat, look)}</Kicker>
      {beat.answerLetter && (
        <div style={{ width: 128, height: 128, borderRadius: 30, background: pal.accent, boxShadow: `0 0 70px ${pal.accent}66`, display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: mono.family, fontWeight: mono.strongWeight, fontSize: 80, color: pal.bg, whiteSpace: "nowrap",
          transform: `scale(${interpolate(badge, [0, 1], [1.9, 1])})`, opacity: clamp(badge * 2) }}>{beat.answerLetter}</div>
      )}
      <GlitchBlock amt={hitEnv(f, [at + 4], 0.28) * 0.7} style={look.glitch} seed={look.kindSalt + 13}>
        <Slam text={c.head} at={at + 4} font={display} pal={pal} entrance={look.entrance} color={pal.accent} base={Math.round(170 * look.typeScale)} maxLines={3} />
      </GlitchBlock>
      <div style={{ width: 620 * line, height: 3, background: pal.accent, boxShadow: `0 0 18px ${pal.accent}` }} />
      <Typer text={c.sub} at={at + 16} mono={mono} pal={pal} />
    </Column>
  );
};

// A sourced statement: the script's own sentence on a file card, credited
// to the domain the script carries.
const ExcerptScene: React.FC<SceneCtx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const { display, mono } = fontsOf(look);
  const c = beat.content;
  const inP = prog(f, enterAt, enterAt + 12, backOut);
  const rule = prog(f, enterAt + 6, enterAt + 24);
  return (
    <Column>
      <div style={{ transform: `translateY(${(1 - inP) * 120}px)`, opacity: clamp(inP * 2) }}>
        <Card pal={pal} tone="quiet">
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <Kicker mono={mono} color={pal.hud} size={24}>{c.kicker || labelFor(beat, look)}</Kicker>
            <Kicker mono={mono} color={pal.mute} size={22}>{pad2(beat.index + 1)} / {pad2(beat.total)}</Kicker>
          </div>
          <div style={{ display: "flex", gap: 24, marginTop: 22 }}>
            <div style={{ width: 6, borderRadius: 3, background: pal.accent, boxShadow: `0 0 16px ${pal.accent}`, transform: `scaleY(${rule})`, transformOrigin: "top", flexShrink: 0 }} />
            <Slam text={c.head} at={enterAt + 6} font={display} pal={pal} entrance={look.entrance} maxW={720} base={Math.round(96 * look.typeScale)} maxLines={4} align="left" />
          </div>
          {c.sub && (
            <div style={{ marginTop: 18 }}>
              <Typer text={c.sub} at={Math.max(0, enterAt + 14)} mono={mono} pal={pal} size={28} maxW={760} align="left" />
            </div>
          )}
          {c.via && (
            <div style={{ marginTop: 22, borderTop: `1.5px solid ${pal.hud}44`, paddingTop: 16, opacity: prog(f, enterAt + 16, enterAt + 26) }}>
              <Kicker mono={mono} color={pal.accent} size={24}>VIA {c.via}</Kicker>
            </div>
          )}
        </Card>
      </div>
    </Column>
  );
};

export const SCENES: Record<BeatKind, React.FC<SceneCtx>> = {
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
