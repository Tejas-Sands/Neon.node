// styles/papercut/world.tsx — Papercut's surfaces: cards that fold down on a
// hinge over a second sheet, pleated bars, rosettes for marks.
import React from "react";
import { mix, rgba } from "../../engine/color";
import { clamp } from "../../engine/rng";
import { EASE, prog } from "../../engine/timeline";
import { typeCss, type BarProps, type PanelProps, type Tone, type World } from "../../engine/world";
import type { PapercutLook } from "./look";
import { Rosettes } from "./sheets";

const ENTER = 18;
export const SOFT = "0 6px 8px rgba(0,0,0,0.12), 0 20px 30px rgba(0,0,0,0.2)";

/** A flap on a hinge: folded shut at 0, a little past flat, flat at ENTER. */
const fold = (f: number, at: number, hinge: string, from: number): React.CSSProperties => {
  const k = f - at;
  if (k < 0) return { visibility: "hidden" };
  if (k >= ENTER) return {};
  const q = k / ENTER;
  const open = 1 - Math.exp(-5.2 * q) * Math.cos(6.4 * q) * (1 - q);
  return { transform: `perspective(1500px) rotateX(${(from * (1 - open)).toFixed(2)}deg)`, transformOrigin: hinge, filter: q < 0.5 ? `brightness(${(0.72 + 0.56 * q).toFixed(3)})` : undefined };
};

const fillOf = (look: PapercutLook, tone: Tone, j: number) => {
  const p = look.palette;
  if (tone === "button" || tone === "letter") return p.accent;
  if (tone === "alt") return p.accent2;
  return tone === "row" && j % 2 ? mix(p.panel, p.accent, 0.28) : p.panel;
};

const Panel: React.FC<PanelProps<PapercutLook>> = ({ look, w, h, tone, i, j, f, at, hits, children }) => {
  const { palette: p } = look;
  const fill = fillOf(look, tone, j);
  const back = tone === "button" || tone === "letter" ? p.sheets[3] : p.accent;
  const hit = hits.reduce((m, t) => (f >= t ? Math.max(m, 1 - (f - t) / 12) : m), 0);
  const row = tone === "row" || tone === "option";
  const r = row ? 22 : 30;
  const tilt = tone === "option" ? 0 : (look.tilt + (look.tilt < 0 ? -0.9 : 0.9)) * (j % 2 ? -1 : 1) * (row ? 0.35 : 1);
  const hinge = (i + j) % 2 || tone === "option" ? "50% 0%" : "50% 100%";
  const backP = prog(f, at + 4, at + ENTER, EASE.back);
  return (
    <div style={{ position: "absolute", inset: 0, transform: hit > 0 ? `translateY(${(-9 * hit * hit).toFixed(2)}px) scale(${(1 + 0.02 * hit * hit).toFixed(4)})` : undefined }}>
      {!row && f >= at + 4 && <div style={{ position: "absolute", inset: -11, background: back, borderRadius: r + 10, transform: `rotate(${(tilt * backP).toFixed(3)}deg) scale(${(0.94 + 0.06 * backP).toFixed(4)})`, boxShadow: SOFT }} />}
      <div style={{ position: "absolute", inset: 0, ...fold(f, at, hinge, hinge === "50% 0%" ? -96 : 96) }}>
        <div style={{ position: "absolute", inset: 0, background: fill, borderRadius: r, boxShadow: SOFT }} />
        {/* The crease the card was folded along. */}
        {!row && tone !== "letter" && <div style={{ position: "absolute", left: 0, right: 0, top: h / 2, height: h / 2, borderRadius: `0 0 ${r}px ${r}px`, background: `linear-gradient(to bottom, ${rgba(p.onPanel, 0.055)}, ${rgba(p.onPanel, 0)} 60%)` }} />}
        <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h }}>{children}</div>
      </div>
    </div>
  );
};

const Bar: React.FC<BarProps<PapercutLook>> = ({ look, w, h, g, j, vertical, leader, track }) => {
  const { palette: p } = look;
  const c = leader ? p.accent : p.sheets[(j % 2) + 2];
  const L = vertical ? h : w;
  const side = vertical ? w : h;
  // Pleats: each a light and a dark face; they spread as the bar stretches.
  const n = Math.max(1, Math.round(L / 46));
  const len = L * g;
  const light = mix(c, "#ffffff", 0.2);
  const dark = mix(c, "#000000", 0.14 + 0.2 * (1 - g));
  const pleat = len / n;
  const face = `repeating-linear-gradient(${vertical ? 0 : 90}deg, ${light} 0px, ${c} ${(pleat * 0.48).toFixed(2)}px, ${dark} ${(pleat * 0.5).toFixed(2)}px, ${c} ${pleat.toFixed(2)}px)`;
  return (
    <>
      {track && <div style={{ position: "absolute", inset: 0, background: rgba(p.ink, 0.13), borderRadius: 14 }} />}
      {g > 0 && (
        <div style={{ position: "absolute", left: 0, bottom: 0, width: vertical ? side : len, height: vertical ? len : side, background: face, borderRadius: 8, boxShadow: SOFT }}>
          <div style={{ position: "absolute", background: mix(c, "#ffffff", 0.3), borderRadius: 8, boxShadow: "0 3px 6px rgba(0,0,0,0.2)", ...(vertical ? { left: -8, right: -8, top: -6, height: Math.min(20, len) } : { top: -8, bottom: -8, right: -6, width: Math.min(20, len) }) }} />
        </div>
      )}
    </>
  );
};

