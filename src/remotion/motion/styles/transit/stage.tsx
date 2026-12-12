// styles/transit/stage.tsx — the Transit stage: one route diagram in world
// space that the camera travels, the train dot that leads it between
// stations, the top chrome (a strip map of every stop, or the line badge),
// and the closing recap (every scene as a tile, each on its numbered stop).
//
// World: scene i occupies a 1080x1920 rect at origins[i]. Scenes are stacked
// down the route; between two rects the line runs straight down, or makes a
// 45-degree dog-leg left or right. The route line runs down every scene's
// gutter at LINE_X, so a scene can put stations on it anywhere. Each
// connector is crossed by another line at an interchange, and unserved lines
// (ghosts) fill the gaps. Nothing but the route line itself is ever drawn
// inside a scene's rect, so nothing decorative sits under text.
//
// The cut into scene i: over TRAVEL_F frames the camera rides the connector
// from the middle of scene i-1 to the middle of scene i (travel curve). The
// train runs ahead of it on the same line and both arrive together.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import { RecapGrid, recapCells, recapOrder } from "../../engine/fx";
import { hash } from "../../engine/rng";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { activeIndex } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { ARRIVE, Badge, COL, LINE_X, TRAVEL, arrive, clamp, fitOne, kitOf, typeCss, useKit, type Kit } from "./kit";
import type { TransitLook } from "./look";

type P = [number, number];

/** Frames of a camera travel between two stations (into scene i). */
export const TRAVEL_F = 22;
/** A dog-leg's sideways run, px (the diagonal is 45 degrees). */
const LEG = 540;
/** Straight run below a scene before a dog-leg bends, and after it. */
const RUN = 160;
/** Gap between two scenes on a straight connector, px. */
const GAP = 320;
/** How far the train leads the camera at most, px along the line. */
const LEAD = 560;
/** The logo scene's terminus: the station the route ends at (scene-local y). */
export const TERMINUS_Y = Math.round((COL.top + COL.bottom) / 2);
/** Frames of the closing recap, and of the tiles landing in it. */
const RECAP = 44;
const RECAP_LAND = 30;

/** The dog-leg into scene i: 0 straight down, -1 left, 1 right. */
export function legInto(look: TransitLook, i: number): -1 | 0 | 1 {
  if (i <= 0 || look.bends === 0) return 0;
  const r = hash(look.kindSalt + 307, i);
  if (r >= (look.bends === 1 ? 0.4 : 0.75)) return 0;
  return hash(look.kindSalt + 311, i) < 0.5 ? -1 : 1;
}

export interface Geo {
  origins: P[];
  /** paths[i]: the camera anchor's path into scene i (world px); [] for 0. */
  paths: P[][];
  lens: number[];
  /** The whole route as one polyline. */
  route: P[];
  /** Interchange points, one per connector. */
  crossings: P[];
  /** Vertical band of each connector (between two scene rects). */
  bands: [number, number][];
}

const len = (pts: P[]) => pts.slice(1).reduce((s, p, j) => s + Math.hypot(p[0] - pts[j][0], p[1] - pts[j][1]), 0);

/** The point `d` px along a polyline. */
function along(pts: P[], d: number): P {
  let left = Math.max(0, d);
  for (let j = 1; j < pts.length; j++) {
    const a = pts[j - 1];
    const b = pts[j];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= seg && seg > 0) return [a[0] + ((b[0] - a[0]) * left) / seg, a[1] + ((b[1] - a[1]) * left) / seg];
    left -= seg;
  }
  return pts[pts.length - 1];
}

export function geometry(look: TransitLook, beats: Beat[]): Geo {
  const n = beats.length;
  const H = SAFE.H;
  const origins: P[] = [[0, 0]];
  const paths: P[][] = [[]];
  const crossings: P[] = [];
  const bands: [number, number][] = [];
  for (let i = 1; i < n; i++) {
    const [px, py] = origins[i - 1];
    const leg = legInto(look, i);
    const a0: P = [px + LINE_X, py + H / 2];
    let o: P;
    let path: P[];
    if (leg === 0) {
      o = [px, py + H + GAP];
      path = [a0, [o[0] + LINE_X, o[1] + H / 2]];
      crossings.push([px + LINE_X, py + H + GAP / 2]);
    } else {
      const a1: P = [px + LINE_X, py + H + RUN];
      const a2: P = [a1[0] + leg * LEG, a1[1] + LEG];
      o = [px + leg * LEG, py + H + RUN + LEG + RUN];
      path = [a0, a1, a2, [o[0] + LINE_X, o[1] + H / 2]];
      crossings.push([a1[0] + (leg * LEG) / 2, a1[1] + LEG / 2]);
    }
    bands.push([py + H, o[1]]);
    origins.push(o);
    paths.push(path);
  }
  const last = origins[n - 1] ?? [0, 0];
  const endY = beats[n - 1]?.kind === "logo" ? last[1] + TERMINUS_Y : last[1] + H + 400;
  const route: P[] = [[LINE_X, -400]];
  for (let i = 1; i < n; i++) route.push(...paths[i].slice(1, -1));
  route.push([last[0] + LINE_X, endY]);
  return { origins, paths, lens: paths.map(len), route, crossings, bands };
}

