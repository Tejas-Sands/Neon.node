// styles/glass/art.tsx — Glass's object library (engine/library): objects and
// ornaments made of the style's own glass and light — orbs, frosted panes,
// soft blooms, hairlines — arriving like everything else here (rise, scale
// up, sharpen from a blur, on the one arrival curve) and then resting. Type
// is never touched. No backdrop-filter anywhere (headless Chrome tiles it at
// fractional scales; the style's panes never use one): "frosted" is the
// pane's own translucent fill, hairline edge and top highlight.
//
// OBJECTS, three treatments (line art from the engine's icon set):
//   0 orb     the style's glass orb with the line art inside, white-hot on
//             dark palettes, ink on light ones.
//   1 tile    a small frosted pane with a soft light behind it, the line art
//             in the accent.
//   2 bloom   the line art in ink over a soft colour bloom — no glass.
// ORNAMENTS (the box a scene gives is the mark's own box):
//   pointer   soft arrows: straight, curved, a chevron run
//   ring      soft rings: rounded loop, ellipse, double loop
//   underline light-sweep bars: a gradient bar a light crosses once, a
//             hairline with a travelling bead, a glass rod that fills
//   accent    glass chips: a chip with a lit dot, a bead orb, a chip with a
//             four-point sparkle
//   frame     pill frames: a pill hairline, its rounded corners, a double
//             pill — strokes stay within FRAME_PAD of the box edge
// MOTION: entrances pop (scales up from 0.84 while it sharpens), rise and
// slide — all the kit's enter() (opacity, 12px blur to sharp, overshoot
// under 2%); idles drift (a slow float, as the hook's orb) and pulse (the
// light behind breathes; the glass itself never scales once landed). Strokes
// draw on over two units, like the style's gauges.
import React from "react";
import { mix, rgba } from "../../engine/color";
import { ICONS } from "../../engine/icons";
import { type Entrance, type Idle, idlePose } from "../../engine/library/motion";
import { ornamentPaths, type OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp, hash } from "../../engine/rng";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { Orb, U, arrive, enter, glassEdge, glassFill, travel, useKit } from "./kit";
import { bloomAlpha, bloomColour, glowAlpha, glowColour, type GlassLook, type GlassPalette } from "./look";

const TREATMENTS = ["orb", "tile", "bloom"] as const;
const ENTRANCES: readonly Entrance[] = ["pop", "rise", "slide"];
const IDLES: readonly Idle[] = ["drift", "pulse"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames: the arrival (1 unit) and the scale's
 * settle (1.5 units). The hook needs <= 28. */
export const ENTER_DUR = Math.round(U * 1.5);
/** A frame's strokes keep within this many px of its box edge. */
export const FRAME_PAD = 30;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;

/** The entrance of an object or chip: the kit's one entrance, three ways. */
function arrival(kind: Entrance, f: number, at: number, size: number, salt: number): React.CSSProperties {
  switch (kind) {
    case "rise":
      return enter(f, at, { rise: Math.min(40, Math.round(size * 0.16)), from: 0.96, blur: 12 });
    case "slide":
      return enter(f, at, { rise: 0, x: (hash(salt, 11) < 0.5 ? -1 : 1) * Math.min(56, Math.round(size * 0.22)), from: 1, blur: 10 });
    default:
      return enter(f, at, { rise: 0, from: 0.84, blur: 12 });
  }
}

/** Line art on a 24-unit grid, drawn on to `draw` path by path. */
const Art: React.FC<{ id: string; size: number; color: string; width: number; draw: number; style?: React.CSSProperties }> = ({ id, size, color, width, draw, style }) => {
  const paths = ICONS[id] ?? ICONS.node;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ position: "absolute", overflow: "visible", ...style }}>
      {paths.map((d, i) => {
        const p = draw >= 1 ? 1 : clamp(draw * (1 + 0.25 * (paths.length - 1)) - i * 0.25);
        if (p <= 0) return null;
        return <path key={i} d={d} pathLength={1} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={p >= 1 ? undefined : `${p.toFixed(4)} 1`} />;
      })}
    </svg>
  );
};

