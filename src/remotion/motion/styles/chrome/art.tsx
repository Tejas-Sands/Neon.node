// styles/chrome/art.tsx — Chrome's object library (engine/library): objects
// and ornaments in the style's liquid metal — the same reflection the type
// carries (sky, a hard horizon, a bright floor), a bevel underneath, light
// sweeps across them as they land, and small four-point glints (at most
// three a second, never full-frame). Type is never touched.
//
// OBJECTS, three treatments:
//   0 metal     the line art stroked in the metal's reflection over its dark
//               bevel, one glint as it lands.
//   1 coin      the style's metal coin with the line art engraved into it in
//               dark ink (a light edge under each stroke).
//   2 specular  the object's silhouette outlined in dark metal with a bright
//               specular edge along it (needs SOLIDS[id]; otherwise the
//               metal treatment, as the plan rules).
// ORNAMENTS (the box a scene gives is the mark's own box):
//   pointer   metal arrows: the style's fat arrow, a chevron run, a curved
//             metal stroke
//   ring      chrome rings: a rounded loop, an ellipse, a double ring (the
//             inner one in the accent)
//   underline bevel underlines: a polished bar, a double bevel rule, a
//             tapered blade
//   accent    star glints: one star, a cluster of three, a star on a flare —
//             each flares as it lands and again every 60 frames
//   frame     bevel brackets: corners, sides, a bevelled frame — strokes stay
//             within FRAME_PAD of the box edge
// MOTION: entrances wipe (revealed behind a light sweep), pop (grows from
// 0.6 on the style's curve, no bounce) and spin (half a coin turn about the
// vertical axis); idles sway (a small turn) and pulse (the light sweep comes
// back across it every 90 frames — the metal itself never scales).
import React from "react";
import { ICONS } from "../../engine/icons";
import { type Entrance, type Idle, idlePose } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import { ornamentPaths, type OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp } from "../../engine/rng";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { GLINT, INK, U, arriveP, coinCss, cylinder, shade, sweepBg, useKit } from "./kit";
import type { ChromeLook } from "./look";

const TREATMENTS = ["metal", "coin", "specular"] as const;
const ENTRANCES: readonly Entrance[] = ["wipe", "pop", "spin"];
const IDLES: readonly Idle[] = ["sway", "pulse"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames (the hook needs <= 38). */
export const ENTER_DUR = U + 6;
/** A frame's strokes keep within this many px of its box edge. */
export const FRAME_PAD = 30;
/** Frames a light sweep takes across an object. */
const SWEEP_F = 20;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;
const r2 = (v: number) => Number(v.toFixed(2));

/** The metal's reflection as an SVG gradient between y0 and y1 (user units,
 * so straight horizontal strokes still paint). */
const MetalDef: React.FC<{ id: string; look: ChromeLook; y0: number; y1: number }> = ({ id, look, y0, y1 }) => {
  const s = look.metal.stops;
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={y0} x2={0} y2={y1}>
      <stop offset="0" stopColor={s[0]} />
      <stop offset="0.45" stopColor={s[1]} />
      <stop offset="0.5" stopColor={s[2]} />
      <stop offset="0.56" stopColor={s[4]} />
      <stop offset="0.84" stopColor={s[3]} />
      <stop offset="1" stopColor={s[5]} />
    </linearGradient>
  );
};

/** A four-point star (the style's glint), centred at (x, y), size s. */
const starPath = (x: number, y: number, s: number) => {
  const h = s / 2;
  const q = s * 0.08;
  return `M ${r2(x)} ${r2(y - h)} C ${r2(x + q * 0.4)} ${r2(y - q)} ${r2(x + q)} ${r2(y - q * 0.4)} ${r2(x + h)} ${r2(y)} C ${r2(x + q)} ${r2(y + q * 0.4)} ${r2(x + q * 0.4)} ${r2(y + q)} ${r2(x)} ${r2(y + h)} C ${r2(x - q * 0.4)} ${r2(y + q)} ${r2(x - q)} ${r2(y + q * 0.4)} ${r2(x - h)} ${r2(y)} C ${r2(x - q)} ${r2(y - q * 0.4)} ${r2(x - q * 0.4)} ${r2(y - q)} ${r2(x)} ${r2(y - h)} Z`;
};

/** A glint's life at frame f: 0 outside [at, at + GLINT), up to 1. */
const glintLife = (f: number, at: number) => {
  const t = f - at;
  return t < 0 || t >= GLINT ? 0 : Math.sin((t / GLINT) * Math.PI);
};

