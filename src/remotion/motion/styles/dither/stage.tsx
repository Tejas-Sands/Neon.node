// styles/dither/stage.tsx — the Dither stage: the paper, the cuts (a dither
// threshold dissolve), the top chrome, and the closing pull-back that shows
// every scene as a tile (engine/fx RecapGrid).
//
// The dissolve: over DISSOLVE frames, on twos, the incoming scene's pixels
// switch on in Bayer order while the outgoing scene's switch off — the two
// masks are exact complements, so every pixel shows exactly one scene.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { RecapGrid } from "../../engine/fx";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { activeIndex } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { BORDER_PX, ditherMask, fitOne, stepP, typeCss, useKit } from "./kit";
import type { DitherLook } from "./look";

/** Frames of a dissolve. */
export const DISSOLVE = 16;
/** Frames of the closing pull-back, and of the tiles landing in it. */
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

const makeWrap = (look: DitherLook): React.FC<SceneWrapProps> => {
  const Wrap: React.FC<SceneWrapProps> = ({ index, beat, last, children }) => {
    const f = useCurrentFrame();
    if (f >= beat.dur && last) return null;
    let style: React.CSSProperties | undefined;
    if (index > 0 && f < DISSOLVE) style = ditherMask(stepP(f, 0, DISSOLVE), look.bayer);
    if (!last && f >= beat.dur) style = ditherMask(stepP(f - beat.dur, 0, DISSOLVE), look.bayer, true);
    return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
  };
  return Wrap;
};

// ---------------------------------------------------------------------------
// Chrome: the channel's name in the small caps face, and the progress as a
// row of pixel squares (or a count).
// ---------------------------------------------------------------------------
const Chrome: React.FC<{ look: DitherLook; beats: Beat[]; starts: number[] }> = ({ look, beats, starts }) => {
  const k = useKit(look);
  const n = beats.length;
  const active = activeIndex(starts, k.f);
  const mark = fitOne(k, "kicker", CHANNEL_NAME, 360, 28);
  const pad2 = (v: number) => String(v).padStart(2, "0");
  const count = fitOne(k, "kicker", `${pad2(active + 1)}/${pad2(n)}`, 200, 28);
  const Q = 16;
  return (
    <div style={{ position: "absolute", left: SAFE.side, right: SAFE.side, top: 152, height: 48, display: "flex", alignItems: "center", justifyContent: "space-between", pointerEvents: "none" }}>
      <div style={{ ...typeCss(mark.spec, mark.size), color: k.ink }}>{mark.text}</div>
      {look.chrome === "squares" && n > 1 && n <= 12 ? (
        <div style={{ display: "flex", gap: 8 }}>
          {beats.map((_, i) => (
            <div key={i} style={{ width: Q, height: Q, boxSizing: "border-box", border: `${BORDER_PX}px solid ${k.ink}`, background: i <= active ? k.ink : undefined }} />
          ))}
        </div>
      ) : (
        <div style={{ ...typeCss(count.spec, count.size), color: k.ink }}>{count.text}</div>
      )}
    </div>
  );
};

export const Stage: React.FC<StageProps<DitherLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const F = useCurrentFrame();
  const Wrap = React.useMemo(() => makeWrap(look), [look]);
  const recapAt = recapFrom(beats, starts);
  return (
    <AbsoluteFill style={{ backgroundColor: look.paper.bg, overflow: "hidden" }}>
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={DISSOLVE} Wrap={Wrap} />
      {recapAt !== null && F >= recapAt && (
        <RecapGrid beats={beats} starts={starts} renderScene={renderScene} at={recapAt} dur={RECAP_LAND} layout={beats.length <= 6 ? "strip" : "bento"} gap={24} radius={0} ground={look.paper.bg} />
      )}
      {(recapAt === null || F < recapAt) && <Chrome look={look} beats={beats} starts={starts} />}
      {captions}
    </AbsoluteFill>
  );
};
