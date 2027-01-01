// styles/desktop/world.tsx — Desktop's surfaces: windows that zoom open where
// the cursor clicked, pressed keys, progress in blocks.
import React from "react";
import { mix, rgba } from "../../engine/color";
import { clamp } from "../../engine/rng";
import { EASE, prog } from "../../engine/timeline";
import { typeCss, type BarProps, type PanelProps, type Target, type Tone, type World } from "../../engine/world";
import { ALERT, type DesktopLook } from "./look";
import { Cursor, outline } from "./pixels";

const ENTER = 12;
/** Where in a panel the cursor clicks, from its right and bottom edges. */
const TIP = { x: 58, y: 26 };
const BAR = 66;

const isKey = (tone: Tone) => tone === "button" || tone === "letter";

/** A raised edge: light from the top left, shade from the bottom right. */
const bevel = (c: string, t: number, down = false) => {
  const [a, b] = [mix(c, "#ffffff", 0.65), mix(c, "#000000", 0.3)];
  return `inset ${t}px ${t}px 0 ${down ? b : a}, inset ${-t}px ${-t}px 0 ${down ? a : b}`;
};

/** Snaps open in three steps. */
const snap = (f: number, at: number): React.CSSProperties => {
  const k = f - at;
  if (k < 0) return { visibility: "hidden" };
  return k < 3 ? { transform: "scale(0.82)" } : k < 6 ? { transform: "scale(1.05)" } : {};
};

/** A title bar: words, pinstripes, two square buttons. */
export const TitleBar: React.FC<{ look: DesktopLook; h: number; fill: string; on: string; flash?: boolean; children?: React.ReactNode }> = ({ look, h, fill, on, flash, children }) => {
  const b = Math.round(h * 0.56);
  const t = Math.max(3, Math.round(b * 0.12));
  const key: React.CSSProperties = { position: "relative", width: b, height: b, flexShrink: 0, background: look.palette.frame, boxShadow: `${outline(look.palette.onPanel, t * 0.8)}` };
  const stripe = rgba(on, 0.38);
  return (
    <div style={{ height: h, display: "flex", alignItems: "center", gap: 18, padding: `0 ${Math.round(h * 0.28)}px`, background: flash ? mix(fill, "#ffffff", 0.5) : fill, color: on, overflow: "hidden" }}>
      {children}
      <div style={{ flex: 1, minWidth: 0, height: b, background: `repeating-linear-gradient(0deg, ${stripe} 0px, ${stripe} ${t}px, transparent ${t}px, transparent ${t * 2.4}px)` }} />
      <div style={key}><div style={{ position: "absolute", left: "24%", right: "24%", bottom: "24%", height: t, background: look.palette.onPanel }} /></div>
      <div style={key}><div style={{ position: "absolute", inset: "24%", boxShadow: `inset 0 0 0 ${t}px ${look.palette.onPanel}` }} /></div>
    </div>
  );
};

