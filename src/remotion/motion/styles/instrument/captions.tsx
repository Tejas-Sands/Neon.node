// explainer/captions.tsx — narration captions for the motion-explainer.
// One phrase at a time, ONE line, never wrapping: phrases are packed by a
// character budget and the font shrinks so the phrase fits the line (the
// KaraokeSubtitles contract, Pain Point 6). Words are spans inside a single
// `whiteSpace: nowrap` block, so no word can split.
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { DisplayFont, MonoFont } from "./fonts";
import type { CaptionStyle, ExplainerPalette } from "./look";

type Word = { text: string; start: number; end: number };
type Phrase = { words: Word[]; start: number; end: number };

const PHRASE_MAX_CHARS = 24;

export function buildPhrases(words: Word[]): Phrase[] {
  const out: Phrase[] = [];
  let cur: Word[] = [];
  let chars = 0;
  const flush = () => {
    if (cur.length) out.push({ words: cur, start: cur[0].start, end: cur[cur.length - 1].end });
    cur = [];
    chars = 0;
  };
  for (const w of words) {
    const t = w.text.trim();
    if (!t) continue;
    const prev = cur[cur.length - 1];
    const gap = prev ? w.start - prev.end : 0;
    if (cur.length && (chars + 1 + t.length > PHRASE_MAX_CHARS || gap > 0.6)) flush();
    cur.push({ ...w, text: t });
    chars += (cur.length > 1 ? 1 : 0) + t.length;
    if (/[.!?]$/.test(t)) flush();
  }
  flush();
  return out;
}

export const Captions: React.FC<{
  subtitles: Word[];
  pal: ExplainerPalette;
  style: CaptionStyle;
  mono: MonoFont;
  display: DisplayFont;
}> = ({ subtitles, pal, style, mono, display }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const phrases = React.useMemo(() => buildPhrases(subtitles), [subtitles]);
  const t = f / fps;
  const ph = phrases.find((p, i) => t >= p.start - 0.05 && t < Math.min(p.end + 0.35, phrases[i + 1]?.start ?? Infinity));
  if (!ph) return null;
  const chars = ph.words.reduce((n, w) => n + w.text.length + 1, -1);
  const useMono = style === "plate";
  const charW = useMono ? 0.62 : Math.max(0.6, display.charW * 0.95);
  const maxW = 800;
  const size = Math.max(28, Math.min(useMono ? 44 : 54, Math.floor(maxW / Math.max(1, chars * charW))));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: "25%", display: "flex", justifyContent: "center", pointerEvents: "none", zIndex: 60 }}>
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
    </div>
  );
};
