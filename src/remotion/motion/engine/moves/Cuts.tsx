// ============================================================================
// motion/engine/moves/Cuts.tsx — the big cuts between scenes (acts.ts decides
// which, and where).
// ----------------------------------------------------------------------------
// Three kinds. A covering cut (flood, grow, morph) hides the change behind
// paint. A window cut (match, burn) opens the live frame through the old one,
// and curl peels the old one off it. A camera cut (whip, world) moves both.
// The old frame is the style's whole Stage, frozen on the last frame before
// the change, so nothing jumps; captions stay live on top.
// ============================================================================
import React from "react";
import { AbsoluteFill, Freeze, useCurrentFrame } from "remotion";
import { IconMorph } from "../fx/IconMorph";
import { hash } from "../rng";
import { EASE, prog } from "../timeline";
import type { Beat, ShapePaint } from "../types";
import { CUT_SPAN, type BeatMoves, type Cut } from "./acts";
import { CX, CY, Cover, H, Layer, OVER, Shape, W, circle, px, type Painted } from "./parts";

const cubicOut = (t: number) => 1 - (1 - t) ** 3;
const smooth = (t: number) => t * t * (3 - 2 * t);
const poly = (l: [number, number][]) => `M${l.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;

interface CutProps extends Painted {
  from: Beat;
  to: Beat;
  salt: number;
  /** Frames from the scene change. */
  t: number;
  /** The live frame, and the last one before the change. */
  live: React.ReactNode;
  old: React.ReactNode;
}

/** Waves of paint race up the frame, one behind the other; between them they
 * cover it only at the change itself. */
const WAVES = [-9, -6, -3.5, -1, 1];
const Flood: React.FC<CutProps> = ({ paint, look, t, salt, live }) => {
  const side = hash(salt, 1) < 0.5 ? 1 : -1;
  const edge = (at: number, lag: number) => {
    const y = H + 260 - (H + 620) * prog(t, at, at + 9, smooth);
    return Array.from({ length: 25 }, (_, i): [number, number] => {
      const x = -60 + i * 50;
      return [x, y + side * (x - CX) * 0.22 + Math.sin(x / 130 + t * 0.7 + lag) * 46 + Math.sin(x / 57 - t * 0.5 + lag) * 18];
    });
  };
  const band = (a: number, b: number, k: number) => poly([...edge(a, k), ...edge(b, k + 1).reverse()]);
  return (
    <>
      {live}
      <Layer>
        {WAVES.slice(1).map((end, i) => <Shape key={i} s={{ ...paint.shape(look, i % 2 ? 0 : 1), drop: undefined }} d={band(WAVES[i], end, i)} />)}
      </Layer>
    </>
  );
};

/** The scene's bars rise to their values, then keep going until they are the
 * whole frame, and leave through the top. */
const Grow: React.FC<CutProps> = ({ paint, look, t, from, live }) => {
  const data = from.content.data;
  const max = Math.max(...data.map((d) => d.value)) || 1;
  const w = W / data.length;
  return (
    <>
      {live}
      <Layer>
        {data.map((d, i) => {
          const lag = i * 0.8;
          const tall = 1180 * (d.value / max) * prog(t, -14 + lag, -7 + lag, cubicOut);
          const top = H + 40 - tall - (H + 140 - tall) * prog(t, -6 + lag * 0.5, -0.5, EASE.in);
          const foot = H + 80 - (H + 260) * prog(t, 0.2 + lag, 8 + lag, (x) => x * x);
          return foot > top && <Shape key={i} s={{ ...paint.shape(look, i === from.leader ? 0 : 1), drop: undefined }} d={`M${(i * w - 2).toFixed(1)} ${top.toFixed(1)}h${(w + 4).toFixed(1)}V${foot.toFixed(1)}h${(-w - 4).toFixed(1)}Z`} />;
        })}
      </Layer>
    </>
  );
};

/** The old scene's object turns into the new one's. */
const Morph: React.FC<CutProps> = ({ paint, look, t, from, to, salt, live }) => {
  const [a, b] = CUT_SPAN.morph;
  const e = Math.min(prog(t, a, a + 7, EASE.inOut), 1 - prog(t, b - 8, b - 1, EASE.inOut));
  const s = paint.shape(look, 0);
  const F = useCurrentFrame();
  const icon = (color: string, width: number, key?: number) => (
    <div key={key} style={{ position: "absolute", inset: 0 }}>
      <IconMorph from={from.objects.main!} to={to.objects.main!} color={color} strokeWidth={width} start={F - t - 5} dur={13} size={700} />
    </div>
  );
  const pulse = 1 + 0.1 * Math.max(0, 1 - Math.abs(t - 7) / 5);
  return (
    <>
      {live}
      <Cover paint={paint} look={look} e={e} salt={salt} v={Math.floor(hash(salt, 3) * 3) % 3}>
        <div style={{ position: "absolute", left: CX - 350, top: CY - 350, width: 700, height: 700, transform: `rotate(${(Math.sin(((t + 5) / 13) * Math.PI) * 14).toFixed(2)}deg) scale(${pulse.toFixed(4)})` }}>
          {s.halo?.map((h, i) => icon(h.color, 1.6 + h.width / 29, i))}
          {icon(s.edge, 1.6)}
        </div>
      </Cover>
    </>
  );
};

/** The live frame seen through `d`, over a painted rim, over the old frame. */
const Window: React.FC<Painted & { d: string; rims: { d: string; i: 0 | 1 }[]; live: React.ReactNode; old: React.ReactNode }> = ({ paint, look, d, rims, live, old }) => (
  <>
    {old}
    <Layer>
      {rims.map((r, i) => <Shape key={i} s={{ ...paint.shape(look, r.i), drop: undefined }} d={r.d} />)}
    </Layer>
    <div style={{ position: "absolute", inset: 0, clipPath: `path("${d}")` }}>{live}</div>
  </>
);

/** One shape opens onto the next scene, its echoes racing ahead. */
const Match: React.FC<CutProps> = ({ paint, look, t, salt, live, old }) => {
  const kind = Math.floor(hash(salt, 5) * 4);
  const spin = (hash(salt, 6) < 0.5 ? -1 : 1) * 110;
  const shape = (u: number, grow: number) => {
    const p = prog(u, 0, 13, (x) => x ** 1.9);
    const r = Math.max(0, 90 * prog(u, -2, 2, EASE.back) + 3000 * p) + grow;
    if (kind === 0) return circle(CX, CY, r * 0.72);
    const n = kind === 1 ? 10 : kind === 2 ? 6 : 4;
    const turn = ((spin * (1 - p)) * Math.PI) / 180 - Math.PI / 2;
    return poly(Array.from({ length: n }, (_, i) => {
      const a = turn + (i / n) * Math.PI * 2;
      const k = kind === 1 && i % 2 ? 0.52 : 1;
      return [CX + Math.cos(a) * r * k, CY + Math.sin(a) * r * k];
    }));
  };
  return <Window paint={paint} look={look} live={live} old={old} d={shape(t, 0)} rims={[{ d: shape(t + 3.4, 60), i: 1 }, { d: shape(t + 2, 40), i: 0 }, { d: shape(t + 0.9, 24), i: 1 }]} />;
};

/** Holes burn through the old frame and run together. */
const Burn: React.FC<CutProps> = ({ paint, look, t, salt, live, old }) => {
  const seeds = Array.from({ length: 5 }, (_, i) => ({ x: W * (0.15 + 0.7 * hash(salt, i + 10)), y: H * ((i + 0.3 + 0.4 * hash(salt, i + 20)) / 5), at: i === 2 ? -1 : 4 * hash(salt, i + 30) }));
  const holes = (grow: number) =>
    seeds
      .map((s, i) => {
        const r = 1500 * prog(t, s.at, 16, (x) => x ** 1.7) + (t >= s.at ? 26 : 0);
        if (r <= 0) return "";
        return poly(Array.from({ length: 46 }, (_, k) => {
          const a = (k / 46) * Math.PI * 2;
          // Ragged at three sizes; the tongues keep licking as it spreads.
          const rag = 0.2 * Math.sin(a * 3 + i * 2 + t * 0.12) + 0.11 * Math.sin(a * 7 - i + t * 0.3) + 0.16 * (hash(salt + i * 50, k) - 0.5);
          const R = r * (1 + rag) + grow * (0.7 + 0.6 * hash(salt + i, k + 60));
          return [s.x + Math.cos(a) * R, s.y + Math.sin(a) * R];
        }));
      })
      .join("");
  return <Window paint={paint} look={look} live={live} old={old} d={holes(0) || "M0 0Z"} rims={[{ d: holes(58), i: 1 }, { d: holes(26), i: 0 }]} />;
};

/** The old frame is a page that rolls off from a corner. */
const Curl: React.FC<CutProps> = ({ paint, look, t, from, salt, live, old }) => {
  const side = hash(salt, 7) < 0.5 ? 1 : -1;
  const shard = paint.shard(look, from.index);
  // The back of the page is the colour behind it, where there is one.
  const s = { ...shard, fill: paint.behind?.(look) ?? shard.fill };
  // The fold runs across the frame, square to (side * 0.62, 0.785).
  const nx = side * 0.62;
  const ny = 0.785;
  const far = (Math.abs(nx) * W + ny * H) / 2;
  const roll = 330 * prog(t, 0, 6, cubicOut);
  const fold = far - (2 * far + 420) * prog(t, -1, 14, smooth);
  const at = (along: number, across: number): [number, number] => [W / 2 + nx * across - ny * along, H / 2 + ny * across + nx * along];
  const page: [number, number][] = [at(-3000, -3000), at(3000, -3000), at(3000, fold), at(-3000, fold)];
  const strip = (a: number, b: number) => poly([at(-3000, a), at(3000, a), at(3000, b), at(-3000, b)]);
  const id = "mv-curl";
  const [x1, y1] = at(0, fold - roll);
  const [x2, y2] = at(0, fold);
  return (
    <>
      {live}
      <div style={{ position: "absolute", inset: 0, clipPath: `polygon(${page.map(([x, y]) => `${px(x)} ${px(y)}`).join(", ")})` }}>{old}</div>
      <Layer>
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
            <stop offset="0" stopColor="#000" stopOpacity={0.05} />
            <stop offset="0.3" stopColor="#fff" stopOpacity={0.5} />
            <stop offset="0.62" stopColor="#000" stopOpacity={0.12} />
            <stop offset="1" stopColor="#000" stopOpacity={0.5} />
          </linearGradient>
        </defs>
        <path d={strip(fold - roll - 70, fold - roll)} fill="#000" opacity={0.18} />
        <path d={strip(fold, fold + 46)} fill="#000" opacity={0.28} />
        <Shape s={{ ...s, drop: undefined }} d={strip(fold - roll, fold)} />
        <path d={strip(fold - roll, fold)} fill={`url(#${id})`} />
      </Layer>
    </>
  );
};

