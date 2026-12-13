// styles/transit/art.tsx — Transit's object library (engine/library): objects
// as signage pictograms and ornaments drawn from the diagram's own parts —
// route lines, stations, interchanges, platform stripes, chevrons. Generic:
// no real network's marks (the roundel is a plain ring, never a ring with a
// bar), no line names, no words. Type is never touched.
//
// OBJECTS, three treatments (the pictogram is the object's solid when the
// library has one, else its line art drawn bold):
//   0 tile     the pictogram on a rounded-square sign tile in the route
//              colour (a risk on the sign panel's colour), as the icon beat.
//   1 roundel  the pictogram in ink inside a station ring: a thick ring in
//              the route colour round a disc of the station white.
//   2 badge    the pictogram on a line badge in the second line's colour,
//              in the look's badge shape.
// ORNAMENTS (the box a scene gives is the mark's own box):
//   pointer   45-degree line arrows: a dog-leg, a wayfinding arrow tile, a
//             straight arrow in the second line
//   ring      interchange rings: an interchange capsule, an ellipse in the
//             route colour, a double ring in both lines
//   underline platform stripes: a line with station ticks, a platform-edge
//             stripe, two lines running together
//   accent    station dots: a station, three stops on a run, an interchange
//             (two stations joined)
//   frame     chevron frames: corner chevrons, side chevrons, a sign frame —
//             strokes stay within FRAME_PAD of the box edge
// MOTION: entrances slide (in along the line, from the left), flip (a board
// flap turning over) and pop (grows on the arrival curve, no bounce); idles
// none (the style's hold) and pulse (a ring breathes out from it every 72
// frames, like a "you are here" mark; the sign never moves).
import React from "react";
import { ICONS } from "../../engine/icons";
import type { Entrance, Idle } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp } from "../../engine/rng";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { U, arrive, travel, useKit } from "./kit";
import type { TransitLook } from "./look";

