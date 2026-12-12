// styles/riso/captions.tsx — narration captions for Riso: one line on an
// ink strip (the key ink with the paper knocked out of it), a ghost of the
// strip in ink A off register behind it; the word being spoken prints in
// ink B (a colour change: no layout change).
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
import type { RisoLook } from "./look";

const MAX_W = 860;
const PAD_X = 28;
const TRACK = 0.02;

export const Captions: React.FC<CaptionProps<RisoLook>> = ({ look, phrase, t }) => {
  const f = face(look.pairing.strong);
  const words = phrase.words.map((w) => w.text.toUpperCase());
  const text = words.join(" ");
  const size = fitOneLine(text, f.m, { maxW: MAX_W - PAD_X * 2, base: 44, trackingEm: TRACK });
  const h = Math.round(size * 1.3);
  const off = Math.max(2, look.reg);
  // One lit word: the latest that is active (word windows may overlap).
  let lit = -1;
  phrase.words.forEach((w, i) => {
    if (wordState(w, t) === "active") lit = i;
  });
  return (
    <div style={{ position: "relative" }}>
      <div style={{ position: "absolute", inset: 0, background: look.a.hex, mixBlendMode: "multiply", transform: `translate(${off}px, ${off}px)` }} />
      <div
        style={{
          position: "relative",
          whiteSpace: "nowrap",
          ...faceCss(f),
          fontSize: size,
          lineHeight: `${h}px`,
          letterSpacing: `${TRACK}em`,
          padding: `${Math.round(size * 0.2)}px ${PAD_X}px`,
          background: look.key.hex,
          color: look.stock.bg,
        }}
      >
        {words.map((w, i) => (
          <React.Fragment key={i}>
            {i > 0 ? " " : ""}
            <span style={{ display: "inline-block", ...(i === lit ? { color: look.b.hex } : null) }}>{w}</span>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
