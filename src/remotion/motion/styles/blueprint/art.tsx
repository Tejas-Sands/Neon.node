// styles/blueprint/art.tsx — Blueprint's object library (engine/library):
// objects drafted on the sheet and ornaments taken from the drawing's own
// annotation — leaders, callout rings, dimension lines, registration marks,
// rulers. Strokes only (plus hatching); NO numerals anywhere — a dimension
// here is always unnumbered. Type is never touched.
//
// OBJECTS, three treatments (line code: ink = object lines, accent =
// annotation, line = construction; risk draws the object in the alert red):
//   0 outline   the object's solid as an outline (else its line art), with
//               dash-dot centre lines through it that overrun its bounds.
//   1 exploded  the line art's parts start pulled apart along an axis and
//               assemble onto it; held assembled on the dash-dot axis with a
//               centre cross.
//   2 section   the solid cross-hatched inside its outline (else the line
//               art over a hatched section disc).
// ORNAMENTS (the box a scene gives is the mark's own box):
//   pointer   leaders: straight with a tail dot, dog-leg, curved
//   ring      callout rings: an ellipse, a hidden-line ellipse on a centre
//             line, a detail ring (ellipse + inner construction ring)
//   underline dimension lines (unnumbered): a dimension, a tick ruler on a
//             base line, a centre line between two crosses
//   accent    registration marks: a target, a centring mark (filled
//             quadrants), a datum triangle
//   frame     rulers along the top and bottom, crop marks, a construction
//             frame ticked along its edges — all within FRAME_PAD
// MOTION (the style's one curve, no overshoot): entrances draw (strokes draw
// on, hatching follows), slide (assemble: the parts — or the whole object —
// slide into place), wipe (a left-to-right plot wipe); idles none (the
// style's hold) and drift (the shared drift, slow).
import React from "react";
import { useCurrentFrame } from "remotion";
import { ICONS } from "../../engine/icons";
import type { Entrance, Idle } from "../../engine/library/motion";
import { idlePose, poseTransform } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp } from "../../engine/rng";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { Cross, DASH, Dim, RegMark, Ruler, Term, UNIT, W, pr } from "./kit";
import type { BlueprintLook } from "./look";