/** The camera's position (world px of the frame's top-left) at global F. */
function cameraAt(geo: Geo, starts: number[], F: number): P {
  const n = geo.origins.length;
  let i = 0;
  while (i + 1 < n && F >= starts[i + 1]) i++;
  if (i >= 1 && F < starts[i] + TRAVEL_F) {
    const u = TRAVEL(clamp((F - starts[i]) / TRAVEL_F));
    const [x, y] = along(geo.paths[i], u * geo.lens[i]);
    return [x - LINE_X, y - SAFE.H / 2];
  }
  return geo.origins[i];
}

/** The train between stations: world position and opacity (null at rest). */
function trainAt(geo: Geo, starts: number[], F: number): { at: P; alpha: number } | null {
  const n = geo.origins.length;
  let i = 0;
  while (i + 1 < n && F >= starts[i + 1]) i++;
  if (i < 1) return null;
  const t = F - starts[i];
  const fade = 8;
  if (t >= TRAVEL_F + fade) return null;
  const p = clamp(t / TRAVEL_F);
  const L = geo.lens[i];
  const d = Math.min(L, TRAVEL(p) * L + LEAD * Math.sin(Math.PI * p));
  return { at: along(geo.paths[i], d), alpha: t <= TRAVEL_F ? 1 : 1 - (t - TRAVEL_F) / fade };
}

// ---------------------------------------------------------------------------
// The map: ghosts, the crossing lines and their interchanges, the route
// ---------------------------------------------------------------------------
const pathD = (pts: P[]) => `M ${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L ")}`;

/** Diagram grid paper (the "grid" map), moving with the camera. */
const GRID = 96;
const Grid: React.FC<{ look: TransitLook; cam: P }> = ({ look, cam }) => {
  const c = look.ground.ghost;
  const t = "rgba(0,0,0,0)";
  const img = [`linear-gradient(180deg, ${t} 0px, ${t} ${GRID - 3}px, ${c} ${GRID - 3}px, ${c} ${GRID}px)`, `linear-gradient(90deg, ${t} 0px, ${t} ${GRID - 3}px, ${c} ${GRID - 3}px, ${c} ${GRID}px)`];
  const pos = `${(-cam[0]).toFixed(1)}px ${(-cam[1]).toFixed(1)}px`;
  return <AbsoluteFill style={{ backgroundImage: img.join(", "), backgroundSize: `${GRID}px ${GRID}px, ${GRID}px ${GRID}px`, backgroundPosition: `${pos}, ${pos}` }} />;
};

