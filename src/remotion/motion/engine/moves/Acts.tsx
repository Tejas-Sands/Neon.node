// ============================================================================
// motion/engine/moves/Acts.tsx — draws the one big move inside a scene
// (acts.ts decides which, and when).
// ----------------------------------------------------------------------------
// A covering act takes the frame over for about a second, comes through an
// opening and goes back out of it; the scene underneath is untouched. A camera
// act moves the finished scene itself, words and all.
//
// GROUNDING: prints only the beat's own words, number and labels.
// Every 3D look is drawn flat (scale, skew) or on one layer: many 3D layers
// make Chrome drop their contents.
// ============================================================================
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { faceCss } from "../fonts";
import { baselineOf } from "../fx/counter";
import { ParticleMorph } from "../fx/ParticleMorph";
import { SLOT_MAIN, slotSalt, treatmentPick } from "../library/picks";
import { clamp, hash } from "../rng";
import { EASE, prog } from "../timeline";
import type { Beat, MotionStyle } from "../types";
import { CAMERA, LEAD, actAt, drumLines, lenOf, pairOf, shareOf, statOf, type Act, type ActPlan } from "./acts";
import { shards } from "./plan";
import { CX, CY, Cover, FLAT, H, Layer, OVER, Shape, Strokes, W, Word, circle, faceOf, pathsOf, px, sizeFor, type Painted } from "./parts";

interface ActProps extends Painted {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  style: MotionStyle<any>;
  beat: Beat;
  plan: ActPlan;
  salt: number;
  /** Frames since the act started. */
  t: number;
}

const cubicOut = (t: number) => 1 - (1 - t) ** 3;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------
/** The word swells from thin to its heaviest as it is said; ghosts of it above
 * and below follow a few frames behind. */
const Heavy: React.FC<ActProps> = (p) => {
  const { plan, t } = p;
  const range = faceOf(p, 0).range!;
  const size = sizeFor(p, 0, plan.word, 800, 420);
  const swell = (u: number) => {
    const k = prog(u, LEAD - 2, LEAD + 9, cubicOut) - 0.35 * prog(u, 17, 22, EASE.inOut) + 0.35 * prog(u, 22, 27, EASE.inOut);
    return Math.round(range.min + (range.max - range.min) * clamp(k));
  };
  const step = Math.max(130, size * 0.92);
  const rows = Math.min(3, Math.floor(480 / step));
  return (
    <>
      {Array.from({ length: rows }, (_, i) => i + 1).flatMap((i) =>
        [-1, 1].map((side) => (
          <Word key={i * side} {...p} text={plan.word} voice={1} size={size} y={CY + side * step * i} weight={swell(t - i * 2)} opacity={0.42 / i} transform={`translateX(${px(side * (t - 14) * 5 * (i % 2 ? 1 : -1))})`} css={{ textShadow: "none" }} />
        )),
      )}
      <Word {...p} text={plan.word} size={size} weight={swell(t)} transform={`scale(${(0.9 + 0.1 * prog(t, 0, LEAD + 4, EASE.back) + t * 0.0016).toFixed(4)})`} />
    </>
  );
};

const BANDS = 12;
/** The scene's lines on a turning drum; it slows and stops on the headline. */
const Cylinder: React.FC<ActProps> = (p) => {
  const lines = drumLines(p.beat);
  const R = 540;
  const turn = -270 * (1 - prog(p.t, 0, lenOf("cylinder") - 4, (x) => Math.sin((x * Math.PI) / 2)));
  return Array.from({ length: BANDS }, (_, i) => {
    const a = ((((i * 360) / BANDS + turn + 540) % 360) - 180) * (Math.PI / 180);
    const cos = Math.cos(a);
    if (cos < 0.06) return null;
    const text = lines[i % lines.length];
    const voice = i % 2 ? 1 : 0;
    const size = sizeFor(p, voice, text, 900, 210);
    return <Word key={i} {...p} text={text} voice={voice} size={size} y={CY + Math.sin(a) * R} opacity={cos ** 0.8} transform={`scale(${(0.82 + 0.18 * cos).toFixed(4)}, ${cos.toFixed(4)})`} />;
  });
};