const Badge: React.FC<{ look: PapercutLook; size: number; f: number; text: string; scale?: number; big?: boolean; flip?: boolean }> = ({ look, size, f, text, scale = 1, big, flip }) => {
  const { palette: p } = look;
  return (
    <div style={{ position: "absolute", inset: 0, transform: scale !== 1 ? `scale(${scale.toFixed(4)})` : undefined }}>
      <div style={{ position: "absolute", inset: big ? -12 : -5 }}><Rosettes look={look} size={size + (big ? 24 : 10)} colors={flip ? [p.sheets[2], p.accent2] : [p.sheets[3], p.accent]} f={f} /></div>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: p.onAccent, ...typeCss(look.type.num, size * 0.44, "num") }}>{text}</div>
    </div>
  );
};

const MarkBadge: World<PapercutLook>["Mark"] = ({ look, text, size, j, tone }) => <Badge look={look} size={size} f={j * 40} text={text} flip={tone !== "option" && j % 2 === 1} />;

export const world: World<PapercutLook> = {
  U: 9,
  STAG: 3,
  ENTER,
  align: "left",
  bare: ["hook", "payoff"],
  pad: { x: 50, y: 46, title: 0 },
  tag: { h: 64, gap: 26, size: 36 },
  bars: "columns",
  versus: "stagger",
  ink: (look) => look.palette.ink,
  soft: (look) => look.palette.ink,
  on: (look, tone) => (tone === "button" || tone === "letter" || tone === "alt" ? look.palette.onAccent : look.palette.onPanel),
  enter: (_l, f, at) => fold(f, at, "50% 100%", 90),
  line: (_l, f, at) => fold(f, at, "50% 100%", 92),
  big: (look, size) => ({ textShadow: `0 ${(size * 0.03).toFixed(1)}px ${(size * 0.05).toFixed(1)}px rgba(0,0,0,0.22)`, color: look.palette.ink }),
  keyCss: (look, size) => ({ background: look.palette.accent, color: look.palette.onAccent, borderRadius: 10, boxShadow: `0 0 0 ${Math.round(size * 0.08)}px ${look.palette.accent}, 0 ${Math.round(size * 0.1)}px ${Math.round(size * 0.2)}px ${Math.round(size * 0.06)}px rgba(0,0,0,0.25)`, textShadow: "none" }),
  Tag: ({ look, label, f, at, alert }) => {
    const { palette: p } = look;
    // A ribbon with a swallowtail end.
    return (
      <div style={{ filter: "drop-shadow(0 6px 6px rgba(0,0,0,0.22))", ...fold(f, at, "0% 50%", 0) }}>
        <div style={{ ...typeCss(label.spec, label.size), color: alert ? p.ground : p.onAccent, background: alert ? p.ink : p.accent, padding: "9px 52px 9px 28px", clipPath: `polygon(0 0, 100% 0, calc(100% - 24px) 50%, 100% 100%, 0 100%)`, transform: `scaleX(${clamp(prog(f, at, at + 14, EASE.decel), 0.001).toFixed(4)})`, transformOrigin: "0 50%" }}>{label.lines[0]}</div>
      </div>
    );
  },
  Panel,
  Bar,
  Mark: MarkBadge,
  Vs: ({ look, size, f, at }) => (f < at ? null : <div style={{ position: "relative", width: size, height: size }}><Badge look={look} size={size} f={f} text="VS" big scale={prog(f, at, at + 14, EASE.back)} /></div>),
  // Rosettes open behind the picture (or the sign-off).
  Behind: ({ look, beat, f, at, focus }) => {
    if (!["hook", "icon", "logo"].includes(beat.kind) || f < at) return null;
    const D = beat.kind === "logo" ? 860 : clamp(focus.h * 1.7, 420, 720);
    const { sheets } = look.palette;
    return (
      <div style={{ position: "absolute", left: focus.x + Math.min(focus.w, focus.h) / 2 - D / 2 + (beat.kind === "logo" ? 300 : 0), top: focus.y + focus.h / 2 - D / 2 }}>
        <Rosettes look={look} size={D} colors={focus.w === focus.h ? [sheets[0], sheets[1], sheets[0]] : [sheets[0]]} f={f} grow={(k) => prog(f, at + k * 4, at + k * 4 + 22, EASE.back)} />
      </div>
    );
  },
};