const MapLayer: React.FC<{ look: TransitLook; geo: Geo; cam: P }> = ({ look, geo, cam }) => {
  const w = look.lineW;
  const white = look.ground.dark ? look.ground.bg : "#ffffff";
  const art = React.useMemo(() => {
    const ghosts: string[] = [];
    const cross: string[] = [];
    if (look.map === "ghost") {
      // A ghost network behind every scene: a level line, a 45-degree line
      // and an upright one per scene, all unserved.
      geo.origins.forEach(([ox, oy], i) => {
        const gy = oy + SAFE.H * (0.2 + hash(look.kindSalt + 431, i) * 0.6);
        ghosts.push(pathD([[ox - 1700, gy], [ox + SAFE.W + 1700, gy]]));
        const gx = ox + 380 + hash(look.kindSalt + 433, i) * 560;
        const s = hash(look.kindSalt + 439, i) < 0.5 ? -1 : 1;
        ghosts.push(pathD([[gx - s * 1200, oy - 1200 + SAFE.H / 2], [gx + s * 1200, oy + 1200 + SAFE.H / 2]]));
        const vx = ox + 300 + hash(look.kindSalt + 443, i) * 640;
        ghosts.push(pathD([[vx, oy - 200], [vx, oy + SAFE.H + 200]]));
      });
    }
    geo.crossings.forEach(([cx, cy], j) => {
      const [top, bottom] = geo.bands[j];
      // The crossing line: straight across the band at the interchange.
      cross.push(pathD([[cx - 1700, cy], [cx + 1700, cy]]));
      // Ghosts: a 45-degree line and a level one, clipped to the band.
      const s = hash(look.kindSalt + 401, j) < 0.5 ? -1 : 1;
      const gx = cx + s * (260 + hash(look.kindSalt + 409, j) * 300);
      const y0 = top + 40;
      const y1 = bottom - 40;
      ghosts.push(pathD([[gx - (y1 - y0) / 2, y0], [gx + (y1 - y0) / 2, y1]]));
      const gy = top + (bottom - top) * (0.25 + hash(look.kindSalt + 419, j) * 0.15);
      if (Math.abs(gy - cy) > 90) ghosts.push(pathD([[cx - 1700, gy], [cx + 1700, gy]]));
    });
    return { ghosts, cross, route: pathD(geo.route) };
  }, [geo, look.kindSalt, look.map]);
  return (
    <svg width={SAFE.W} height={SAFE.H} style={{ position: "absolute", inset: 0 }}>
      <g transform={`translate(${(-cam[0]).toFixed(1)} ${(-cam[1]).toFixed(1)})`}>
        {art.ghosts.map((d, j) => (
          <path key={`g${j}`} d={d} fill="none" stroke={look.ground.ghost} strokeWidth={w * 0.8} strokeLinecap="round" />
        ))}
        {art.cross.map((d, j) => (
          <path key={`c${j}`} d={d} fill="none" stroke={look.route2.line} strokeWidth={w * 0.85} strokeLinecap="round" />
        ))}
        <path d={art.route} fill="none" stroke={look.route.line} strokeWidth={w} strokeLinejoin="round" strokeLinecap="butt" />
        {geo.crossings.map(([cx, cy], j) => (
          <rect key={`x${j}`} x={cx - w * 1.4} y={cy - w * 1.05} width={w * 2.8} height={w * 2.1} rx={w * 1.05} fill={white} stroke={look.ground.ink} strokeWidth={Math.max(5, w * 0.34)} />
        ))}
        {geo.route.length > 1 && (() => {
          // The terminus: a bar across the end of the line (logo endings).
          const [ex, ey] = geo.route[geo.route.length - 1];
          return <rect x={ex - w * 1.6} y={ey - w * 0.5} width={w * 3.2} height={w} fill={look.route.line} />;
        })()}
      </g>
    </svg>
  );
};

const Train: React.FC<{ look: TransitLook; at: P; alpha: number; cam: P }> = ({ look, at, alpha, cam }) => {
  const r = Math.round(look.lineW * 1.05);
  const white = look.ground.dark ? look.ground.bg : "#ffffff";
  return (
    <svg width={SAFE.W} height={SAFE.H} style={{ position: "absolute", inset: 0, opacity: alpha }}>
      <circle cx={at[0] - cam[0]} cy={at[1] - cam[1]} r={r + 10} fill={rgba(look.route.line, 0.22)} />
      <circle cx={at[0] - cam[0]} cy={at[1] - cam[1]} r={r} fill={look.ground.ink} stroke={white} strokeWidth={Math.max(5, look.lineW * 0.32)} />
    </svg>
  );
};

