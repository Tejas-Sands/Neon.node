// styles/neon/captions.tsx — narration captions for Neon: a dark plate with
// a tube outline, sitting on the wet floor; the word being spoken lights up
// in the tube's colour.
//
// One phrase, ONE line, never wrapping: the engine packs phrases by a
// character budget and the size shrinks until the phrase fits (measured
// widths, engine/text.ts). Words are spans inside a single nowrap block, so
// no word can split. The engine positions this block in the caption band.
import React from "react";
import { rgba } from "../../engine/color";
import { wordState } from "../../engine/captions";
import { face, faceCss } from "../../engine/fonts";
import { fitOneLine } from "../../engine/text";
import type { CaptionProps } from "../../engine/types";
import { arrive, clamp } from "./kit";
import { PLATE_ALPHA, coreOf, plateOf, type NeonLook } from "./look";

const MAX_W = 820;
const PAD_X = 38;

export const Captions: React.FC<CaptionProps<NeonLook>> = ({ look, phrase, t }) => {
  const pal = look.palette;
  const f = face(look.pairing.label);
  const tube = pal.tubes[(look.rot + 1) % 2];
  const text = phrase.words.map((w) => w.text).join(" ");
  const size = fitOneLine(text, f.m, { maxW: MAX_W - PAD_X * 2, base: 46 });
  // The plate settles over about four frames (a function of time only).
  const p = arrive((t - phrase.start + 0.05) * 30, 0, 5);
  return (
    <div
      style={{
        whiteSpace: "nowrap",
        ...faceCss(f),
        fontSize: size,
        lineHeight: `${Math.round(size * 1.22)}px`,
        padding: `17px ${PAD_X}px 19px`,
        borderRadius: 22,
        background: rgba(plateOf(pal), PLATE_ALPHA),
        border: `2.5px solid ${rgba(coreOf(tube), 0.85)}`,
        boxShadow: `0 0 10px ${rgba(tube, 0.55)}, 0 0 26px ${rgba(tube, 0.25)}, inset 0 0 12px ${rgba(tube, 0.22)}`,
        opacity: clamp(0.4 + 0.6 * p),
        transform: `translate3d(0, ${((1 - p) * 6).toFixed(2)}px, 0)`,
      }}
    >
      {phrase.words.map((w, i) => {
        const state = wordState(w, t);
        const lit = state === "active";
        return (
          <React.Fragment key={i}>
            {i > 0 ? " " : ""}
            <span
              style={{
                color: lit ? coreOf(tube) : state === "spoken" ? pal.paint : pal.mute,
                textShadow: lit ? `0 0 3px ${rgba(coreOf(tube), 0.8)}, 0 0 12px ${rgba(tube, 0.9)}, 0 0 26px ${rgba(tube, 0.5)}` : undefined,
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