const COPIES = 9;
/** The word flies in on a curve dragging copies of itself, then beats once and
 * throws them outward. */
const Echo: React.FC<ActProps> = (p) => {
  const { plan, t, salt } = p;
  const side = hash(salt, 11) < 0.5 ? -1 : 1;
  const size = sizeFor(p, 0, plan.word, 900, 460);
  const at = (u: number) => {
    const q = 1 - prog(u, -1, LEAD + 3, cubicOut);
    return `translate(${px(side * 1150 * q)}, ${px(900 * q * q)}) rotate(${(side * -42 * q).toFixed(2)}deg) scale(${(1 + 1.1 * q).toFixed(4)})`;
  };
  return (
    <>
      {Array.from({ length: COPIES }, (_, i) => COPIES - i).map((i) => {
        const beat = prog(t, 14, 27, cubicOut);
        const out = t < 14 ? 0 : beat * i;
        return <Word key={i} {...p} text={plan.word} voice={i % 2 ? 1 : 0} size={size} opacity={(t < 14 ? 0.75 : 0.75 * (1 - beat)) * (1 - i / (COPIES + 3))} transform={t < 14 ? at(t - i * 0.9) : `translateY(${px(out * 34 * (i % 2 ? 1 : -1))}) scale(${(1 + out * 0.045).toFixed(4)})`} css={{ textShadow: "none" }} />;
      })}
      <Word {...p} text={plan.word} size={size} transform={t < 14 ? at(t) : `scale(${(1 + 0.12 * Math.max(0, 1 - (t - 14) / 9) ** 2 + (t - 14) * 0.003).toFixed(4)})`} />
    </>
  );
};

