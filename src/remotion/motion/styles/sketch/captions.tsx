// styles/sketch/captions.tsx — narration captions for Sketch: one
// handwritten line on a patch of clean page (the ruling knocked back), the
// word being spoken thickens (breathing type) and a marker underline grows
// under it.
//
// One phrase, ONE line, never wrapping: the engine packs phrases by a
// character budget and the size shrinks until the phrase fits (measured
// widths, engine/text.ts). Words are whole-word inline blocks inside a
// single nowrap block, so no word can split. The engine positions this
// block in the caption band.
import React from "react";
import { rgba } from "../../engine/color";
import { wordState } from "../../engine/captions";
import { face, faceCss } from "../../engine/fonts";
import { Breathe, breathAt } from "../../engine/fx";
import { hash } from "../../engine/rng";
import { fitOneLine, textWidth } from "../../engine/text";
import type { CaptionProps } from "../../engine/types";
import { clamp, lineStroke, smoothPath, two, type P } from "./kit";
import { BACKING_ALPHA, type SketchLook } from "./look";

const MAX_W = 800;
const PAD_X = 34;

export const Captions: React.FC<CaptionProps<SketchLook>> = ({ look, phrase, t }) => {
  const f = face(look.pairing.label);
  const text = phrase.words.map((w) => w.text).join(" ");
  const size = fitOneLine(text, f.m, { maxW: MAX_W - PAD_X * 2, base: 58 });
  const frame = two(Math.round(t * 30));
  const step = Math.floor(frame / 2);
  const paper = look.ground.paper;
  return (
    <div
      style={{
        whiteSpace: "nowrap",
        ...faceCss(f),
        fontSize: size,
        lineHeight: `${Math.round(size * 1.25)}px`,
        padding: `10px ${PAD_X}px 18px`,
        borderRadius: 18,
        // A patch of clean page: the stock, nearly opaque, feathered.
        background: rgba(paper, BACKING_ALPHA),
        boxShadow: `0 0 18px 10px ${rgba(paper, BACKING_ALPHA)}`,
      }}
    >
      {phrase.words.map((w, i) => {
        const state = wordState(w, t);
        const active = state === "active";
        const ww = textWidth(w.text, f.m, size);
        // The underline grows over the word's first frames, on twos.
        const grow = clamp((two(Math.round(t * 30)) - Math.round(w.start * 30)) / 6);
        const pts: P[] = lineStroke(0, size * 0.14, ww, size * 0.1, 3, i * 7 + 11, 5).map(([x, y], j): P => [
          x + (hash(i * 31 + step, j * 2) - 0.5) * 2 * look.boil,
          y + (hash(i * 31 + step, j * 2 + 1) - 0.5) * 2 * look.boil,
        ]);
        return (
          <React.Fragment key={i}>
            {i > 0 ? " " : ""}
            <span style={{ display: "inline-block", position: "relative", color: state === "ahead" ? look.ink.soft : look.ink.ink }}>
              <Breathe amount={breathAt(t, w)}>{w.text}</Breathe>
              {active && grow > 0 && (
                <svg width={ww} height={size * 0.3} style={{ position: "absolute", left: 0, bottom: -size * 0.06, overflow: "visible" }}>
                  <path
                    d={smoothPath(pts)}
                    pathLength={1}
                    fill="none"
                    stroke={look.accent}
                    strokeWidth={Math.max(3.5, size * 0.09)}
                    strokeLinecap="round"
                    strokeDasharray={grow >= 1 ? undefined : `${grow.toFixed(3)} 1`}
                  />
                </svg>
              )}
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
};