/** A white glint flaring at (x, y) px (the kit Glint's shape). */
const Flare: React.FC<{ x: number; y: number; size: number; life: number; turn: number }> = ({ x, y, size, life, turn }) => {
  if (life <= 0) return null;
  const s = size * (0.35 + 0.65 * life);
  return (
    <div style={{ position: "absolute", left: x - s / 2, top: y - s / 2, width: s, height: s, transform: `rotate(${(turn * 45).toFixed(1)}deg)`, opacity: Math.min(1, life * 1.4), pointerEvents: "none" }}>
      <div style={{ position: "absolute", inset: "30%", borderRadius: "50%", background: "radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0) 70%)" }} />
      <svg width={s} height={s} viewBox="0 0 100 100" style={{ position: "absolute", left: 0, top: 0 }}>
        <path d={starPath(50, 50, 100)} fill="#ffffff" />
      </svg>
    </div>
  );
};

/** A light band crossing a box once (progress p in 0..1), screened on. */
const Sweep: React.FC<{ look: ChromeLook; p: number; radius?: number | string }> = ({ look, p, radius = 0 }) =>
  p < 0 || p >= 1 ? null : (
    <div
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: radius,
        backgroundImage: sweepBg(look),
        backgroundSize: "300% 100%",
        backgroundPosition: `${(100 - p * 100).toFixed(2)}% 0%`,
        backgroundRepeat: "no-repeat",
        mixBlendMode: "screen",
        pointerEvents: "none",
      }}
    />
  );

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
export const ChromeObject: React.FC<ObjectArtProps<ChromeLook>> = ({ look, id, size, variant, at, salt, risk = false }) => {
  const k = useKit(look);
  const f = k.f;
  if (f < at) return null;
  const kind = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const land = at + ENTER_DUR;
  const p = arriveP(f, at, ENTER_DUR);
  let tr = mod(variant, TREATMENTS.length);
  if (tr === 2 && !SOLIDS[id]) tr = 0;
  const s = look.metal.stops;
  const paths = ICONS[id] ?? ICONS.node;
  const gid = `ch-obj-${look.metal.name}`;

  // Entrance and idle as transforms on the whole object.
  const parts: string[] = [];
  let clip: string | undefined;
  let opacity = 1;
  if (f < land) {
    if (kind === "pop") {
      parts.push(`scale(${(0.6 + 0.4 * p).toFixed(4)})`);
      opacity = Math.min(1, (f - at + 1) / 4);
    } else if (kind === "spin") {
      // Half a turn about the vertical axis, ending face-on.
      const th = (1 - p) * Math.PI;
      parts.push(`scaleX(${Math.max(0.02, Math.abs(Math.cos(th))).toFixed(4)})`);
      opacity = Math.min(1, (f - at + 1) / 3);
    } else {
      clip = `inset(0 ${((1 - p) * 100).toFixed(2)}% 0 0)`;
    }
  } else if (idle === "sway") {
    const pose = idlePose("sway", f, land, salt);
    if (pose.rot) parts.push(`rotate(${(pose.rot * 0.6).toFixed(3)}deg)`);
  }
  // Light: the sweep as it lands (the wipe's own band leads the reveal), and
  // for the pulse idle every 90 frames after.
  const sweepP = (() => {
    if (kind === "wipe" && f < land) return p;
    const t = f - land;
    if (t >= 0 && t < SWEEP_F) return t / SWEEP_F;
    if (idle === "pulse" && t >= 90) {
      const u = (t - 90) % 90;
      if (u < SWEEP_F) return u / SWEEP_F;
    }
    return -1;
  })();
  const glint = glintLife(f, land + 2);

  let body: React.ReactNode;
  if (tr === 1) {
    const d = Math.round(size * 0.9);
    const g = Math.round(d * 0.52);
    const coin = coinCss(look);
    if (risk) coin.boxShadow = `inset 0 0 0 ${Math.max(3, Math.round(d * 0.03))}px ${s[3]}, inset 0 -10px 18px rgba(0,0,0,0.25), 0 0 0 ${Math.max(4, Math.round(d * 0.035))}px ${look.accent.hex}, 0 18px 40px rgba(0,0,0,0.5)`;
    else coin.boxShadow = `inset 0 0 0 ${Math.max(3, Math.round(d * 0.03))}px ${s[3]}, inset 0 -10px 18px rgba(0,0,0,0.25), 0 18px 40px rgba(0,0,0,0.5)`;
    body = (
      <div style={{ position: "absolute", left: (size - d) / 2, top: (size - d) / 2, width: d, height: d, overflow: "hidden", ...coin }}>
        <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: (d - g) / 2, top: (d - g) / 2, overflow: "visible" }}>
          {/* Engraved: a light edge under the dark cut. */}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <g stroke={s[0]} strokeWidth={2.1} transform="translate(0 0.55)" opacity={0.85}>
              {paths.map((dd, i) => (
                <path key={i} d={dd} />
              ))}
            </g>
            <g stroke={INK} strokeWidth={2}>
              {paths.map((dd, i) => (
                <path key={i} d={dd} />
              ))}
            </g>
          </g>
        </svg>
        <Sweep look={look} p={sweepP} radius="50%" />
      </div>
    );
  } else {
    const g = Math.round(size * 0.84);
    const off = (size - g) / 2;
    const u = 24 / g;
    const bevel = clamp(size * 0.018, 2, 6) * u;
    const art =
      tr === 2 ? (
        <>
          {/* The silhouette outlined in dark metal, a bright specular edge offset to the light. */}
          <g fill="none" strokeLinejoin="round" strokeLinecap="round">
            {SOLIDS[id].map((dd, i) => (
              <path key={`b${i}`} d={dd} stroke={look.metal.bevel} strokeWidth={2.4} transform={`translate(0 ${r2(bevel)})`} />
            ))}
            {SOLIDS[id].map((dd, i) => (
              <path key={`m${i}`} d={dd} stroke={`url(#${gid})`} strokeWidth={2} />
            ))}
            {SOLIDS[id].map((dd, i) => (
              <path key={`s${i}`} d={dd} stroke="#ffffff" strokeWidth={0.55} opacity={0.9} transform="translate(-0.35 -0.4)" />
            ))}
          </g>
        </>
      ) : (
        <g fill="none" strokeLinejoin="round" strokeLinecap="round">
          {paths.map((dd, i) => (
            <path key={`b${i}`} d={dd} stroke={look.metal.bevel} strokeWidth={2.9} transform={`translate(0 ${r2(bevel)})`} />
          ))}
          {paths.map((dd, i) => (
            <path key={`m${i}`} d={dd} stroke={risk ? look.accent.hex : `url(#${gid})`} strokeWidth={2.6} />
          ))}
        </g>
      );
    body = (
      <>
        <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: off, top: off, overflow: "visible", filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.5))" }}>
          <defs>
            <MetalDef id={gid} look={look} y0={2} y1={22} />
          </defs>
          {art}
        </svg>
        {sweepP >= 0 && sweepP < 1 && (
          <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: off, top: off, overflow: "visible", mixBlendMode: "screen" }}>
            <defs>
              <linearGradient id={`${gid}-sw`} gradientUnits="userSpaceOnUse" x1={-24 + sweepP * 72} y1={0} x2={-12 + sweepP * 72} y2={24}>
                <stop offset="0" stopColor="#ffffff" stopOpacity={0} />
                <stop offset="0.5" stopColor="#ffffff" stopOpacity={0.95} />
                <stop offset="1" stopColor="#ffffff" stopOpacity={0} />
              </linearGradient>
            </defs>
            <g fill="none" stroke={`url(#${gid}-sw)`} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round">
              {(tr === 2 ? SOLIDS[id] : paths).map((dd, i) => (
                <path key={i} d={dd} />
              ))}
            </g>
          </svg>
        )}
      </>
    );
  }
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <div style={{ position: "absolute", inset: 0, opacity, clipPath: clip, transform: parts.length ? parts.join(" ") : undefined }}>{body}</div>
      <Flare x={size * 0.3} y={size * 0.24} size={clamp(size * 0.3, 36, 90)} life={glint} turn={(f - land - 2) / GLINT} />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments
