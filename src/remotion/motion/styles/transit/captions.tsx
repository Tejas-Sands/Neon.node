// styles/transit/captions.tsx — narration captions for Transit: one line on
// a pill in the route colour (text in the route's own text colour); the word
// being spoken sits on a plate of the ground, in ink — like the lit stop on
// a strip map.
//
// One phrase, ONE line, never wrapping: the engine packs phrases by a
// character budget and the size shrinks until the phrase fits (measured
// widths, engine/text.ts). Words are whole-word inline blocks inside a
// single nowrap block, so no word can split; the plate is a background and
// a box-shadow spread, so it never changes the line's layout. The engine
// positions this block in the caption band.
import React from "react";
import { wordState } from "../../engine/captions";
import { face, faceCss } from "../../engine/fonts";
import { fitOneLine } from "../../engine/text";
import type { CaptionProps } from "../../engine/types";
import type { TransitLook } from "./look";

const MAX_W = 820;
const PAD_X = 40;

export const Captions: React.FC<CaptionProps<TransitLook>> = ({ look, phrase, t }) => {
  const f = face(look.pairing.label);
  const text = phrase.words.map((w) => w.text).join(" ");
  const size = fitOneLine(text, f.m, { maxW: MAX_W - PAD_X * 2, base: 56 });
  const h = Math.round(size * 1.3);
  const spread = Math.round(size * 0.14);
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
        background: look.route.line,
        color: look.route.on,
      }}
    >
      {phrase.words.map((w, i) => {
        const active = i === lit;
        return (
          <React.Fragment key={i}>
            {i > 0 ? " " : ""}
            <span
              style={{
                display: "inline-block",
                ...(active ? { background: look.ground.bg, color: look.ground.ink, borderRadius: spread * 1.5, boxShadow: `0 0 0 ${spread}px ${look.ground.bg}` } : null),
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
