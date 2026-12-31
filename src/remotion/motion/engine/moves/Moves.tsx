// ============================================================================
// motion/engine/moves/Moves.tsx — draws the big moves around a finished scene.
// ----------------------------------------------------------------------------
// A scene is a pure function of the frame, so a move may draw it several
// times: cut into shards, torn in two, dived into. The scene's own code never
// knows. A style brings only its paint (StyleMoves): what a shard, a piece of
// debris and a giant number look like in its world.
//
// Outside a move's window the plain scene is drawn, once.
// ============================================================================
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { SLOT_MAIN, slotSalt, treatmentPick } from "../library/picks";
import { clamp, hash } from "../rng";
import { EASE, prog } from "../timeline";
import type { Beat, MotionStyle, StyleMoves } from "../types";
import { ActView } from "./Acts";
import { lenOf, type ActPlan } from "./acts";
import { useHeadline, type Headline } from "./headline";
import { CY, H, OVER, W, Word, px, sizeFor } from "./parts";
import { HANG, KICK, OPEN_AT, OPEN_LAND, SLAM_DROP, heroNumber, kickAt, partAt, shards, type Opener } from "./plan";


export interface MovesProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  style: MotionStyle<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  look: any;
  beat: Beat;
  opener: Opener | null;
  act: ActPlan | null;
  /** Scene-local frame of the spoken hit, -1 for none. */
  hit: number;
  children: React.ReactNode;
}

/** Debris thrown out from (x, y) at frame `at`, gone after `life` frames. */
const Debris: React.FC<{ paint: StyleMoves<unknown>; look: unknown; salt: number; at: number; life: number; n: number; reach: number; x: number; y: number }> = ({ paint, look, salt, at, life, n, reach, x, y }) => {
  const f = useCurrentFrame();
  const t = (f - at) / life;
  if (t < 0 || t >= 1) return null;
  const out = EASE.out(t);
  const Bit = paint.Bit;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: n }, (_, i) => {
        const a = ((i + hash(salt, i)) / n) * Math.PI * 2;
        // From a ring round the centre, never a clump on it.
        const r = 150 + (reach - 150) * (0.45 + 0.55 * hash(salt, i + 40)) * out;
        const size = 26 + 46 * hash(salt, i + 80);
        // Bits point along their flight and drop a little at the end.
        const deg = (a * 180) / Math.PI + (hash(salt, i + 120) - 0.5) * 220 * t;
        return (
          <div key={i} style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, transform: `translate(${px(Math.cos(a) * r)}, ${px(Math.sin(a) * r * 1.15 + 130 * t * t)}) rotate(${deg.toFixed(1)}deg) scale(${(1 - t ** 3).toFixed(3)})` }}>
            <Bit look={look} i={i} size={size} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** One piece of the scene: its polygon, on the style's shard, moved. */
