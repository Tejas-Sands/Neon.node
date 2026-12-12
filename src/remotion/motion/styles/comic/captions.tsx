// styles/comic/captions.tsx — narration captions for Comic: one line in a
// yellow narration box with an ink border, in capitals like comic
// narration; the word being spoken turns the deep accent and grows a
// little (a transform: no layout change).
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
import { INK, type ComicLook } from "./look";

const MAX_W = 860;
const PAD_X = 28;
const LINE = 4;
const TRACK = 0.02;

export const Captions: React.FC<CaptionProps<ComicLook>> = ({ look, phrase, t }) => {
  const f = face(look.pairing.copy);
  const words = phrase.words.map((w) => w.text.toUpperCase());
  const text = words.join(" ");
  const size = fitOneLine(text, f.m, { maxW: MAX_W - PAD_X * 2 - LINE * 2, base: 46, trackingEm: TRACK });
  const h = Math.round(size * 1.3);
  // One lit word: the latest that is active (word windows may overlap).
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
        letterSpacing: `${TRACK}em`,
        padding: `${Math.round(size * 0.18)}px ${PAD_X}px`,
        background: look.box,
        color: INK,
        border: `${LINE}px solid ${INK}`,
      }}
    >
      {words.map((w, i) => (
        <React.Fragment key={i}>
          {i > 0 ? " " : ""}
          <span style={{ display: "inline-block", ...(i === lit ? { color: look.deep, transform: "scale(1.06)" } : null) }}>{w}</span>
        </React.Fragment>
      ))}
    </div>
  );
};
