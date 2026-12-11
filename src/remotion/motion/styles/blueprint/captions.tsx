// styles/blueprint/captions.tsx — narration captions for Blueprint.
//
// A mono annotation on its own plate (so it reads over the grid and over any
// linework behind it), with a pencil underline that is drawn under the word
// being spoken. One phrase, ONE nowrap line: the engine packs phrases by a
// character budget and the size shrinks until the line fits, so no word can
// split (Pain Point 6). Each word is one inline-block atom.
import React from "react";
import { rgba } from "../../engine/color";
import { wordState } from "../../engine/captions";
import { face, faceCss } from "../../engine/fonts";
import { clamp } from "../../engine/rng";
import { fitOneLine } from "../../engine/text";
import type { CaptionProps } from "../../engine/types";
import type { BlueprintLook } from "./look";

const TRACK = 0.04;
const PAD_X = 28;
const MAX_W = 800;

export const Captions: React.FC<CaptionProps<BlueprintLook>> = ({ look, phrase, t }) => {
  const p = look.palette;
  const f = face(look.label);
  const words = phrase.words.map((w) => w.text.toUpperCase());
  const size = fitOneLine(words.join(" "), f.m, { maxW: MAX_W - PAD_X * 2 - 8, base: 44, trackingEm: TRACK });
  const tick = 14;
  const corner = (style: React.CSSProperties) => <div style={{ position: "absolute", width: tick, height: tick, ...style }} />;
  const edge = `3px solid ${p.accent}`;
  return (
    <div
      style={{
        ...faceCss(f),
        position: "relative",
        whiteSpace: "nowrap",
        fontSize: size,
        lineHeight: 1,
        letterSpacing: `${TRACK}em`,
        padding: `22px ${PAD_X}px 26px`,
        background: rgba(p.plate, 0.94),
        border: `2px solid ${rgba(p.ink, 0.26)}`,
        color: p.ink,
      }}
    >
      {corner({ left: -2, top: -2, borderLeft: edge, borderTop: edge })}
      {corner({ right: -2, bottom: -2, borderRight: edge, borderBottom: edge })}
      {phrase.words.map((w, i) => {
        const st = wordState(w, t);
        const u = st === "active" ? clamp((t - w.start) / 0.1) : 0;
        return (
          <React.Fragment key={i}>
            {i > 0 ? " " : ""}
            <span style={{ position: "relative", display: "inline-block", color: st === "ahead" ? p.dim : p.ink }}>
              {words[i]}
              {u > 0 && (
                <span style={{ position: "absolute", left: -3, right: -3, bottom: -13, height: 10, overflow: "hidden", clipPath: u >= 1 ? undefined : `inset(0 ${(1 - u) * 100}% 0 0)` }}>
                  <svg width="100%" height={10} viewBox="0 0 100 10" preserveAspectRatio="none" fill="none" style={{ display: "block" }}>
                    <path d="M1 5.5C18 3 34 7.5 52 5S84 3.5 99 5.5" stroke={p.accent} strokeWidth={4} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </svg>
                </span>
              )}
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
};
