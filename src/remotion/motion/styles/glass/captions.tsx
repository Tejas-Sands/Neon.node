// styles/glass/captions.tsx — narration captions for Glass: a frosted pill,
// the word being spoken in the accent colour.
//
// One phrase, ONE line, never wrapping: the engine packs phrases by a
// character budget and the size shrinks until the phrase fits (measured
// widths, engine/text.ts). Words are spans inside a single nowrap block, so
// no word can split. The engine positions this block in the caption band.
// The pill is its own dense backing (no backdrop blur: the two real blurs a
// frame may hold belong to the scenes).
import React from "react";
import { wordState } from "../../engine/captions";
import { face, faceCss } from "../../engine/fonts";
import { fitOneLine } from "../../engine/text";
import type { CaptionProps } from "../../engine/types";
import { GLIDE, clamp, glassEdge, glassFill } from "./kit";
import type { GlassLook } from "./look";

const MAX_W = 800;
const PAD_X = 36;
const TRACK = -0.012;

export const Captions: React.FC<CaptionProps<GlassLook>> = ({ look, phrase, t }) => {
  const pal = look.palette;
  const f = face(look.pairing.display);
  const text = phrase.words.map((w) => w.text).join(" ");
  const size = fitOneLine(text, f.m, { maxW: MAX_W - PAD_X * 2, base: 46, trackingEm: TRACK });
  // A phrase settles in over about four frames (a function of time only).
  const p = GLIDE(clamp((t - phrase.start + 0.05) / 0.14));
  return (
    <div
      style={{
        whiteSpace: "nowrap",
        ...faceCss(f),
        fontSize: size,
        lineHeight: `${Math.round(size * 1.2)}px`,
        letterSpacing: `${TRACK}em`,
        padding: `19px ${PAD_X}px 20px`,
        borderRadius: 999,
        background: glassFill(pal, "neutral", pal.capsule, 0.6),
        ...glassEdge(pal, 0, true),
        opacity: 0.35 + 0.65 * p,
        transform: `translate3d(0, ${((1 - p) * 8).toFixed(2)}px, 0)`,
      }}
    >
      {phrase.words.map((w, i) => {
        const state = wordState(w, t);
        return (
          <React.Fragment key={i}>
            {i > 0 ? " " : ""}
            <span style={{ color: state === "active" ? pal.accent : state === "spoken" ? pal.ink : pal.mute }}>{w.text}</span>
          </React.Fragment>
        );
      })}
    </div>
  );
};