/** Pieces of the style stream through the letters. */
const Texture: React.FC<ActProps> = (p) => {
  const { paint, look, plan, t, salt, beat } = p;
  const Bit = paint.Bit;
  const size = sizeFor(p, 0, plan.word, 960, 560);
  const f = faceOf(p, 0);
  const type = paint.type(look, 0, size);
  const id = `mv-tex-${beat.index}`;
  const zoom = `scale(${(1.35 - 0.35 * prog(t, 0, LEAD + 5, cubicOut) + t * 0.002).toFixed(4)})`;
  return (
    <AbsoluteFill style={{ transform: zoom, transformOrigin: `${px(CX)} ${px(CY)}` }}>
      <Word {...p} text={plan.word} size={size} />
      <svg width={0} height={0} style={{ position: "absolute" }}>
        <defs>
          <clipPath id={id} clipPathUnits="userSpaceOnUse">
            {/* The clip's own shape, never painted: Word draws the letters. */}
            <text
              x={CX}
              y={baselineOf(CY - size / 2, size, size, f.m)}
              textAnchor="middle"
              fontSize={size}
              style={{ ...faceCss(f), letterSpacing: type.track ? `${type.track}em` : undefined, whiteSpace: "pre" }}
            >
              {type.upper ? plan.word.toUpperCase() : plan.word}
            </text>
          </clipPath>
        </defs>
      </svg>
      <div style={{ position: "absolute", inset: 0, clipPath: `url(#${id})` }}>
        {Array.from({ length: 46 }, (_, i) => {
          const s = 46 + 70 * hash(salt, i + 300);
          const run = (hash(salt, i + 350) + (t / 42) * (0.6 + 0.8 * hash(salt, i + 400))) % 1;
          return (
            <div key={i} style={{ position: "absolute", left: -80 + 1240 * run, top: CY - size * 0.6 + size * 1.2 * hash(salt, i + 450), width: s, height: s, transform: `rotate(${(hash(salt, i + 500) * 360 + t * 5).toFixed(1)}deg)` }}>
              <Bit look={look} i={i} size={s} />
            </div>
          );
        })}
      </div>
      {/* The letters' own edge on top, so the pattern never eats their shape. */}
      <Word {...p} text={plan.word} size={size} css={{ ...FLAT, color: "transparent", WebkitTextStroke: `${Math.max(4, size * 0.028).toFixed(1)}px ${paint.shape(look, 0).edge}` }} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Facts
// ---------------------------------------------------------------------------
/** The dots' own box: tall enough that they rise in from below the frame. */
const SWARM_H = 2300;
/** A share: 100 dots, that many lit. Any other number: a crowd of dots that
 * gathers into it. */
const Crowd: React.FC<ActProps> = (p) => {
  const { paint, look, t, salt, beat } = p;
  const stat = statOf(beat)!;
  const share = shareOf(beat);
  if (share !== null) {
    const lit = Math.round(share);
    const pitch = 84;
    const top = 640;
    const size = sizeFor(p, 0, stat[0], 700, 330);
    return (
      <>
        <Word {...p} text={stat[0]} size={size} y={430} transform={`scale(${(0.6 + 0.4 * prog(t, 2, 10, EASE.back)).toFixed(4)})`} />
        <Layer>
          {Array.from({ length: 100 }, (_, i) => {
            const col = i % 10;
            const row = 9 - Math.floor(i / 10);
            const on = i < lit;
            const k = prog(t, 3 + row * 0.5 + hash(salt, i) * 5, 9 + row * 0.5 + hash(salt, i) * 5, EASE.back);
            const flash = on ? prog(t, 11 + (i / 100) * 9, 14 + (i / 100) * 9, EASE.back) : 0;
            const s = paint.shape(look, on && flash > 0 ? 0 : 1);
            return <Shape key={i} s={{ ...s, width: Math.min(5, s.width), drop: undefined, halo: on && flash > 0 ? s.halo?.map((h) => ({ ...h, width: h.width * 0.7 })) : undefined }} d={circle(CX + (col - 4.5) * pitch, top + row * pitch * 0.86, Math.max(0.1, (on ? 20 + 9 * flash : 17) * k))} opacity={on ? 1 : 0.55} />;
          })}
        </Layer>
      </>
    );
  }
  const face = faceOf(p, 0);
  const ink = paint.shape(look, 0).edge;
  const size = sizeFor(p, 0, stat[0], 940, stat.length > 1 ? 520 : 620);
  const y = stat.length > 1 ? CY - size * 0.24 : CY;
  const b = stat[1] ? sizeFor(p, 1, stat[1], 820, 210) : 0;
  return (
    <>
      {t < 21 ? (
        <div style={{ position: "absolute", left: 0, top: y - SWARM_H / 2, width: W, height: SWARM_H }}>
          <ParticleMorph from="" to={stat[0]} face={face.key} size={size} colors={[ink, ink]} start={p.plan.at - 3} dur={22} seed={salt} width={W} height={SWARM_H} density={Math.max(7, Math.round(size / 34))} />
        </div>
      ) : (
        <Word {...p} text={stat[0]} size={size} y={y} transform={`scale(${(1 + 0.08 * Math.max(0, 1 - (t - 21) / 6) ** 2).toFixed(4)})`} />
      )}
      {stat[1] && <Word {...p} voice={1} text={stat[1]} size={b} y={y + size * 0.42 + b * 0.75} transform={`scale(${prog(t, 14, 20, EASE.back).toFixed(4)})`} />}
    </>
  );
};

/** Two circles, area for value: the camera starts on the small one and pulls
 * back until the big one fits. */
const Scale: React.FC<ActProps> = (p) => {
  const { paint, look, t, beat } = p;
  const [small, big] = pairOf(beat)!;
  const R = 325;
  const r = R * Math.sqrt(small.value / big.value);
  // The small one, seen close: at least this big, or as it really is.
  const near = Math.max(1, 210 / r);
  const z = Math.exp(Math.log(near) * (1 - prog(t, 9, 22, EASE.inOut)));
  const q = near > 1.001 ? Math.log(z) / Math.log(near) : 1 - prog(t, 9, 22, EASE.inOut);
  // World: the big circle at the origin, the small one touching it.
  const a = (Math.PI * 3) / 4;
  const sx = Math.cos(a) * (R + r);
  const sy = Math.sin(a) * (R + r);
  const cam = [sx * q, sy * q];
  const at = (x: number, y: number): [number, number] => [CX + (x - cam[0]) * z, CY + 30 + (y - cam[1]) * z];
  const [bx, by] = at(0, 0);
  const [ax, ay] = at(sx, sy);
  const label = (text: string, voice: 0 | 1, base: number) => sizeFor(p, voice, text, 620, base);
  const sLabel = label(small.label, 1, 100);
  const bLabel = label(big.label, 0, 150);
  return (
    <>
      <Layer>
        <Shape s={paint.shape(look, 0)} d={circle(bx, by, R * z)} />
        <Shape s={paint.shape(look, 1)} d={circle(ax, ay, Math.max(4, r * z))} />
      </Layer>
      <Word {...p} voice={1} text={small.label} size={sLabel} x={Math.max(330, ax)} y={Math.min(ay + r * z + 18 + sLabel * (0.3 + 0.3 * q), H * 0.665)} transform={`scale(${(0.55 + 0.45 * q).toFixed(4)})`} />
      <Word {...p} text={big.label} size={bLabel} y={CY + 30 - R - bLabel * 0.75} transform={`scale(${prog(t, 18, 24, EASE.back).toFixed(4)})`} />
    </>
  );
};

/** The frame fills with liquid to exactly the share; the number changes ink
 * where it goes under. */
const Fill: React.FC<ActProps> = (p) => {
  const { paint, look, t, beat } = p;
  const share = shareOf(beat)!;
  const text = statOf(beat)![0];
  const rise = prog(t, 3, 19, cubicOut);
  // The slosh dies down to the true level.
  const slosh = Math.sin(t * 0.55) * 46 * Math.max(0, 1 - t / 24) * (t > 4 ? 1 : 0);
  const level = H * (1 - (share / 100) * rise) + slosh;
  const wave = (x: number) => level + Math.sin(x / 150 + t * 0.38) * 17 + Math.sin(x / 71 - t * 0.27) * 8;
  const top = Array.from({ length: 31 }, (_, i): [number, number] => [-60 + i * 40, wave(-60 + i * 40)]);
  const d = `M${top.map(([x, y]) => `${x} ${y.toFixed(1)}`).join("L")}L${W + 60} ${H + 90}L-60 ${H + 90}Z`;
  const size = sizeFor(p, 0, text, 860, 560);
  const clip = `polygon(${[...top, [W + 60, H + 90], [-60, H + 90]].map(([x, y]) => `${px(x)} ${px(y)}`).join(", ")})`;
  return (
    <>
      <Word {...p} text={text} size={size} />
      <Layer>
        <Shape s={{ ...paint.shape(look, 0), drop: undefined }} d={d} />
        {Array.from({ length: 14 }, (_, i) => {
          const y = H + 40 - ((t * (9 + 9 * hash(p.salt, i + 20)) + hash(p.salt, i) * 1500) % 1700);
          const x = 60 + 960 * hash(p.salt, i + 40);
          return y > wave(x) + 40 && <circle key={i} cx={x} cy={y} r={8 + 16 * hash(p.salt, i + 60)} fill="none" stroke={paint.on(look)} strokeWidth={5} opacity={0.45} />;
        })}
      </Layer>
      <div style={{ position: "absolute", inset: 0, clipPath: clip }}>
        <Word {...p} text={text} size={size} css={{ ...FLAT, color: paint.on(look), WebkitTextStroke: "0px transparent" }} />
      </div>
    </>
  );
};

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
/** The scene's object at `size`, centred, in the treatment the scene drew. */
const Obj: React.FC<ActProps & { size: number; x?: number; y?: number }> = ({ style, paint, look, beat, size, x = CX, y = CY }) => {
  const Art = paint.Object ?? style.art!.Object;
  const slot = slotSalt(style.kindSalt(look), beat.index, SLOT_MAIN);
  return (
    <div style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size }}>
      <Art look={look} id={beat.objects.main!} size={size} variant={treatmentPick(slot, style.art!.treatments.length)} at={-200} salt={slot} risk={beat.risk} />
    </div>
  );
};

