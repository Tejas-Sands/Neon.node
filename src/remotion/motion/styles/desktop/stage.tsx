// styles/desktop/stage.tsx — the screen: wallpaper, two toy programs at the
// bottom, and the stuck window that is this style's cut.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import { SceneTrack } from "../../engine/SceneTrack";
import type { StageProps } from "../../engine/types";
import { ChannelLine, useCut } from "../../engine/world";
import type { DesktopLook, Toy } from "./look";
import { outline, ToyScreen, Wallpaper } from "./pixels";
import { TitleBar } from "./world";

const H = 1920;
/** The copies a stuck window leaves: each this far below the last. */
const DROP = 84;
const COPIES = Math.ceil((H + 120) / DROP) + 1;
const FALL = 10;
const CLEAR = 14;

const Window: React.FC<{ look: DesktopLook; x: number; y: number; w: number; h: number; fill: string; children?: React.ReactNode }> = ({ look, x, y, w, h, fill, children }) => {
  const { palette: p } = look;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, background: p.frame, boxShadow: `${outline(p.onPanel, 5)}, 16px 16px 0 ${rgba("#000000", 0.28)}` }}>
      <div style={{ position: "absolute", inset: 9, display: "flex", flexDirection: "column", boxShadow: outline(p.onPanel, 3) }}>
        <TitleBar look={look} h={44} fill={fill} on={p.onAccent} />
        <div style={{ flex: 1, position: "relative", background: p.panel, borderTop: `4px solid ${p.onPanel}` }}>{children}</div>
      </div>
    </div>
  );
};

const ToyWindow: React.FC<{ look: DesktopLook; toy: Toy; x: number; y: number; cols: number; rows: number; fill: string; f: number }> = ({ look, toy, x, y, cols, rows, fill, f }) => (
  <Window look={look} x={x} y={y} w={cols * 10 + 18} h={rows * 10 + 66} fill={fill}>
    <ToyScreen look={look} toy={toy} w={cols} h={rows} f={f} />
  </Window>
);

const Waterfall: React.FC<{ look: DesktopLook; starts: number[] }> = ({ look, starts }) => {
  const cut = useCut(starts, FALL, CLEAR);
  if (!cut) return null;
  const { accent, accent2 } = look.palette;
  // Copies pile up to the cut, hold a beat, then close from the top.
  const made = cut.t < 0 ? Math.ceil(((cut.t + FALL + 1) / FALL) * COPIES) : COPIES;
  const gone = cut.t < 2 ? 0 : Math.ceil(((cut.t - 1) / (CLEAR - 2)) * COPIES);
  const way = cut.i % 2 ? -1 : 1;
  return (
    <>
      {Array.from({ length: made }, (_, n) =>
        n < gone ? null : <Window key={n} look={look} x={-50 + way * Math.sin(n * 0.42) * 42} y={-60 + n * DROP} w={1180} h={330} fill={n % 6 < 3 ? accent : accent2} />,
      )}
    </>
  );
};

export const Stage: React.FC<StageProps<DesktopLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const f = useCurrentFrame();
  const { palette: p, toys, flip } = look;
  return (
    <AbsoluteFill style={{ background: p.ground, overflow: "hidden" }}>
      <Wallpaper look={look} f={f} />
      <ToyWindow look={look} toy={toys[0]} x={flip ? 452 : 44} y={1492} cols={56} rows={30} fill={p.accent2} f={f} />
      <ToyWindow look={look} toy={toys[1]} x={flip ? 72 : 566} y={1604} cols={42} rows={21} fill={p.accent} f={f + 40} />
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} />
      <ChannelLine
        look={look}
        beats={beats}
        starts={starts}
        color={p.onPanel}
        css={{ left: 0, right: 0, top: 138, height: 68, padding: "0 90px", background: p.frame, boxShadow: `0 -5px 0 ${p.onPanel}, 0 5px 0 ${p.onPanel}, inset 0 5px 0 ${rgba("#ffffff", 0.6)}` }}
        Tick={({ state }) => <div style={{ width: state === "now" ? 22 : 15, height: state === "now" ? 22 : 15, background: state === "next" ? p.panel : state === "now" ? p.accent : p.onPanel, boxShadow: outline(p.onPanel, 3) }} />}
      />
      <Waterfall look={look} starts={starts} />
      {captions}
    </AbsoluteFill>
  );
};
