// explainer/scenes.tsx — scene planner + scene renderers for the
// motion-explainer pack.
//
// GROUNDING: every word on screen comes from the scene's own script fields
// (title/text/subtitle/secondaryText/listItems/labels/chartData/...), which
// main.py has already run through the fabrication guard, the redundancy
// prune and the insight gate. The renderer chooses only HOW to show them —
// it never authors copy, numbers, or verdicts. Chrome text is limited to the
// channel name, section labels and the scene index.
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { z } from "zod";
import { SceneSchema } from "../../../types/constants";
import type { DisplayFont, MonoFont } from "./fonts";
import { GlitchBlock, ParticleHero } from "./fx";
import {
  Card,
  Check,
  DrawIcon,
  Kicker,
  RISK_RE,
  Slam,
  Stamp,
  Ticker,
  Typer,
  backOut,
  fitLines,
  hitEnv,
  parseNumber,
  pickIcon,
  prog,
  type NumberParts,
} from "./kit";
import { CHANNEL_NAME, clamp, hash, type ExplainerLook } from "./look";

export type SceneData = z.infer<typeof SceneSchema>;

export type BeatKind =
  | "hook"
  | "ticker"
  | "dial"
  | "versus"
  | "gates"
  | "bars"
  | "icon"
  | "card"
  | "slam"
  | "stamp"
  | "payoff"
  | "logo";

export interface ExplainerBeat {
  kind: BeatKind;
  label: string;
  num?: NumberParts;
  icon: string;
  risk: boolean;
}

const WORD_LABELS: Record<BeatKind, string> = {
  hook: "SIGNAL",
  ticker: "DATA",
  dial: "COUNTDOWN",
  versus: "VERSUS",
  gates: "BREAKDOWN",
  bars: "RANKING",
  icon: "BRIEF",
  card: "FILE",
  slam: "CONTEXT",
  stamp: "VERDICT",
  payoff: "PAYOFF",
  logo: "END",
};

const pad2 = (n: number) => String(n).padStart(2, "0");
const clean = (s?: string) => (s ?? "").trim();
const blobOf = (s: SceneData) => [s.title, s.text, s.subtitle, s.secondaryText].filter(Boolean).join(" ");

export function planBeats(scenes: SceneData[], look: ExplainerLook): ExplainerBeat[] {
  const n = scenes.length;
  const out: ExplainerBeat[] = [];
  const fillers: BeatKind[] = ["icon", "card", "slam"];
  scenes.forEach((s, i) => {
    const blob = blobOf(s);
    let kind: BeatKind;
    let num: NumberParts | undefined;
    const parsed = parseNumber(clean(s.text));
    if (s.type === "outro") kind = "logo";
    else if (i === 0) kind = "hook";
    else if (s.type === "list" && (s.listItems?.length ?? 0) >= 2) kind = "gates";
    else if ((s.type === "bar-chart" || s.type === "chart" || s.type === "line-chart") && (s.chartData?.length ?? 0) >= 2) kind = "bars";
    else if (s.type === "comparison" && (clean(s.leftLabel) || clean(s.rightLabel))) kind = "versus";
    else if (s.type === "countdown" && typeof s.countFrom === "number" && typeof s.countTo === "number") kind = "dial";
    else if (s.type === "rating" && typeof s.ratingValue === "number") {
      kind = "ticker";
      num = { prefix: "", number: String(s.ratingValue), suffix: typeof s.ratingMax === "number" ? `/ ${s.ratingMax}` : "", rest: "" };
    } else if (parsed && (s.type === "metric" || i < n - 1)) {
      kind = "ticker";
      num = parsed;
    } else if (s.type === "cta" && clean(s.ctaText || s.text)) kind = "stamp";
    else if (i === n - 1) kind = "payoff";
    else {
      const prev = out[out.length - 1]?.kind;
      const r = hash(look.kindSalt, i);
      const order = [...fillers].sort((a, b) => hash(look.kindSalt + a.length, i) - hash(look.kindSalt + b.length, i));
      kind = order.find((k) => k !== prev) ?? fillers[Math.floor(r * 3)];
    }
    const label =
      look.labels === "files" ? `FILE ${pad2(i + 1)}` : look.labels === "channels" ? `CH.${pad2(i + 1)} ${WORD_LABELS[kind]}` : WORD_LABELS[kind];
    out.push({ kind, label, num, icon: pickIcon(blob), risk: RISK_RE.test(blob) });
  });
  return out;
}

