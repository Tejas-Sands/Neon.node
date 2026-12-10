// styles/instrument/captions.tsx — narration captions for Instrument.
// One phrase, ONE line, never wrapping: the engine packs phrases by a
// character budget (engine/captions.ts) and the font shrinks so the phrase
// fits the line (Pain Point 6). Words are spans inside a single
// `whiteSpace: nowrap` block, so no word can split. The engine positions
// this block in the caption band.
import React from "react";
import type { CaptionProps } from "../../engine/types";
import { fontsOf } from "./fonts";
import type { ExplainerLook } from "./look";

export const Captions: React.FC<CaptionProps<ExplainerLook>> = ({ look, phrase: ph, t }) => {
  const { display, mono } = fontsOf(look);
  const pal = look.palette;
  const style = look.caption;
  const chars = ph.words.reduce((n, w) => n + w.text.length + 1, -1);
  const useMono = style === "plate";
  const charW = useMono ? 0.62 : Math.max(0.6, display.charW * 0.95);
  const maxW = 800;
  const size = Math.max(28, Math.min(useMono ? 44 : 54, Math.floor(maxW / Math.max(1, chars * charW))));
  return (
    <div
      style={{
        whiteSpace: "nowrap",
        fontFamily: useMono ? mono.family : display.family,
        fontWeight: useMono ? mono.strongWeight : display.weight,
        fontSize: size,
        letterSpacing: useMono ? "0.04em" : display.tracking,
        textTransform: "uppercase",
        color: pal.ink,
        padding: style === "plate" ? "12px 22px" : "4px 8px",
        borderRadius: 14,
        background: style === "plate" ? `${pal.bg}d9` : undefined,
        border: style === "plate" ? `1.5px solid ${pal.hud}55` : undefined,
        textShadow: style === "plate" ? undefined : `0 3px 18px ${pal.bg}, 0 0 4px ${pal.bg}`,
      }}
    >
      {ph.words.map((w, i) => {
        const active = t >= w.start && t < w.end + 0.08;
        const spoken = t >= w.start;
        return (
          <React.Fragment key={i}>
            {i > 0 ? " " : ""}
            <span
              style={{
                color: active ? pal.accent : spoken ? pal.ink : pal.mute,
                textDecoration: style === "underline" && active ? `underline ${pal.accent}` : undefined,
                textUnderlineOffset: style === "underline" ? "0.18em" : undefined,
                textDecorationThickness: style === "underline" ? "0.08em" : undefined,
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
