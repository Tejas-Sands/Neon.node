// styles/neon/art.tsx — Neon's object library (engine/library): objects and
// ornaments bent from tube, lit like the style's own signs (glow as wide faint
// strokes under a white-hot core, no filters; bare glass when unlit), and
// powered down with the scene's signs. Type is never touched.
//
// OBJECTS, three treatments (the line art is the tube's path):
//   0 tube       one tube in one colour.
//   1 double     two tubes in two of the palette's colours, 6 px apart.
//   2 backplate  the tube on a dark acrylic backplate held by 4 screws.
// ORNAMENTS (the box a scene gives is the mark's own box; cores keep inside):
//   pointer   straight arrow, bent arrow, chevron run
//   ring      rounded loop, oval, double loop (second colour inside)
//   underline straight tube, double tube, wave
//   accent    spark (crossed rays), four-point sparkle, rays off a corner
//   frame     corner brackets, side brackets, rounded frame — cores stay
//             within FRAME_PAD of the box edge, so a block inset by
//             FRAME_PAD is never crossed
// MOTION: entrances flicker (the shared flicker: bare glass between blinks,
// at most 3 changes a second after the first 6 frames), draw (the tube bends
// on along its length), pop; idles pulse (the glow hums, the tube never
// scales) and none. Ornaments ignite like the style's frames (kit ignite).
import React from "react";
import { mix, rgba } from "../../engine/color";
import { ICONS } from "../../engine/icons";
import { type Entrance, type Idle, enterPose, idlePose } from "../../engine/library/motion";
import { ornamentPaths, type OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp, hash } from "../../engine/rng";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { U, coreAt, ignite, travel, useKit } from "./kit";
import { PLATE_ALPHA, plateOf, type NeonLook } from "./look";

