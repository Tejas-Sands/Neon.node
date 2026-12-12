// styles/neon/stage.tsx — the Neon stage: the wall (brick, concrete or tile),
// the wet floor that reflects the signs, the power cuts and the top chrome.
//
// Reflection: each sign's wash throws a pool of its light on the floor just
// under the horizon (kit.tsx Wash), under fine wet streaks. (Not
// -webkit-box-reflect: it tiles at render scales under 1, and the pipeline
// renders at 0.75 on its standard preset.)
//
// Cuts: no tail. A scene's signs stutter off over its last POWER frames and
// the next scene's tubes ignite (power down/up); or, out of a scene whose
// headline has a counter, the camera dives through that counter while the
// sign powers down (engine/fx ZoomThroughWrap). Either way the frame is
// never flooded with light: at most one dimming per cut.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import { ZoomThroughWrap, useCounterTarget } from "../../engine/fx";
import { hash } from "../../engine/rng";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { activeIndex } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { EASE } from "../../engine/timeline";
import { DiveContext, HORIZON, PowerContext, clamp, coreAt, fitOne, glowShadow, ignite, powerAt, typeCss, useKit } from "./kit";
import type { CutKind, NeonLook, NeonPalette } from "./look";
import { counterSpecOf } from "./layout";

/** Frames of a dive through a counter. */
const ZOOM = 12;

// ---------------------------------------------------------------------------
// The wall
// ---------------------------------------------------------------------------
const Brick: React.FC<{ pal: NeonPalette; id: string }> = ({ pal, id }) => {
  const W = 156;
  const H = 52;
  const g = 7;
  return (
    <svg width={SAFE.W} height={HORIZON} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <pattern id={id} width={W} height={H * 2} patternUnits="userSpaceOnUse">
          <rect width={W} height={H * 2} fill={pal.seam} />
          <rect x={g / 2} y={g / 2} width={W - g} height={H - g} rx={3} fill={pal.wall2} />
          <rect x={-W / 2 + g / 2} y={H + g / 2} width={W - g} height={H - g} rx={3} fill={pal.wall2} />
          <rect x={W / 2 + g / 2} y={H + g / 2} width={W - g} height={H - g} rx={3} fill={pal.wall2} />
          <rect x={g / 2} y={g / 2} width={W - g} height={2} fill={rgba("#ffffff", 0.025)} />
          <rect x={W / 2 + g / 2} y={H + g / 2} width={W - g} height={2} fill={rgba("#ffffff", 0.025)} />
        </pattern>
      </defs>
      <rect width={SAFE.W} height={HORIZON} fill={`url(#${id})`} />
    </svg>
  );
};

const Tile: React.FC<{ pal: NeonPalette; id: string }> = ({ pal, id }) => {
  const S = 108;
  const g = 5;
  return (
    <svg width={SAFE.W} height={HORIZON} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity={0.05} />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity={0} />
        </linearGradient>
        <pattern id={id} width={S} height={S} patternUnits="userSpaceOnUse" x={-20}>
          <rect width={S} height={S} fill={pal.seam} />
          <rect x={g / 2} y={g / 2} width={S - g} height={S - g} rx={4} fill={pal.wall2} />
          <rect x={g / 2} y={g / 2} width={S - g} height={S - g} rx={4} fill={`url(#${id}-sheen)`} />
        </pattern>
      </defs>
      <rect width={SAFE.W} height={HORIZON} fill={`url(#${id})`} />
    </svg>
  );
};

const Concrete: React.FC<{ pal: NeonPalette; id: string; look: NeonLook }> = ({ pal, id, look }) => {
  const PW = 360;
  const PH = 240;
  const ox = Math.round(look.phase * PW) - PW;
  const blotches = [0, 1, 2, 3, 4].map((j) => ({
    x: hash(look.kindSalt + 3, j) * SAFE.W,
    y: hash(look.kindSalt + 5, j) * HORIZON,
    r: 260 + hash(look.kindSalt + 7, j) * 320,
  }));
  return (
    <svg width={SAFE.W} height={HORIZON} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <pattern id={id} width={PW} height={PH} patternUnits="userSpaceOnUse" x={ox}>
          <rect width={PW} height={PH} fill={pal.wall} />
          <rect x={0} y={0} width={PW} height={2} fill={pal.seam} />
          <rect x={0} y={0} width={2} height={PH} fill={pal.seam} />
          {[
            [PW * 0.17, PH * 0.25],
            [PW * 0.83, PH * 0.25],
            [PW * 0.17, PH * 0.75],
            [PW * 0.83, PH * 0.75],
          ].map(([x, y], j) => (
            <circle key={j} cx={x} cy={y} r={7} fill={pal.seam} />
          ))}
        </pattern>
        <radialGradient id={`${id}-b`}>
          <stop offset="0" stopColor={pal.wall2} stopOpacity={0.9} />
          <stop offset="1" stopColor={pal.wall2} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width={SAFE.W} height={HORIZON} fill={`url(#${id})`} />
      {blotches.map((b, j) => (
        <circle key={j} cx={b.x} cy={b.y} r={b.r} fill={`url(#${id}-b)`} />
      ))}
    </svg>
  );
};