const OBJ = 760;
/** The object flies together from its own broken pieces. */
const Assemble: React.FC<ActProps> = (p) => {
  const { t, salt } = p;
  const cells = React.useMemo(() => shards(salt, CX, CY).filter((s) => s.pts.some(([x, y]) => Math.abs(x - CX) < OBJ * 0.55 && Math.abs(y - CY) < OBJ * 0.55) || (Math.abs(s.cx - CX) < OBJ / 2 && Math.abs(s.cy - CY) < OBJ / 2)), [salt]);
  const DONE = 17;
  if (t >= DONE) return <AbsoluteFill style={{ transform: `scale(${(1 + 0.14 * Math.max(0, 1 - (t - DONE) / 8) ** 2).toFixed(4)}) rotate(${((t - DONE) * 0.25).toFixed(2)}deg)`, transformOrigin: `${px(CX)} ${px(CY)}` }}><Obj {...p} size={OBJ} /></AbsoluteFill>;
  return cells.map((s, i) => {
    const q = 1 - prog(t, i * 0.45, 8 + i * 0.55, cubicOut);
    const a = Math.atan2(s.cy - CY, s.cx - CX) + (hash(salt, i + 900) - 0.5);
    return (
      <div key={i} style={{ position: "absolute", inset: 0, transformOrigin: `${px(s.cx)} ${px(s.cy)}`, transform: `translate(${px(Math.cos(a) * 1050 * q)}, ${px(Math.sin(a) * 1250 * q)}) rotate(${((hash(salt, i + 930) - 0.5) * 420 * q).toFixed(2)}deg) scale(${(1 + 0.5 * q).toFixed(4)})` }}>
        <div style={{ position: "absolute", inset: 0, clipPath: `polygon(${s.pts.map(([x, y]) => `${px(x)} ${px(y)}`).join(", ")})` }}>
          <Obj {...p} size={OBJ} />
        </div>
      </div>
    );
  });
};

