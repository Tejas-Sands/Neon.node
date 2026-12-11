// styles/terminal/captions.tsx — narration captions: the console's status
// line. One phrase, ONE nowrap line (the engine packs phrases by a character
// budget; the size shrinks so the phrase fits 800px — it never wraps and no
// word can split, AI_CONTEXT Pain Point 6). The word being spoken is in
// inverse video; nothing fades, a word is either pending, lit or spoken.
// The engine positions this block in the caption band.
import React from "react";
import { rgba } from "../../engine/color";
import { faceCss } from "../../engine/fonts";
import { wordState } from "../../engine/captions";
import { fitOneLine } from "../../engine/text";
import type { CaptionProps } from "../../engine/types";
import { glowText, kitOf } from "./kit";
import type { TermLook } from "./look";

const MAX_W = 800;
const PAD_X = 12;
const BORDER = 2;

export const Captions: React.FC<CaptionProps<TermLook>> = ({ look, phrase, t }) => {
  const k = kitOf(look);
  const pal = look.palette;
  const f = k.body;
  const words = phrase.words.map((w) => w.text.toUpperCase());
  if (!words.length) return null;
  // Every word sits in a block padded half a space either side, so the line
  // is as wide as the phrase with its spaces plus one more space.
  const space = f.m.adv[" "] ?? f.m.def;
  const base = Math.max(40, Math.min(54, Math.round(k.B * 1.06)));
  const size = fitOneLine(`${words.join(" ")} `, f.m, { maxW: MAX_W - (PAD_X + BORDER) * 2, base });
  const h = Math.round(size * 1.42);
  return (
    <div
      style={{
        ...faceCss(f),
        whiteSpace: "nowrap",
        fontSize: size,
        height: h,
        lineHeight: `${h}px`,
        fontVariantLigatures: "none",
        padding: `0 ${PAD_X}px`,
        background: rgba(pal.glass, 0.94),
        border: `${BORDER}px solid ${pal.chrome}`,
        boxShadow: `0 0 18px ${rgba(pal.glow, 0.22)}`,
      }}
    >
      {phrase.words.map((w, i) => {
        const state = wordState(w, t);
        const active = state === "active";
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              height: h,
              padding: `0 ${space / 2}em`,
              background: active ? pal.ink : undefined,
              color: active ? pal.glass : state === "spoken" ? pal.ink : pal.dim,
              textShadow: state === "spoken" ? glowText(pal.glow, 1) : undefined,
            }}
          >
            {words[i]}
          </span>
        );
      })}
    </div>
  );
};
