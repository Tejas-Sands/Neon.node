// styles/paper/captions.tsx — narration captions for Paper: a strip of label
// tape with the phrase typed on it in the label face, and the highlighter
// over the word being spoken.
//
// One phrase, ONE nowrap line: the engine packs phrases by a character
// budget and the type shrinks to fit 800px, so no word can split. Words are
// spans inside that single line. Each new phrase is a new strip, put down at
// its own slight angle; it does not move while it is being read.
import React from "react";
import { wordState } from "../../engine/captions";
import { faceCss } from "../../engine/fonts";
import { hash } from "../../engine/rng";
import { fitOneLine } from "../../engine/text";
import type { CaptionProps } from "../../engine/types";
import { HiRun, Torn, facesOf } from "./kit";
import type { PaperLook } from "./look";

const MAX_W = 800;
const LH = 1.3;

export const Captions: React.FC<CaptionProps<PaperLook>> = ({ look, phrase, t }) => {
  const pal = look.palette;
  const { label } = facesOf(look);
  const track = look.type.labelTrack;
  const words = phrase.words.map((w) => ({ ...w, text: w.text.toUpperCase() }));
  const line = words.map((w) => w.text).join(" ");
  const padX = 30;
  const size = fitOneLine(line, label.m, { maxW: MAX_W - padX * 2, base: 46, trackingEm: track });
  const id = Math.round(phrase.start * 100) + 1;
  const tilt = (hash(id, 5) - 0.5) * 1.5;
  return (
    <Torn id={id % 9973} bg={pal.card} rim={pal.card} edges={[false, true, false, true]} depth={7} nx={2} ny={5} style={{ transform: `rotate(${tilt.toFixed(2)}deg)` }}>
      <div
        style={{
          whiteSpace: "nowrap",
          fontSize: size,
          lineHeight: LH,
          letterSpacing: `${track}em`,
          ...faceCss(label),
          padding: `${Math.round(size * 0.3)}px ${padX}px ${Math.round(size * 0.22)}px`,
          isolation: "isolate",
        }}
      >
        {words.map((w, i) => {
          const state = wordState(w, t);
          // The band swipes on in two steps (on twos), then holds.
          const step = Math.floor(((t - w.start) * 30) / 2);
          const p = state === "active" ? Math.min(1, (step + 1) / 2) : 0;
          return (
            <React.Fragment key={i}>
              {i > 0 ? " " : ""}
              <span style={{ color: state === "ahead" ? pal.inkSoft : pal.ink }}>
                <HiRun p={p} id={id + i * 7} shape={look.hiShape} color={pal.markerCard} fc={label} lh={LH}>
                  {w.text}
                </HiRun>
              </span>
            </React.Fragment>
          );
        })}
      </div>
    </Torn>
  );
};
