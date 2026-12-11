// ============================================================================
// styles/terminal/stage.tsx — the console the scenes print on.
// ----------------------------------------------------------------------------
// Back to front: bezel plastic (dark grey, never black — frame 0 is the reel
// cover and its corners are measured), the glass, the raster (header row,
// scenes, footer row), the caption status line, then the tube itself:
// scanlines, vignette, reflection, hum bar.
//
// Transitions (stepped, never at frame 0):
//   clear  hard cut; the old picture decays as three steps of afterglow
//   scroll the old output steps up and away, four rows a frame
//   roll   the raster loses vertical hold for one unit (six frames)
//
// Cheap by construction: gradients and shadows only; no SVG filters, no
// backdrop-filter; the one blur is 1.5px on the three afterglow frames.
// ============================================================================
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { mix, rgba } from "../../engine/color";
import { hash } from "../../engine/rng";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { activeIndex } from "../../engine/timeline";
import type { StageProps } from "../../engine/types";
import { COL_W, COL_X, Cells, FOOTER_Y, GROUP_BOTTOM, HEADER_Y, RH, Tag, Txt, glowBox, kitOf, type Kit } from "./kit";
import { TAIL, UNIT, cutOf, pad2, type TermLook } from "./look";

/** Bezel thickness and the glass corner radius, px. */
const BZ = 40;
const RADIUS = 56;
const GLASS_H = SAFE.H - BZ * 2;
/** Height of the blanking bar between two rolled rasters. */
const ROLL_BAR = 130;
const glassClip = `inset(${BZ}px ${BZ}px ${BZ}px ${BZ}px round ${RADIUS}px)`;

// ---------------------------------------------------------------------------
// Console chrome: the header row (channel + scene counter) and the footer
// row (video progress + elapsed time). Chrome only — nothing here is copy.
// ---------------------------------------------------------------------------
const Header: React.FC<{ k: Kit; index: number; total: number }> = ({ k, index, total }) => {
  const pal = k.pal;
  const counter = `${pad2(index + 1)}/${pad2(total)}`;
  const style = k.look.header;
  const row: React.CSSProperties = { position: "absolute", left: COL_X, top: HEADER_Y, width: COL_W, height: RH, display: "flex", alignItems: "center", justifyContent: "space-between" };
  const text = (s: string) => <Txt text={s} face={k.body} size={k.B} h={RH} color={pal.dim} />;
  return (
    <div style={row}>
      {style === "tabs" ? (
        <>
          <Tag k={k} text={CHANNEL_NAME} bg={pal.dim} h={RH - 6} glow={false} />
          <Tag k={k} text={counter} bg={pal.dim} h={RH - 6} glow={false} />
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 3, background: pal.dim }} />
        </>
      ) : style === "rule" ? (
        <>
          {text(CHANNEL_NAME)}
          {text(counter)}
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 5, height: 2, background: pal.chrome }} />
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 2, background: pal.chrome }} />
        </>
      ) : (
        <>
          {text(`[ ${CHANNEL_NAME} ]`)}
          {text(`[ ${counter} ]`)}
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 3, background: `repeating-linear-gradient(90deg, ${pal.chrome} 0 ${k.cw * 0.6}px, transparent ${k.cw * 0.6}px ${k.cw}px)` }} />
        </>
      )}
    </div>
  );
};