const LAYERS = 5;
/** The drawing lies down and its strokes lift apart, floor by floor. */
const Exploded: React.FC<ActProps> = (p) => {
  const { paint, look, t, beat } = p;
  const paths = pathsOf(beat.objects.main!);
  const n = Math.min(LAYERS, paths.length);
  const floors = Array.from({ length: n }, (_, i) => paths.filter((_, j) => Math.min(n - 1, Math.floor((j * n) / paths.length)) === i));
  const lie = prog(t, 3, 11, EASE.inOut) * (1 - prog(t, 25, 32, EASE.inOut));
  const open = prog(t, 8, 18, EASE.back) * (1 - prog(t, 23, 30, EASE.inOut));
  const k = 30;
  const gap = Math.min(190, 640 / n) * open;
  const turn = 45 * lie + t * 0.6 * lie;
  const s = paint.shape(look, 0);
  const plate = paint.shape(look, 1);
  // Isometric by hand: turn in the plane, then squash.
  const flat = (y: number) => `translate(${CX} ${y.toFixed(2)}) scale(1 ${(1 - 0.45 * lie).toFixed(4)}) rotate(${turn.toFixed(2)}) scale(${k}) translate(-12 -12)`;
  const yOf = (i: number) => CY + ((n - 1) / 2 - i) * gap;
  const corner = (c: number): [number, number] => {
    const a = (turn * Math.PI) / 180 + (c * Math.PI) / 2 + Math.PI / 4;
    return [CX + Math.cos(a) * 13 * Math.SQRT2 * k, Math.sin(a) * 13 * Math.SQRT2 * k * (1 - 0.45 * lie)];
  };
  return (
    <Layer>
      {open > 0.02 && [0, 1, 2, 3].map((c) => { const [x, y] = corner(c); return <line key={c} x1={x} x2={x} y1={yOf(0) + y} y2={yOf(n - 1) + y} stroke={s.edge} strokeWidth={4} strokeDasharray="4 14" strokeLinecap="round" opacity={0.7 * open} />; })}
      {floors.map((floor, i) => (
        <g key={i} transform={flat(yOf(i))}>
          {open > 0.02 && <rect x={-1} y={-1} width={26} height={26} rx={2.5} fill={plate.edge} fillOpacity={0.14 * clamp(open)} stroke={plate.edge} strokeOpacity={0.8 * clamp(open)} strokeWidth={0.14} />}
          <Strokes s={s} paths={floor} k={k} width={1.5} />
        </g>
      ))}
    </Layer>
  );
};

