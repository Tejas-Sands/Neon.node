// motion/dev/DevComp.tsx — dev-only composition for building ONE style.
//
// Each style has its own entry file (entry-<id>.tsx) that bundles the engine
// plus that style alone, so work in progress in another style's folder can
// never break this bundle. Used by scripts/motion-shots.mjs; production
// renders go through MyComp (src/remotion/Root.tsx) and never load this.
//
// Renders with the CURRENT planner rules (legacyPlan off), no audio, and
// stand-ins for the two chips Main.tsx draws over every motion video, in the
// same slot, so a style can see what its top chrome has to live with.
import React from "react";
import { Composition, interpolate, useCurrentFrame } from "remotion";
import { MotionVideo } from "../engine/MotionVideo";
import type { MotionStyle, SceneData, Word } from "../engine/types";

interface DevProps {
  scenes: SceneData[];
  subtitles?: Word[];
  theme?: { seed?: number; formatPack?: string; seriesLabel?: string; followHandle?: string; loopEnding?: boolean };
}

const SERIES_CHIP_LIFE = 84;
const FOLLOW_LIFE = 60;

const chipBox: React.CSSProperties = {
  position: "absolute",
  top: "11%",
  left: 0,
  right: 0,
  display: "flex",
  justifyContent: "center",
  zIndex: 95,
  pointerEvents: "none",
};
const chipPill = (accent: string): React.CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  gap: 10,
  whiteSpace: "nowrap",
  padding: "10px 20px",
  borderRadius: 999,
  background: "rgba(10, 12, 18, 0.72)",
  border: `1.5px solid ${accent}`,
  fontFamily: "sans-serif",
  fontWeight: 700,
  fontSize: 24,
  letterSpacing: 3,
  color: "#ffffff",
});

const DevChips: React.FC<{ series: string; handle: string; followAt: number; accent: string }> = ({ series, handle, followAt, accent }) => {
  const f = useCurrentFrame();
  const fade = (local: number, life: number) => interpolate(local, [life - 12, life], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <>
      {series && f <= SERIES_CHIP_LIFE && (
        <div style={{ ...chipBox, opacity: fade(f, SERIES_CHIP_LIFE) }}>
          <div style={chipPill(accent)}>
            <span style={{ width: 8, height: 8, borderRadius: 4, background: accent }} />
            <span>{series}</span>
          </div>
        </div>
      )}
      {handle && followAt >= 0 && f >= followAt && f <= followAt + FOLLOW_LIFE && (
        <div style={{ ...chipBox, opacity: fade(f - followAt, FOLLOW_LIFE) }}>
          <div style={{ ...chipPill(accent), letterSpacing: 1, fontSize: 26, padding: "12px 22px" }}>
            <span style={{ color: accent }}>+</span>
            <span>FOLLOW</span>
            <span style={{ opacity: 0.85 }}>@{handle}</span>
          </div>
        </div>
      )}
    </>
  );
};

const totalFrames = (scenes: SceneData[]) => Math.max(1, scenes.reduce((n, s) => n + Math.max(1, Math.round(s.durationInFrames)), 0));

export function makeDevRoot(style: MotionStyle): React.FC {
  const Dev: React.FC<DevProps> = ({ scenes, subtitles, theme }) => {
    const seed = (theme?.seed ?? 0) >>> 0;
    const accent = style.accentOf(style.deriveLook(seed));
    const starts = [0];
    for (const s of scenes) starts.push(starts[starts.length - 1] + s.durationInFrames);
    const followAt =
      theme?.loopEnding === true && scenes.length >= 3
        ? starts[Math.min(Math.max(1, Math.floor(scenes.length / 2)), scenes.length - 2)] + 8
        : -1;
    return (
      <MotionVideo
        style={style}
        scenes={scenes}
        subtitles={subtitles}
        seed={seed}
        formatPack={theme?.formatPack}
        legacyPlan={false}
        audio={false}
        overlay={<DevChips series={(theme?.seriesLabel ?? "").trim().slice(0, 28)} handle={theme?.followHandle ?? ""} followAt={followAt} accent={accent} />}
      />
    );
  };
  const Root: React.FC = () => (
    <Composition
      id="MotionDev"
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      component={Dev as any}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={300}
      defaultProps={{ scenes: [], subtitles: [], theme: {} }}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      calculateMetadata={({ props }: any) => ({ durationInFrames: totalFrames(props.scenes ?? []) })}
    />
  );
  return Root;
}
