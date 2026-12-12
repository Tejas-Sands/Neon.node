// styles/chrome/stage.tsx — the Chrome stage: the dark studio, the cuts (a
// slanted polished metal bar crosses the frame and the next scene is behind
// it), and the top chrome.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { activeIndex } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { Metal, Studio, arriveP, fitOne, fitRole, plateCss, typeCss, useKit } from "./kit";
import type { ChromeLook } from "./look";

/** Frames of a chrome wipe. */
export const CUT = 12;
/** The wipe bar's width, px. */
const BAR = 84;

const H = SAFE.H;

/** The wipe at progress p: the revealed region's polygon and the bar's
 * centre x at mid-height. The edge leans by the look's sweep angle. */
function wipeAt(look: ChromeLook, p: number) {
  const tan = Math.tan(((look.sweep - 90) * Math.PI) / 180);
  const half = (H / 2) * tan;
  const span = SAFE.W + 2 * (half + BAR);
  const e0 = -(half + BAR);
  const e = look.side === 1 ? e0 + span * p : SAFE.W - e0 - span * p;
  const xTop = e - half;
  const xBot = e + half;
  const poly =
    look.side === 1
      ? `polygon(0px 0px, ${xTop.toFixed(1)}px 0px, ${xBot.toFixed(1)}px ${H}px, 0px ${H}px)`
      : `polygon(${xTop.toFixed(1)}px 0px, ${SAFE.W}px 0px, ${SAFE.W}px ${H}px, ${xBot.toFixed(1)}px ${H}px)`;
  return { poly, e, deg: look.sweep - 90 };
}

const makeWrap = (look: ChromeLook): React.FC<SceneWrapProps> => {
  const s = look.metal.stops;
  const barBg = `linear-gradient(90deg, ${s[2]} 0%, ${s[0]} 22%, ${s[1]} 45%, ${s[3]} 52%, ${s[4]} 78%, ${s[2]} 100%)`;
  const Wrap: React.FC<SceneWrapProps> = (props) => {
    const { index, beat, last, children } = props;
    const f = useCurrentFrame();
    if (f >= beat.dur && last) return null;
    const wiping = index > 0 && f < CUT;
    const w = wiping ? wipeAt(look, arriveP(f, -1, CUT + 1)) : null;
    const scene = (
      <AbsoluteFill style={{ overflow: "hidden", clipPath: w ? w.poly : undefined }}>
        <Studio look={look} t={0} />
        {children}
      </AbsoluteFill>
    );
    return (
      <>
        {scene}
        {w && (
          <div
            style={{
              position: "absolute",
              left: w.e - BAR / 2,
              top: -300,
              width: BAR,
              height: H + 600,
              background: barBg,
              transform: `rotate(${(-w.deg).toFixed(2)}deg)`,
              transformOrigin: `50% ${(H / 2 + 300).toFixed(0)}px`,
              boxShadow: "0 0 40px rgba(0,0,0,0.55), 0 0 0 2px rgba(255,255,255,0.35)",
            }}
          />
        )}
      </>
    );
  };
  return Wrap;
};

// ---------------------------------------------------------------------------
// Chrome: the channel's name in small metal, and the scene count on a plate.
// ---------------------------------------------------------------------------
const TopChrome: React.FC<{ look: ChromeLook; beats: Beat[]; starts: number[] }> = ({ look, beats, starts }) => {
  const k = useKit(look);
  const n = beats.length;
  const active = activeIndex(starts, k.f);
  const mark = fitRole({ ...k, f: 1e6 }, "display", CHANNEL_NAME, { maxW: 380, base: 32, min: 20, maxLines: 1 });
  const pad2 = (v: number) => String(v).padStart(2, "0");
  const count = fitOne(k, "label", `${pad2(active + 1)}/${pad2(n)}`, 200, 22);
  return (
    <div style={{ position: "absolute", left: SAFE.side, right: SAFE.side, top: 150, height: 56, display: "flex", alignItems: "center", justifyContent: "space-between", pointerEvents: "none" }}>
      <Metal k={{ ...k, f: 1e6 }} fit={mark} sweep={false} />
      <div style={{ ...plateCss(look), ...typeCss(count.spec, count.size), padding: "8px 18px", boxShadow: "inset 0 2px 0 rgba(255,255,255,0.9), inset 0 -2px 0 rgba(0,0,0,0.2)" }}>{count.text}</div>
    </div>
  );
};

export const Stage: React.FC<StageProps<ChromeLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const Wrap = React.useMemo(() => makeWrap(look), [look]);
  return (
    <AbsoluteFill style={{ backgroundColor: look.studio.edge, overflow: "hidden" }}>
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={CUT} Wrap={Wrap} />
      <TopChrome look={look} beats={beats} starts={starts} />
      {captions}
    </AbsoluteFill>
  );
};
