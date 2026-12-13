// styles/instrument/art.tsx — Instrument's object library (engine/library):
// objects and ornaments drawn as the instrument panel draws — thin glowing
// lines on near-black, particles, reticles and ticks.
//
// OBJECTS, three treatments (risk in the alert colour; glow from the accent):
//   0 glow      the line icon drawn in ink with an accent glow (the film's
//               own DrawIcon, thinner glow).
//   1 particle  the object's solid (else its line art) sampled into points —
//               a small cousin of the particle hero; accent with a few ink
//               points, the brightest ones haloed.
//   2 reticle   the line icon inside a HUD reticle: a ring with four ticks
//               and four corner dots, in the HUD colour.
// ORNAMENTS (the box a scene gives is the mark's own box):
//   pointer   scan arc with a head, a leader with a chevron, three chevrons
//   ring      reticle rings: ellipse + ticks, double ring (outer dashed),
//             ring broken at the four ticks
//   underline tick ruler, a lit bar with end ticks, a dashed line with a
//             centre diamond
//   accent    blips: a dot with a ring that pings out, a crosshair, a
//             diamond target marker
//   frame     bracket frames — corner brackets, side brackets with notches,
//             corners plus edge ticks — all within FRAME_PAD
// MOTION: entrances draw (strokes draw on; particles gather), flicker (the
// shared flicker — whole on/off states, at most 3 changes a second — with an
// offset ghost while it glitches in), pop. ENTER_DUR is 7: the hook enters at
// -9, and a hook object has landed by frame 0. Idles pulse (the shared
// breathing; the reticle also pings) and none.
import React from "react";
import { useCurrentFrame } from "remotion";
import { hash } from "../../engine/rng";
import { ICONS } from "../../engine/icons";
import type { Entrance, Idle } from "../../engine/library/motion";
import { objectPose, poseTransform } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import type { ExplainerLook } from "./look";