export interface SceneCtx {
  scene: SceneData;
  beat: ExplainerBeat;
  index: number;
  total: number;
  look: ExplainerLook;
  display: DisplayFont;
  mono: MonoFont;
  dur: number;
  /** Frames per music beat, when the track's BPM is known. */
  beatFrames?: number;
  /** Frame offset at which content may start entering (scene 0: negative,
   * so the hook is already ~landed on frame 0, the reel's cover). */
  enterAt: number;
}

// Content column: above the caption band (captions sit at bottom 25%) and
// below the HUD/chip zone, inside IG's right-rail safe width.
const Column: React.FC<{ children: React.ReactNode; gap?: number; top?: string; bottom?: string }> = ({ children, gap = 34, top = "15%", bottom = "33%" }) => (
  <AbsoluteFill style={{ top, bottom, height: "auto", alignItems: "center", justifyContent: "center", flexDirection: "column", gap, padding: "0 90px" }}>
    {children}
  </AbsoluteFill>
);

const glitchAmt = (f: number, at: number) => hitEnv(f, [at, at + 14, at + 30], 0.22) * 0.8;

// ---------------------------------------------------------------------------

const HookScene: React.FC<SceneCtx> = ({ scene, beat, look, display, mono, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const head = clean(scene.title) || clean(scene.text);
  const sub = clean(scene.title) ? clean(scene.text) : clean(scene.subtitle);
  const kicker = scene.sourceDomain ? `VIA ${scene.sourceDomain}` : beat.label;
  return (
    <>
      <ParticleHero kind={look.hero} accent={pal.accent} ink={pal.ink} alert={pal.alert} size={980} glow={0.28} cy={760} />
      <Column>
        <Kicker mono={mono} color={pal.alert} size={26}>
          <span style={{ opacity: 0.5 + 0.5 * Math.round((Math.sin(f / 5) + 1) / 2) }}>●</span> {kicker}
        </Kicker>
        <GlitchBlock amt={glitchAmt(f, enterAt)} style={look.glitch} seed={look.kindSalt}>
          <Slam text={head} at={enterAt} font={display} pal={pal} entrance={look.entrance} base={Math.round(190 * look.typeScale)} maxLines={3} />
        </GlitchBlock>
        <Typer text={sub} at={Math.max(0, enterAt + 12)} mono={mono} pal={pal} size={32} />
      </Column>
    </>
  );
};

const TickerScene: React.FC<SceneCtx> = ({ scene, beat, look, display, mono, dur, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const parts = beat.num!;
  const settle = Math.min(Math.round(dur * 0.35), 42);
  const line = prog(f, settle, settle + 20);
  return (
    <Column gap={28}>
      <Kicker mono={mono} color={pal.hud}>{clean(scene.title) || beat.label}</Kicker>
      <GlitchBlock amt={hitEnv(f, [enterAt], 0.3) * 0.6} style={look.glitch} seed={look.kindSalt + 3}>
        <Ticker parts={parts} at={enterAt} settle={settle} font={display} pal={pal} size={Math.round(300 * look.typeScale)} />
      </GlitchBlock>
      <div style={{ width: 620 * line, height: 3, background: pal.accent, boxShadow: `0 0 18px ${pal.accent}` }} />
      {parts.rest && <Slam text={parts.rest} at={enterAt + 8} font={display} pal={pal} entrance={look.entrance} base={Math.round(96 * look.typeScale)} maxLines={2} />}
      <Typer text={clean(scene.secondaryText) || clean(scene.subtitle)} at={settle} mono={mono} pal={pal} />
    </Column>
  );
};

const DialScene: React.FC<SceneCtx> = ({ scene, beat, look, display, mono, dur, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const from = scene.countFrom ?? 0;
  const to = scene.countTo ?? 0;
  const t = prog(f, enterAt + 6, Math.max(enterAt + 12, dur - 20), (x) => x);
  const val = Math.round(interpolate(t, [0, 1], [from, to]));
  const R = 200;
  const C = 2 * Math.PI * R;
  const done = t >= 1;
  return (
    <Column>
      <Kicker mono={mono} color={pal.hud}>{clean(scene.title) || beat.label}</Kicker>
      <div style={{ position: "relative", width: 480, height: 480, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg width={480} height={480} style={{ position: "absolute", inset: 0 }}>
          <circle cx={240} cy={240} r={R} stroke={pal.hud} strokeOpacity={0.25} strokeWidth={10} fill="none" />
          <circle cx={240} cy={240} r={R} stroke={done ? pal.accent : pal.ink} strokeWidth={10} fill="none" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - t)} transform="rotate(-90 240 240)" style={{ filter: `drop-shadow(0 0 14px ${pal.accent})` }} />
        </svg>
        <div style={{ whiteSpace: "nowrap", fontFamily: mono.family, fontWeight: mono.strongWeight, fontSize: 120, color: done ? pal.accent : pal.ink, fontVariantNumeric: "tabular-nums" }}>
          {val}
          {clean(scene.countSuffix) && <span style={{ fontSize: 50, marginLeft: 8 }}>{clean(scene.countSuffix)}</span>}
        </div>
      </div>
      <Slam text={clean(scene.text)} at={enterAt + 6} font={display} pal={pal} entrance={look.entrance} base={Math.round(90 * look.typeScale)} maxLines={2} />
    </Column>
  );
};

const VersusScene: React.FC<SceneCtx> = ({ scene, beat, look, display, mono, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const aIn = prog(f, enterAt, enterAt + 10, backOut);
  const bAt = enterAt + 16;
  const bIn = prog(f, bAt, bAt + 10, backOut);
  const dimA = prog(f, bAt + 6, bAt + 16);
  const bodyB = clean(scene.secondaryText) || clean(scene.subtitle);
  const side = (label: string, body: string, tone: "quiet" | "accent", inP: number, dim: number, from: number) => (
    <div style={{ transform: `translateX(${(1 - inP) * from}px)`, opacity: clamp(inP * 2) }}>
      <Card pal={pal} tone={tone} dim={dim}>
        {label && <Kicker mono={mono} color={tone === "accent" ? pal.accent : pal.hud} size={24}>{label}</Kicker>}
        {body && (
          <div style={{ marginTop: label ? 14 : 0 }}>
            <Slam text={body} at={-100} font={display} pal={pal} entrance="scale" maxW={740} base={Math.round(84 * look.typeScale)} maxLines={2} align="left" />
          </div>
        )}
      </Card>
    </div>
  );
  return (
    <Column gap={26}>
      <Kicker mono={mono} color={pal.hud}>{clean(scene.title) || beat.label}</Kicker>
      {side(clean(scene.leftLabel), clean(scene.text), "quiet", aIn, dimA, -260)}
      <GlitchBlock amt={hitEnv(f, [bAt - 4], 0.3)} style={look.glitch} seed={look.kindSalt + 5}>
        <div style={{ whiteSpace: "nowrap", fontFamily: display.family, fontWeight: display.weight, fontSize: 64, color: pal.alert, letterSpacing: display.tracking, opacity: clamp(prog(f, enterAt + 8, enterAt + 14) * 2) }}>VS</div>
      </GlitchBlock>
      {side(clean(scene.rightLabel), bodyB, "accent", bIn, 0, 260)}
    </Column>
  );
};

const GatesScene: React.FC<SceneCtx> = ({ scene, beat, look, display, mono, dur, beatFrames, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const items = (scene.listItems ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 5);
  const n = items.length;
  let step = Math.max(12, Math.floor((dur * 0.62) / Math.max(1, n)));
  if (beatFrames && beatFrames > 4) step = Math.max(1, Math.round(step / beatFrames)) * beatFrames;
  const start = enterAt + 10;
  const done = items.filter((_, i) => f >= start + i * step + 8).length;
  return (
    <Column gap={22}>
      <Kicker mono={mono} color={pal.hud}>{clean(scene.title) || beat.label}</Kicker>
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

const BarsScene: React.FC<SceneCtx> = ({ scene, beat, look, display, mono, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const data = (scene.chartData ?? []).filter((d) => Number.isFinite(d.value)).slice(0, 5);
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1);
  const lead = data.reduce((bi, d, i) => (Math.abs(d.value) > Math.abs(data[bi].value) ? i : bi), 0);
  const decimals = (v: number) => (Number.isInteger(v) ? 0 : 1);
  return (
    <Column gap={26}>
      <Kicker mono={mono} color={pal.hud}>{clean(scene.title) || beat.label}</Kicker>
      {data.map((d, i) => {
        const at = enterAt + 8 + i * 7;
        const g = prog(f, at, at + 24);
        const w = (Math.abs(d.value) / max) * 560 * g;
        const isLead = i === lead;
        return (
          <div key={i} style={{ width: 840 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8, whiteSpace: "nowrap" }}>
              <span style={{ fontFamily: mono.family, fontWeight: mono.weight, fontSize: 28, color: pal.ink, letterSpacing: "0.06em", textTransform: "uppercase", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 560 }}>{d.label}</span>
              <span style={{ fontFamily: display.family, fontWeight: display.weight, fontSize: 52, color: isLead ? pal.accent : pal.ink, fontVariantNumeric: "tabular-nums" }}>{(d.value * g).toFixed(decimals(d.value))}</span>
            </div>
            <div style={{ height: 26, borderRadius: 13, background: `${pal.hud}22` }}>
              <div style={{ width: w, height: 26, borderRadius: 13, background: isLead ? pal.accent : pal.ink, boxShadow: isLead ? `0 0 26px ${pal.accent}` : undefined }} />
            </div>
          </div>
        );
      })}
      <Typer text={clean(scene.text)} at={enterAt + 20} mono={mono} pal={pal} />
    </Column>
  );
};

const IconScene: React.FC<SceneCtx> = ({ scene, beat, look, display, mono, dur, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const draw = prog(f, enterAt, enterAt + 26, (x) => x);
  const crackAt = Math.round(dur * 0.42);
  const crack = beat.risk ? prog(f, crackAt, crackAt + 10) : 0;
  const shake = beat.risk ? hitEnv(f, [crackAt], 0.25) * 10 : 0;
  return (
    <Column gap={30}>
      <Kicker mono={mono} color={pal.hud}>{clean(scene.title) || beat.label}</Kicker>
      <div style={{ transform: `translate(${(hash(f, 1) - 0.5) * shake}px, ${(hash(f, 2) - 0.5) * shake}px) scale(${1 + 0.02 * Math.sin(f / 14)})` }}>
        <DrawIcon name={beat.icon} size={300} color={pal.ink} alert={pal.alert} draw={draw} crack={crack} glow={0.6 + crack} />
      </div>
      <Slam text={clean(scene.text)} at={enterAt + 6} font={display} pal={pal} entrance={look.entrance} base={Math.round(120 * look.typeScale)} maxLines={3} />
      <Typer text={clean(scene.secondaryText) || clean(scene.subtitle)} at={enterAt + 18} mono={mono} pal={pal} />
    </Column>
  );
};

const CardScene: React.FC<SceneCtx> = ({ scene, beat, look, display, mono, index, total, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const inP = prog(f, enterAt, enterAt + 12, backOut);
  const detail = clean(scene.secondaryText) || clean(scene.subtitle);
  return (
    <Column>
      <div style={{ transform: `translateY(${(1 - inP) * 120}px) rotateX(${(1 - inP) * 30}deg)`, opacity: clamp(inP * 2) }}>
        <Card pal={pal} tone="accent">
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <Kicker mono={mono} color={pal.accent} size={24}>{clean(scene.title) || beat.label}</Kicker>
            <Kicker mono={mono} color={pal.mute} size={22}>{pad2(index + 1)} / {pad2(total)}</Kicker>
          </div>
          <div style={{ marginTop: 18 }}>
            <Slam text={clean(scene.text)} at={enterAt + 6} font={display} pal={pal} entrance={look.entrance} maxW={760} base={Math.round(112 * look.typeScale)} maxLines={3} align="left" />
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

const SlamScene: React.FC<SceneCtx> = ({ scene, beat, look, display, mono, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  return (
    <Column>
      <Kicker mono={mono} color={pal.hud}>{clean(scene.title) || beat.label}</Kicker>
      <GlitchBlock amt={hitEnv(f, [enterAt], 0.28) * 0.7} style={look.glitch} seed={look.kindSalt + 9}>
        <Slam text={clean(scene.text) || clean(scene.title)} at={enterAt} font={display} pal={pal} entrance={look.entrance} base={Math.round(170 * look.typeScale)} maxLines={4} />
      </GlitchBlock>
      <Typer text={clean(scene.secondaryText) || clean(scene.subtitle)} at={enterAt + 14} mono={mono} pal={pal} />
    </Column>
  );
};

const StampScene: React.FC<SceneCtx> = ({ scene, beat, look, display, mono, enterAt }) => {
  const pal = look.palette;
  const word = clean(scene.ctaText) || clean(scene.text);
  return (
    <Column gap={60}>
      <Kicker mono={mono} color={pal.hud}>{beat.label}</Kicker>
      {clean(scene.title) && <Slam text={clean(scene.title)} at={enterAt} font={display} pal={pal} entrance={look.entrance} base={Math.round(130 * look.typeScale)} maxLines={3} />}
      <Stamp at={enterAt + 12} text={word} font={display} color={pal.accent} bg={pal.bg} rotate={look.stampTilt} />
    </Column>
  );
};

const PayoffScene: React.FC<SceneCtx> = ({ scene, beat, look, display, mono, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const form = prog(f, enterAt - 10, enterAt + 30);
  const head = clean(scene.text) || clean(scene.title);
  return (
    <>
      <ParticleHero kind={look.hero} accent={pal.accent} ink={pal.ink} alert={pal.alert} size={660} cy={560} burst={(1 - form) * 0.8} glow={0.95} pulse={hitEnv(f, [enterAt + 30], 0.1)} />
      <Column top="47%" bottom="29%" gap={22}>
        <Kicker mono={mono} color={pal.accent}>{(clean(scene.text) && clean(scene.title)) || beat.label}</Kicker>
        <Slam text={head} at={enterAt + 8} font={display} pal={pal} entrance={look.entrance} base={Math.round(120 * look.typeScale)} maxLines={3} />
        <Typer text={clean(scene.secondaryText) || clean(scene.subtitle)} at={enterAt + 20} mono={mono} pal={pal} />
      </Column>
    </>
  );
};

const LogoScene: React.FC<SceneCtx> = ({ scene, look, display, mono, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const form = prog(f, enterAt, enterAt + 36);
  const handle = clean(scene.text) || clean(scene.subtitle);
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

const RENDERERS: Record<BeatKind, React.FC<SceneCtx>> = {
  hook: HookScene,
  ticker: TickerScene,
  dial: DialScene,
  versus: VersusScene,
  gates: GatesScene,
  bars: BarsScene,
  icon: IconScene,
  card: CardScene,
  slam: SlamScene,
  stamp: StampScene,
  payoff: PayoffScene,
  logo: LogoScene,
};

export const ExplainerScene: React.FC<SceneCtx> = (ctx) => {
  const R = RENDERERS[ctx.beat.kind];
  return <R {...ctx} />;
};
