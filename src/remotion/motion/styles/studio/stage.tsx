// styles/studio/stage.tsx — the Studio stage: the cyclorama, the cuts (a
// camera move: the outgoing set swings away and pulls aside while the
// incoming set swings in from the other side; each scene's 3D sets read the
// move from CutContext and orbit, its HTML slides with them), and the top
// chrome.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { activeIndex } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { CAM, CutContext, INK, clamp, fitOne, plateCss, typeCss, useKit } from "./kit";
import type { StudioLook } from "./look";

/** Frames of a camera move. */
export const CUT = 14;
/** How far the HTML slides with the camera, px. */
const SLIDE = 150;

const makeWrap = (look: StudioLook): React.FC<SceneWrapProps> => {
  const Wrap: React.FC<SceneWrapProps> = ({ index, beat, last, children }) => {
    const f = useCurrentFrame();
    if (f >= beat.dur && last) return null;
    const enter = index > 0 ? clamp((f + 1) / CUT) : 1;
    const exit = f >= beat.dur ? clamp((f - beat.dur + 1) / CUT) : 0;
    // The outgoing set clears in the first half of the move; the incoming
    // one fades up after it (no muddy double exposure of two layouts).
    const ein = CAM(enter);
    const eout = CAM(clamp(exit * 1.4));
    const dx = look.side * (1 - ein) * SLIDE - look.side * eout * SLIDE;
    const opacity = Math.min(clamp((enter - 0.3) / 0.5), 1 - clamp(exit * 2));
    return (
      <CutContext.Provider value={{ enter, exit }}>
        <AbsoluteFill style={{ transform: dx ? `translateX(${dx.toFixed(1)}px)` : undefined, opacity: opacity < 1 ? opacity : undefined }}>{children}</AbsoluteFill>
      </CutContext.Provider>
    );
  };
  return Wrap;
};

/** The cyclorama: light behind the content, falling to the floor tone. */
const Cyc: React.FC<{ look: StudioLook }> = ({ look }) => (
  <>
    <AbsoluteFill style={{ background: `linear-gradient(180deg, ${look.cyc.top} 0%, ${look.cyc.top} 38%, ${look.cyc.floor} 100%)` }} />
    <AbsoluteFill style={{ background: "radial-gradient(ellipse 80% 42% at 50% 34%, rgba(255,255,255,0.6) 0%, rgba(255,255,255,0) 100%)" }} />
  </>
);

// ---------------------------------------------------------------------------
// Chrome: the channel's name in ink, and the scene count on a plate.
// ---------------------------------------------------------------------------
const TopChrome: React.FC<{ look: StudioLook; beats: Beat[]; starts: number[] }> = ({ look, beats, starts }) => {
  const k = useKit(look);
  const n = beats.length;
  const active = activeIndex(starts, k.f);
  const mark = fitOne(k, "display", CHANNEL_NAME, 380, 32);
  const pad2 = (v: number) => String(v).padStart(2, "0");
  const count = fitOne(k, "label", `${pad2(active + 1)}/${pad2(n)}`, 200, 22);
  return (
    <div style={{ position: "absolute", left: SAFE.side, right: SAFE.side, top: 150, height: 56, display: "flex", alignItems: "center", justifyContent: "space-between", pointerEvents: "none" }}>
      <div style={{ ...typeCss(mark.spec, mark.size), color: INK }}>{mark.text}</div>
      <div style={{ ...plateCss(), ...typeCss(count.spec, count.size), padding: "8px 18px" }}>{count.text}</div>
    </div>
  );
};

export const Stage: React.FC<StageProps<StudioLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const Wrap = React.useMemo(() => makeWrap(look), [look]);
  return (
    <AbsoluteFill style={{ backgroundColor: look.cyc.top, overflow: "hidden" }}>
      <Cyc look={look} />
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={CUT} Wrap={Wrap} />
      <TopChrome look={look} beats={beats} starts={starts} />
      {captions}
    </AbsoluteFill>
  );
};