// ---------------------------------------------------------------------------
/** A rounded rect inset by `ins`. */
function roundRect(w: number, h: number, ins: number, R: number): string {
  const x0 = ins;
  const y0 = ins;
  const x1 = w - ins;
  const y1 = h - ins;
  const r = Math.min(R, (y1 - y0) / 2, (x1 - x0) / 2);
  return `M ${r2(x0 + r)} ${r2(y0)} H ${r2(x1 - r)} A ${r2(r)} ${r2(r)} 0 0 1 ${r2(x1)} ${r2(y0 + r)} V ${r2(y1 - r)} A ${r2(r)} ${r2(r)} 0 0 1 ${r2(x1 - r)} ${r2(y1)} H ${r2(x0 + r)} A ${r2(r)} ${r2(r)} 0 0 1 ${r2(x0)} ${r2(y1 - r)} V ${r2(y0 + r)} A ${r2(r)} ${r2(r)} 0 0 1 ${r2(x0 + r)} ${r2(y0)} Z`;
}

/** Metal strokes over their bevel: [paths in metal, paths in the accent]. */
function strokeGeom(role: OrnamentRole, v: number, w: number, h: number, salt: number): [string[], string[]] {
  switch (role) {
    case "pointer":
      return [ornamentPaths("pointer", 1, w, h, salt, 0), []];
    case "ring":
      if (v === 1) return [ornamentPaths("ring", 0, w, h, salt, 0), []];
      if (v === 0) return [[roundRect(w, h, 7, Math.max(16, 0.3 * h))], []];
      return [[roundRect(w, h, 7, Math.max(16, 0.3 * h))], [roundRect(w, h, 7 + Math.max(11, Math.min(w, h) * 0.08), Math.max(10, 0.26 * h))]];
    case "frame": {
      const p = 8;
      const m = Math.min(w, h);
      if (v === 0) {
        const a = Math.min(0.22 * m, 80);
        const corner = (x: number, y: number, sx: number, sy: number) => `M ${r2(x + sx * a)} ${r2(y)} H ${r2(x)} V ${r2(y + sy * a)}`;
        return [[corner(p, p, 1, 1), corner(w - p, p, -1, 1), corner(w - p, h - p, -1, -1), corner(p, h - p, 1, -1)], []];
      }
      if (v === 1) {
        const a = Math.min(0.1 * w, 40, FRAME_PAD + 12);
        return [[`M ${r2(p + a)} ${r2(p)} H ${r2(p)} V ${r2(h - p)} H ${r2(p + a)}`, `M ${r2(w - p - a)} ${r2(p)} H ${r2(w - p)} V ${r2(h - p)} H ${r2(w - p - a)}`], []];
      }
      return [[roundRect(w, h, p, Math.min(22, m * 0.14))], []];
    }
    default:
      return [[], []];
  }
}