/** A soft round light (no filter): the glow behind a tile or chip. */
const Light: React.FC<{ pal: GlassPalette; size: number; colour: string; strength: number; x: number; y: number }> = ({ pal, size, colour, strength, x, y }) => {
  const c = glowColour(pal, colour);
  const a = Math.min(1, glowAlpha(pal) * strength);
  return (
    <div
      style={{
        position: "absolute",
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        borderRadius: "50%",
        background: `radial-gradient(circle, ${rgba(c, a)} 0%, ${rgba(c, a * 0.7)} 30%, ${rgba(c, a * 0.25)} 52%, ${rgba(c, 0)} 70%)`,
        pointerEvents: "none",
      }}
    />
  );
};

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
export const GlassObject: React.FC<ObjectArtProps<GlassLook>> = ({ look, id, size, variant, at, salt, risk = false }) => {
  const k = useKit(look);
  const { pal, f } = k;
  if (f < at) return null;
  const kind = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const since = at + ENTER_DUR;
  const e = arrival(kind, f, at, size, salt);
  // Idles: a slow float, or the light behind breathing (never a scale).
  const float = idle === "drift" ? idlePose("drift", f, since, salt) : null;
  const wave = idle === "pulse" ? (idlePose("pulse", f, since, salt).scale - 1) / 0.022 : 0;
  const gain = 1 + 0.35 * wave;
  const tr = mod(variant, TREATMENTS.length);
  const tint = risk ? pal.alert : pal.accent;
  // The line art draws on inside the arrival (done before the hook's frame 0).
  const draw = travel(f, at + 3, at + 3 + U);

  let body: React.ReactNode;
  if (tr === 0) {
    const d = Math.round(size * 0.86);
    const g = Math.round(d * 0.48);
    body = (
      <div style={{ position: "absolute", left: (size - d) / 2, top: (size - d) / 2 }}>
        <Orb pal={pal} size={d} tint={tint} glow={0.7 * gain}>
          <Art id={id} size={g} color={pal.dark ? "#ffffff" : pal.ink} width={1.6} draw={draw} style={{ left: (d - g) / 2, top: (d - g) / 2 }} />
        </Orb>
      </div>
    );
  } else if (tr === 1) {
    const t = Math.round(size * 0.8);
    const r = Math.round(t * 0.26);
    const g = Math.round(t * 0.52);
    const small = size < 200;
    body = (
      <>
        <Light pal={pal} size={size * 1.5} colour={tint} strength={0.75 * gain} x={size / 2} y={size / 2} />
        <div
          style={{
            position: "absolute",
            left: (size - t) / 2,
            top: (size - t) / 2,
            width: t,
            height: t,
            boxSizing: "border-box",
            borderRadius: r,
            overflow: "hidden",
            background: glassFill(pal, risk ? "alert" : "accent", pal.glass, 0.9),
            ...glassEdge(pal, 0.2, small, risk ? "alert" : "accent"),
          }}
        />
        <Art id={id} size={g} color={tint} width={small ? 1.9 : 1.7} draw={draw} style={{ left: (size - g) / 2, top: (size - g) / 2 }} />
      </>
    );
  } else {
    // Dark palettes: the style's bloom light. Light ones: a white core in a
    // ring of the accent's glow (a white bloom alone vanishes on a pale ground).
    const core = bloomColour(pal);
    const rim = glowColour(pal, tint);
    const a = Math.min(1, bloomAlpha(pal) * (pal.dark ? 2.2 : 1.1) * gain);
    const g = Math.round(size * 0.62);
    body = (
      <>
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background: `radial-gradient(circle, ${rgba(core, a)} 0%, ${rgba(core, a * 0.8)} 22%, ${rgba(rim, pal.dark ? a * 0.6 : 0.5 * gain)} 46%, ${rgba(rim, 0)} 70%)`,
          }}
        />
        <Art id={id} size={g} color={pal.ink} width={size < 200 ? 2 : 1.8} draw={draw} style={{ left: (size - g) / 2, top: (size - g) / 2 }} />
      </>
    );
  }
  const drift = float && (float.x || float.y) ? `translate3d(${(float.x * size).toFixed(2)}px, ${(float.y * size).toFixed(2)}px, 0)` : undefined;
  return (
    <div style={{ position: "relative", width: size, height: size, transform: drift }}>
      <div style={{ position: "absolute", inset: 0, ...e }}>{body}</div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments
// ---------------------------------------------------------------------------
const r2 = (v: number) => Number(v.toFixed(2));

/** A rounded rect (a pill when R reaches half the height) inset by `ins`. */
function pill(w: number, h: number, ins: number, R: number): string {
  const x0 = ins;
  const y0 = ins;
  const x1 = w - ins;
  const y1 = h - ins;
  const r = Math.min(R, (y1 - y0) / 2, (x1 - x0) / 2);
  return `M ${r2(x0 + r)} ${r2(y0)} H ${r2(x1 - r)} A ${r2(r)} ${r2(r)} 0 0 1 ${r2(x1)} ${r2(y0 + r)} V ${r2(y1 - r)} A ${r2(r)} ${r2(r)} 0 0 1 ${r2(x1 - r)} ${r2(y1)} H ${r2(x0 + r)} A ${r2(r)} ${r2(r)} 0 0 1 ${r2(x0)} ${r2(y1 - r)} V ${r2(y0 + r)} A ${r2(r)} ${r2(r)} 0 0 1 ${r2(x0 + r)} ${r2(y0)} Z`;
}

/** Stroke ornaments: [paths in the accent, paths in the second colour]. */
function strokeGeom(role: OrnamentRole, v: number, w: number, h: number, salt: number): [string[], string[]] {
  const m = Math.min(w, h);
  switch (role) {
    case "pointer":
      return [ornamentPaths("pointer", [0, 1, 3][v], w, h, salt, 0), []];
    case "ring":
      if (v === 1) return [ornamentPaths("ring", 0, w, h, salt, 0), []];
      if (v === 0) return [[pill(w, h, 5, Math.max(14, 0.34 * h))], []];
      return [[pill(w, h, 5, Math.max(14, 0.34 * h))], [pill(w, h, 5 + Math.max(10, m * 0.07), Math.max(10, 0.3 * h))]];
    case "frame": {
      const p = 6;
      const R = Math.min(60, (h - 2 * p) / 2, FRAME_PAD + 24);
      if (v === 0) return [[pill(w, h, p, R)], []];
      if (v === 1) {
        // The four rounded corners only: each arc runs on along the top or
        // bottom, and down a side only as far as the side is straight
        // (short of its middle, so the corners never meet).
        const a = R + Math.min(0.12 * w, 48);
        const x0 = p;
        const y0 = p;
        const x1 = w - p;
        const y1 = h - p;
        const v = Math.max(R, Math.min(a, (y1 - y0) / 2 - 10));
        return [
          [
            `M ${r2(x0)} ${r2(y0 + v)} V ${r2(y0 + R)} A ${r2(R)} ${r2(R)} 0 0 1 ${r2(x0 + R)} ${r2(y0)} H ${r2(x0 + a)}`,
            `M ${r2(x1 - a)} ${r2(y0)} H ${r2(x1 - R)} A ${r2(R)} ${r2(R)} 0 0 1 ${r2(x1)} ${r2(y0 + R)} V ${r2(y0 + v)}`,
            `M ${r2(x1)} ${r2(y1 - v)} V ${r2(y1 - R)} A ${r2(R)} ${r2(R)} 0 0 1 ${r2(x1 - R)} ${r2(y1)} H ${r2(x1 - a)}`,
            `M ${r2(x0 + a)} ${r2(y1)} H ${r2(x0 + R)} A ${r2(R)} ${r2(R)} 0 0 1 ${r2(x0)} ${r2(y1 - R)} V ${r2(y1 - v)}`,
          ],
          [],
        ];
      }
      return [[pill(w, h, p, R)], [pill(w, h, p + 12, Math.max(8, R - 12))]];
    }
    default:
      return [[], []];
  }
}

/** Paths drawn as soft light: a wide faint stroke under the core. */
const SoftStroke: React.FC<{ pal: GlassPalette; paths: string[]; colour: string; width: number; draw: number }> = ({ pal, paths, colour, width, draw }) => {
  if (draw <= 0 || !paths.length) return null;
  const dash = draw >= 1 ? undefined : `${draw.toFixed(4)} 1`;
  const glow = glowColour(pal, colour);
  return (
    <>
      <g fill="none" stroke={rgba(glow, pal.dark ? 0.22 : 0.5)} strokeWidth={width * 3.4} strokeLinecap="round" strokeLinejoin="round">
        {paths.map((d, i) => (
          <path key={i} d={d} pathLength={1} strokeDasharray={dash} />
        ))}
      </g>
      <g fill="none" stroke={colour} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
        {paths.map((d, i) => (
          <path key={i} d={d} pathLength={1} strokeDasharray={dash} />
        ))}
      </g>
    </>
  );
};

/** A small frosted chip (the accent ornaments' glass). */
const chip = (pal: GlassPalette, s: number): React.CSSProperties => ({
  position: "absolute",
  boxSizing: "border-box",
  width: s,
  height: s,
  borderRadius: Math.round(s * 0.3),
  overflow: "hidden",
  background: glassFill(pal, "neutral", pal.glass, 0.9),
  ...glassEdge(pal, 0, true),
});

export const GlassOrnament: React.FC<OrnamentArtProps<GlassLook>> = ({ look, role, w, h, variant, at, salt }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const v = mod(variant, ORNAMENTS[role]);
  const geom = React.useMemo(() => strokeGeom(role, v, w, h, salt), [role, v, w, h, salt]);
  if (f < at) return null;
  const hot = pal.dark ? mix(pal.accent, "#ffffff", 0.25) : pal.accent;
  const second = pal.dark ? pal.accent2 : mix(pal.accent, pal.accent2, 0.5);
  const draw = travel(f, at, at + U * 2);

  if (role === "underline") {
    const bh = clamp(Math.round(h * 0.34), 8, 16);
    const y = (h - bh) / 2;
    if (v === 0) {
      // A gradient bar that grows from its start; one light crosses it.
      const t = travel(f, at + U, at + U * 3);
      const a = (pal.dark ? 0.7 : 0.85) * Math.sin(Math.PI * t);
      return (
        <div style={{ position: "absolute", left: 0, top: y, width: w * draw, height: bh, borderRadius: bh / 2, overflow: "hidden", background: `linear-gradient(90deg, ${pal.accent2}, ${pal.accent})`, boxShadow: `0 0 18px ${rgba(glowColour(pal, pal.accent), pal.dark ? 0.5 : 0.6)}` }}>
          {t > 0 && t < 1 && <div style={{ position: "absolute", top: 0, bottom: 0, left: w * (t * 1.3 - 0.3), width: w * 0.3, background: `linear-gradient(90deg, ${rgba("#ffffff", 0)}, ${rgba("#ffffff", a)}, ${rgba("#ffffff", 0)})` }} />}
        </div>
      );
    }
    if (v === 1) {
      // A hairline that draws on behind a lit bead.
      const bead = clamp(Math.round(h * 0.5), 12, 22);
      const x = (w - bead) * draw;
      return (
        <>
          <div style={{ position: "absolute", left: 0, top: h / 2 - 1.5, width: x + bead / 2, height: 3, borderRadius: 2, background: rgba(hot, 0.85) }} />
          <div style={{ position: "absolute", left: x, top: (h - bead) / 2, width: bead, height: bead, borderRadius: "50%", background: `radial-gradient(circle at 35% 30%, #ffffff 0%, ${hot} 55%, ${pal.accent2} 100%)`, boxShadow: `0 0 ${bead}px ${rgba(glowColour(pal, pal.accent), 0.7)}` }} />
        </>
      );
    }
    // A glass rod that fills with the accent.
    const rod = bh + 8;
    return (
      <div style={{ position: "absolute", left: 0, top: (h - rod) / 2, width: w, height: rod, borderRadius: rod / 2, overflow: "hidden", opacity: arrive(f, at, U), background: glassFill(pal, "neutral", pal.glass, 0.9), ...glassEdge(pal, 0, true) }}>
        <div style={{ position: "absolute", left: 3, top: 3, bottom: 3, width: Math.max(0, (w - 6) * travel(f, at + 4, at + 4 + U * 2)), borderRadius: (rod - 6) / 2, background: `linear-gradient(90deg, ${pal.accent2}, ${pal.accent})` }} />
      </div>
    );
  }

  if (role === "accent") {
    const s = Math.round(Math.min(w, h) * 0.86);
    const e = enter(f, at, { rise: 12, from: 0.84, blur: 8 });
    const x = (w - s) / 2;
    const y = (h - s) / 2;
    if (v === 1) {
      return (
        <div style={{ position: "absolute", left: x, top: y, ...e }}>
          <Orb pal={pal} size={s} tint={pal.accent2} glow={0.6} />
        </div>
      );
    }
    const dot = Math.round(s * 0.3);
    const sp = s * 0.5;
    const c = s / 2;
    const q = sp * 0.16;
    const star = `M ${r2(c)} ${r2(c - sp / 2)} Q ${r2(c + q)} ${r2(c - q)} ${r2(c + sp / 2)} ${r2(c)} Q ${r2(c + q)} ${r2(c + q)} ${r2(c)} ${r2(c + sp / 2)} Q ${r2(c - q)} ${r2(c + q)} ${r2(c - sp / 2)} ${r2(c)} Q ${r2(c - q)} ${r2(c - q)} ${r2(c)} ${r2(c - sp / 2)} Z`;
    return (
      <div style={{ position: "absolute", left: x, top: y, width: s, height: s, ...e }}>
        <Light pal={pal} size={s * 1.7} colour={pal.accent} strength={0.6} x={s / 2} y={s / 2} />
        <div style={{ ...chip(pal, s), left: 0, top: 0 }} />
        {v === 0 ? (
          <div style={{ position: "absolute", left: (s - dot) / 2, top: (s - dot) / 2, width: dot, height: dot, borderRadius: "50%", background: `linear-gradient(135deg, ${pal.accent}, ${pal.accent2})`, boxShadow: `0 0 ${dot}px ${rgba(glowColour(pal, pal.accent), 0.75)}` }} />
        ) : (
          <svg width={s} height={s} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
            <path d={star} fill={hot} />
          </svg>
        )}
      </div>
    );
  }

  const [a, b] = geom;
  const width = role === "frame" ? 3 : role === "ring" ? 4 : 5;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      <SoftStroke pal={pal} paths={b} colour={second} width={width * 0.7} draw={clamp(draw * 1.2 - 0.2)} />
      <SoftStroke pal={pal} paths={a} colour={hot} width={width} draw={draw} />
    </svg>
  );
};

export const art: StyleArt<GlassLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.palette.base,
  Object: GlassObject,
  Ornament: GlassOrnament,
};