const TREATMENTS = ["tile", "roundel", "badge"] as const;
const ENTRANCES: readonly Entrance[] = ["slide", "flip", "pop"];
const IDLES: readonly Idle[] = ["none", "pulse"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames (the hook needs <= 38). */
export const ENTER_DUR = U + 2;
/** A frame's strokes keep within this many px of its box edge. */
export const FRAME_PAD = 30;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;
const r2 = (v: number) => Number(v.toFixed(2));
const white = (look: TransitLook) => (look.ground.dark ? look.ground.bg : "#ffffff");

/** The pictogram on a 24-unit grid: the solid, else bold line art. */
const Picto: React.FC<{ id: string; size: number; color: string; x: number; y: number }> = ({ id, size, color, x, y }) => {
  const sil = SOLIDS[id];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ position: "absolute", left: x, top: y, overflow: "visible" }}>
      {sil ? (
        sil.map((d, i) => <path key={i} d={d} fill={color} />)
      ) : (
        <g fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          {(ICONS[id] ?? ICONS.node).map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
      )}
    </svg>
  );
};

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
export const TransitObject: React.FC<ObjectArtProps<TransitLook>> = ({ look, id, size, variant, at, salt, risk = false }) => {
  const k = useKit(look);
  const f = k.f;
  if (f < at) return null;
  const kind = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const land = at + ENTER_DUR;
  const p = arrive(f, at, ENTER_DUR);
  const tr = mod(variant, TREATMENTS.length);
  const g = look.ground;

  let transform: string | undefined;
  let opacity = 1;
  if (f < land) {
    opacity = clamp((f - at + 1) / 3);
    if (kind === "slide") transform = `translateX(${((1 - p) * -Math.min(80, size * 0.35)).toFixed(2)}px)`;
    else if (kind === "flip") transform = `scaleY(${Math.max(0.02, Math.sin((p * Math.PI) / 2)).toFixed(4)})`;
    else transform = `scale(${(0.6 + 0.4 * p).toFixed(4)})`;
  }

  let body: React.ReactNode;
  if (tr === 1) {
    const ringW = Math.max(6, Math.round(size * 0.11));
    const d = size * 0.9;
    const pg = Math.round(d * 0.5);
    body = (
      <>
        <div style={{ position: "absolute", left: (size - d) / 2, top: (size - d) / 2, width: d, height: d, boxSizing: "border-box", borderRadius: "50%", background: white(look), border: `${ringW}px solid ${risk ? g.panel : look.route.line}` }} />
        <Picto id={id} size={pg} color={g.ink} x={(size - pg) / 2} y={(size - pg) / 2} />
      </>
    );
  } else if (tr === 2) {
    const shape = look.badge;
    const d = size * 0.86;
    const pg = Math.round(d * 0.58);
    const fill = risk ? g.panel : look.route2.line;
    const ink = risk ? g.panelInk : look.route2.on;
    body = (
      <>
        <div style={{ position: "absolute", left: (size - d) / 2, top: (size - d) / 2, width: d, height: d, borderRadius: shape === "square" ? Math.round(d * 0.16) : "50%", background: fill }} />
        <Picto id={id} size={pg} color={ink} x={(size - pg) / 2} y={(size - pg) / 2} />
      </>
    );
  } else {
    const d = size * 0.88;
    const pg = Math.round(d * 0.6);
    body = (
      <>
        <div style={{ position: "absolute", left: (size - d) / 2, top: (size - d) / 2, width: d, height: d, borderRadius: Math.round(d * 0.16), background: risk ? g.panel : look.route.line }} />
        <Picto id={id} size={pg} color={risk ? g.panelInk : look.route.on} x={(size - pg) / 2} y={(size - pg) / 2} />
      </>
    );
  }

  // Pulse: a thin ring breathes out from the sign every 72 frames.
  let pulse: React.ReactNode = null;
  if (idle === "pulse" && f >= land) {
    const t = ((f - land) % 72) / 40;
    if (t < 1) {
      const r = size * (0.5 + 0.22 * t);
      pulse = <div style={{ position: "absolute", left: size / 2 - r, top: size / 2 - r, width: r * 2, height: r * 2, boxSizing: "border-box", borderRadius: tr === 0 ? Math.round(r * 0.36) : "50%", border: `${Math.max(3, size * 0.025)}px solid ${look.route.line}`, opacity: (1 - t) * 0.7 }} />;
    }
  }
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      {pulse}
      <div style={{ position: "absolute", inset: 0, opacity, transform, transformOrigin: kind === "flip" ? "50% 50%" : undefined }}>{body}</div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments
// ---------------------------------------------------------------------------
function roundRect(w: number, h: number, ins: number, R: number): string {
  const x0 = ins;
  const y0 = ins;
  const x1 = w - ins;
  const y1 = h - ins;
  const r = Math.min(R, (y1 - y0) / 2, (x1 - x0) / 2);
  return `M ${r2(x0 + r)} ${r2(y0)} H ${r2(x1 - r)} A ${r2(r)} ${r2(r)} 0 0 1 ${r2(x1)} ${r2(y0 + r)} V ${r2(y1 - r)} A ${r2(r)} ${r2(r)} 0 0 1 ${r2(x1 - r)} ${r2(y1)} H ${r2(x0 + r)} A ${r2(r)} ${r2(r)} 0 0 1 ${r2(x0)} ${r2(y1 - r)} V ${r2(y0 + r)} A ${r2(r)} ${r2(r)} 0 0 1 ${r2(x0 + r)} ${r2(y0)} Z`;
}

const ellipse = (w: number, h: number, ins: number) => {
  const rx = w / 2 - ins;
  const ry = h / 2 - ins;
  return `M ${r2(ins)} ${r2(h / 2)} A ${r2(rx)} ${r2(ry)} 0 1 0 ${r2(w - ins)} ${r2(h / 2)} A ${r2(rx)} ${r2(ry)} 0 1 0 ${r2(ins)} ${r2(h / 2)} Z`;
};

/** A station: the white disc in an ink ring. */
const station = (x: number, y: number, R: number, ink: string, fill: string, sw: number, key: React.Key) => <circle key={key} cx={r2(x)} cy={r2(y)} r={r2(R)} fill={fill} stroke={ink} strokeWidth={r2(sw)} />;

/** tone "on": the mark sits ON the route colour (a card's header strip):
 * its lines and stations are drawn in the text-on-route colour. */
export const TransitOrnament: React.FC<OrnamentArtProps<TransitLook> & { tone?: "on" }> = ({ look, role, w, h, variant, at, salt: _salt, tone }) => {
  const k = useKit(look);
  const f = k.f;
  if (f < at) return null;
  const v = mod(variant, ORNAMENTS[role]);
  const on = tone === "on";
  const g = on ? { ...look.ground, ink: look.route.on, bg: look.route.line, dark: true } : look.ground;
  const line = on ? look.route.on : look.route.line;
  const line2 = on ? look.route.on : look.route2.line;
  const lw = clamp(Math.round(look.lineW * 0.6), 9, 16);
  // Lines run on along their length on the travel curve; stations grow in.
  const draw = travel(f, at, U + 6);
  const grow = arrive(f, at, 10);
  const dash = draw >= 1 ? undefined : `${draw.toFixed(4)} 1`;
  const wipe = draw >= 1 ? undefined : `inset(-30% ${((1 - draw) * 100).toFixed(2)}% -30% -30%)`;
  const svg = (children: React.ReactNode, style?: React.CSSProperties) => (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", ...style }}>
      {children}
    </svg>
  );
  const path = (d: string, stroke: string, sw: number, key: React.Key, extra?: React.SVGProps<SVGPathElement>) => <path key={key} d={d} fill="none" stroke={stroke} strokeWidth={sw} strokeLinecap="butt" strokeLinejoin="round" pathLength={1} strokeDasharray={dash} {...extra} />;

  switch (role) {
    case "pointer": {
      const cy = h / 2;
      const hs = Math.min(h * 0.42, w * 0.2);
      if (v === 1) {
        // A wayfinding arrow tile (the style's ArrowTile), grown in.
        const s = Math.min(w, h);
        const a = s * 0.26;
        const c = s / 2;
        return svg(
          <g transform={`translate(${r2(w - s + c)} ${r2((h - s) / 2 + c)}) scale(${grow.toFixed(4)}) translate(${r2(-c)} ${r2(-c)})`}>
            <rect width={s} height={s} rx={Math.round(s * 0.16)} fill={line} />
            <path d={`M ${r2(c - a * 1.25)} ${r2(c)} L ${r2(c + a * 1.1)} ${r2(c)} M ${r2(c + a * 0.05)} ${r2(c - a)} L ${r2(c + a * 1.15)} ${r2(c)} L ${r2(c + a * 0.05)} ${r2(c + a)}`} fill="none" stroke={look.route.on} strokeWidth={s * 0.12} strokeLinecap="square" />
          </g>,
        );
      }
      if (v === 0) {
        // A dog-leg: along, a 45-degree step, along, then the head.
        const y0 = h * 0.78;
        const y1 = h * 0.26;
        const step = y0 - y1;
        const xa = w * 0.3;
        const tip = w - lw * 0.6;
        const d = `M ${r2(lw / 2)} ${r2(y0)} H ${r2(xa)} L ${r2(xa + step)} ${r2(y1)} H ${r2(tip)}`;
        const hd = Math.min(hs, step * 0.9);
        return svg(
          <>
            {path(d, line, lw, 0)}
            {draw >= 1 && <path d={`M ${r2(tip - hd)} ${r2(y1 - hd)} L ${r2(tip)} ${r2(y1)} L ${r2(tip - hd)} ${r2(y1 + hd)}`} fill="none" stroke={line} strokeWidth={lw} strokeLinecap="square" />}
          </>,
        );
      }
      const tip = w - lw * 0.6;
      return svg(
        <>
          {path(`M ${r2(lw / 2)} ${r2(cy)} H ${r2(tip)}`, line2, lw, 0)}
          {draw >= 1 && <path d={`M ${r2(tip - hs)} ${r2(cy - hs)} L ${r2(tip)} ${r2(cy)} L ${r2(tip - hs)} ${r2(cy + hs)}`} fill="none" stroke={line2} strokeWidth={lw} strokeLinecap="square" />}
        </>,
      );
    }
    case "ring": {
      const sw = clamp(Math.round(lw * 0.8), 7, 13);
      if (v === 0) return svg(path(roundRect(w, h, sw, h / 2), g.ink, sw, 0));
      if (v === 1) return svg(path(ellipse(w, h, sw), line, sw, 0));
      const inner = sw + Math.max(10, Math.min(w, h) * 0.09);
      return svg(
        <>
          {path(roundRect(w, h, sw, h / 2), line, sw, 0)}
          {path(roundRect(w, h, inner, (h - 2 * inner) / 2 + inner), line2, sw * 0.7, 1)}
        </>,
      );
    }
    case "underline": {
      const cy = h / 2;
      if (v === 0) {
        // A line with station ticks along it.
        const n = Math.max(3, Math.min(6, Math.round(w / 110)));
        return (
          <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, clipPath: wipe }}>
            {svg(
              <>
                <rect x={0} y={r2(cy - lw / 2)} width={w} height={lw} fill={line} />
                {Array.from({ length: n }, (_, i) => (
                  <rect key={i} x={r2((w - lw) * (i / (n - 1)))} y={r2(cy - lw * 1.15)} width={r2(lw * 0.9)} height={r2(lw * 1.15)} fill={line} />
                ))}
              </>,
            )}
          </div>
        );
      }
      if (v === 1) {
        // A platform-edge stripe: alternating blocks.
        const bh = Math.max(10, Math.round(h * 0.42));
        const bw = bh * 2;
        const n = Math.ceil(w / bw);
        return (
          <div style={{ position: "absolute", left: 0, top: (h - bh) / 2, width: w, height: bh, overflow: "hidden", clipPath: wipe }}>
            {svg(
              <>
                <rect x={0} y={0} width={w} height={bh} fill={g.ink} />
                {Array.from({ length: n }, (_, i) => (i % 2 ? null : <rect key={i} x={i * bw} y={0} width={bw} height={bh} fill={line} />))}
              </>,
            )}
          </div>
        );
      }
      const gap = Math.max(4, Math.round(lw * 0.35));
      return svg(
        <>
          {path(`M 0 ${r2(cy - lw / 2 - gap / 2)} H ${r2(w)}`, line, lw, 0)}
          {path(`M 0 ${r2(cy + lw / 2 + gap / 2)} H ${r2(w * 0.86)}`, line2, lw, 1)}
        </>,
      );
    }
    case "accent": {
      const m = Math.min(w, h);
      const sw = Math.max(4, m * 0.09);
      const fill = on ? look.route.line : white(look);
      const s = grow;
      const tf = `translate(${r2(w / 2)} ${r2(h / 2)}) scale(${s.toFixed(4)}) translate(${r2(-w / 2)} ${r2(-h / 2)})`;
      if (v === 0) return svg(<g transform={tf}>{station(w / 2, h / 2, m * 0.36, g.ink, fill, sw * 1.2, 0)}</g>);
      if (v === 1) {
        const R = Math.min(m * 0.16, w * 0.08);
        return svg(
          <g transform={tf}>
            <rect x={r2(w * 0.12)} y={r2(h / 2 - lw * 0.35)} width={r2(w * 0.76)} height={r2(lw * 0.7)} fill={line} />
            {[0.16, 0.5, 0.84].map((x, i) => station(w * x, h / 2, R, g.ink, fill, sw * 0.7, i))}
          </g>,
        );
      }
      // Two stations joined by a short connector (it shows between them).
      const R = Math.min(m * 0.22, w * 0.15);
      const dx = R * 1.75;
      return svg(
        <g transform={tf}>
          <rect x={r2(w / 2 - dx)} y={r2(h / 2 - R * 0.38)} width={r2(dx * 2)} height={r2(R * 0.76)} fill={g.ink} />
          {station(w / 2 - dx, h / 2, R, g.ink, fill, sw, 0)}
          {station(w / 2 + dx, h / 2, R, g.ink, fill, sw, 1)}
        </g>,
      );
    }
    case "frame": {
      const sw = clamp(Math.round(lw * 0.7), 7, 12);
      const p = sw / 2 + 4;
      const c = Math.min(26, FRAME_PAD - 4, Math.min(w, h) * 0.18);
      if (v === 0) {
        // Corner marks, mitred like the line's turns.
        const ch = (x: number, y: number, sx: number, sy: number, key: number) => path(`M ${r2(x + sx * c * 1.5)} ${r2(y)} L ${r2(x)} ${r2(y)} L ${r2(x)} ${r2(y + sy * c * 1.5)}`, line, sw, key, { strokeLinejoin: "miter", strokeLinecap: "square" });
        return svg(
          <>
            {ch(p, p, 1, 1, 0)}
            {ch(w - p, p, -1, 1, 1)}
            {ch(w - p, h - p, -1, -1, 2)}
            {ch(p, h - p, 1, -1, 3)}
          </>,
        );
      }
      if (v === 1) {
        const a = Math.min(h * 0.28, FRAME_PAD + 4);
        return svg(
          <>
            {path(`M ${r2(p + a * 0.8)} ${r2(h / 2 - a)} L ${r2(p)} ${r2(h / 2)} L ${r2(p + a * 0.8)} ${r2(h / 2 + a)}`, line, sw, 0)}
            {path(`M ${r2(w - p - a * 0.8)} ${r2(h / 2 - a)} L ${r2(w - p)} ${r2(h / 2)} L ${r2(w - p - a * 0.8)} ${r2(h / 2 + a)}`, line, sw, 1)}
          </>,
        );
      }
      return svg(path(roundRect(w, h, p, 18), line, sw, 0));
    }
  }
};

export const art: StyleArt<TransitLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.ground.bg,
  Object: TransitObject,
  Ornament: TransitOrnament,
};