const TREATMENTS = ["tube", "double", "backplate"] as const;
const ENTRANCES: readonly Entrance[] = ["flicker", "draw", "pop"];
const IDLES: readonly Idle[] = ["pulse", "none"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames (two units; the hook needs <= 24). */
export const ENTER_DUR = 18;
/** A frame's tube cores keep within this many px of its box edge. */
export const FRAME_PAD = 30;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;

/** Glow layers of a tube, as kit Tube: [width x core, alpha, layer]. */
const LAYERS: [number, number, "tube" | "core"][] = [
  [7, 0.1, "tube"],
  [3.6, 0.22, "tube"],
  [1.8, 0.75, "tube"],
  [1, 1, "core"],
];

/** Paths lit as one tube: glow layers under the core, all drawn to `draw`.
 * Units are the caller's (an svg viewBox). */
const TubeLayers: React.FC<{ look: NeonLook; paths: string[]; tube: string; width: number; i: number; gain?: number; draw?: number }> = ({ look, paths, tube, width, i, gain = 1, draw = 1 }) => {
  if (draw <= 0) return null;
  const dash = draw >= 1 ? undefined : `${draw.toFixed(4)} 1`;
  return (
    <>
      {LAYERS.map(([m, a, which], j) => {
        if (which === "tube" && i <= 0.01) return null;
        const colour = which === "core" ? coreAt(look.palette, tube, i) : rgba(tube, Math.min(1, a * i * gain));
        return (
          <g key={j} fill="none" stroke={colour} strokeWidth={width * m} strokeLinecap="round" strokeLinejoin="round">
            {paths.map((d, p) => (
              <path key={p} d={d} pathLength={1} strokeDasharray={dash} />
            ))}
          </g>
        );
      })}
    </>
  );
};

/** The palette tube an object or ornament lights in, and a second one. */
function tubesFor(look: NeonLook, salt: number, tube?: string): [string, string] {
  const all = look.palette.tubes;
  const main = tube ?? all[mod(hash(salt, 5) * 3, 3)];
  const rest = all.filter((t) => t !== main);
  return [main, rest.length ? rest[mod(hash(salt, 6) * rest.length, rest.length)] : main];
}

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
/** A library object in a size x size box. `tube` lights it in the scene's
 * colour (the Gallery leaves it to the salt). */
export const NeonObject: React.FC<ObjectArtProps<NeonLook> & { tube?: string }> = ({ look, id, size, variant, at, salt, risk = false, tube }) => {
  const k = useKit(look);
  const f = k.f;
  if (f < at) return null;
  const enter = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const entering = f < at + ENTER_DUR;
  const pose = entering ? enterPose(enter, f, at, ENTER_DUR, salt) : null;
  // The idle pulse is the glow humming, never a scale.
  const wave = idle === "pulse" && !entering ? (idlePose("pulse", f, at + ENTER_DUR, salt).scale - 1) / 0.022 : 0;
  const tr = mod(variant, TREATMENTS.length);
  const [t1, t2] = tubesFor(look, salt, risk ? look.palette.alert : tube);
  // A flicker's dark frames leave the bare glass showing (never a blank).
  const lit = pose && enter === "flicker" ? pose.opacity : 1;
  const i = lit * k.power;
  const gain = k.hum * (1 + 0.28 * wave);
  const draw = pose ? pose.draw : 1;
  const scale = pose && enter === "pop" ? pose.scale : 1;
  const opacity = pose && enter === "pop" ? pose.opacity : 1;
  const paths = ICONS[id] ?? ICONS.node;

  const plate = tr === 2;
  const g = size * (plate ? 0.58 : 0.76);
  const u = 24 / g;
  // Core weight in px, as the style's small tubes.
  const core = clamp(size * 0.028, 2.6, 6.5) * u;
  const off = (6 / 2) * u * 0.7071;
  const icon = (
    <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, overflow: "visible" }}>
      {tr === 1 ? (
        <>
          <g transform={`translate(${off.toFixed(3)} ${off.toFixed(3)})`}>
            <TubeLayers look={look} paths={paths} tube={t2} width={core * 0.85} i={i} gain={gain * 0.8} draw={clamp(draw * 1.25 - 0.25)} />
          </g>
          <g transform={`translate(${(-off).toFixed(3)} ${(-off).toFixed(3)})`}>
            <TubeLayers look={look} paths={paths} tube={t1} width={core} i={i} gain={gain} draw={draw} />
          </g>
        </>
      ) : (
        <TubeLayers look={look} paths={paths} tube={t1} width={core} i={i} gain={gain} draw={draw} />
      )}
    </svg>
  );

  let body: React.ReactNode = icon;
  if (plate) {
    const inset = size * 0.07;
    const w = size - inset * 2;
    const r = size * 0.11;
    const screw = Math.max(2.5, size * 0.024);
    const sIn = inset + size * 0.075;
    const metal = mix(look.palette.wall, "#ffffff", 0.42);
    const appear = pose && enter === "draw" ? clamp((f - at) / 6) : 1;
    body = (
      <>
        <div
          style={{
            position: "absolute",
            left: inset,
            top: inset,
            width: w,
            height: w,
            boxSizing: "border-box",
            borderRadius: r,
            background: rgba(plateOf(look.palette), PLATE_ALPHA),
            border: `2px solid ${rgba(mix(t1, "#ffffff", 0.3), 0.22 + 0.2 * i)}`,
            boxShadow: i > 0.01 ? `inset 0 0 ${Math.round(size * 0.12)}px ${rgba(t1, 0.22 * i)}` : undefined,
            opacity: appear,
          }}
        />
        <svg width={size} height={size} style={{ position: "absolute", left: 0, top: 0, opacity: appear }}>
          {[
            [sIn, sIn],
            [size - sIn, sIn],
            [sIn, size - sIn],
            [size - sIn, size - sIn],
          ].map(([x, y], j) => {
            const a = hash(salt, 30 + j) * Math.PI;
            const dx = Math.cos(a) * screw * 0.7;
            const dy = Math.sin(a) * screw * 0.7;
            return (
              <g key={j}>
                <circle cx={x} cy={y} r={screw} fill={metal} />
                <line x1={x - dx} y1={y - dy} x2={x + dx} y2={y + dy} stroke={plateOf(look.palette)} strokeWidth={Math.max(1, screw * 0.4)} strokeLinecap="round" />
              </g>
            );
          })}
        </svg>
        {icon}
      </>
    );
  }
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <div style={{ position: "absolute", inset: 0, opacity, transform: scale !== 1 ? `scale(${scale.toFixed(4)})` : undefined }}>{body}</div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments: tube paths in a w x h box
// ---------------------------------------------------------------------------
/** Core weight per role, px. */
const WEIGHT: Record<OrnamentRole, number> = { pointer: 5, ring: 4.5, underline: 5, accent: 4, frame: 4 };

const r2 = (v: number) => Number(v.toFixed(2));