const Panel: React.FC<PanelProps<DesktopLook>> = ({ look, w, h, tone, j, f, at, hits, title, alert, children }) => {
  const { palette: p } = look;
  const k = f - at;
  if (k < 0) return null;
  const row = tone === "row" || tone === "option";
  const down = hits.some((t) => f >= t && f < t + 5);
  const key = isKey(tone);
  const fill = key ? p.accent : p.panel;
  const bar = alert ? ALERT.bg : tone === "alt" ? p.accent2 : p.accent;
  const drop = row ? 8 : 15;
  const shown = k >= 5;
  return (
    <>
      {/* Outlines race from the click to the window's full size. */}
      {k < 9 &&
        [0, 1, 2].map((n) => {
          const q = clamp((k + 1 - n * 1.6) / 6, 0, 1);
          if (q <= 0 || q >= 1) return null;
          const s = 0.06 + 0.94 * q;
          return <div key={n} style={{ position: "absolute", left: (w - TIP.x) * (1 - s), top: (h - TIP.y) * (1 - s), width: w * s, height: h * s, boxShadow: `inset 0 0 0 5px ${p.ink}` }} />;
        })}
      {shown && (
        <div style={{ position: "absolute", inset: 0, transform: down ? `translate(${drop * 0.6}px, ${drop * 0.6}px)` : k < 7 ? "scale(1.025)" : undefined }}>
          <div style={{ position: "absolute", inset: 0, background: key || row ? fill : p.frame, boxShadow: `${key || row ? bevel(fill, row ? 5 : 8, down) + ", " : ""}${outline(p.onPanel, 5)}${down ? "" : `, ${drop + 3}px ${drop + 3}px 0 0 ${rgba("#000000", 0.32)}`}` }} />
          {!key && !row && (
            <div style={{ position: "absolute", left: 9, right: 9, top: 9, bottom: 9, display: "flex", flexDirection: "column", boxShadow: outline(p.onPanel, 3) }}>
              <TitleBar look={look} h={title ? BAR : 32} fill={bar} on={alert ? ALERT.on : p.onAccent} flash={k < 8 || down}>
                {title && <div style={{ ...typeCss(title.spec, title.size), flexShrink: 0 }}>{title.lines[0]}</div>}
              </TitleBar>
              <div style={{ flex: 1, background: fill, borderTop: `4px solid ${p.onPanel}` }} />
            </div>
          )}
          {row && j % 2 === 1 && tone === "row" && <div style={{ position: "absolute", inset: 5, background: mix(p.panel, p.frame, 0.45) }} />}
          <div style={{ position: "absolute", inset: 0 }}>{children}</div>
        </div>
      )}
    </>
  );
};

const Bar: React.FC<BarProps<DesktopLook>> = ({ look, w, h, g, vertical, leader, track }) => {
  const { palette: p } = look;
  const c = leader ? p.accent : p.accent2;
  // A sunken trough that fills a whole block at a time.
  const L = (vertical ? h : w) - 16;
  const n = Math.max(1, Math.round(L / 40));
  const on = Math.ceil(g * n - 0.001);
  const size = track ? w : Math.max(0, w * g);
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: vertical ? w : track ? w : size, height: h, overflow: "hidden", background: p.panel, boxShadow: `${bevel(p.frame, 5, true)}, inset 0 0 0 2px ${p.onPanel}` }}>
      {Array.from({ length: n }, (_, k) => {
        const s = L / n;
        if (k >= on) return null;
        return <div key={k} style={{ position: "absolute", background: c, boxShadow: bevel(c, 4), ...(vertical ? { left: 9, right: 9, bottom: 8 + k * s, height: s - 4 } : { top: 9, bottom: 9, left: 8 + k * s, width: s - 4 }) }} />;
      })}
    </div>
  );
};

const PixelKey: React.FC<{ look: DesktopLook; size: number; text: string; fill: string; ratio: number }> = ({ look, size, text, fill, ratio }) => (
  <div style={{ position: "absolute", inset: size * 0.06, background: fill, color: look.palette.onAccent, boxShadow: `${bevel(fill, Math.max(3, size * 0.06))}, ${outline(look.palette.onPanel, Math.max(3, size * 0.045))}`, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(look.type.label, size * ratio, "label") }}>{text}</div>
);