// ---------------------------------------------------------------------------
// Cuts: every scene rides with the world
// ---------------------------------------------------------------------------
const makeWrap = (geo: Geo, starts: number[]): React.FC<SceneWrapProps> => {
  const Wrap: React.FC<SceneWrapProps> = ({ index, children }) => {
    const f = useCurrentFrame();
    const cam = cameraAt(geo, starts, starts[index] + f);
    const o = geo.origins[index];
    const dx = o[0] - cam[0];
    const dy = o[1] - cam[1];
    if (Math.abs(dx) >= SAFE.W + 40 || Math.abs(dy) >= SAFE.H + 40) return null;
    return <AbsoluteFill style={dx || dy ? { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)` } : undefined}>{children}</AbsoluteFill>;
  };
  return Wrap;
};

/** Whether the closing recap plays, and from which frame: only over the
 * outro (the logo beat), never over the story's own narration, and only
 * once the channel name has been on screen for a while. */
export function recapFrom(beats: Beat[], starts: number[]): number | null {
  const n = beats.length;
  if (n < 4 || beats[n - 1].kind !== "logo") return null;
  const from = Math.max(starts[n - 1] + 40, starts[n] - RECAP);
  return starts[n] - from >= RECAP_LAND + 8 ? from : null;
}

// ---------------------------------------------------------------------------
// Chrome: the channel name and either a strip map of every stop (the one
// above a train's doors) or the line badge carrying the scene index
// ---------------------------------------------------------------------------
const CHROME_Y = 174;

const Chrome: React.FC<{ look: TransitLook; beats: Beat[]; starts: number[] }> = ({ look, beats, starts }) => {
  const k = useKit(look);
  const n = beats.length;
  const active = activeIndex(starts, k.f);
  const white = look.ground.dark ? look.ground.bg : "#ffffff";
  const strip = look.chrome === "strip" && n > 1 && n <= 14;
  const name = fitOne(k, "display", CHANNEL_NAME, 380, 34);
  const pad2 = (v: number) => String(v).padStart(2, "0");
  const BADGE = 30;
  // The badge sits on the line; with the strip map the name does instead.
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: CHROME_Y - 30, height: 60, pointerEvents: "none" }}>
      {!strip && (
        <div style={{ position: "absolute", left: LINE_X, top: 30, transform: "translate(-50%, -50%)" }}>
          <Badge k={k} text={pad2(active + 1)} size={BADGE} at={-100} />
        </div>
      )}
      {strip && (
        <svg width={44} height={44} style={{ position: "absolute", left: LINE_X - 22, top: 8 }}>
          <circle cx={22} cy={22} r={look.lineW * 0.8} fill={white} stroke={k.ink} strokeWidth={Math.max(5, look.lineW * 0.3)} />
        </svg>
      )}
      <div style={{ position: "absolute", left: COL.x, top: 30 - (name.size * name.spec.lh) / 2, ...typeCss(name.spec, name.size), color: k.ink }}>{name.text}</div>
      {strip && <StripMap k={k} n={n} active={active} starts={starts} />}
    </div>
  );
};

/** The strip map: n stops on a line, the ones passed filled, the train on
 * the current one (it slides along as the camera travels). */
const StripMap: React.FC<{ k: Kit; n: number; active: number; starts: number[] }> = ({ k, n, active, starts }) => {
  const look = k.look;
  const W = Math.min(380, 46 * (n - 1));
  const step = W / (n - 1);
  const r = 9;
  const x0 = SAFE.W - SAFE.railRight - W;
  const t = active >= 1 ? ARRIVE(clamp((k.f - starts[active]) / TRAVEL_F)) : 1;
  const trainX = (active - 1 + t) * step;
  const white = look.ground.dark ? look.ground.bg : "#ffffff";
  return (
    <svg width={W + 40} height={60} style={{ position: "absolute", left: x0 - 20, top: 0 }}>
      <line x1={20} y1={30} x2={20 + W} y2={30} stroke={k.accent} strokeWidth={10} />
      {Array.from({ length: n }, (_, j) => (
        <circle key={j} cx={20 + j * step} cy={30} r={r} fill={j <= active ? k.accent : white} stroke={j <= active ? white : k.ink} strokeWidth={3} />
      ))}
      <circle cx={20 + Math.max(0, trainX)} cy={30} r={15} fill={k.ink} stroke={white} strokeWidth={5} />
    </svg>
  );
};

/** The recap's stop badges: each tile gets its scene's number as it lands. */
const RecapStops: React.FC<{ look: TransitLook; n: number; at: number; layout: "strip" | "bento" }> = ({ look, n, at, layout }) => {
  const F = useCurrentFrame();
  const k = kitOf(look, F);
  const cells = recapCells(n, layout, 26);
  const order = recapOrder(n);
  const step = RECAP_LAND / n;
  const size = Math.max(18, Math.min(30, Math.round(cells[1]?.w ?? 120) / 6));
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {cells.map((c, i) => {
        const land = at + order.indexOf(i) * step + 4;
        const s = arrive(F, land, 8);
        if (s <= 0) return null;
        return (
          <div key={i} style={{ position: "absolute", left: c.x - size * 0.5, top: c.y - size * 0.5, transform: `scale(${s.toFixed(3)})` }}>
            <Badge k={k} text={String(i + 1).padStart(2, "0")} size={size} at={-100} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

export const Stage: React.FC<StageProps<TransitLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const F = useCurrentFrame();
  const geo = React.useMemo(() => geometry(look, beats), [look, beats]);
  const Wrap = React.useMemo(() => makeWrap(geo, starts), [geo, starts]);
  const cam = cameraAt(geo, starts, F);
  const train = trainAt(geo, starts, F);
  const recapAt = recapFrom(beats, starts);
  const layout = beats.length <= 6 ? "strip" : "bento";
  return (
    <AbsoluteFill style={{ backgroundColor: look.ground.bg, overflow: "hidden" }}>
      {look.map === "grid" && <Grid look={look} cam={cam} />}
      <MapLayer look={look} geo={geo} cam={cam} />
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={TRAVEL_F} Wrap={Wrap} />
      {train && <Train look={look} at={train.at} alpha={train.alpha} cam={cam} />}
      {recapAt !== null && F >= recapAt && (
        <>
          <RecapGrid beats={beats} starts={starts} renderScene={renderScene} at={recapAt} dur={RECAP_LAND} layout={layout} gap={26} radius={10} ground={look.ground.bg} />
          <RecapStops look={look} n={beats.length} at={recapAt} layout={layout} />
        </>
      )}
      {(recapAt === null || F < recapAt) && <Chrome look={look} beats={beats} starts={starts} />}
      {captions}
    </AbsoluteFill>
  );
};