const Piece: React.FC<{ paint: StyleMoves<unknown>; look: unknown; pts: [number, number][]; open: number; transform: string; origin: string; children: React.ReactNode }> = ({ paint, look, pts, open, transform, origin, children }) => {
  const s = paint.shard(look, 0); // only the hook breaks
  const list = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const seen = clamp(open * 5);
  return (
    <div style={{ position: "absolute", inset: 0, transform, transformOrigin: origin }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        {s.drop && <polygon points={list} fill={s.drop.color} transform={`translate(${s.drop.dx * seen} ${s.drop.dy * seen})`} opacity={seen} />}
        {s.halo?.map((h, i) => <polygon key={i} points={list} fill="none" stroke={h.color} strokeWidth={h.width} strokeLinejoin="round" opacity={seen} />)}
        {/* Over a coloured gap a piece at rest must still be solid. */}
        <polygon points={list} fill={s.fill} fillOpacity={paint.behind ? 1 : seen} />
      </svg>
      <div style={{ position: "absolute", inset: 0, clipPath: `polygon(${pts.map(([x, y]) => `${px(x)} ${px(y)}`).join(", ")})` }}>{children}</div>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <polygon points={list} fill="none" stroke={s.edge} strokeWidth={s.width} strokeLinejoin="round" opacity={seen} />
      </svg>
    </div>
  );
};

const Behind: React.FC<{ color?: string }> = ({ color }) => (color ? <AbsoluteFill style={{ backgroundColor: color }} /> : null);

type Open = Omit<MovesProps, "hit" | "opener" | "act"> & { paint: StyleMoves<unknown>; at: Headline; salt: number; p: number };

const Shatter: React.FC<Open> = ({ paint, look, at, salt, children }) => {
  const f = useCurrentFrame();
  const list = React.useMemo(() => shards(salt, at.x, at.y), [salt, at.x, at.y]);
  return (
    <>
      <Behind color={paint.behind?.(look)} />
      {list.map((s, i) => {
        const p = Math.min(partAt("shatter", f - s.lag), partAt("shatter", f + s.lead));
        // The tilt is drawn flat (cosine and shear). A real 3D transform gives
        // every shard its own full-frame layer, and Chrome then drops some of
        // their contents.
        const rad = (deg: number) => (deg * p * Math.PI) / 180;
        const z = 1 + (s.scale - 1) * p;
        return (
          <Piece
            key={i}
            paint={paint}
            look={look}
            pts={s.pts}
            open={p}
            origin={`${px(s.cx)} ${px(s.cy)}`}
            transform={`translate(${px(s.dx * p)}, ${px(s.dy * p)}) rotate(${((s.rot + s.spin * (f - OPEN_AT)) * p).toFixed(3)}deg) skewX(${(s.rx * 0.22 * p).toFixed(3)}deg) scale(${(z * Math.cos(rad(s.ry))).toFixed(4)}, ${(z * Math.cos(rad(s.rx))).toFixed(4)})`}
          >
            {children}
          </Piece>
        );
      })}
      <Debris paint={paint} look={look} salt={salt} at={OPEN_AT} life={24} n={20} reach={900} x={at.x} y={at.y} />
    </>
  );
};

/** Size the object bursts out at, px. */
const BURST = 640;

const Burst: React.FC<Open> = ({ style, paint, look, beat, at, salt, p, children }) => {
  const f = useCurrentFrame();
  // A torn line across the frame through the headline.
  const tear = React.useMemo(() => Array.from({ length: 14 }, (_, i): [number, number] => [-300 + (1680 * i) / 13, at.y + (hash(salt, i + 7) - 0.5) * 110]), [salt, at.y]);
  const Obj = paint.Object ?? style.art?.Object;
  const id = beat.objects.main;
  const slot = slotSalt(style.kindSalt(look), beat.index, SLOT_MAIN);
  const grow = prog(f, OPEN_AT, OPEN_AT + 9, EASE.back);
  // Then it flies past the camera, and the page is whole behind it.
  const exit = prog(f, 21, OPEN_LAND.burst - 1, EASE.in);
  return (
    <>
      <Behind color={paint.behind?.(look)} />
      <Piece paint={paint} look={look} pts={[[-300, -400], [W + 300, -400], ...[...tear].reverse()]} open={p} origin={`${px(at.x)} ${px(at.y)}`} transform={`translate(0px, ${px(-250 * p)}) rotate(${(-5 * p).toFixed(2)}deg)`}>
        {children}
      </Piece>
      <Piece paint={paint} look={look} pts={[...tear, [W + 300, H + 400], [-300, H + 400]]} open={p} origin={`${px(at.x)} ${px(at.y)}`} transform={`translate(0px, ${px(270 * p)}) rotate(${(4 * p).toFixed(2)}deg)`}>
        {children}
      </Piece>
      <Debris paint={paint} look={look} salt={salt} at={OPEN_AT} life={20} n={20} reach={820} x={W / 2} y={at.y} />
      {Obj && id && (
        <div
          style={{
            position: "absolute",
            left: W / 2 - BURST / 2,
            top: at.y - BURST / 2,
            width: BURST,
            height: BURST,
            transform: `rotate(${(-28 * (1 - grow) + 7 * prog(f, OPEN_AT + 9, 24, EASE.linear)).toFixed(2)}deg) scale(${(0.05 + 0.95 * grow + 7 * exit).toFixed(4)})`,
          }}
        >
          <Obj look={look} id={id} size={BURST} variant={treatmentPick(slot, style.art!.treatments.length)} at={-200} salt={slot} risk={beat.risk} />
        </div>
      )}
    </>
  );
};

const Crash: React.FC<Open> = ({ paint, look, at, salt, p, children }) => {
  const { x, y, r } = at.hole;
  // Even in log scale, until the hole covers the frame.
  const s = Math.exp(Math.log((W * 1.4) / Math.max(1, r)) * p);
  const spin = (hash(salt, 5) < 0.5 ? -1 : 1) * 38 * p;
  return (
    <>
      <AbsoluteFill style={{ transformOrigin: `${px(x)} ${px(y)}`, transform: `translate(${px((W / 2 - x) * p)}, ${px((H / 2 - y) * p)}) rotate(${spin.toFixed(2)}deg) scale(${s.toFixed(4)})` }}>{children}</AbsoluteFill>
      <Debris paint={paint} look={look} salt={salt} at={16} life={22} n={24} reach={1100} x={W / 2} y={H * 0.45} />
    </>
  );
};

/** A number over the frame, its word under it. `pop`: the word's scale as it
 * lands, 0 = not yet. */
export const Stat: React.FC<{ paint: StyleMoves<unknown>; look: unknown; lines: string[]; pop: number }> = ({ paint, look, lines, pop }) => {
  const p = { paint, look };
  const a = sizeFor(p, 0, lines[0], 880, lines.length > 1 ? 620 : 720);
  if (lines.length < 2) return <Word {...p} text={lines[0]} size={a} />;
  const b = sizeFor(p, 1, lines[1], 860, 250);
  // The pair is centred on the column as one block.
  const top = CY - (a * 0.8 + b) / 2;
  return (
    <>
      <Word {...p} text={lines[0]} size={a} y={top + a * 0.4} />
      {pop > 0 && <Word {...p} voice={1} text={lines[1]} size={b} y={top + a * 0.8 + b * 0.6} transform={pop === 1 ? "" : `scale(${pop.toFixed(4)})`} />}
    </>
  );
};

const Slam: React.FC<Open> = ({ paint, look, beat, at, p, children }) => {
  const f = useCurrentFrame();
  const landed = OPEN_AT + 4;
  const lines = heroNumber(beat) ?? [];
  // A second line lands on its own, with its own jolt.
  const second = landed + 6;
  const jolt = (kickAt(f, landed) + (lines.length > 1 ? 0.7 * kickAt(f, second) : 0)) * Math.sin(f * 2.6) * 26;
  // In from past the camera, a slow push while it holds, then down into the
  // headline (q: 1 -> 0, picking up at the size the push reached).
  const drop = f >= SLAM_DROP;
  const q = p / (1 + HANG);
  const scale = f <= landed ? 1 + (1 - p) * 3.2 : drop ? (1 + HANG / 2) * q : 1 + (p - 1) / 2;
  return (
    <>
      <AbsoluteFill style={{ isolation: "isolate" }}>{children}</AbsoluteFill>
      <AbsoluteFill style={{ transformOrigin: !drop ? "50% 41%" : `${px(at.x)} ${px(at.y)}`, transform: `translate(${px(jolt)}, ${px(-jolt * 0.6)}) scale(${scale.toFixed(4)}) rotate(${drop ? ((1 - q) * -14).toFixed(2) : 0}deg)` }}>
        <div style={{ position: "absolute", inset: -OVER }}>
          <paint.Field look={look} v={0} />
        </div>
        <Stat paint={paint} look={look} lines={lines} pop={f < second - 3 ? 0 : 1 + 1.4 * (1 - prog(f, second - 3, second, EASE.in))} />
      </AbsoluteFill>
    </>
  );
};

const OPEN: Record<Opener, React.FC<Open>> = { shatter: Shatter, burst: Burst, crash: Crash, slam: Slam };

/** The scene at rest, or kicked: a small punch in, debris behind the type. */
const Kicked: React.FC<{ paint: StyleMoves<unknown>; look: unknown; salt: number; at: number; x: number; y: number; big?: boolean; children: React.ReactNode }> = ({ paint, look, salt, at, x, y, big, children }) => {
  const k = kickAt(useCurrentFrame(), at);
  return (
    <>
      {at >= 0 && <Debris paint={paint} look={look} salt={salt + 1} at={at} life={KICK} n={big ? 18 : 12} reach={big ? 860 : 700} x={x} y={y} />}
      <AbsoluteFill style={k > 0 ? { transform: `scale(${(1 + (big ? 0.09 : 0.055) * k).toFixed(5)})`, transformOrigin: `${px(x)} ${px(y)}` } : undefined}>{children}</AbsoluteFill>
    </>
  );
};

const Opening: React.FC<MovesProps & { paint: StyleMoves<unknown>; opener: Opener; salt: number }> = (props) => {
  const { paint, look, beat, opener, hit, salt, children } = props;
  const f = useCurrentFrame();
  const ref = React.useRef<HTMLDivElement>(null);
  const at = useHeadline(ref, beat.content.head);
  const p = partAt(opener, f);
  const Move = OPEN[opener];
  if (!at) return <AbsoluteFill ref={ref}>{children}</AbsoluteFill>;
  // The opener's own landing until its kick is over, then the spoken hit.
  const land = OPEN_LAND[opener];
  if (p > 0) return <Move {...props} paint={paint} at={at} salt={salt} p={p} />;
  return (
    <Kicked paint={paint} look={look} salt={salt} at={f < land + KICK ? land : hit} x={at.x} y={at.y} big={f < land + KICK}>
      {children}
    </Kicked>
  );
};

export const Moves: React.FC<MovesProps> = (props) => {
  const { style, look, beat, opener, act, hit, children } = props;
  const f = useCurrentFrame();
  const paint = style.moves as StyleMoves<unknown> | undefined;
  if (!paint) return <>{children}</>;
  const salt = Math.floor(hash(style.kindSalt(look), 700 + beat.index) * 0x7fffffff);
  if (opener) return <Opening {...props} paint={paint} opener={opener} salt={salt} />;
  if (act && f >= act.at && f < act.at + lenOf(act.kind))
    return (
      <ActView style={style} paint={paint} look={look} beat={beat} plan={act} salt={salt}>
        {children}
      </ActView>
    );
  return (
    <Kicked paint={paint} look={look} salt={salt} at={hit} x={W / 2} y={H * 0.41}>
      {children}
    </Kicked>
  );
};
