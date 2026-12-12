// styles/comic/stage.tsx — the Comic stage: the white page, the cuts (the
// next page slams in over the last, scaled up and turned a little, landing
// with the overshoot and its impact hold), the dive through a counter of
// the hook's headline (engine/fx ZoomThroughWrap), the top chrome, and the
// closing pull-back that lays every scene out as panels on one page
// (engine/fx RecapGrid).
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { RecapGrid, ZoomThroughWrap, useCounterTarget } from "../../engine/fx";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { activeIndex } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { BOX_LINE, U, fitOne, popDone, popP, typeCss, useKit } from "./kit";
import { counterSpecOf } from "./layout";
import { INK, type ComicLook } from "./look";

/** Frames of a page slam (plus the impact hold). */
export const CUT = U;
/** Frames of a dive through a counter. */
const ZOOM = 12;
/** Frames of the closing pull-back, and of the panels landing in it. */
const RECAP = 44;
const RECAP_LAND = 30;

/** Whether the closing pull-back plays, and from which frame: only over
 * the outro (the logo beat), never over the story's own narration, and
 * only once the channel name has been on screen for a while. */
export function recapFrom(beats: Beat[], starts: number[]): number | null {
  const n = beats.length;
  if (n < 4 || beats[n - 1].kind !== "logo") return null;
  const from = Math.max(starts[n - 1] + 40, starts[n] - RECAP);
  return starts[n] - from >= RECAP_LAND + 8 ? from : null;
}

const makeWrap = (look: ComicLook): React.FC<SceneWrapProps> => {
  const Wrap: React.FC<SceneWrapProps> = (props) => {
    const { index, beat, last, children } = props;
    const f = useCurrentFrame();
    const spec = last ? null : counterSpecOf(look, beat);
    const found = useCounterTarget(spec);
    // Lettering faces close their counters into slits; a dive through one a
    // few px wide magnifies any sub-pixel mismatch into ink. Only a counter
    // of at least 5% of the type size is dived through; else the page slams.
    const target = found && spec && found.r >= spec.size * 0.05 ? found : null;
    if (f >= beat.dur && last) return null;
    // The page slams in: scaled up and turned (alternating sides), it lands
    // with the overshoot; it is opaque from its first frame and its paper
    // runs past its edges (the overshoot dips below scale 1), so the last
    // page never shows through.
    let transform: string | undefined;
    if (index > 0 && f < popDone(0, CUT)) {
      const p = popP(f, 0, CUT);
      const side = index % 2 === 0 ? look.side : -look.side;
      transform = `scale(${(1.16 - 0.16 * p).toFixed(4)}) rotate(${(side * 3 * (1 - p)).toFixed(3)}deg)`;
    }
    const page = (
      <AbsoluteFill style={{ backgroundColor: look.page.bg, transform, boxShadow: transform ? `0 0 0 160px ${look.page.bg}` : undefined }}>
        {children}
      </AbsoluteFill>
    );
    return target ? (
      <ZoomThroughWrap {...props} target={target} dur={ZOOM}>
        {page}
      </ZoomThroughWrap>
    ) : (
      page
    );
  };
  return Wrap;
};

// ---------------------------------------------------------------------------
// Chrome: the channel's name in the lettering face, and the page count in a
// small narration box.
// ---------------------------------------------------------------------------
const Chrome: React.FC<{ look: ComicLook; beats: Beat[]; starts: number[] }> = ({ look, beats, starts }) => {
  const k = useKit(look);
  const n = beats.length;
  const active = activeIndex(starts, k.f);
  const mark = fitOne(k, "display", CHANNEL_NAME, 360, 40);
  const pad2 = (v: number) => String(v).padStart(2, "0");
  const count = fitOne(k, "narr", `${pad2(active + 1)}/${pad2(n)}`, 200, 26);
  return (
    <div style={{ position: "absolute", left: SAFE.side, right: SAFE.side, top: 150, height: 56, display: "flex", alignItems: "center", justifyContent: "space-between", pointerEvents: "none" }}>
      <div style={{ ...typeCss(mark.spec, mark.size), color: INK }}>{mark.text}</div>
      <div style={{ ...typeCss(count.spec, count.size), color: INK, background: look.box, border: `${BOX_LINE}px solid ${INK}`, padding: "5px 14px" }}>{count.text}</div>
    </div>
  );
};

export const Stage: React.FC<StageProps<ComicLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const F = useCurrentFrame();
  const Wrap = React.useMemo(() => makeWrap(look), [look]);
  const recapAt = recapFrom(beats, starts);
  return (
    <AbsoluteFill style={{ backgroundColor: look.page.bg, overflow: "hidden" }}>
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={popDone(0, CUT)} Wrap={Wrap} />
      {recapAt !== null && F >= recapAt && (
        <RecapGrid beats={beats} starts={starts} renderScene={renderScene} at={recapAt} dur={RECAP_LAND} layout="bento" gap={look.gutter} radius={0} ground={look.page.bg} />
      )}
      {(recapAt === null || F < recapAt) && <Chrome look={look} beats={beats} starts={starts} />}
      {captions}
    </AbsoluteFill>
  );
};
