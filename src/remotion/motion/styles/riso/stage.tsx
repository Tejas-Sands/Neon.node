// styles/riso/stage.tsx — the Riso stage: the paper stock, the cuts (the
// next sheet feeds up over the last, on twos; its inks then print one after
// another), the window reveal out of the hook (engine/fx WindowRevealWrap:
// the hook's headline letters become windows onto the next sheet), the grain
// on every sheet, and the top chrome.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { WindowRevealWrap } from "../../engine/fx";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { activeIndex } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { Grain, fitOne, printP, stripPad, typeCss, useKit } from "./kit";
import { windowLayoutOf } from "./layout";
import type { RisoLook } from "./look";

/** Frames of a sheet feed. */
export const CUT = 10;
/** Frames of the window reveal out of the hook. */
const WIN = 18;

const makeWrap = (look: RisoLook, hook: Beat | undefined): React.FC<SceneWrapProps> => {
  const win = windowLayoutOf(look, hook);
  const Wrap: React.FC<SceneWrapProps> = (props) => {
    const { index, beat, last, children } = props;
    const f = useCurrentFrame();
    if (f >= beat.dur && last) return null;
    const reveal = index === 1 && win !== null;
    // The next sheet feeds up over the last on twos; it is opaque from its
    // first frame, its leading edge casting a little shade.
    let transform: string | undefined;
    if (index > 0 && !reveal && f < CUT) {
      const p = printP(f, 0, CUT);
      transform = `translateY(${Math.round((1 - Math.max(p, 0.12)) * SAFE.H)}px)`;
    }
    const sheet = (
      <AbsoluteFill style={{ backgroundColor: look.stock.bg, transform, boxShadow: transform ? "0 -16px 36px rgba(0,0,0,0.16)" : undefined, overflow: "hidden" }}>
        {children}
        <Grain look={look} salt={index} />
      </AbsoluteFill>
    );
    return reveal && win ? (
      <WindowRevealWrap {...props} {...win} dur={WIN}>
        {sheet}
      </WindowRevealWrap>
    ) : (
      sheet
    );
  };
  return Wrap;
};

// ---------------------------------------------------------------------------
// Chrome: the channel's name in the display face, and the sheet count
// knocked out of a small key strip.
// ---------------------------------------------------------------------------
const Chrome: React.FC<{ look: RisoLook; beats: Beat[]; starts: number[] }> = ({ look, beats, starts }) => {
  const k = useKit(look);
  const n = beats.length;
  const active = activeIndex(starts, k.f);
  const mark = fitOne(k, "display", CHANNEL_NAME, 360, 34);
  const pad2 = (v: number) => String(v).padStart(2, "0");
  const count = fitOne(k, "strong", `${pad2(active + 1)}/${pad2(n)}`, 200, 24);
  const pad = stripPad(24);
  return (
    <div style={{ position: "absolute", left: SAFE.side, right: SAFE.side, top: 150, height: 56, display: "flex", alignItems: "center", justifyContent: "space-between", pointerEvents: "none" }}>
      <div style={{ ...typeCss(mark.spec, mark.size), color: k.key }}>{mark.text}</div>
      <div style={{ ...typeCss(count.spec, count.size), color: k.paper, background: k.key, padding: `${pad.y}px ${pad.x}px` }}>{count.text}</div>
    </div>
  );
};

export const Stage: React.FC<StageProps<RisoLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const Wrap = React.useMemo(() => makeWrap(look, beats[0]), [look, beats]);
  return (
    <AbsoluteFill style={{ backgroundColor: look.stock.bg, overflow: "hidden" }}>
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={Math.max(CUT, WIN)} Wrap={Wrap} />
      <Chrome look={look} beats={beats} starts={starts} />
      {captions}
    </AbsoluteFill>
  );
};