const Wall: React.FC<{ look: NeonLook }> = ({ look }) => {
  const pal = look.palette;
  const id = `neon-wall-${look.kindSalt}`;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: SAFE.W,
        height: HORIZON,
        backgroundColor: pal.wall,
        overflow: "hidden",
      }}
    >
      {look.wall === "brick" ? <Brick pal={pal} id={id} /> : look.wall === "tile" ? <Tile pal={pal} id={id} /> : <Concrete pal={pal} id={id} look={look} />}
      {/* The room is dark: the light falls off toward the edges and the top. */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(ellipse 820px 980px at 540px 760px, ${rgba("#000000", 0)} 40%, ${rgba("#000000", 0.5)} 100%)`,
        }}
      />
      {/* Skirting where the wall meets the floor. */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 14,
          background: `linear-gradient(180deg, ${rgba("#000000", 0.4)}, ${rgba("#000000", 0.7)})`,
        }}
      />
    </div>
  );
};

/** The wet floor: dark, a sheen at the horizon, fine streaks. */
const Floor: React.FC<{ look: NeonLook }> = ({ look }) => {
  const pal = look.palette;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: HORIZON,
        width: SAFE.W,
        height: SAFE.H - HORIZON,
        background: `linear-gradient(180deg, ${rgba("#ffffff", 0.04)} 0%, ${pal.floor} 18%, ${pal.floor} 100%)`,
      }}
    />
  );
};

/** Fine wet streaks over the floor and its pools of light. */
const FloorTexture: React.FC = () => (
  <div
    style={{
      position: "absolute",
      left: 0,
      top: HORIZON,
      width: SAFE.W,
      height: SAFE.H - HORIZON,
      backgroundImage: `repeating-linear-gradient(180deg, ${rgba("#000000", 0)} 0px, ${rgba("#000000", 0)} 5px, ${rgba("#000000", 0.22)} 6px, ${rgba("#000000", 0)} 8px)`,
    }}
  />
);

// ---------------------------------------------------------------------------
// Cuts
// ---------------------------------------------------------------------------
/** The cut out of scene `index` (into index + 1). */
const cutOut = (look: NeonLook, index: number): CutKind => look.cutPool[Math.min(look.cutPool.length - 1, Math.floor(hash(look.kindSalt + 101, index + 1) * look.cutPool.length))];

const makeWrap = (look: NeonLook): React.FC<SceneWrapProps> => {
  const Wrap: React.FC<SceneWrapProps> = (props) => {
    const { index, beat, last, children } = props;
    const f = useCurrentFrame();
    const wantZoom = !last && cutOut(look, index) === "zoom";
    const target = useCounterTarget(wantZoom ? counterSpecOf(look, beat) : null);
    const zoom = wantZoom && target !== null;
    const dive = zoom ? clamp((f - (beat.dur - ZOOM) + 1) / ZOOM) : 0;
    let power = 1;
    if (!last) power = zoom ? 1 - EASE.in(dive) : powerAt(f, beat.dur);
    return (
      <DiveContext.Provider value={dive}>
        <PowerContext.Provider value={power}>
          {zoom ? (
            <ZoomThroughWrap {...props} target={target} dur={ZOOM}>
              {children}
            </ZoomThroughWrap>
          ) : (
            children
          )}
        </PowerContext.Provider>
      </DiveContext.Provider>
    );
  };
  return Wrap;
};

// ---------------------------------------------------------------------------
// Chrome: the channel's own small sign, and the progress as marquee bulbs
// ---------------------------------------------------------------------------
const Chrome: React.FC<{ look: NeonLook; beats: Beat[]; starts: number[] }> = ({ look, beats, starts }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const n = beats.length;
  const active = activeIndex(starts, f);
  const tube = pal.tubes[look.rot % 2];
  const mark = fitOne(k, "display", CHANNEL_NAME, 300, 34);
  // Always lit (it is the shop's own sign): lit before the cover frame.
  const markI = ignite(f, -20, 7);
  const pad2 = (v: number) => String(v).padStart(2, "0");
  const count = fitOne(k, "caps", `${pad2(active + 1)} / ${pad2(n)}`, 200, 24);
  return (
    <div
      style={{
        position: "absolute",
        left: SAFE.side,
        right: SAFE.side,
        top: 150,
        height: 46,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          ...typeCss(mark.spec, mark.size),
          color: coreAt(pal, tube, markI),
          textShadow: glowShadow(tube, markI, mark.size * 2.2),
        }}
      >
        {mark.text}
      </div>
      {look.chrome === "dots" && n > 1 && n <= 12 ? (
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {beats.map((_, i) => {
            const on = i <= active ? ignite(f, i === 0 ? -20 : starts[i] + 2, 40 + i) : 0;
            const bulb = pal.tubes[2];
            return (
              <div
                key={i}
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  background: coreAt(pal, bulb, on * 0.9),
                  boxShadow: on > 0.01 ? `0 0 8px ${rgba(bulb, 0.85 * on)}, 0 0 18px ${rgba(bulb, 0.4 * on)}` : `inset 0 0 0 1.5px ${rgba(bulb, 0.25)}`,
                }}
              />
            );
          })}
        </div>
      ) : (
        <div
          style={{
            ...typeCss(count.spec, count.size),
            color: pal.mute,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {count.text}
        </div>
      )}
    </div>
  );
};

export const Stage: React.FC<StageProps<NeonLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const Wrap = React.useMemo(() => makeWrap(look), [look]);
  return (
    <AbsoluteFill style={{ backgroundColor: look.palette.floor, overflow: "hidden" }}>
      <Wall look={look} />
      <Floor look={look} />
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} Wrap={Wrap} />
      <FloorTexture />
      <Chrome look={look} beats={beats} starts={starts} />
      {captions}
    </AbsoluteFill>
  );
};
