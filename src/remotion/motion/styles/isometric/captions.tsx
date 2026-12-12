// styles/isometric/captions.tsx — narration captions for Isometric: one line
// on a flat white pill with a hard iso shadow; the word being spoken sits on a
// toy block.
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
import { PLATE, PLATE_INK, PLATE_SOFT, TOY_INK, shadeOf, type IsoLook } from "./look";

const MAX_W = 820;
const PAD_X = 38;

export const Captions: React.FC<CaptionProps<IsoLook>> = ({ look, phrase, t }) => {
  const f = face(look.pairing.label);
  const text = phrase.words.map((w) => w.text).join(" ");
  const size = fitOneLine(text, f.m, { maxW: MAX_W - PAD_X * 2, base: 56 });
  const h = Math.round(size * 1.3);
  const spread = Math.round(size * 0.14);
  const toy = look.toys[0];
  const side = look.side;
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
        padding: `${Math.round(size * 0.2)}px ${PAD_X}px`,
        borderRadius: h,
        background: PLATE,
        color: PLATE_INK,
        boxShadow: `${side * 12}px 13px 0 0 ${shadeOf(look.toys[1], "right")}`,
      }}
    >
      {phrase.words.map((w, i) => {
        const active = i === lit;
        const ahead = wordState(w, t) === "ahead";
        return (
          <React.Fragment key={i}>
            {i > 0 ? " " : ""}
            <span
              style={{
                display: "inline-block",
                color: active ? TOY_INK : ahead ? PLATE_SOFT : PLATE_INK,
                ...(active ? { background: toy, borderRadius: 4, boxShadow: `0 0 0 ${spread}px ${toy}` } : null),
              }}
            >
              {w.text}
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
};