const TREATMENTS = ["outline", "exploded", "section"] as const;
const ENTRANCES: readonly Entrance[] = ["draw", "slide", "wipe"];
const IDLES: readonly Idle[] = ["none", "drift"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames: a long outline draws in 2 units (the
 * hook needs <= 46). */
export const ENTER_DUR = UNIT * 2;
/** A frame's strokes keep within this many px of its box edge. */
export const FRAME_PAD = 30;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;
const r2 = (v: number) => Number(v.toFixed(2));
/** A dash pattern given in px, rescaled into the 24-unit grid. */
const dashIn = (dash: string, k: number) =>
  dash
    .split(" ")
    .map((d) => r2(Number(d) * k))
    .join(" ");

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
export const BlueprintObject: React.FC<ObjectArtProps<BlueprintLook>> = ({ look, id, size, variant, at, salt, risk = false }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const p = look.palette;
  const kind = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const land = at + ENTER_DUR;
  const e = pr(f, at, ENTER_DUR);
  const tr = mod(variant, TREATMENTS.length);
  const sil = SOLIDS[id];
  const parts = ICONS[id] ?? ICONS.node;
  const ink = risk ? p.alert : p.ink;
  const k = 24 / size;
  // Draw: strokes draw on; otherwise they are whole from the first frame.
  const t = kind === "draw" ? e : 1;
  const hatchO = kind === "draw" ? clamp((e - 0.6) / 0.4) : e > 0 ? 1 : 0;
  const stroke = (d: string, i: number, w: number, c: string, extra?: React.SVGProps<SVGPathElement>) => (
    <path key={i} d={d} pathLength={1} strokeDasharray={t >= 1 ? undefined : "1 1"} strokeDashoffset={t >= 1 ? undefined : 1 - t} stroke={c} strokeWidth={r2(w * k)} strokeLinecap="round" strokeLinejoin="round" fill="none" {...extra} />
  );
  const hid = `bpObjHatch-${p.name}-${risk ? "r" : "a"}`;
  const hatchDef = (
    <defs>
      <pattern id={hid} width={r2(14 * k)} height={r2(14 * k)} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1={0} y1={0} x2={0} y2={r2(14 * k)} stroke={risk ? p.alert : p.accent} strokeWidth={r2(2.5 * k)} opacity={0.75} />
      </pattern>
    </defs>
  );
  const centre = (len: number, key: string, ang = 0) => {
    const a = (ang * Math.PI) / 180;
    const dx = Math.cos(a) * len;
    const dy = Math.sin(a) * len;
    return <line key={key} x1={r2(12 - dx * t)} y1={r2(12 - dy * t)} x2={r2(12 + dx * t)} y2={r2(12 + dy * t)} stroke={p.accent} strokeWidth={r2(W.hair * k)} strokeDasharray={dashIn(DASH.centre, k)} strokeDashoffset={r2(-f * 0.3 * k)} />;
  };

  let body: React.ReactNode;
  if (tr === 1) {
    // Exploded: parts slide along the axis onto their places.
    const ax: [number, number] = look.flip ? [-0.87, -0.5] : [0.87, -0.5];
    const n = parts.length;
    // Kept small: the parts stay near the box while they assemble.
    const spread = 24 * (n >= 4 ? 0.12 : 0.16) * (1 - e);
    const slot = (i: number) => (n === 1 ? 0.5 : i - (n - 1) / 2);
    const axA = Math.atan2(ax[1], ax[0]) * (180 / Math.PI);
    body = (
      <>
        {centre(13, "ax", axA)}
        {e < 1 && (
          <g opacity={0.5 * (1 - e)}>
            {parts.map((d, i) => (
              <path key={i} d={d} stroke={p.line} strokeWidth={r2(1.5 * k)} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            ))}
          </g>
        )}
        {parts.map((d, i) =>
          stroke(d, i, W.med, ink, spread ? { transform: `translate(${r2(ax[0] * spread * slot(i))} ${r2(ax[1] * spread * slot(i))})` } : undefined),
        )}
        {e >= 1 && <Cross x={12} y={12} s={r2(12 * k)} c={p.accent} w={r2(W.hair * k)} t={pr(f, land, UNIT)} />}
      </>
    );
  } else if (tr === 2) {
    body = sil ? (
      <>
        {hatchDef}
        <g opacity={hatchO}>
          {sil.map((d, i) => (
            <path key={i} d={d} fill={`url(#${hid})`} />
          ))}
        </g>
        {sil.map((d, i) => stroke(d, i, W.med, ink))}
      </>
    ) : (
      <>
        {hatchDef}
        <circle cx={12} cy={12} r={10.5} fill={`url(#${hid})`} opacity={hatchO * 0.8} />
        <circle cx={12} cy={12} r={10.5} stroke={risk ? p.alert : p.accent} strokeWidth={r2(W.hair * k)} fill="none" opacity={hatchO} />
        {parts.map((d, i) => stroke(d, i, W.obj, ink))}
      </>
    );
  } else {
    body = (
      <>
        {centre(13, "h", 0)}
        {centre(13, "v", 90)}
        {(sil ?? parts).map((d, i) => stroke(d, i, W.med, ink))}
      </>
    );
  }

  // Slide (assemble) moves the whole drawing in unless its parts assemble
  // themselves; wipe plots it left to right.
  const pose = f >= land ? poseTransform(idlePose(idle, f, land, salt), size) : "none";
  let style: React.CSSProperties = {};
  if (f < land) {
    if (kind === "slide" && tr !== 1) style = { transform: `translateX(${r2(-(1 - e) * size * 0.3)}px)`, opacity: clamp(e * 3) };
    else if (kind === "wipe") style = { clipPath: `inset(-12% ${r2((1 - e) * 112)}% -12% -12%)` };
  } else if (pose !== "none") style = { transform: pose };
  return (
    <div style={{ position: "relative", width: size, height: size, ...style }}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        {body}
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments
// ---------------------------------------------------------------------------
const ellipseD = (cx: number, cy: number, rx: number, ry: number) => `M${r2(cx - rx)} ${r2(cy)}A${r2(rx)} ${r2(ry)} 0 1 1 ${r2(cx + rx)} ${r2(cy)}A${r2(rx)} ${r2(ry)} 0 1 1 ${r2(cx - rx)} ${r2(cy)}Z`;

export const BlueprintOrnament: React.FC<OrnamentArtProps<BlueprintLook>> = ({ look, role, w, h, variant, at, salt: _salt }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const v = mod(variant, ORNAMENTS[role]);
  const p = look.palette;
  const t = pr(f, at, UNIT * 1.5);
  const draw = (d: string, c: string, sw: number, key: React.Key, extra?: React.SVGProps<SVGPathElement>) => (
    <path key={key} d={d} pathLength={1} strokeDasharray={t >= 1 ? undefined : "1 1"} strokeDashoffset={t >= 1 ? undefined : 1 - t} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none" {...extra} />
  );
  const svg = (children: React.ReactNode) => (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      {children}
    </svg>
  );
  const head = clamp((t - 0.8) * 5);

  switch (role) {
    case "pointer": {
      const tipX = w - 2;
      if (v === 0) {
        const y = h / 2;
        return svg(
          <>
            {draw(`M${r2(10)} ${r2(y)}H${r2(tipX)}`, p.accent, W.thin, 0)}
            <circle cx={6} cy={r2(y)} r={5} fill={p.accent} opacity={clamp(t * 4)} />
            <Term x={tipX} y={y} ang={0} kind="arrow" c={p.accent} t={head} />
          </>,
        );
      }
      if (v === 1) {
        const y0 = h * 0.8;
        const y1 = h * 0.24;
        const xa = w * 0.42;
        const ang = (Math.atan2(y1 - y0, tipX - xa) * 180) / Math.PI;
        return svg(
          <>
            {draw(`M2 ${r2(y0)}H${r2(xa)}L${r2(tipX)} ${r2(y1)}`, p.accent, W.thin, 0)}
            <Term x={tipX} y={y1} ang={ang} kind="arrow" c={p.accent} t={head} />
          </>,
        );
      }
      const y0 = h * 0.82;
      const y1 = h * 0.42;
      return svg(
        <>
          {draw(`M2 ${r2(y0)}C${r2(w * 0.45)} ${r2(y0 + h * 0.1)} ${r2(w * 0.6)} ${r2(y1)} ${r2(tipX)} ${r2(y1)}`, p.accent, W.thin, 0)}
          <Term x={tipX} y={y1} ang={0} kind="arrow" c={p.accent} t={head} />
        </>,
      );
    }
    case "ring": {
      const ins = W.thin + 2;
      const rx = w / 2 - ins;
      const ry = h / 2 - ins;
      if (v === 0) return svg(draw(ellipseD(w / 2, h / 2, rx, ry), p.accent, W.thin, 0));
      if (v === 1) {
        const ov = Math.min(14, ins + 10);
        return svg(
          <>
            <path d={ellipseD(w / 2, h / 2, rx, ry)} stroke={p.accent} strokeWidth={W.thin} strokeDasharray={DASH.hidden} opacity={t} />
            <line x1={r2(w / 2 - (rx + ov) * t)} y1={r2(h / 2)} x2={r2(w / 2 + (rx + ov) * t)} y2={r2(h / 2)} stroke={p.accent} strokeWidth={W.hair} strokeDasharray={DASH.centre} strokeDashoffset={r2(-f * 0.35)} />
          </>,
        );
      }
      return svg(
        <>
          {draw(ellipseD(w / 2, h / 2, rx, ry), p.accent, W.thin, 0)}
          {draw(ellipseD(w / 2, h / 2, Math.max(4, rx - 12), Math.max(4, ry - 12)), p.line, 1.5, 1)}
        </>,
      );
    }
    case "underline": {
      const y = h / 2;
      if (v === 0) return svg(<Dim x1={2} y1={y} x2={w - 2} y2={y} t={t} te={t} ext={Math.max(0, h / 2 - 4)} side={-1} overrun={6} c={p.accent} end={look.dimEnd} />);
      if (v === 1) {
        return svg(
          <>
            {draw(`M0 ${r2(y - 6)}H${r2(w)}`, p.accent, W.thin, 0)}
            <Ruler x={0} y={y - 6} len={w} t={t} c={p.accent} step={18} h={6} />
          </>,
        );
      }
      return svg(
        <>
          <line x1={r2(18)} y1={y} x2={r2(18 + (w - 36) * t)} y2={y} stroke={p.accent} strokeWidth={W.hair + 0.5} strokeDasharray={DASH.centre} strokeDashoffset={r2(-f * 0.35)} />
          <Cross x={8} y={y} s={8} c={p.accent} t={clamp(t * 3)} w={W.hair + 0.5} />
          <Cross x={w - 8} y={y} s={8} c={p.accent} t={head} w={W.hair + 0.5} />
        </>,
      );
    }
    case "accent": {
      const m = Math.min(w, h);
      const cx = w / 2;
      const cy = h / 2;
      if (v === 0) return svg(<RegMark x={cx} y={cy} r={m * 0.28} c={p.accent} t={t} w={W.hair + 0.5} />);
      if (v === 1) {
        const r = m * 0.3;
        return svg(
          <>
            <path d={`M${r2(cx)} ${r2(cy)}L${r2(cx + r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 0 1 ${r2(cx)} ${r2(cy + r)}Z M${r2(cx)} ${r2(cy)}L${r2(cx - r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 0 1 ${r2(cx)} ${r2(cy - r)}Z`} fill={p.accent} opacity={head} />
            {draw(ellipseD(cx, cy, r, r), p.accent, W.hair + 0.5, 0)}
            <Cross x={cx} y={cy} s={r * 1.5} c={p.accent} t={t} w={W.hair + 0.5} />
          </>,
        );
      }
      // A datum triangle on a short base, with its stem.
      const s = m * 0.36;
      return svg(
        <>
          {draw(`M${r2(cx - s * 1.1)} ${r2(cy + s * 0.55)}H${r2(cx + s * 1.1)}`, p.accent, W.thin, 0)}
          <path d={`M${r2(cx - s * 0.62)} ${r2(cy + s * 0.55)}L${r2(cx)} ${r2(cy - s * 0.45)}L${r2(cx + s * 0.62)} ${r2(cy + s * 0.55)}Z`} fill={p.accent} opacity={head} />
          {draw(`M${r2(cx)} ${r2(cy - s * 0.45)}V${r2(cy - s * 1.1)}`, p.accent, W.hair + 0.5, 1)}
        </>,
      );
    }
    case "frame": {
      const ins = 6;
      if (v === 0) {
        return svg(
          <>
            {draw(`M${ins} ${ins}H${r2(w - ins)}`, p.accent, W.hair, 0)}
            {draw(`M${ins} ${r2(h - ins)}H${r2(w - ins)}`, p.accent, W.hair, 1)}
            <Ruler x={ins} y={ins} len={w - ins * 2} t={t} c={p.accent} step={20} h={6} />
            <Ruler x={ins} y={h - ins} len={w - ins * 2} t={t} c={p.accent} step={20} h={6} up />
          </>,
        );
      }
      if (v === 1) {
        // Crop marks: two short lines per corner that stop short of it.
        const a = Math.min(22, FRAME_PAD - ins);
        const g = 6;
        const d = [
          `M${ins} ${ins + g}V${ins + g + a}M${ins + g} ${ins}H${ins + g + a}`,
          `M${r2(w - ins)} ${ins + g}V${ins + g + a}M${r2(w - ins - g)} ${ins}H${r2(w - ins - g - a)}`,
          `M${r2(w - ins)} ${r2(h - ins - g)}V${r2(h - ins - g - a)}M${r2(w - ins - g)} ${r2(h - ins)}H${r2(w - ins - g - a)}`,
          `M${ins} ${r2(h - ins - g)}V${r2(h - ins - g - a)}M${ins + g} ${r2(h - ins)}H${ins + g + a}`,
        ];
        return svg(<>{d.map((x, i) => draw(x, p.accent, W.thin, i, { strokeLinecap: "butt" }))}</>);
      }
      // A construction frame ticked along its edges.
      const step = 40;
      let ticks = "";
      for (let x = ins + step; x < w - ins - 4; x += step) ticks += `M${r2(x)} ${ins}v8M${r2(x)} ${r2(h - ins)}v-8`;
      for (let y = ins + step; y < h - ins - 4; y += step) ticks += `M${ins} ${r2(y)}h8M${r2(w - ins)} ${r2(y)}h-8`;
      return svg(
        <>
          {draw(`M${ins} ${ins}H${r2(w - ins)}V${r2(h - ins)}H${ins}Z`, p.accent, W.hair, 0)}
          <path d={ticks} stroke={p.accent} strokeWidth={W.hair} opacity={head} />
        </>,
      );
    }
  }
};

export const art: StyleArt<BlueprintLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.palette.bg,
  Object: BlueprintObject,
  Ornament: BlueprintOrnament,
};

