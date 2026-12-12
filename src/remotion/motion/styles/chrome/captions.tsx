// styles/chrome/captions.tsx — narration captions for Chrome: one line on a
// polished chrome bar (light metal, dark type); the word being spoken turns
// the accent's deep shade (a colour change: no layout change).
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
import { INK, type ChromeLook } from "./look";

const MAX_W = 860;
const PAD_X = 30;
const TRACK = 0.04;

export const Captions: React.FC<CaptionProps<ChromeLook>> = ({ look, phrase, t }) => {
  const f = face(look.pairing.label);
  const words = phrase.words.map((w) => w.text.toUpperCase());
  const text = words.join(" ");
  const size = fitOneLine(text, f.m, { maxW: MAX_W - PAD_X * 2, base: 40, trackingEm: TRACK });
  const h = Math.round(size * 1.35);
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
        padding: `${Math.round(size * 0.22)}px ${PAD_X}px`,
        background: `linear-gradient(180deg, ${look.metal.plate[0]} 0%, ${look.metal.plate[1]} 100%)`,
        borderRadius: 14,
        boxShadow: "inset 0 2px 0 rgba(255,255,255,0.9), inset 0 -3px 0 rgba(0,0,0,0.22), 0 12px 28px rgba(0,0,0,0.5)",
        color: INK,
      }}
    >
      {words.map((w, i) => (
        <React.Fragment key={i}>
          {i > 0 ? " " : ""}
          <span style={{ display: "inline-block", ...(i === lit ? { color: look.accent.deep } : null) }}>{w}</span>
        </React.Fragment>
      ))}
    </div>
  );
};
