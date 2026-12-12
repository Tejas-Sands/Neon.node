// styles/dither/captions.tsx — narration captions for Dither: one line on a
// solid ink bar in paper type; the word being spoken is inverted (ink type
// on a paper block).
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
import type { DitherLook } from "./look";

const MAX_W = 840;
const PAD_X = 32;

export const Captions: React.FC<CaptionProps<DitherLook>> = ({ look, phrase, t }) => {
  const f = face(look.pairing.label);
  const text = phrase.words.map((w) => w.text).join(" ");
  const size = fitOneLine(text, f.m, { maxW: MAX_W - PAD_X * 2, base: 50 });
  const h = Math.round(size * 1.34);
  const spread = Math.max(4, Math.round(size * 0.12));
  const ink = look.ink;
  const paper = look.paper.bg;
  // One lit word: the latest that is active (word windows may overlap).
  let lit = -1;
  phrase.words.forEach((w, i) => {
    if (wordState(w, t) === "active") lit = i;
  });
  return (
    <div style={{ whiteSpace: "nowrap", ...faceCss(f), fontSize: size, lineHeight: `${h}px`, padding: `${Math.round(size * 0.22)}px ${PAD_X}px`, background: ink, color: paper }}>
      {phrase.words.map((w, i) => (
        <React.Fragment key={i}>
          {i > 0 ? " " : ""}
          <span style={{ display: "inline-block", ...(i === lit ? { background: paper, color: ink, boxShadow: `0 0 0 ${spread}px ${paper}` } : null) }}>{w.text}</span>
        </React.Fragment>
      ))}
    </div>
  );
};