const Footer: React.FC<{ k: Kit; f: number; total: number; fps: number }> = ({ k, f, total, fps }) => {
  const pal = k.pal;
  const n = k.cols - 7;
  const sec = Math.floor(f / fps);
  const clock = `${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`;
  return (
    <div style={{ position: "absolute", left: COL_X, top: FOOTER_Y, width: COL_W, height: RH, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <Cells n={n} filled={Math.floor(((f + 1) / Math.max(1, total)) * n)} cw={k.cw} h={14} color={pal.chrome} track={pal.faint} kind={k.look.cell} />
      <Txt text={clock} face={k.body} size={k.B} h={RH} color={pal.chrome} tabular />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Scene transitions that act on the outgoing scene (it stays mounted TAIL
// frames past its end). The incoming scene waits introOf() frames, so the
// glass is clear before it prints.
// ---------------------------------------------------------------------------
const AFTERGLOW = [0.34, 0.16, 0.06];
const SCROLL_ROWS = 4;

const makeWrap = (look: TermLook): React.FC<SceneWrapProps> => {
  const Wrap: React.FC<SceneWrapProps> = ({ index, beat, last, children }) => {
    const lf = useCurrentFrame();
    const over = lf - beat.dur;
    if (last || over < 0) return <>{children}</>;
    const cut = cutOf(look, index + 1);
    if (cut === "clear") {
      const a = AFTERGLOW[over];
      return a === undefined ? null : <AbsoluteFill style={{ opacity: a, filter: "blur(1.5px)" }}>{children}</AbsoluteFill>;
    }
    if (cut === "scroll") {
      const dy = (over + 1) * SCROLL_ROWS * RH;
      if (dy >= GROUP_BOTTOM - HEADER_Y) return null;
      return (
        <AbsoluteFill style={{ clipPath: `inset(${HEADER_Y + RH + 6}px 0 ${SAFE.H - GROUP_BOTTOM - RH}px 0)` }}>
          <AbsoluteFill style={{ transform: `translateY(${-dy}px)` }}>{children}</AbsoluteFill>
        </AbsoluteFill>
      );
    }
    return null;
  };
  return Wrap;
};

export const Stage: React.FC<StageProps<TermLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = kitOf(look);
  const pal = look.palette;
  const n = beats.length;
  const total = starts[n];
  const active = activeIndex(starts, f);
  const Wrap = React.useMemo(() => makeWrap(look), [look]);

  // Sync roll: three frames either side of a "roll" boundary the raster
  // slips upward at a constant rate and wraps, with a blanking bar between
  // the two copies. Boundaries are starts[1..n-1], so never near frame 0.
  let rollStep = -1;
  for (let i = 1; i < n; i++) {
    const j = f - (starts[i] - UNIT / 2);
    if (j >= 0 && j < UNIT && cutOf(look, i) === "roll") rollStep = j;
  }
  const rolling = rollStep >= 0;
  const cycle = GLASS_H + ROLL_BAR;
  const off = rolling ? -((rollStep + 1) / (UNIT + 1)) * cycle : 0;
  const tear = rolling ? Math.round((hash(f, look.kindSalt % 997) - 0.5) * 30) : 0;

  const raster = (
    <>
      <Header k={k} index={active} total={n} />
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={TAIL} Wrap={Wrap} />
      <Footer k={k} f={f} total={total} fps={fps} />
    </>
  );

  // Hum bar: a faint band drifting down the tube, stepped on twos.
  const humH = 420;
  const humY = ((Math.floor(f / 2) * 9) % (GLASS_H + humH)) - humH;
  const lip = mix(pal.bezelLo, "#000000", 0.35);

  return (
    <AbsoluteFill style={{ background: `linear-gradient(168deg, ${pal.bezelHi} 0%, ${pal.bezel} 22%, ${pal.bezel} 72%, ${pal.bezelLo} 100%)`, overflow: "hidden" }}>
      {/* Bezel lip: the recess the glass sits in. */}
      <div style={{ position: "absolute", inset: BZ - 9, borderRadius: RADIUS + 9, background: `linear-gradient(180deg, ${lip} 0%, ${pal.bezelLo} 100%)`, boxShadow: `0 1px 0 ${rgba("#ffffff", 0.09)}, 0 -1px 0 ${rgba("#000000", 0.5)}, inset 0 3px 8px ${rgba("#000000", 0.7)}` }} />
      {/* Glass, lit from the middle by its own raster. */}
      <div style={{ position: "absolute", inset: BZ, borderRadius: RADIUS, background: `radial-gradient(85% 60% at 50% 42%, ${pal.glassHi} 0%, ${pal.glass} 78%)` }} />
      <div style={{ position: "absolute", inset: BZ, borderRadius: RADIUS, background: `radial-gradient(60% 34% at 50% 40%, ${rgba(pal.glow, 0.07)} 0%, ${rgba(pal.glow, 0)} 100%)` }} />

      {/* The raster. Scenes sit in their own Sequences inside SceneTrack. */}
      <AbsoluteFill style={{ clipPath: glassClip }}>
        <AbsoluteFill style={rolling ? { transform: `translate(${tear}px, ${off}px)` } : undefined}>{raster}</AbsoluteFill>
        {rolling && <AbsoluteFill style={{ transform: `translate(${-tear}px, ${off + cycle}px)` }}>{raster}</AbsoluteFill>}
      </AbsoluteFill>

      {/* Caption status line: once, outside anything transformed or doubled. */}
      {captions}

      {/* The tube: scanlines, hum bar, vignette, reflection, edge shadow. */}
      <div style={{ position: "absolute", inset: BZ, borderRadius: RADIUS, overflow: "hidden", pointerEvents: "none", zIndex: 70 }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: humY, height: humH, background: `linear-gradient(180deg, ${rgba("#ffffff", 0)} 0%, ${rgba("#ffffff", 0.03)} 50%, ${rgba("#ffffff", 0)} 100%)` }} />
        <div style={{ position: "absolute", inset: 0, background: `repeating-linear-gradient(180deg, ${rgba("#000000", look.scan)} 0px, ${rgba("#000000", look.scan)} 3px, ${rgba("#000000", 0)} 3px, ${rgba("#000000", 0)} 6px)` }} />
        <div style={{ position: "absolute", inset: 0, background: `radial-gradient(78% 68% at 50% 47%, ${rgba("#000000", 0)} 58%, ${rgba("#000000", 0.4)} 100%)` }} />
        <div style={{ position: "absolute", inset: 0, background: `linear-gradient(128deg, ${rgba("#ffffff", 0.055)} 0%, ${rgba("#ffffff", 0.012)} 18%, ${rgba("#ffffff", 0)} 34%)` }} />
        <div style={{ position: "absolute", inset: 0, borderRadius: RADIUS, boxShadow: `inset 0 0 70px ${rgba("#000000", 0.5)}, inset 0 0 8px ${rgba("#000000", 0.85)}` }} />
      </div>

      {/* Power lamp on the bezel (decoration, not text). */}
      <div style={{ position: "absolute", right: 96, bottom: 13, width: 26, height: 8, borderRadius: 2, background: pal.hot, boxShadow: glowBox(pal.glow, 0.6), zIndex: 71 }} />
    </AbsoluteFill>
  );
};