export const ChromeOrnament: React.FC<OrnamentArtProps<ChromeLook>> = ({ look, role, w, h, variant, at, salt }) => {
  const k = useKit(look);
  const f = k.f;
  const v = mod(variant, ORNAMENTS[role]);
  const geom = React.useMemo(() => strokeGeom(role, v, w, h, salt), [role, v, w, h, salt]);
  if (f < at) return null;
  const p = arriveP(f, at, U + 6);
  const land = at + U + 6;
  const gid = `ch-orn-${look.metal.name}-${role}-${Math.round(h)}`;
  const wipe = p >= 1 ? undefined : `inset(-20% ${((1 - p) * 100).toFixed(2)}% -20% -20%)`;
  const sw = f >= land && f < land + SWEEP_F ? (f - land) / SWEEP_F : -1;

  if (role === "accent") {
    // Star glints: steady metal stars that flare as they land and every 60
    // frames after (one flare at a time: far under three a second).
    const m = Math.min(w, h);
    const grow = Math.min(1, (f - at + 1) / 4) * (0.6 + 0.4 * p);
    const stars: [number, number, number][] = v === 0 ? [[w / 2, h / 2, m * 0.92]] : v === 1 ? [[w * 0.42, h * 0.56, m * 0.78], [w * 0.8, h * 0.22, m * 0.34], [w * 0.16, h * 0.18, m * 0.26]] : [[w / 2, h / 2, m * 0.8]];
    const t = f - land;
    const flareAt = t < 0 ? land : land + Math.floor(t / 60) * 60;
    const life = glintLife(f, flareAt);
    return (
      <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, transform: `scale(${grow.toFixed(4)})` }}>
        {v === 2 && <div style={{ position: "absolute", left: w / 2 - m * 0.5, top: h / 2 - m * 0.5, width: m, height: m, borderRadius: "50%", background: `radial-gradient(circle, ${shade(look.accent.hex, 0.35)}66 0%, ${look.accent.hex}22 45%, ${look.accent.hex}00 70%)` }} />}
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", filter: "drop-shadow(0 3px 8px rgba(0,0,0,0.5))" }}>
          <defs>
            <MetalDef id={gid} look={look} y0={0} y1={h} />
          </defs>
          {stars.map(([x, y, z], i) => (
            <g key={i}>
              <path d={starPath(x, y + Math.max(1.5, z * 0.03), z)} fill={look.metal.bevel} />
              <path d={starPath(x, y, z)} fill={`url(#${gid})`} />
            </g>
          ))}
        </svg>
        <Flare x={stars[0][0]} y={stars[0][1]} size={stars[0][2] * 0.9} life={life} turn={(f - flareAt) / GLINT} />
      </div>
    );
  }

  if (role === "underline") {
    const bh = clamp(Math.round(h * 0.42), 10, 22);
    const y = (h - bh) / 2;
    if (v === 1) {
      const t = Math.max(5, Math.round(bh * 0.42));
      return (
        <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, clipPath: wipe }}>
          {[y - 2, y + bh - t + 2].map((yy, i) => (
            <div key={i} style={{ position: "absolute", left: 0, top: yy, width: w * (i ? 0.72 : 1), height: t, borderRadius: t / 2, background: cylinder(look, 180), boxShadow: "0 3px 8px rgba(0,0,0,0.5)" }} />
          ))}
        </div>
      );
    }
    if (v === 2) {
      // A tapered blade: full height at its start, a point at its end.
      return (
        <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, clipPath: wipe }}>
          <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.5))" }}>
            <defs>
              <MetalDef id={gid} look={look} y0={y} y1={y + bh} />
            </defs>
            <path d={`M ${r2(bh / 2)} ${r2(y + bh + 3)} H ${r2(w)} L ${r2(bh / 2)} ${r2(y + 3)} Z`} fill={look.metal.bevel} />
            <path d={`M ${r2(bh / 2)} ${r2(y)} A ${r2(bh / 2)} ${r2(bh / 2)} 0 0 0 ${r2(bh / 2)} ${r2(y + bh)} L ${r2(w)} ${r2(y + bh * 0.62)} Z`} fill={`url(#${gid})`} />
          </svg>
        </div>
      );
    }
    return (
      <div style={{ position: "absolute", left: 0, top: y, width: w, height: bh, borderRadius: bh / 2, overflow: "hidden", background: cylinder(look, 180), boxShadow: `0 ${Math.round(bh * 0.3)}px 0 ${look.metal.bevel}, 0 8px 18px rgba(0,0,0,0.5)`, clipPath: wipe }}>
        <Sweep look={look} p={sw} />
      </div>
    );
  }

  if (role === "pointer" && v !== 2) {
    // The style's fat arrow, or a run of three filled chevrons, in metal.
    const shape =
      v === 0
        ? `M ${r2(w * 0.02)} ${r2(h * 0.33)} H ${r2(w * 0.56)} V ${r2(h * 0.03)} L ${r2(w * 0.98)} ${r2(h * 0.5)} L ${r2(w * 0.56)} ${r2(h * 0.97)} V ${r2(h * 0.67)} H ${r2(w * 0.02)} Z`
        : [0, 1, 2]
            .map((i) => {
              const cw = Math.min(w / 3.4, h * 0.6);
              const x = w - cw - i * cw * 1.05;
              const t = cw * 0.42;
              return `M ${r2(x)} ${r2(h * 0.1)} H ${r2(x + t)} L ${r2(x + cw)} ${r2(h / 2)} L ${r2(x + t)} ${r2(h * 0.9)} H ${r2(x)} L ${r2(x + cw - t)} ${r2(h / 2)} Z`;
            })
            .join(" ");
    return (
      <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, clipPath: wipe }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", filter: "drop-shadow(0 6px 12px rgba(0,0,0,0.5))" }}>
          <defs>
            <MetalDef id={gid} look={look} y0={0} y1={h} />
          </defs>
          <path d={shape} fill={look.metal.bevel} transform={`translate(0 ${r2(Math.max(2, h * 0.04))})`} />
          <path d={shape} fill={`url(#${gid})`} />
        </svg>
      </div>
    );
  }

  const [a, b] = geom;
  const width = role === "frame" ? 7 : role === "ring" ? 7 : 8;
  const bev = Math.max(2, width * 0.4);
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, clipPath: wipe }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.5))" }}>
        <defs>
          <MetalDef id={gid} look={look} y0={0} y1={h} />
        </defs>
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {a.map((d, i) => (
            <path key={`b${i}`} d={d} stroke={look.metal.bevel} strokeWidth={width} transform={`translate(0 ${r2(bev)})`} />
          ))}
          {a.map((d, i) => (
            <path key={`m${i}`} d={d} stroke={`url(#${gid})`} strokeWidth={width} />
          ))}
          {a.map((d, i) => (
            <path key={`s${i}`} d={d} stroke="#ffffff" strokeOpacity={0.75} strokeWidth={Math.max(1.2, width * 0.18)} transform={`translate(0 ${r2(-width * 0.22)})`} />
          ))}
          {b.map((d, i) => (
            <path key={`a${i}`} d={d} stroke={look.accent.hex} strokeWidth={width * 0.55} />
          ))}
        </g>
      </svg>
    </div>
  );
};

export const art: StyleArt<ChromeLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.studio.center,
  Object: ChromeObject,
  Ornament: ChromeOrnament,
};
