// motion/engine/world/stage.tsx — what the world styles' stages share: when a
// cut is on, the channel line at the top, and the one-line caption.
import React from "react";
import { useCurrentFrame } from "remotion";
import { wordState } from "../captions";
import { CHANNEL_NAME, SAFE } from "../safe";
import { BigCutsContext } from "../SceneTrack";
import { activeIndex } from "../timeline";
import type { Beat, CaptionProps } from "../types";
import { fitOne, typeCss, type TypeLook } from "./type";

/** The scene change within `before` frames ahead or `after` behind: the index
 * of the scene it ends, and the frames since it (negative before). Null when
 * there is none, or when a big move (engine/moves) plays that cut. */
export function useCut(starts: number[], before: number, after: number): { i: number; t: number } | null {
  const f = useCurrentFrame();
  const big = React.useContext(BigCutsContext);
  for (let i = 0; i < starts.length - 2; i++) {
    const t = f - starts[i + 1];
    if (t >= -before && t < after) return big.has(i) ? null : { i, t };
  }
  return null;
}

/** The channel's name and how far the video has come. */
export const ChannelLine: React.FC<{ look: TypeLook; beats: Beat[]; starts: number[]; color: string; css?: React.CSSProperties; Tick: React.FC<{ state: "done" | "now" | "next"; j: number }> }> = ({ look, beats, starts, color, css, Tick }) => {
  const now = activeIndex(starts, useCurrentFrame());
  const name = fitOne(look, "label", CHANNEL_NAME, 380, 32);
  return (
    <div style={{ position: "absolute", left: SAFE.side, right: SAFE.side, top: 146, height: 56, display: "flex", alignItems: "center", justifyContent: "space-between", color, ...css }}>
      <div style={typeCss(name.spec, name.size)}>{name.lines[0]}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
        {beats.length <= 14 && beats.map((_, j) => <Tick key={j} j={j} state={j < now ? "done" : j === now ? "now" : "next"} />)}
      </div>
    </div>
  );
};

/** One caption phrase on ONE line (AI_CONTEXT Pain Point 6): whole words, the
 * size shrinks until it fits, the spoken word is lit by paint alone. */
export function makeCaptions<L extends TypeLook>(o: {
  box: (look: L, size: number, t: number) => React.CSSProperties;
  lit: (look: L, size: number) => React.CSSProperties;
  pad: number;
  Extra?: React.FC<{ look: L; size: number }>;
}): React.FC<CaptionProps<L>> {
  const Captions: React.FC<CaptionProps<L>> = ({ look, phrase, t }) => {
    const { Extra } = o;
    const ft = fitOne(look, "copy", phrase.words.map((w) => w.text).join(" "), 860 - o.pad * 2, 54);
    const upper = ft.spec.upper;
    const lit = phrase.words.reduce((hit, w, i) => (wordState(w, t) === "active" ? i : hit), -1);
    return (
      <div style={{ position: "relative", ...typeCss(ft.spec, ft.size), padding: `${Math.round(ft.size * 0.26)}px ${o.pad}px`, ...o.box(look, ft.size, t) }}>
        {Extra && <Extra look={look} size={ft.size} />}
        {phrase.words.map((w, i) => (
          <React.Fragment key={i}>
            {i > 0 ? " " : ""}
            <span style={{ display: "inline-block", position: "relative", ...(i === lit ? o.lit(look, ft.size) : null) }}>{upper ? w.text.toUpperCase() : w.text}</span>
          </React.Fragment>
        ))}
      </div>
    );
  };
  return Captions;
}
