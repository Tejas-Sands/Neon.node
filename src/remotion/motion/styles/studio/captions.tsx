// styles/studio/captions.tsx — narration captions for Studio: one line on a
// frosted plate (near-white, dark type); the word being spoken turns the
// deep set colour (a colour change: no layout change).
//
// One phrase, ONE line, never wrapping: the engine packs phrases by a
// character budget and the size shrinks until the phrase fits (measured
// widths, engine/text.ts). Words are whole-word inline blocks inside a
// single nowrap block, so no word can split. The engine positions this
// block in the caption band.
import React from "react";
import { wordState } from "../../engine/captions";
import { face, faceCss } from "../../engine/fonts";
import { fitOneLine } from "../../engine/text";
import type { CaptionProps } from "../../engine/types";
import { INK, PLATE, type StudioLook } from "./look";

const MAX_W = 860;
const PAD_X = 30;

export const Captions: React.FC<CaptionProps<StudioLook>> = ({ look, phrase, t }) => {
  const f = face(look.pairing.label);
  const words = phrase.words.map((w) => w.text);
  const text = words.join(" ");
  const size = fitOneLine(text, f.m, { maxW: MAX_W - PAD_X * 2, base: 46, trackingEm: 0 });
  const h = Math.round(size * 1.3);
  let lit = -1;
  phrase.words.forEach((w, i) => {
    if (wordState(w, t) === "active") lit = i;
  });
  return (
    <div
      style={{
        whiteSpace: "nowrap",
        ...faceCss(f),
        fontSize: size,
        lineHeight: `${h}px`,
        padding: `${Math.round(size * 0.24)}px ${PAD_X}px`,
        background: PLATE,
        borderRadius: 20,
        boxShadow: "0 0 0 1px rgba(22,23,29,0.07), 0 14px 32px rgba(22,23,29,0.14)",
        color: INK,
      }}
    >
      {words.map((w, i) => (
        <React.Fragment key={i}>
          {i > 0 ? " " : ""}
          <span style={{ display: "inline-block", ...(i === lit ? { color: look.set.deep } : null) }}>{w}</span>
        </React.Fragment>
      ))}
    </div>
  );
};