/** Both frames streak sideways past the lens. */
const Whip: React.FC<CutProps> = ({ t, salt, live, old }) => {
  const side = hash(salt, 8) < 0.5 ? 1 : -1;
  const at = (u: number) => prog(u, -1, 10, (x) => (x < 0.45 ? 2.2 * x * x : 1 - (1 - x) ** 2.6 * 2.63));
  const p = at(t);
  const blur = Math.min(60, Math.abs(at(t + 0.5) - at(t - 0.5)) * 190);
  const id = `mv-whip-${Math.round(t)}`;
  const place = (x: number, node: React.ReactNode) => <div style={{ position: "absolute", left: x, top: 0, width: W, height: H, overflow: "hidden" }}>{node}</div>;
  // One strip, so the blur crosses the seam; its outer edges are made solid
  // again, or they would fade to black.
  return (
    <>
      <svg width={0} height={0} style={{ position: "absolute" }}>
        <defs>
          <filter id={id} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
            <feGaussianBlur stdDeviation={`${blur.toFixed(1)} 0`} />
            <feComponentTransfer>
              <feFuncA type="linear" slope="0" intercept="1" />
            </feComponentTransfer>
          </filter>
        </defs>
      </svg>
      <div style={{ position: "absolute", left: side > 0 ? 0 : -W, top: 0, width: W * 2, height: H, transform: `translateX(${px(-side * W * p)})`, filter: blur > 1 ? `url(#${id})` : undefined }}>
        {place(side > 0 ? 0 : W, old)}
        {place(side > 0 ? W : 0, live)}
      </div>
    </>
  );
};