/** The cursor: it travels to each part and clicks it open. */
const Pointer: React.FC<{ look: DesktopLook; f: number; targets: Target[]; below: boolean }> = ({ look, f, targets, below }) => {
  // Parts that open almost together share a click.
  const stops = [...targets].sort((a, b) => a.at - b.at).reduce<Target[]>((out, t) => (out.length && t.at - out[out.length - 1].at < 7 ? out : [...out, t]), []);
  if (!stops.length) return null;
  // On a picture (a square) it rests inside; on a window, at its corner.
  const spot = (t: Target) => t.w === t.h ? { x: t.x + t.w * 0.68, y: t.y + t.h * 0.5 } : ({ x: Math.min(1000, t.x + t.w - TIP.x), y: Math.min(1330, t.y + t.h - (below ? -18 : TIP.y)) });
  let pos = { x: 780, y: 1440 };
  let hit = -99;
  stops.forEach((t, n) => {
    const from = n ? stops[n - 1].at + 3 : t.at - 14;
    const q = prog(f, Math.max(from, t.at - 13), t.at, EASE.inOut);
    const to = spot(t);
    const bow = Math.sin(q * Math.PI) * 26;
    pos = { x: pos.x + (to.x - pos.x) * q + bow, y: pos.y + (to.y - pos.y) * q };
    if (f >= t.at) hit = t.at;
  });
  const k = f - hit;
  const { palette: p } = look;
  return (
    <>
      {k >= 0 && k < 9 && (
        <svg width={200} height={200} viewBox="-100 -100 200 200" style={{ position: "absolute", left: pos.x - 100, top: pos.y - 100 }} shapeRendering="crispEdges">
          {Array.from({ length: 8 }, (_, n) => {
            const a = (n / 8) * Math.PI * 2;
            const r = 26 + Math.floor(k / 2) * 14;
            return <rect key={n} x={Math.cos(a) * r - 6} y={Math.sin(a) * r - 6} width={12} height={12} fill={n % 2 ? p.accent2 : p.accent} stroke={p.onPanel} strokeWidth={3} />;
          })}
        </svg>
      )}
      <div style={{ position: "absolute", left: pos.x, top: pos.y, transform: k >= 0 && k < 4 ? "scale(0.84)" : undefined, transformOrigin: "0 0" }}><Cursor size={92} fill="#ffffff" edge="#14141a" /></div>
    </>
  );
};

export const world: World<DesktopLook> = {
  U: 9,
  STAG: 3,
  ENTER,
  align: "left",
  bare: ["slam", "payoff"],
  pad: { x: 48, y: 50, title: 62 },
  titled: true,
  tag: { h: 68, gap: 26, size: 52 },
  bars: "rows",
  versus: "stagger",
  ink: (look) => look.palette.ink,
  soft: (look) => look.palette.ink,
  on: (look, tone) => (isKey(tone) ? look.palette.onAccent : look.palette.onPanel),
  enter: (_l, f, at) => snap(f, at),
  // Lines print a block at a time.
  line: (_l, f, at) => {
    const k = Math.floor((f - at) / 2) + 1;
    return f < at ? { visibility: "hidden" } : k >= 5 ? {} : { clipPath: `inset(-10% ${100 - k * 21}% -10% -10%)` };
  },
  big: ({ palette: p }, size) => ({ textShadow: `${Math.round(size * 0.05)}px ${Math.round(size * 0.05)}px 0 ${p.onAccent === "#ffffff" ? p.frame : "#14141a"}` }),
  // Selected, as if dragged over.
  keyCss: (look, size) => ({ background: look.palette.accent, color: look.palette.onAccent, textShadow: "none", boxShadow: `0 0 0 ${Math.round(size * 0.06)}px ${look.palette.accent}` }),
  Tag: ({ look, label, f, at, alert }) => (
    <div style={{ ...typeCss(label.spec, label.size), color: alert ? ALERT.on : look.palette.onAccent, background: alert ? ALERT.bg : look.palette.accent, padding: "6px 24px", boxShadow: `${outline(look.palette.onPanel, 4)}, 11px 11px 0 ${rgba("#000000", 0.32)}`, ...snap(f, at) }}>{label.lines[0]}</div>
  ),
  Panel,
  Bar,
  Mark: ({ look, text, size, j, tone }) => <PixelKey look={look} size={size} text={text} fill={tone !== "option" && j % 2 ? look.palette.accent2 : look.palette.accent} ratio={0.74} />,
  Vs: ({ look, size, f, at }) => <div style={{ position: "relative", width: size, height: size, ...snap(f, at) }}><PixelKey look={look} size={size} text="VS" fill={look.palette.accent} ratio={0.62} /></div>,
  // A chart keeps its values clear of the cursor.
  Over: ({ look, beat, f, targets }) => <Pointer look={look} f={f} targets={targets} below={beat.kind === "bars"} />,
};