/** Paths of one ornament; the second list lights in the second colour. */
function ornamentGeom(role: OrnamentRole, v: number, w: number, h: number, salt: number): [string[], string[]] {
  const m = Math.min(w, h);
  const e = WEIGHT[role];
  switch (role) {
    case "pointer":
      return [ornamentPaths("pointer", [0, 1, 3][v], w, h, salt, 0), []];
    case "ring": {
      if (v === 1) return [ornamentPaths("ring", 0, w, h, salt, 0), []];
      const loop = (ins: number) => {
        const x0 = ins;
        const y0 = ins;
        const x1 = w - ins;
        const y1 = h - ins;
        const R = Math.min((y1 - y0) / 2, (x1 - x0) / 2, Math.max(12, 0.32 * (y1 - y0)));
        return `M ${r2(x0 + R)} ${r2(y0)} H ${r2(x1 - R)} A ${r2(R)} ${r2(R)} 0 0 1 ${r2(x1)} ${r2(y0 + R)} V ${r2(y1 - R)} A ${r2(R)} ${r2(R)} 0 0 1 ${r2(x1 - R)} ${r2(y1)} H ${r2(x0 + R)} A ${r2(R)} ${r2(R)} 0 0 1 ${r2(x0)} ${r2(y1 - R)} V ${r2(y0 + R)} A ${r2(R)} ${r2(R)} 0 0 1 ${r2(x0 + R)} ${r2(y0)} Z`;
      };
      if (v === 0) return [[loop(e)], []];
      return [[loop(e)], [loop(e + Math.max(9, m * 0.06))]];
    }
    case "underline": {
      if (v === 0) return [[`M ${r2(e)} ${r2(h / 2)} H ${r2(w - e)}`], []];
      if (v === 1) {
        const [a, b] = ornamentPaths("underline", 1, w, h, salt, 0);
        return [[a], [b]];
      }
      return [ornamentPaths("underline", 2, w, h, salt, 0), []];
    }
    case "accent":
      return [ornamentPaths("accent", [2, 1, 0][v], w, h, salt, 0), []];
    case "frame": {
      const p = e + 2;
      if (v === 0) {
        const a = Math.min(0.22 * m, 90);
        const corner = (x: number, y: number, sx: number, sy: number) => `M ${r2(x + sx * a)} ${r2(y)} H ${r2(x)} V ${r2(y + sy * a)}`;
        return [[corner(p, p, 1, 1), corner(w - p, p, -1, 1), corner(w - p, h - p, -1, -1), corner(p, h - p, 1, -1)], []];
      }
      if (v === 1) {
        const a = Math.min(0.12 * w, 44, FRAME_PAD + 14);
        return [[`M ${r2(p + a)} ${r2(p)} H ${r2(p)} V ${r2(h - p)} H ${r2(p + a)}`, `M ${r2(w - p - a)} ${r2(p)} H ${r2(w - p)} V ${r2(h - p)} H ${r2(w - p - a)}`], []];
      }
      const R = Math.min(34, m * 0.2);
      return [[`M ${r2(p + R)} ${r2(p)} H ${r2(w - p - R)} A ${R} ${R} 0 0 1 ${r2(w - p)} ${r2(p + R)} V ${r2(h - p - R)} A ${R} ${R} 0 0 1 ${r2(w - p - R)} ${r2(h - p)} H ${r2(p + R)} A ${R} ${R} 0 0 1 ${r2(p)} ${r2(h - p - R)} V ${r2(p + R)} A ${R} ${R} 0 0 1 ${r2(p + R)} ${r2(p)} Z`], []];
    }
  }
}

/** The scene's one library ornament in a w x h box. `tube` lights it in the
 * colour of the mark it replaces (the Gallery leaves it to the salt). */
export const NeonOrnament: React.FC<OrnamentArtProps<NeonLook> & { tube?: string }> = ({ look, role, w, h, variant, at, salt, tube }) => {
  const k = useKit(look);
  const v = mod(variant, ORNAMENTS[role]);
  const [a, b] = React.useMemo(() => ornamentGeom(role, v, w, h, salt), [role, v, w, h, salt]);
  const [t1, t2] = tubesFor(look, salt, tube);
  const i = ignite(k.f, at, mod(salt, 997) + 3) * k.power;
  if (k.f < at) return null;
  // Accents light in place; every other mark bends on along its length.
  const draw = role === "accent" ? 1 : travel(k.f, at, at + U * 2);
  const i2 = b.length ? ignite(k.f, at + 3, mod(salt, 991) + 5) * k.power : 0;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      {b.length > 0 && <TubeLayers look={look} paths={b} tube={t2} width={WEIGHT[role] * 0.85} i={i2} draw={clamp(draw * 1.2 - 0.2)} />}
      <TubeLayers look={look} paths={a} tube={t1} width={WEIGHT[role]} i={i} draw={draw} />
    </svg>
  );
};

export const art: StyleArt<NeonLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.palette.wall,
  Object: NeonObject,
  Ornament: NeonOrnament,
};