/** The camera pulls back until both scenes hang in one world, crosses, and
 * drops into the next. */
const World: React.FC<CutProps> = ({ paint, look, t, from, to, salt, live, old }) => {
  const Field = paint.Field;
  const len = CUT_SPAN.world[1];
  const p = prog(t, 0, len - 1, smooth);
  const z = 1 - 0.6 * Math.sin(p * Math.PI) ** 0.9;
  const dx = (hash(salt, 8) < 0.5 ? -1 : 1) * 1240;
  const dy = (hash(salt, 9) < 0.5 ? -1 : 1) * 620;
  const card = (x: number, y: number, tilt: number, s: ShapePaint, node: React.ReactNode) => (
    <div style={{ position: "absolute", inset: 0, transform: `translate(${px((x - dx * p) * z)}, ${px((y - dy * p) * z)}) rotate(${tilt.toFixed(2)}deg) scale(${z.toFixed(4)})` }}>
      <Layer><Shape s={{ ...s, width: s.width * 3 }} d={`M0 0H${W}V${H}H0Z`} /></Layer>
      <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>{node}</div>
    </div>
  );
  return (
    <>
      <div style={{ position: "absolute", inset: -OVER }}><Field look={look} v={1} /></div>
      {card(0, 0, -7 * p, paint.shard(look, from.index), old)}
      {card(dx, dy, 7 * (1 - p), paint.shard(look, to.index), live)}
    </>
  );
};

