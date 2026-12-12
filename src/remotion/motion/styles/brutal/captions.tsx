// styles/brutal/captions.tsx — narration captions for Brutal: one line on an
// outlined white card with a hard ink shadow; the word being spoken sits on
// a block of the video's accent fill.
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
import { INK, WHITE, type BrutalLook } from "./look";

const MAX_W = 840;
const PAD_X = 30;
const LINE = 5;

export const Captions: React.FC<CaptionProps<BrutalLook>> = ({ look, phrase, t }) => {
  const f = face(look.pairing.copy);
  const text = phrase.words.map((w) => w.text).join(" ");
  const size = fitOneLine(text, f.m, { maxW: MAX_W - PAD_X * 2 - LINE * 2, base: 50 });
  const h = Math.round(size * 1.3);
  const spread = Math.max(4, Math.round(size * 0.12));
  const dx = Math.sign(look.shadow.dx) * 8;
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
        padding: `${Math.round(size * 0.22)}px ${PAD_X}px`,
        background: WHITE,
        color: INK,
        border: `${LINE}px solid ${INK}`,
        borderRadius: Math.min(look.radius, 14),
        boxShadow: `${dx}px 8px 0 0 ${INK}`,
      }}
    >
      {phrase.words.map((w, i) => (
        <React.Fragment key={i}>
          {i > 0 ? " " : ""}
          <span style={{ display: "inline-block", ...(i === lit ? { background: look.fills[0], boxShadow: `0 0 0 ${spread}px ${look.fills[0]}`, borderRadius: 3 } : null) }}>{w.text}</span>
        </React.Fragment>
      ))}
    </div>
  );
};