const TREATMENTS = ["glow", "particle", "reticle"] as const;
const ENTRANCES: readonly Entrance[] = ["draw", "flicker", "pop"];
const IDLES: readonly Idle[] = ["pulse", "none"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames (the hook enters at -9, so <= 7). */
export const ENTER_DUR = 7;
/** A frame's strokes keep within this many px of its box edge. */
export const FRAME_PAD = 30;
/** Ornaments draw on over this many frames. */
const ORN_DUR = 12;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (t: number) => 1 - (1 - clamp01(t)) ** 3;
const fx = (v: number) => Number(v.toFixed(2));

// --- Particles ------------------------------------------------------------------
const MAX_PTS = 320;
const ptsCache = new Map<string, [number, number][]>();

/** Points (0..24 units) on the object's solid, else its stroked line art: a
 * jittered grid kept where the shape is — every point on the silhouette's
 * edge, about one in four inside — thinned to MAX_PTS. */
function particlesOf(id: string): [number, number][] {
  const hit = ptsCache.get(id);
  if (hit) return hit;
  if (typeof document === "undefined") return [];
  const N = 96;
  const cv = document.createElement("canvas");
  cv.width = N;
  cv.height = N;
  const ctx = cv.getContext("2d");
  if (!ctx) return [];
  ctx.setTransform(N / 24, 0, 0, N / 24, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#fff";
  const sil = SOLIDS[id];
  if (sil) for (const d of sil) ctx.fill(new Path2D(d));
  else {
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const d of ICONS[id] ?? ICONS.node) ctx.stroke(new Path2D(d));
  }
  const data = ctx.getImageData(0, 0, N, N).data;
  const all: [number, number][] = [];
  const STEP = 2.4;
  let k = 0;
  for (let y = STEP / 2; y < N; y += STEP)
    for (let x = STEP / 2; x < N; x += STEP) {
      k++;
      const jx = x + (hash(k, 3) - 0.5) * STEP * 0.8;
      const jy = y + (hash(k, 5) - 0.5) * STEP * 0.8;
      const px = Math.min(N - 1, Math.max(0, Math.round(jx)));
      const py = Math.min(N - 1, Math.max(0, Math.round(jy)));
      const at = (qx: number, qy: number) => (qx < 0 || qy < 0 || qx >= N || qy >= N ? 0 : data[(qy * N + qx) * 4 + 3]);
      if (at(px, py) <= 120) continue;
      const edge = at(px - 3, py) <= 120 || at(px + 3, py) <= 120 || at(px, py - 3) <= 120 || at(px, py + 3) <= 120;
      if (edge || hash(k, 19) < 0.26) all.push([fx((jx * 24) / N), fx((jy * 24) / N)]);
    }
  const stride = Math.max(1, all.length / MAX_PTS);
  const pts: [number, number][] = [];
  for (let i = 0; i < all.length && pts.length < MAX_PTS; i += stride) pts.push(all[Math.floor(i)]);
  ptsCache.set(id, pts);
  return pts;
}

/** Line-art paths drawn on in order (the film's DrawIcon stagger). */
const Strokes: React.FC<{ id: string; color: string; width: number; draw: number }> = ({ id, color, width, draw }) => {
  const paths = ICONS[id] ?? ICONS.node;
  return (
    <>
      {paths.map((d, i) => {
        const seg = clamp01(draw * paths.length - i * 0.6);
        if (seg <= 0) return null;
        return <path key={i} d={d} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" fill="none" pathLength={1} strokeDasharray="1" strokeDashoffset={fx(1 - seg)} />;
      })}
    </>
  );
};

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
export const InstrumentObject: React.FC<ObjectArtProps<ExplainerLook>> = ({ look, id, size, variant, at, salt, risk = false }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const pal = look.palette;
  const kind = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const land = at + ENTER_DUR;
  const pose = objectPose(kind, idle, f, at, ENTER_DUR, salt);
  if (pose.opacity <= 0) return null;
  const tr = mod(variant, TREATMENTS.length);
  const ink = risk ? pal.alert : pal.ink;
  const glow = risk ? pal.alert : pal.accent;
  const blur = Math.max(4, Math.round(size * 0.035));
  const draw = pose.draw;
  const glitching = kind === "flicker" && f < land;

  let body: React.ReactNode;
  if (tr === 1) {
    const pts = particlesOf(id);
    const gather = 1 - easeOut(draw);
    const r = 0.3;
    body = (
      <svg width={size} height={size} viewBox="0 0 24 24" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        {pts.map(([x, y], i) => {
          const a = hash(i, 7) * Math.PI * 2;
          const far = 3 + hash(i, 9) * 5;
          const cx = fx(x + Math.cos(a) * far * gather);
          const cy = fx(y + Math.sin(a) * far * gather);
          const col = hash(i, 11) < 0.14 ? pal.ink : glow;
          const big = hash(i, 13) < 0.16;
          return (
            <React.Fragment key={i}>
              {big && <circle cx={cx} cy={cy} r={r * 2.8} fill={col} opacity={0.16} />}
              <circle cx={cx} cy={cy} r={big ? r * 1.25 : r} fill={col} opacity={0.65 + 0.35 * hash(i, 17)} />
            </React.Fragment>
          );
        })}
      </svg>
    );
  } else if (tr === 2) {
    // The reticle: ring, four ticks, four corner dots; the icon inside.
    const ringDraw = easeOut(draw * 1.4);
    const ping = idle === "pulse" && f >= land ? ((f - land) % 72) / 18 : 2;
    body = (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ position: "absolute", inset: 0, overflow: "visible", filter: `drop-shadow(0 0 ${blur}px ${glow})` }}>
        <circle cx={12} cy={12} r={11.2} stroke={pal.hud} strokeWidth={0.32} pathLength={1} strokeDasharray="1" strokeDashoffset={fx(1 - ringDraw)} transform="rotate(-90 12 12)" />
        {ringDraw >= 1 &&
          [0, 90, 180, 270].map((deg) => <path key={deg} d="M12 0.4v2.2" stroke={glow} strokeWidth={0.55} strokeLinecap="round" transform={`rotate(${deg} 12 12)`} />)}
        {ringDraw >= 1 && [45, 135, 225, 315].map((deg) => <circle key={deg} cx={12} cy={1.6} r={0.32} fill={pal.hud} transform={`rotate(${deg} 12 12)`} />)}
        {ping < 1 && <circle cx={12} cy={12} r={fx(11.2 + 2 * ping)} stroke={glow} strokeWidth={0.3} opacity={fx(0.7 * (1 - ping))} />}
        <g transform="translate(12 12) scale(0.56) translate(-12 -12)">
          <Strokes id={id} color={ink} width={2.3} draw={draw} />
        </g>
      </svg>
    );
  } else {
    body = (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ position: "absolute", inset: 0, overflow: "visible", filter: `drop-shadow(0 0 ${blur}px ${glow})` }}>
        <Strokes id={id} color={ink} width={1.4} draw={draw} />
      </svg>
    );
  }

  // Glitch-in: a faint offset ghost while the flicker runs.
  const ghostX = glitching ? Math.round((hash(f, salt) - 0.5) * size * 0.08) : 0;
  return (
    <div style={{ position: "relative", width: size, height: size, opacity: pose.opacity, transform: poseTransform(pose, size) }}>
      {glitching && (
        <div style={{ position: "absolute", inset: 0, transform: `translateX(${ghostX}px)`, opacity: 0.35 }}>{body}</div>
      )}
      {body}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments
// ---------------------------------------------------------------------------
export const InstrumentOrnament: React.FC<OrnamentArtProps<ExplainerLook>> = ({ look, role, w, h, variant, at, salt: _salt }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const pal = look.palette;
  const v = mod(variant, ORNAMENTS[role]);
  const c = pal.accent;
  const q = pal.hud;
  const p = easeOut((f - at + 1) / ORN_DUR);
  const svg = (children: React.ReactNode, glow = 8) => (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" style={{ position: "absolute", left: 0, top: 0, overflow: "visible", filter: `drop-shadow(0 0 ${glow}px ${c})` }}>
      {children}
    </svg>
  );
  /** A stroke drawn on with the ornament's progress. */
  const line = (d: string, color: string, width: number, key?: React.Key, dash?: string) => (
    <path key={key} d={d} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" pathLength={dash ? undefined : 1} strokeDasharray={dash ?? "1"} strokeDashoffset={dash ? undefined : fx(1 - p)} opacity={dash ? p : 1} />
  );

  switch (role) {
    case "pointer": {
      const my = h / 2;
      const hd = Math.min(16, h * 0.4);
      if (v === 0) {
        // Scan arc: a shallow arc rising then falling into the head.
        const ex = w - 4;
        const qx = w * 0.55;
        const qy = -h * 0.35;
        // The head lies along the arc's end tangent (control point -> end).
        const ang = Math.atan2(my - qy, ex - qx);
        const wing = (da: number) => `${fx(ex - hd * Math.cos(ang + da))} ${fx(my - hd * Math.sin(ang + da))}`;
        return svg(
          <>
            {line(`M4 ${fx(h - 4)} Q${fx(qx)} ${fx(qy)} ${fx(ex)} ${fx(my)}`, c, 3)}
            {p >= 1 && line(`M${wing(-0.6)} L${fx(ex)} ${fx(my)} L${wing(0.6)}`, c, 3)}
          </>,
        );
      }
      if (v === 1)
        return svg(
          <>
            <circle cx={8} cy={my} r={5} stroke={q} strokeWidth={2} opacity={p} />
            {line(`M16 ${fx(my)} H${fx(w - 6)}`, c, 3)}
            {p >= 1 && line(`M${fx(w - 6 - hd)} ${fx(my - hd)} L${fx(w - 6)} ${fx(my)} L${fx(w - 6 - hd)} ${fx(my + hd)}`, c, 3)}
          </>,
        );
      const step = Math.min(30, w / 3.4);
      const ch = Math.min(h * 0.42, step * 0.7);
      return svg(
        <>
          {[0, 1, 2].map((i) => {
            const x = w - 6 - (2 - i) * step;
            return (
              <path key={i} d={`M${fx(x - ch)} ${fx(my - ch)} L${fx(x)} ${fx(my)} L${fx(x - ch)} ${fx(my + ch)}`} stroke={c} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" opacity={fx(clamp01(p * 3 - i) * (0.4 + 0.3 * i))} />
            );
          })}
        </>,
      );
    }
    case "ring": {
      const rx = w / 2 - 4;
      const ry = h / 2 - 4;
      const cx = w / 2;
      const cy = h / 2;
      const ell = (sx: number, sy: number) => `M${fx(cx - sx)} ${fx(cy)} A${fx(sx)} ${fx(sy)} 0 1 1 ${fx(cx + sx)} ${fx(cy)} A${fx(sx)} ${fx(sy)} 0 1 1 ${fx(cx - sx)} ${fx(cy)}`;
      const t = Math.min(14, Math.min(w, h) * 0.12);
      const ticks = p >= 1 && (
        <>
          <path d={`M${fx(cx)} ${fx(cy - ry - t / 2)} v${fx(t)}`} stroke={c} strokeWidth={3} strokeLinecap="round" />
          <path d={`M${fx(cx)} ${fx(cy + ry - t / 2)} v${fx(t)}`} stroke={c} strokeWidth={3} strokeLinecap="round" />
          <path d={`M${fx(cx - rx - t / 2)} ${fx(cy)} h${fx(t)}`} stroke={c} strokeWidth={3} strokeLinecap="round" />
          <path d={`M${fx(cx + rx - t / 2)} ${fx(cy)} h${fx(t)}`} stroke={c} strokeWidth={3} strokeLinecap="round" />
        </>
      );
      if (v === 0) return svg(<>{line(ell(rx, ry), c, 2.5)}{ticks}</>);
      if (v === 1) return svg(<>{line(ell(rx - 9, ry - 9), c, 2.5)}{line(ell(rx, ry), q, 1.6, "o", "6 7")}</>);
      // Broken at the cardinal points: four arcs.
      const g = 0.16;
      const arcs = [0, 1, 2, 3].map((i) => {
        const a0 = (i * Math.PI) / 2 + g;
        const a1 = ((i + 1) * Math.PI) / 2 - g;
        const P = (a: number) => `${fx(cx + rx * Math.cos(a))} ${fx(cy + ry * Math.sin(a))}`;
        return line(`M${P(a0)} A${fx(rx)} ${fx(ry)} 0 0 1 ${P(a1)}`, c, 2.8, i);
      });
      return svg(<>{arcs}</>);
    }
    case "underline": {
      const y = h / 2;
      if (v === 0) {
        const n = Math.max(4, Math.floor(w / 16));
        const shown = Math.ceil(p * (n + 1));
        return svg(
          <>
            {line(`M2 ${fx(y)} H${fx(w - 2)}`, c, 2.4)}
            {Array.from({ length: Math.min(shown, n + 1) }, (_, i) => {
              const x = 2 + ((w - 4) * i) / n;
              const tall = i % 4 === 0;
              return <path key={i} d={`M${fx(x)} ${fx(y)} v${tall ? -12 : -6}`} stroke={tall ? c : q} strokeWidth={2} strokeLinecap="round" />;
            })}
          </>,
          6,
        );
      }
      if (v === 1)
        return svg(
          <>
            <rect x={2} y={fx(y - 2)} width={fx(Math.max(0, (w - 4) * p))} height={4} rx={2} fill={c} />
            <path d={`M2 ${fx(y - 9)} v18`} stroke={q} strokeWidth={2} strokeLinecap="round" />
            {p >= 1 && <path d={`M${fx(w - 2)} ${fx(y - 9)} v18`} stroke={q} strokeWidth={2} strokeLinecap="round" />}
          </>,
        );
      const d = 7;
      return svg(
        <>
          {line(`M2 ${fx(y)} H${fx(w / 2 - d - 6)}`, c, 2.4, "l", "10 8")}
          {line(`M${fx(w / 2 + d + 6)} ${fx(y)} H${fx(w - 2)}`, c, 2.4, "r", "10 8")}
          <path d={`M${fx(w / 2)} ${fx(y - d)} L${fx(w / 2 + d)} ${fx(y)} L${fx(w / 2)} ${fx(y + d)} L${fx(w / 2 - d)} ${fx(y)} Z`} fill={c} opacity={p} />
        </>,
      );
    }
    case "accent": {
      const m = Math.min(w, h);
      const cx = w / 2;
      const cy = h / 2;
      if (v === 0) {
        // Blip: the dot stays; a ring pings out every 48 frames.
        const k = ((f - at) % 48) / 24;
        return svg(
          <>
            <circle cx={cx} cy={cy} r={fx(m * 0.13)} fill={c} opacity={p} />
            {k < 1 && <circle cx={cx} cy={cy} r={fx(m * (0.14 + 0.32 * k))} stroke={c} strokeWidth={2.2} opacity={fx(0.85 * (1 - k))} />}
          </>,
        );
      }
      if (v === 1) {
        const a = m * 0.42;
        const g = m * 0.12;
        return svg(
          <>
            {line(`M${fx(cx - a)} ${fx(cy)} H${fx(cx - g)} M${fx(cx + g)} ${fx(cy)} H${fx(cx + a)} M${fx(cx)} ${fx(cy - a)} V${fx(cy - g)} M${fx(cx)} ${fx(cy + g)} V${fx(cy + a)}`, c, 2.6)}
            <circle cx={cx} cy={cy} r={fx(m * 0.05)} fill={c} opacity={p} />
          </>,
        );
      }
      // A target marker: a diamond outline round a centre dot.
      const s = m * 0.38;
      return svg(
        <>
          {line(`M${fx(cx)} ${fx(cy - s)} L${fx(cx + s)} ${fx(cy)} L${fx(cx)} ${fx(cy + s)} L${fx(cx - s)} ${fx(cy)} Z`, c, 2.6)}
          <circle cx={cx} cy={cy} r={fx(m * 0.07)} fill={c} opacity={p} />
        </>,
      );
    }
    case "frame": {
      const i = 6;
      const a = Math.min(FRAME_PAD + 8, Math.min(w, h) * 0.22);
      const corners = (k: React.Key) =>
        line(
          `M${i} ${fx(i + a)} V${i} H${fx(i + a)} M${fx(w - i - a)} ${i} H${fx(w - i)} V${fx(i + a)} M${fx(w - i)} ${fx(h - i - a)} V${fx(h - i)} H${fx(w - i - a)} M${fx(i + a)} ${fx(h - i)} H${i} V${fx(h - i - a)}`,
          c,
          2.6,
          k,
        );
      if (v === 0) return svg(corners("c"));
      if (v === 1) {
        const b = Math.min(18, FRAME_PAD - i - 2);
        return svg(
          <>
            {line(`M${fx(i + b)} ${i} H${i} V${fx(h - i)} H${fx(i + b)}`, c, 2.6, "l")}
            {line(`M${fx(w - i - b)} ${i} H${fx(w - i)} V${fx(h - i)} H${fx(w - i - b)}`, c, 2.6, "r")}
            {p >= 1 && <path d={`M${i} ${fx(h / 2)} h${fx(b * 0.6)} M${fx(w - i)} ${fx(h / 2)} h${fx(-b * 0.6)}`} stroke={q} strokeWidth={2} strokeLinecap="round" />}
          </>,
        );
      }
      const n = Math.max(3, Math.floor((w - 2 * (i + a)) / 40));
      return svg(
        <>
          {corners("c")}
          {p >= 1 &&
            Array.from({ length: n }, (_, k) => {
              const x = i + a + ((w - 2 * (i + a)) * (k + 0.5)) / n;
              return <path key={k} d={`M${fx(x)} ${i} v8 M${fx(x)} ${fx(h - i)} v-8`} stroke={q} strokeWidth={1.8} strokeLinecap="round" />;
            })}
        </>,
      );
    }
  }
};

export const art: StyleArt<ExplainerLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.palette.bg,
  Object: InstrumentObject,
  Ornament: InstrumentOrnament,
};