/** One becomes a honeycomb of them, ring by ring. */
const Swarm: React.FC<ActProps> = (p) => {
  const { t } = p;
  const pitch = 262;
  const cells = React.useMemo(() => {
    const out: { x: number; y: number; ring: number }[] = [];
    for (let q = -4; q <= 4; q++)
      for (let r = -4; r <= 4; r++) {
        const x = pitch * (q + r / 2);
        const y = pitch * 0.9 * r;
        if (Math.abs(x) < W / 2 + 60 && Math.abs(y) < 1000) out.push({ x, y, ring: Math.round(Math.hypot(x, y) / pitch) });
      }
    return out;
  }, []);
  const lead = 1 + 1.6 * (1 - prog(t, 2, 11, EASE.inOut));
  return cells.map((c, i) => {
    const k = c.ring === 0 ? prog(t, 0, 5, EASE.back) * lead : prog(t, 6 + c.ring * 2.2, 13 + c.ring * 2.2, EASE.back);
    if (k <= 0) return null;
    const bob = Math.sin(t * 0.32 - c.ring * 0.9) * 0.09;
    return (
      <div key={i} style={{ position: "absolute", inset: 0, transformOrigin: `${px(CX)} ${px(CY)}`, transform: `translate(${px(c.x * k)}, ${px(c.y * k)}) rotate(${((i % 2 ? 9 : -9) * (c.ring ? 1 : 0) + Math.sin(t * 0.2 + i) * 4).toFixed(2)}deg) scale(${(k * (1 + bob)).toFixed(4)})` }}>
        <Obj {...p} size={275} />
      </div>
    );
  });
};

// ---------------------------------------------------------------------------
// Camera
// ---------------------------------------------------------------------------
const Floating: React.FC<Painted & { salt: number; t: number; k: number; front: boolean; orbit: boolean }> = ({ paint, look, salt, t, k, front, orbit }) => {
  const Bit = paint.Bit;
  return Array.from({ length: 18 }, (_, i) => {
    const s = 34 + 60 * hash(salt, i + 610);
    let x: number, y: number, z: number;
    if (orbit) {
      const a = (i / 18) * TAU + t * 0.09;
      z = Math.sin(a);
      x = CX + Math.cos(a) * 640;
      // Round the words, never over them: behind above, in front below.
      y = CY + Math.sign(z) * 300 + z * 230 + (hash(salt, i + 650) - 0.5) * 110;
    } else {
      z = i % 3 === 0 ? 1 : -1;
      // Near ones keep to the frame's sides, clear of the words.
      const spread = hash(salt, i + 630);
      x = z > 0 ? (i % 2 ? 1010 : 70) + (spread - 0.5) * 90 : 1080 * spread - (t - 18) * 7;
      y = z > 0 ? 260 + 1350 * hash(salt, i + 650) - (t - 18) * 9 : 160 + 1250 * hash(salt, i + 650);
    }
    if (z > 0 !== front) return null;
    const g = (front ? 1.25 : 0.7) * k;
    return (
      <div key={i} style={{ position: "absolute", left: x - s / 2, top: y - s / 2, width: s, height: s, transform: `scale(${g.toFixed(4)}) rotate(${(hash(salt, i + 670) * 360 + t * 3).toFixed(1)}deg)` }}>
        <Bit look={look} i={i} size={s} />
      </div>
    );
  });
};

