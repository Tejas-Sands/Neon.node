// styles/brutal/stage.tsx — the Brutal stage: the ground, the cuts (the next
// scene is a whole page sliding over the last at a hard angle), the top
// chrome, and the closing pull-back that shows every scene as a tile
// (engine/fx RecapGrid).
//
// The slide: the incoming page (the ground, an ink edge and a hard shadow)
// enters from off-frame along a diagonal, tilted, and straightens as it
// lands; its edge and shadow end outside the frame. The outgoing scene is
// pushed back a little underneath it.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { RecapGrid } from "../../engine/fx";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { EASE, activeIndex, prog } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { LINE, fitOne, typeCss, useKit } from "./kit";
import { INK, WHITE, type BrutalLook } from "./look";

/** Frames of a page slide. */
export const SLIDE = 12;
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

const makeWrap = (look: BrutalLook): React.FC<SceneWrapProps> => {
  const Wrap: React.FC<SceneWrapProps> = ({ index, beat, last, children }) => {
    const f = useCurrentFrame();
    if (f >= beat.dur && last) return null;
    // Pages alternate sides so consecutive cuts don't repeat one move.
    const side = index % 2 === 0 ? look.side : -look.side;
    let transform: string | undefined;
    if (index > 0 && f < SLIDE) {
      const q = 1 - prog(f, 0, SLIDE, EASE.out);
      transform = `translate(${(side * 1180 * q).toFixed(2)}px, ${(420 * q).toFixed(2)}px) rotate(${(side * 11 * q).toFixed(3)}deg)`;
    } else if (!last && f >= beat.dur) {
      const q = prog(f - beat.dur, 0, SLIDE, EASE.out);
      transform = `translate(${(-side * 70 * q).toFixed(2)}px, 0px)`;
    }
    const s = look.shadow;
    return (
      <AbsoluteFill style={{ transform, transformOrigin: "50% 100%" }}>
        {index > 0 && (
          <div style={{ position: "absolute", left: -LINE, top: -LINE, right: -LINE, bottom: -LINE, background: look.ground.bg, border: `${LINE}px solid ${INK}`, boxShadow: `${s.dx * 2}px ${s.dy * 2}px 0 0 ${INK}` }} />
        )}
        {children}
      </AbsoluteFill>
    );
  };
  return Wrap;
};

// ---------------------------------------------------------------------------
// Chrome: the channel's name in the sticker face, and the progress as a row
// of small outlined squares (or a count on a white pill).
// ---------------------------------------------------------------------------
const Chrome: React.FC<{ look: BrutalLook; beats: Beat[]; starts: number[] }> = ({ look, beats, starts }) => {
  const k = useKit(look);
  const n = beats.length;
  const active = activeIndex(starts, k.f);
  const mark = fitOne(k, "sticker", CHANNEL_NAME, 360, 30);
  const pad2 = (v: number) => String(v).padStart(2, "0");
  const count = fitOne(k, "sticker", `${pad2(active + 1)}/${pad2(n)}`, 200, 26);
  const Q = 20;
  return (
    <div style={{ position: "absolute", left: SAFE.side, right: SAFE.side, top: 150, height: 52, display: "flex", alignItems: "center", justifyContent: "space-between", pointerEvents: "none" }}>
      <div style={{ ...typeCss(mark.spec, mark.size), color: INK }}>{mark.text}</div>
      {look.chrome === "squares" && n > 1 && n <= 12 ? (
        <div style={{ display: "flex", gap: 8 }}>
          {beats.map((_, i) => (
            <div key={i} style={{ width: Q, height: Q, boxSizing: "border-box", border: `4px solid ${INK}`, borderRadius: Math.min(4, look.radius), background: i <= active ? look.fills[0] : WHITE }} />
          ))}
        </div>
      ) : (
        <div style={{ ...typeCss(count.spec, count.size), color: INK, background: WHITE, border: `4px solid ${INK}`, borderRadius: 999, padding: "4px 16px" }}>{count.text}</div>
      )}
    </div>
  );
};

export const Stage: React.FC<StageProps<BrutalLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const F = useCurrentFrame();
  const Wrap = React.useMemo(() => makeWrap(look), [look]);
  const recapAt = recapFrom(beats, starts);
  return (
    <AbsoluteFill style={{ backgroundColor: look.ground.bg, overflow: "hidden" }}>
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={SLIDE} Wrap={Wrap} />
      {recapAt !== null && F >= recapAt && (
        <RecapGrid beats={beats} starts={starts} renderScene={renderScene} at={recapAt} dur={RECAP_LAND} layout={beats.length <= 6 ? "strip" : "bento"} gap={28} radius={look.radius} ground={look.ground.bg} />
      )}
      {(recapAt === null || F < recapAt) && <Chrome look={look} beats={beats} starts={starts} />}
      {captions}
    </AbsoluteFill>
  );
};