const CUT: Record<Cut, React.FC<CutProps>> = { grow: Grow, morph: Morph, whip: Whip, world: World, match: Match, flood: Flood, curl: Curl, burn: Burn };

/** The style's Stage, with the big cut that is playing now, if any. */
export const CutStage: React.FC<Painted & { beats: Beat[]; starts: number[]; moves: BeatMoves[]; kindSalt: number; stage: (captions: React.ReactNode) => React.ReactNode; captions: React.ReactNode }> = ({ paint, look, beats, starts, moves, kindSalt, stage, captions }) => {
  const F = useCurrentFrame();
  const i = moves.findIndex(({ cut }, k) => cut !== null && F >= starts[k + 1] + CUT_SPAN[cut][0] && F < starts[k + 1] + CUT_SPAN[cut][1]);
  if (i < 0) return <>{stage(captions)}</>;
  const change = starts[i + 1];
  const Move = CUT[moves[i].cut!];
  // Isolated: a scene's own z-index must not reach over the cut.
  const old = (
    <AbsoluteFill style={{ isolation: "isolate" }}>
      <Freeze frame={change - 1}>{stage(null)}</Freeze>
    </AbsoluteFill>
  );
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Move paint={paint} look={look} from={beats[i]} to={beats[i + 1]} salt={Math.floor(hash(kindSalt, 800 + i) * 0x7fffffff)} t={F - change} live={<AbsoluteFill style={{ isolation: "isolate" }}>{stage(null)}</AbsoluteFill>} old={old} />
      <AbsoluteFill style={{ pointerEvents: "none" }}>{captions}</AbsoluteFill>
    </AbsoluteFill>
  );
};