/** The scene becomes a card hanging in space: pushed back with its outline
 * echoing behind it, or swung past the camera. */
const Camera: React.FC<ActProps & { children: React.ReactNode }> = (p) => {
  const { paint, look, plan, t, salt, children } = p;
  const Field = paint.Field;
  const len = lenOf(plan.kind);
  const orbit = plan.kind === "orbit";
  const k = EASE.inOut(actAt(0, len, t, 10));
  const side = hash(salt, 21) < 0.5 ? -1 : 1;
  const sweep = Math.cos((t / (len - 1)) * Math.PI);
  const ry = side * (orbit ? 30 * sweep : -17 - 7 * sweep) * k;
  const rx = (orbit ? 4 : 11 + 4 * sweep) * k;
  const scale = 1 - (orbit ? 0.24 : 0.27) * k;
  const s = paint.shard(look, p.beat.index);
  const box = `M0 0H${W}V${H}H0Z`;
  const pose = (back: number) => `perspective(2200px) translate(${px(side * back * 46 * k)}, ${px(-back * 40 * k)}) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) scale(${(scale - back * 0.035 * k).toFixed(4)})`;
  const origin = `${px(CX)} ${px(CY + 90)}`;
  return (
    <AbsoluteFill style={{ isolation: "isolate" }}>
      <div style={{ position: "absolute", inset: -OVER }}>
        <Field look={look} v={(Math.floor(hash(salt, 23) * 2) + 1) % 3} />
      </div>
      <Floating {...p} k={k} front={false} orbit={orbit} />
      {!orbit && [3, 2, 1].map((back) => (
        <div key={back} style={{ position: "absolute", inset: 0, transformOrigin: origin, transform: pose(back) }}>
          <Layer><Shape s={{ ...s, drop: undefined, width: s.width * 1.4 }} d={box} opacity={1 - back * 0.22} /></Layer>
        </div>
      ))}
      <div style={{ position: "absolute", inset: 0, transformOrigin: origin, transform: pose(0) }}>
        <Layer><Shape s={s} d={box} /></Layer>
        {children}
        <Layer><path d={box} fill="none" stroke={s.edge} strokeWidth={s.width * 1.4} /></Layer>
      </div>
      <Floating {...p} k={k} front orbit={orbit} />
    </AbsoluteFill>
  );
};

const COVERS: Record<Exclude<Act, (typeof CAMERA)[number]>, React.FC<ActProps>> = { heavy: Heavy, cylinder: Cylinder, echo: Echo, texture: Texture, crowd: Crowd, scale: Scale, fill: Fill, assemble: Assemble, exploded: Exploded, swarm: Swarm };

/** The scene with its act, while the act plays. */
export const ActView: React.FC<Omit<ActProps, "t"> & { children: React.ReactNode }> = ({ children, ...rest }) => {
  const { plan, salt } = rest;
  const t = useCurrentFrame() - plan.at;
  const p = { ...rest, t };
  if (plan.kind === "depth" || plan.kind === "orbit") return <Camera {...p}>{children}</Camera>;
  const Move = COVERS[plan.kind];
  const e = EASE.inOut(actAt(0, lenOf(plan.kind), t));
  return (
    <>
      {/* Isolated: a scene's own z-index must not reach over the cover. */}
      {e < 1 && <AbsoluteFill style={{ isolation: "isolate" }}>{children}</AbsoluteFill>}
      <Cover paint={p.paint} look={p.look} e={e} salt={salt} v={Math.floor(hash(salt, 31) * 3) % 3}>
        <Move {...p} />
      </Cover>
    </>
  );
};
