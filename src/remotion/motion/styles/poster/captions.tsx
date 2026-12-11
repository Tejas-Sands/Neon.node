// styles/poster/captions.tsx — narration captions for Poster: a solid block,
// the active word inverted.
//
// One phrase, ONE nowrap line (the engine packs phrases by a character
// budget; the size shrinks to fit 800px). Words are spans inside that single
// nowrap block, so no word can split. The block is the live scheme's ink
// with ground-coloured text (>= 7:1); the active word is a ground-coloured
// window with ink text (the same pair, inverted), so the caption reads over
// any field, block or oversized element behind it.
import React from "react";
import { wordState } from "../../engine/captions";
import { faceCss } from "../../engine/fonts";
import { fitOneLine } from "../../engine/text";
import type { CaptionProps } from "../../engine/types";
import { facesOf, up } from "./kit";
import { schemeFor, type PosterLook } from "./look";
import { LiveCtx } from "./stage";

const MAX_W = 800;
const PAD_X = 26;
const TRACK = 0.02;
/** Space kept above and below the capitals inside the active word's window, em. */
const WINDOW = 0.24;

export const Captions: React.FC<CaptionProps<PosterLook>> = ({ look, phrase, t }) => {
  const live = React.useContext(LiveCtx) ?? schemeFor(look, 0);
  const { label } = facesOf(look);
  const words = phrase.words.map((w) => ({ w, text: up(w.text) }));
  const line = words.map((x) => x.text).join(" ");
  if (!line) return null;
  const size = fitOneLine(line, label.m, { maxW: MAX_W - 2 * PAD_X, base: 46, trackingEm: TRACK });
  const m = label.m;
  // Centre the capitals in the block, not the font's line box.
  const capTopEm = 0.5 + (m.asc - m.desc) / 2 - m.cap;
  const blockH = Math.round(size * 1.9);
  const padTop = (blockH - m.cap * size) / 2 - capTopEm * size;
  const padBottom = blockH - size - padTop;
  return (
    <div
      style={{
        whiteSpace: "nowrap",
        background: live.ink,
        color: live.ground,
        padding: `${padTop}px ${PAD_X}px ${padBottom}px ${PAD_X}px`,
        ...faceCss(label),
        fontSize: size,
        lineHeight: 1,
        letterSpacing: `${TRACK}em`,
      }}
    >
      {words.map(({ w, text }, i) => {
        const on = wordState(w, t) === "active";
        return (
          <React.Fragment key={i}>
            {i > 0 ? " " : ""}
            <span style={{ position: "relative", display: "inline-block", whiteSpace: "nowrap" }}>
              {on && (
                <span
                  style={{
                    position: "absolute",
                    left: "-0.2em",
                    right: `${-0.2 + TRACK}em`,
                    top: `${capTopEm - WINDOW}em`,
                    height: `${m.cap + 2 * WINDOW}em`,
                    background: live.ground,
                  }}
                />
              )}
              <span style={{ position: "relative", color: on ? live.ink : live.ground }}>{text}</span>
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
};
