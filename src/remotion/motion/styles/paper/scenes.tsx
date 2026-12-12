// styles/paper/scenes.tsx — one component per beat kind for the Paper style.
//
// GROUNDING: a scene prints only beat.content (filled by the engine's
// planner from the scene's own script fields), bar labels through
// barLabelAt, the answer letter, the channel name, the alert label, option
// letters, and the two chrome words in look.ts ("Via", "vs"). Everything
// else on the page is non-textual: rules, ticks, rings, tape, halftone.
// The marker highlights by a fixed rule (kit.tsx keyFlags), never by taste.
//
// OBJECTS: library objects (beat.objects, drawn by art.tsx) go only where a
// layout below computed free room — the hook's picture hole, the icon
// roundel, a notepad row's empty end, the corners beside versus clippings,
// the band under a card or above a slam or payoff. No room, no object. Under
// the current planner rules a scene also draws at most one kit ornament
// (ring, underline, accent, frame or pointer) in place of its old mark;
// legacy plans keep the old marks exactly.
//
// LAYOUT: inside pages share one grid — the slug (kicker) at the head of the
// column, the scene's own idea beneath it, everything inside x 90..950 and
// y 288..1286. Each beat has its own layout idea; see the comment on each.
import React from "react";
import { useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import { faceCss } from "../../engine/fonts";
import { ICONS } from "../../engine/icons";
import { barLabelAt } from "../../engine/plan";
import { clamp, hash } from "../../engine/rng";
import { ALERT_LABEL, CHANNEL_NAME, COLUMN_W, SAFE } from "../../engine/safe";
import { fitOneLine, textWidth } from "../../engine/text";
import { EASE, prog } from "../../engine/timeline";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import type { Beat, BeatKind, SceneCtx } from "../../engine/types";
import {
  Aside,
  Draw,
  Label,
  Lines,
  Odometer,
  Placed,
  Rule,
  RubberStamp,
  SLUG_TOP,
  STAG,
  Slug,
  Tape,
  Torn,
  UNIT,
  baselineEm,
  ent,
  facesOf,
  fitText,
  groupDigits,
  halftoneUri,
  hatch,
  penFace,
  ringPath,
  scribblePath,
  shown,
  stampStep,
  tickPath,
  two,
  typeRate,
  type Faces,
  type Fitted,
  type TextSpec,
} from "./kit";
import { art } from "./art";
import type { Align, PaperLook } from "./look";

type Ctx = SceneCtx<PaperLook>;

const X0 = SAFE.side;
const TOP = Math.round(SAFE.H * SAFE.top);
const BOTTOM = Math.round(SAFE.H * (1 - SAFE.bottom));
/** Top of the area under the slug. */
const BODY_TOP = SLUG_TOP + 76;
/** Left-aligned text stops at x 950: clear of the button rail below y 900. */
const TEXT_W = 860;
const CENTER_W = 820;
const LETTERS = "ABCD";

// ---------------------------------------------------------------------------
// The object library (art.tsx)
// ---------------------------------------------------------------------------
const Obj = art.Object;
const OrnArt = art.Ornament;
const N_TREAT = art.treatments.length;
const saltFor = (look: PaperLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);

/** One library object in a size x size box at `style`'s position. */
const Thing: React.FC<{ look: PaperLook; beat: Beat; id: string; size: number; at: number; slot: number; salt?: number; variant?: number; style?: React.CSSProperties }> = ({
  look,
  beat,
  id,
  size,
  at,
  slot,
  salt,
  variant,
  style,
}) => {
  const s = salt ?? saltFor(look, beat, slot);
  return (
    <div style={{ position: "absolute", width: size, height: size, pointerEvents: "none", ...style }}>
      <Obj look={look} id={id} size={size} variant={variant ?? treatmentPick(s, N_TREAT)} at={at} salt={s} risk={beat.risk} />
    </div>
  );
};

/** The scene's one kit ornament in a w x h box. */
const Mark: React.FC<{ look: PaperLook; beat: Beat; role: OrnamentRole; w: number; h: number; at: number; style?: React.CSSProperties }> = ({ look, beat, role, w, h, at, style }) => {
  const s = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <div style={{ position: "absolute", width: w, height: h, pointerEvents: "none", ...style }}>
      <OrnArt look={look} role={role} w={w} h={h} variant={variantPick(s, art.ornaments[role])} at={at} salt={s} />
    </div>
  );
};

type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The height kit.tsx Aside gives `text`. */
const asideHeight = (text: string, look: PaperLook, F: Faces, maxW: number, size = 48): number => {
  if (!text.trim()) return 0;
  if (!look.note) return fitText({ text, face: F.body, maxW, base: size, min: 30, maxLines: 3, lh: 1.24 }).height;
  return Math.max(62, fitText({ text, face: penFace(), maxW: maxW - 58 - 18, base: Math.round(size * 1.42), min: 38, maxLines: 3, lh: 1.02 }).height);
};

// ---------------------------------------------------------------------------
// Key frames shared with index.ts (sound cues land on the same frames).
// ---------------------------------------------------------------------------
/** First entrance of a scene: later scenes wait for the sheet to arrive. */
export const startOf = (beat: Beat, enterAt: number) => enterAt + (beat.index > 0 ? 6 : 0);
export const tickerSettle = (beat: Beat, a: number) => a + clamp(Math.round(beat.dur * 0.3), 18, 40);
export const stampLands = (beat: Beat, a: number) => a + clamp(Math.round(beat.dur * 0.2), 12, 26);
export const revealRingAt = (a: number) => a + 22;
/** The hook's picture stamp lands after the cover frame. */
export const HOOK_STAMP_AT = 8;
export const LOGO_SWIPE_AT = 16;

// ---------------------------------------------------------------------------
// Layout helpers
// ---------------------------------------------------------------------------
const Area: React.FC<{
  top: number;
  bottom?: number;
  align: Align;
  justify?: React.CSSProperties["justifyContent"];
  children?: React.ReactNode;
}> = ({ top, bottom = BOTTOM, align, justify = "center", children }) => (
  <div
    style={{
      position: "absolute",
      left: X0,
      width: COLUMN_W,
      top,
      height: bottom - top,
      display: "flex",
      flexDirection: "column",
      alignItems: align === "center" ? "center" : "flex-start",
      justifyContent: justify,
    }}
  >
    {children}
  </div>
);

const Gap: React.FC<{ h: number }> = ({ h }) => <div style={{ height: Math.max(0, h), flexShrink: 0 }} />;

const titleCase = (s: string) => s.toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase());
/** Distance from the bottom of a line box up to its baseline, px. */
const baseFromBottom = (fc: Faces["display"], size: number, lineH: number) => lineH - baselineEm(fc, lineH / size) * size;
const displaySpec = (look: PaperLook, F: Faces, text: string, base: number, maxW: number, maxLines: number, min?: number): TextSpec => ({
  text,
  face: F.display,
  maxW,
  base: Math.round(base * look.typeScale * look.type.k),
  min,
  maxLines,
  lh: look.type.lh,
  track: look.type.track,
});

/** A lettered or blank ink roundel (quiz letters). */
const Roundel: React.FC<{ letter: string; size: number; F: Faces; look: PaperLook }> = ({ letter, size, F, look }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: "50%",
      border: `${Math.max(3, Math.round(size * 0.065))}px solid ${look.palette.ink}`,
      boxSizing: "border-box",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    }}
  >
    <div style={{ whiteSpace: "nowrap", fontSize: Math.round(size * 0.56), lineHeight: 1, ...faceCss(F.display), color: look.palette.accentInk }}>{letter}</div>
  </div>
);

/** The subject icon as a one-colour rubber-stamp impression: a halftone
 * disc, two rings and the line icon, all in the stamp-pad ink. */
const IconStamp: React.FC<{ look: PaperLook; icon: string; size: number; at: number; tilt: number; id: number; style?: React.CSSProperties }> = ({
  look,
  icon,
  size,
  at,
  tilt,
  id,
  style,
}) => {
  const pal = look.palette;
  const ink = pal.accentInk;
  const paths = ICONS[icon] ?? ICONS.node;
  const uri = halftoneUri(`stamp-${pal.name}-${size}`, size, size, Math.max(9, Math.round(size / 24)), ink, (u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    return d > 0.82 ? 0 : 0.08 + 0.5 * Math.pow(clamp((u + v) / 2), 1.7);
  });
  const g = size * 0.5;
  return (
    <RubberStamp at={at} id={id} tilt={tilt} color={ink} framed={false} style={style}>
      <div style={{ position: "relative", width: size, height: size }}>
        <div style={{ position: "absolute", inset: 0, backgroundImage: uri }} />
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ position: "absolute", inset: 0 }}>
          <circle cx={size / 2} cy={size / 2} r={size / 2 - 6} fill="none" stroke={ink} strokeWidth={Math.max(5, size * 0.024)} />
          <circle cx={size / 2} cy={size / 2} r={size / 2 - 6 - size * 0.05} fill="none" stroke={ink} strokeWidth={Math.max(2, size * 0.008)} />
        </svg>
        <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, overflow: "visible" }}>
          {paths.map((d, i) => (
            <path key={`k${i}`} d={d} fill="none" stroke={pal.paper} strokeWidth={4.4} strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {paths.map((d, i) => (
            <path key={i} d={d} fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </svg>
      </div>
    </RubberStamp>
  );
};

const Diamonds: React.FC<{ look: PaperLook; at: number }> = ({ look, at }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  return (
    <div style={{ display: "flex", gap: 12, marginLeft: "auto", paddingRight: 6, opacity: shown(f, at) ? 1 : 0 }}>
      {[pal.ink, pal.accent, pal.ink].map((c, i) => (
        <div key={i} style={{ width: 13, height: 13, background: c, boxShadow: `inset 0 0 0 2px ${pal.ink}`, transform: "rotate(45deg)" }} />
      ))}
    </div>
  );
};

// ---------------------------------------------------------------------------
// hook — the front page: nameplate, dateline, headline, rule, deck.
// ---------------------------------------------------------------------------
const MAST_H = 236;

/** The nameplate carries the channel name and nothing else that is text;
 * the dateline under it carries the source ("Via <domain>") or ornaments. */
const Masthead: React.FC<{ look: PaperLook; F: Faces; at: number; via: string }> = ({ look, F, at, via }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const kind = look.masthead;
  const name = titleCase(CHANNEL_NAME);
  const size = fitOneLine(name, F.display.m, { maxW: kind === "flag" ? 640 : 800, base: Math.round((kind === "flag" ? 112 : 124) * look.type.k), trackingEm: look.type.track });
  const plateH = 148;
  const plate = (color: string): React.CSSProperties => ({
    whiteSpace: "nowrap",
    fontSize: size,
    lineHeight: `${plateH}px`,
    height: plateH,
    letterSpacing: `${look.type.track}em`,
    ...faceCss(F.display),
    color,
  });
  const dateline = (
    <div style={{ height: 54, display: "flex", alignItems: "center" }}>
      <Label text={via ? `Via ${via}` : ""} fc={F.label} look={look} maxW={640} size={28} color={pal.ink} at={at + 14} />
      <Diamonds look={look} at={at + 14} />
    </div>
  );
  return (
    <div style={{ position: "absolute", left: X0, top: TOP, width: COLUMN_W, height: MAST_H, display: "flex", flexDirection: "column" }}>
      {kind === "rules" && (
        <>
          <Rule p={ent(f, at)} color={pal.ink} kind="thin" origin="center" />
          <Placed at={at} id={5} look={look} dy={-40} amp={1} style={{ ...plate(pal.ink), textAlign: "center" }}>
            {name}
          </Placed>
          <Rule p={ent(f, at + STAG)} color={pal.ink} kind={look.rule} origin="center" />
        </>
      )}
      {kind === "flag" && (
        <>
          <Rule p={ent(f, at)} color={pal.ink} kind="bold" />
          <div style={{ display: "flex", alignItems: "center", height: plateH + 8 }}>
            <Placed at={at} id={5} look={look} dx={-60} amp={1} style={plate(pal.ink)}>
              {name}
            </Placed>
            <div style={{ marginLeft: "auto", width: 150, display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-end" }}>
              {[150, 104, 58].map((w, i) => (
                <div key={i} style={{ width: w, height: i === 0 ? 8 : 3, background: i === 1 ? pal.accent : pal.ink, boxShadow: i === 1 ? `inset 0 0 0 1.5px ${pal.ink}` : undefined, transform: `scaleX(${ent(f, at + STAG * (i + 1)).toFixed(3)})`, transformOrigin: "100% 50%" }} />
              ))}
            </div>
          </div>
          <Rule p={ent(f, at + STAG)} color={pal.ink} kind="thin" />
        </>
      )}
      {kind === "box" && (
        <Placed at={at} id={5} look={look} dy={-50} amp={0.8} style={{ ...plate(pal.paper), height: plateH + 12, lineHeight: `${plateH + 12}px`, background: pal.ink, textAlign: "center" }}>
          {name}
        </Placed>
      )}
      {dateline}
      <Rule p={ent(f, at + STAG * 2)} color={pal.ink} kind={kind === "box" ? look.rule : "thin"} origin={kind === "rules" ? "center" : "left"} />
    </div>
  );
};

const HookScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  // enterAt is the style's hookEnter: everything below has landed by frame 0.
  const a = enterAt;
  const center = look.align === "center";
  const maxW = center ? CENTER_W : TEXT_W;
  const deck: TextSpec = { text: c.sub, face: F.italic, maxW: maxW - 30, base: 62, min: 36, maxLines: 3, lh: 1.2 };
  const df = fitText(deck);
  const alertH = beat.alert ? 104 : 0;
  // Width alone can set four 184px lines, which runs into the captions: step
  // the headline down until the story fits above the safe bottom with the
  // minimum lead (16).
  const budget = BOTTOM - (TOP + MAST_H) - alertH - (df.lines.length ? 72 : 0) - df.height - 16;
  let headBase = 184;
  let head = displaySpec(look, F, c.head, headBase, maxW, 4, 58);
  let hf = fitText(head);
  while (hf.height > budget && head.base > 66) {
    headBase -= 8;
    head = displaySpec(look, F, c.head, headBase, maxW, 4, 58);
    hf = fitText(head);
  }
  const ruleH = hf.lines.length && df.lines.length ? 34 + 8 + 30 : 0;
  const total = alertH + hf.height + ruleH + df.height;
  const top = TOP + MAST_H;
  const room = BOTTOM - top - total;
  // The story hangs from the nameplate like a front page. A picture stamp
  // (the subject icon) lands after the cover frame wherever the page has a
  // hole for it: beside a short first line, under the story, or beside the
  // deck's last line. No hole, no stamp.
  const lead = clamp(room * 0.32, 16, 64);
  const S = 196;
  const headTop = top + lead + alertH;
  const storyBottom = top + lead + total;
  const widthOf = (fit: Fitted, i: number, face: Faces["display"], track = 0) => (fit.lines[i] ? textWidth(fit.lines[i], face.m, fit.size, track) : 0);
  const holeAt = (right: number): { left: number; top: number; tilt: number } | null => {
    if (!center && hf.lines.length >= 2 && hf.lineH >= S - 16 && X0 + widthOf(hf, 0, F.display, look.type.track) + 56 <= right) {
      return { left: right, top: headTop + (hf.lineH - S) / 2 - 8, tilt: 8 };
    }
    if (storyBottom + 30 <= BOTTOM - S) return { left: center ? (SAFE.W - S) / 2 : right - 40, top: BOTTOM - S - 4, tilt: center ? -7 : 8 };
    if (!center && df.lines.length > 0 && storyBottom - df.lineH + 16 <= BOTTOM - S && X0 + widthOf(df, df.lines.length - 1, F.italic) + 44 <= right) {
      return { left: right, top: BOTTOM - S - 4, tilt: 8 };
    }
    return null;
  };
  // Without a library object, the legacy picture stamp lands after the cover
  // frame in its hole. A library object has landed by frame 0, in the largest
  // square (140..220) that fits beside a run of short lines on a left-aligned
  // page, or under the story, inside the rail margin.
  const main = beat.objects.main;
  const stamp = main ? null : holeAt(X0 + TEXT_W - S + 30);
  const heroBox = (): { left: number; top: number; s: number } | null => {
    const RIGHT = X0 + TEXT_W;
    const rows: { top: number; h: number; right: number }[] = [];
    if (beat.alert) rows.push({ top: top + lead, h: alertH, right: X0 + 620 });
    hf.lines.forEach((_, i) => rows.push({ top: headTop + i * hf.lineH, h: hf.lineH, right: X0 + widthOf(hf, i, F.display, look.type.track) }));
    if (ruleH) rows.push({ top: headTop + hf.height + 34, h: 8, right: X0 + 150 });
    const deckTop = headTop + hf.height + ruleH;
    df.lines.forEach((_, j) => rows.push({ top: deckTop + j * df.lineH, h: df.lineH, right: X0 + widthOf(df, j, F.italic) }));
    let best: { left: number; top: number; s: number } | null = null;
    if (!center) {
      for (let k = 0; k < rows.length; k++) {
        let maxRight = 0;
        for (let m = k; m < rows.length; m++) {
          maxRight = Math.max(maxRight, rows[m].right);
          const spanH = rows[m].top + rows[m].h - rows[k].top;
          const sz = Math.floor(Math.min(220, spanH - 12, RIGHT - 44 - maxRight));
          if (sz >= 140 && (!best || sz > best.s)) best = { left: RIGHT - sz, top: rows[k].top + (spanH - sz) / 2, s: sz };
        }
      }
    }
    const below = Math.floor(Math.min(220, BOTTOM - storyBottom - 34));
    if (below >= 140 && (!best || below > best.s)) best = { left: center ? (SAFE.W - below) / 2 : RIGHT - below - 40, top: BOTTOM - below - 4, s: below };
    return best;
  };
  const hero = main ? heroBox() : null;
  return (
    <>
      <Masthead look={look} F={F} at={a} via={c.via} />
      <Area top={top} align={look.align} justify="flex-start">
        <Gap h={lead} />
        {beat.alert && (
          <div style={{ height: alertH, display: "flex", alignItems: "flex-start", flexShrink: 0 }}>
            <RubberStamp at={a + 28} id={31} tilt={-3} color={pal.accentInk} border={6} radius={10} pad="9px 22px 4px">
              <div style={{ whiteSpace: "nowrap", fontSize: 38, lineHeight: 1.2, letterSpacing: `${look.type.labelTrack}em`, ...faceCss(F.label) }}>{ALERT_LABEL}</div>
            </RubberStamp>
          </div>
        )}
        <Lines {...head} look={look} color={pal.ink} align={look.align} at={a + 8} id={11} hi={{ mode: "key", at: a + 26 }} inked />
        {ruleH > 0 && (
          <>
            <Gap h={34} />
            <Rule p={ent(f, a + 20)} color={pal.ink} kind="bold" width={150} origin={center ? "center" : "left"} />
            <Gap h={30} />
          </>
        )}
        <Lines {...deck} look={look} color={pal.ink} align={look.align} at={a + 22} id={12} hi={{ mode: "numbers", at: 14 }} travel={0.5} />
      </Area>
      {stamp && <IconStamp look={look} icon={beat.icon} size={S} at={HOOK_STAMP_AT} tilt={stamp.tilt} id={beat.index * 100 + 13} style={{ position: "absolute", left: stamp.left, top: stamp.top }} />}
      {main && hero && <Thing look={look} beat={beat} id={main} size={hero.s} at={a + 2} slot={SLOT_MAIN} style={{ left: hero.left, top: hero.top }} />}
    </>
  );
};

// ---------------------------------------------------------------------------
// ticker — a large serif numeral on odometer wheels; when the last wheel
// locks, the marker rings it.
// ---------------------------------------------------------------------------
const TickerScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const current = React.useContext(CurrentPlanContext);
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  const a = startOf(beat, enterAt);
  const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  // "about $" -> a lead word above the numeral and a symbol on it.
  const pm = num.prefix.match(/^(.*?)([$€£¥]?)$/);
  const lead = (pm?.[1] ?? "").trim();
  const sym = pm?.[2] ?? "";
  // A long suffix ("/ 10") is set small after the numeral; a short one
  // ("%", "B") is part of it.
  const tail = num.suffix.length > 2 ? num.suffix : "";
  const main = `${sym}${num.number}${tail ? "" : num.suffix}`;
  const center = look.align === "center";
  const maxW = 850;
  const lh = 1;
  const size = fitOneLine(main || "0", F.display.m, { maxW: tail ? maxW * 0.72 : maxW, base: Math.round(330 * look.typeScale * look.type.k), tabular: true });
  const H = Math.round(size * lh);
  const mainW = main ? textWidth(main, F.display.m, size, 0, true) : 0;
  const ts = Math.round(size * 0.4);
  const tsH = Math.round(ts * 1.1);
  const tailW = tail ? textWidth(tail, F.display.m, ts) + size * 0.1 : 0;
  const rowW = mainW + tailW;
  const settle = tickerSettle(beat, a);
  const rw = rowW + 96;
  const rh = H * 0.9 + 60;
  return (
    <>
      <Slug text={c.kicker} look={look} faces={F} at={a} />
      <Area top={BODY_TOP} align={look.align}>
        <Lines text={lead} face={F.italic} look={look} maxW={TEXT_W} base={54} min={8} maxLines={1} lh={1.2} color={pal.inkSoft} align={look.align} at={a} id={beat.index * 100 + 1} />
        {main && (
          <Placed at={a} id={beat.index * 100 + 2} look={look} dy={80} amp={1.2} style={{ position: "relative", display: "flex", alignItems: "flex-end" }}>
            <Odometer text={main} fc={F.display} size={size} color={pal.ink} at={a + 2} settle={settle} lh={lh} />
            {tail && (
              <div
                style={{
                  whiteSpace: "nowrap",
                  fontSize: ts,
                  height: tsH,
                  lineHeight: `${tsH}px`,
                  marginLeft: size * 0.1,
                  marginBottom: baseFromBottom(F.display, size, H) - baseFromBottom(F.display, ts, tsH),
                  ...faceCss(F.display),
                  color: pal.ink,
                }}
              >
                {tail}
              </div>
            )}
            {current ? (
              <Mark look={look} beat={beat} role="ring" w={rw} h={rh} at={settle + 2} style={{ left: `calc(50% - ${rw / 2}px)`, top: (H - rh) / 2 + H * 0.02 }} />
            ) : (
              <Draw d={ringPath(rw, rh, beat.index * 100 + 3, 3.4)} p={ent(f, settle + 2)} color={pal.accent} width={13} w={rw} h={rh} style={{ left: `calc(50% - ${rw / 2}px)`, top: (H - rh) / 2 + H * 0.02 }} />
            )}
          </Placed>
        )}
        <Gap h={46} />
        <Lines {...displaySpec(look, F, c.head, 104, center ? CENTER_W : TEXT_W, 2, 44)} look={look} color={pal.ink} align={look.align} at={a + 10} id={beat.index * 100 + 4} />
        <Gap h={22} />
        <Aside text={c.sub} look={look} faces={F} at={a + 18} id={beat.index * 100 + 5} maxW={center ? CENTER_W : TEXT_W - 40} align={look.align} />
      </Area>
    </>
  );
};

// ---------------------------------------------------------------------------
// dial — an inked pie: the count is a paper label pasted on its centre and
// the hatched sector follows the count.
// ---------------------------------------------------------------------------
const DialScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  const a = startOf(beat, enterAt);
  const cnt = c.count ?? { from: 0, to: 0, suffix: "" };
  const t0 = a + 16;
  const t1 = Math.max(t0 + 12, beat.dur - 22);
  const raw = (fr: number) => cnt.from + (cnt.to - cnt.from) * prog(two(fr), t0, t1, EASE.linear);
  const val = Math.round(raw(f));
  // Frames since the figure last changed: it is pressed on again each time.
  let since = 99;
  for (let j = 1; j <= 6; j++) {
    if (Math.round(raw(f - j)) !== val) {
      since = j - 1;
      break;
    }
  }
  const span = Math.max(Math.abs(cnt.from), Math.abs(cnt.to), 1);
  const frac = clamp(Math.abs(raw(f)) / span) * ent(f, a + 2, 12);
  const big = !c.head;
  const R = big ? 300 : 240;
  const S = R * 2 + 90;
  const cx = S / 2;
  const ringP = ent(f, a, UNIT);
  const ang = frac * Math.PI * 2;
  const ex = cx + R * Math.sin(ang);
  const ey = cx - R * Math.cos(ang);
  const sector =
    frac >= 0.999
      ? `M${cx} ${cx - R}A${R} ${R} 0 1 1 ${cx - 0.01} ${cx - R}Z`
      : frac <= 0.001
        ? ""
        : `M${cx} ${cx}L${cx} ${cx - R}A${R} ${R} 0 ${ang > Math.PI ? 1 : 0} 1 ${ex.toFixed(1)} ${ey.toFixed(1)}Z`;
  const widest = [cnt.from, cnt.to].map((v) => `${Math.round(v)}${cnt.suffix}`).sort((x, y) => y.length - x.length)[0];
  const labelW = big ? 360 : 300;
  const numSize = fitOneLine(widest, F.display.m, { maxW: labelW - 70, base: Math.round((big ? 200 : 164) * look.type.k), tabular: true });
  const pop = since < 2 ? 1.1 : since < 4 ? 1.03 : 1;
  const hatchId = `paper-hatch-${beat.index}`;
  return (
    <>
      <Slug text={c.kicker} look={look} faces={F} at={a} />
      <Area top={BODY_TOP} align="center">
        <div style={{ position: "relative", width: S, height: S, flexShrink: 0 }}>
          <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
            <defs>
              <pattern id={hatchId} width={14} height={14} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
                <rect width={14} height={3.2} fill={pal.ink} />
              </pattern>
            </defs>
            {sector && <path d={sector} fill={pal.accent} opacity={0.92} />}
            {sector && <path d={sector} fill={`url(#${hatchId})`} opacity={0.6} />}
            <circle cx={cx} cy={cx} r={R} fill="none" stroke={pal.ink} strokeWidth={6} pathLength={1} strokeDasharray="1 1" strokeDashoffset={(1 - ringP).toFixed(4)} transform={`rotate(-90 ${cx} ${cx})`} opacity={ringP > 0.001 ? 1 : 0} />
            {Array.from({ length: 12 }, (_, i) => {
              const t = (i / 12) * Math.PI * 2;
              const r0 = R + 14;
              const r1 = R + (i % 3 === 0 ? 40 : 28);
              return i / 12 <= ringP ? (
                <line key={i} x1={cx + r0 * Math.sin(t)} y1={cx - r0 * Math.cos(t)} x2={cx + r1 * Math.sin(t)} y2={cx - r1 * Math.cos(t)} stroke={pal.ink} strokeWidth={i % 3 === 0 ? 5 : 3} strokeLinecap="round" />
              ) : null;
            })}
            {sector && frac < 0.999 && <line x1={cx} y1={cx} x2={ex} y2={ey} stroke={pal.ink} strokeWidth={5} strokeLinecap="round" />}
            {sector && frac < 0.999 && <line x1={cx} y1={cx} x2={cx} y2={cx - R} stroke={pal.ink} strokeWidth={5} strokeLinecap="round" />}
          </svg>
          <Placed at={a + 6} id={beat.index * 100 + 1} look={look} dy={90} rest={-4} style={{ position: "absolute", left: (S - labelW) / 2, top: cx - numSize * 0.66, width: labelW }}>
            <Torn id={beat.index * 100 + 2} bg={pal.card} rim={pal.card} depth={8} nx={12} ny={8} pad="10px 0 6px">
              <div style={{ whiteSpace: "nowrap", textAlign: "center", fontSize: numSize, lineHeight: 1.12, fontVariantNumeric: "tabular-nums", ...faceCss(F.display), color: pal.ink, transform: `scale(${pop})` }}>
                {val}
                {cnt.suffix}
              </div>
            </Torn>
          </Placed>
        </div>
        {c.head && <Gap h={34} />}
        <Lines {...displaySpec(look, F, c.head, 76, CENTER_W, 2, 40)} look={look} color={pal.ink} align="center" at={a + 12} id={beat.index * 100 + 3} />
      </Area>
    </>
  );
};

// ---------------------------------------------------------------------------
// versus — two clippings pasted down, stepped diagonally; the marker goes
// over every line of the second.
// ---------------------------------------------------------------------------
const VersusScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  const a = startOf(beat, enterAt);
  const W1 = 610;
  const W2 = 630;
  const PX = 42;
  const LABEL_H = 62;
  const layout = (base: number) =>
    [
      { ...c.left, w: W1, x: X0 - 4, rest: -1.7, dx: -760, at: a, id: beat.index * 100 + 1 },
      { ...c.right, w: W2, x: X0 + TEXT_W - W2 + 4, rest: 1.3, dx: 760, at: a + STAG * 2, id: beat.index * 100 + 2 },
    ].map((s) => {
      const spec: TextSpec = displaySpec(look, F, s.body, base, s.w - PX * 2, 5, 34);
      const fit: Fitted = fitText(spec);
      const has = Boolean(s.label || s.body);
      return { ...s, spec, fit, has, h: has ? 34 + (s.label ? LABEL_H : 0) + fit.height + 38 : 0 };
    });
  // The vs roundel (84px) sits in the text-free band between the clippings:
  // first card's bottom pad (38) + this gap + second card's top pad (34).
  const gapOf = (ss: ReturnType<typeof layout>) => (ss[0].has && ss[1].has ? 28 : 0);
  const heightOf = (ss: ReturnType<typeof layout>) => ss[0].h + ss[1].h + gapOf(ss);
  // Two long sides at full size run past the safe bottom: step both down
  // together until the pair fits.
  let base = 90;
  let sides = layout(base);
  while (heightOf(sides) > BOTTOM - BODY_TOP && base > 44) {
    base -= 6;
    sides = layout(base);
  }
  const both = sides[0].has && sides[1].has;
  const gap = gapOf(sides);
  const total = heightOf(sides);
  const y0 = BODY_TOP + Math.max(0, (BOTTOM - BODY_TOP - total) * 0.46);
  const ys = [y0, y0 + sides[0].h + gap];
  const vsTop = Math.round((ys[0] + sides[0].h - 38 + ys[1] + 34) / 2 - 42);
  const hiAt = sides[1].at + UNIT + STAG;
  const vs = stampStep(f, a + UNIT + 2);
  // Side objects sit in the empty corners the stepped clippings leave: right
  // of the first, left of the second, clear of the vs roundel; both or none.
  const sideIds = beat.objects.sides;
  let sideBoxes: Box[] | null = null;
  if (both && sideIds) {
    const vsBox: Box = { x: sides[1].x - 38, y: vsTop - 8, w: 100, h: 100 };
    const w0 = X0 + TEXT_W - (sides[0].x + W1 + 18);
    const w1 = sides[1].x - 18 - X0;
    const sz = Math.floor(Math.min(200, w0 - 8, w1 - 8, sides[0].h - 24, sides[1].h - 24));
    if (sz >= 110) {
      const b0: Box = { x: sides[0].x + W1 + 18 + (w0 - sz) / 2, y: ys[0] + (sides[0].h - sz) / 2, w: sz, h: sz };
      let b1: Box = { x: X0 + (w1 - sz) / 2, y: ys[1] + (sides[1].h - sz) / 2, w: sz, h: sz };
      if (overlaps(b1, vsBox)) b1 = { ...b1, y: vsBox.y + vsBox.h + 4 };
      if (b1.y + sz <= Math.min(BOTTOM, ys[1] + sides[1].h) && !overlaps(b0, vsBox)) sideBoxes = [b0, b1];
    }
  }
  const sideTreat = treatmentPick(saltFor(look, beat, slotItem(0)), N_TREAT);
  return (
    <>
      <Slug text={c.kicker} look={look} faces={F} at={a} />
      {sides.map((s, i) =>
        s.has ? (
          <Placed key={i} at={s.at} id={s.id} look={look} dx={s.dx} rest={s.rest} amp={2} style={{ position: "absolute", left: s.x, top: ys[i], width: s.w, zIndex: i + 1 }}>
            <Torn id={s.id} bg={pal.card} rim={pal.card} depth={10} nx={20} ny={10} pad={`34px ${PX}px 38px`}>
              {s.label && (
                <div style={{ height: LABEL_H }}>
                  <Label text={s.label} fc={F.label} look={look} maxW={s.w - PX * 2} size={27} color={pal.card} bg={pal.ink} at={s.at + 6} typed={false} style={{ display: "inline-block" }} />
                </div>
              )}
              <Lines {...s.spec} look={look} color={pal.ink} at={-999} id={s.id + 20} hi={i === 1 ? { mode: "all", at: hiAt, surface: "card" } : null} />
            </Torn>
          </Placed>
        ) : null,
      )}
      {both && (
        <div
          style={{
            position: "absolute",
            left: sides[1].x - 30,
            top: vsTop,
            width: 84,
            height: 84,
            borderRadius: "50%",
            background: pal.ink,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 3,
            opacity: vs < 0 ? 0 : 1,
            transform: `rotate(-8deg) scale(${vs <= 0 ? 1.3 : vs === 1 ? 1.08 : vs === 2 ? 0.96 : 1})`,
          }}
        >
          <div style={{ whiteSpace: "nowrap", fontSize: 40, lineHeight: 1, ...faceCss(F.italic), color: pal.card, paddingBottom: 6 }}>vs</div>
        </div>
      )}
      {sideIds &&
        sideBoxes?.map((b, i) => (
          <Thing key={`obj${i}`} look={look} beat={beat} id={sideIds[i]} size={b.w} at={sides[i].at + UNIT + 2} slot={slotItem(i)} variant={sideTreat} style={{ left: b.x, top: b.y, zIndex: 4 }} />
        ))}
    </>
  );
};

// ---------------------------------------------------------------------------
// gates / options — a ruled notepad. gates: drawn boxes that get ticked.
// options: the same pad with lettered roundels and no ticks; every row is
// identical at every frame apart from one uniform stagger.
// ---------------------------------------------------------------------------
const PAD_W = 850;
const PAD_LEFT = 96;
const MARK = 60;

const Pad: React.FC<{ beat: Beat; look: PaperLook; F: Faces; a: number; rows: string[]; prompt: string; mode: "ticks" | "letters"; items?: string[] | null }> = ({
  beat,
  look,
  F,
  a,
  rows,
  prompt,
  mode,
  items = null,
}) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const n = rows.length;
  const textW = PAD_W - PAD_LEFT - MARK - 26 - 40;
  const lh = look.type.lh + 0.04;
  const maxLines = n <= 2 ? 4 : 2;
  const promptSpec: TextSpec = { text: prompt, face: F.italic, maxW: PAD_W - PAD_LEFT - 40, base: 60, min: 34, maxLines: 2, lh: 1.16 };
  const promptH = prompt ? fitText(promptSpec).height + 44 : 0;
  const HEAD = 62;
  let base = Math.round((n <= 2 ? 84 : n === 3 ? 74 : n === 4 ? 66 : 58) * look.typeScale * look.type.k);
  let size = base;
  let rowH = 0;
  let height = 0;
  for (let guard = 0; guard < 14; guard++) {
    const fits = rows.map((t) => fitText({ text: t, face: F.display, maxW: textW, base, min: 28, maxLines, lh, track: look.type.track }));
    size = Math.min(base, ...fits.map((x) => x.size));
    const tallest = Math.max(0, ...rows.map((t) => fitText({ text: t, face: F.display, maxW: textW, base: size, min: Math.min(28, size), maxLines, lh, track: look.type.track }).height));
    rowH = Math.max(MARK + 36, tallest + 40);
    height = HEAD + promptH + n * rowH + 30;
    if (height <= BOTTOM - BODY_TOP - 10 || base <= 30) break;
    base = Math.round(base * 0.9);
  }
  const top = BODY_TOP + Math.max(0, (BOTTOM - BODY_TOP - height) * 0.42);
  const tk0 = a + Math.min(30, Math.round(beat.dur * 0.3));
  const tkGap = clamp((beat.dur * 0.46 - tk0 - 8) / Math.max(1, n - 1), 3, 10);
  const line = rgba(pal.inkSoft, 0.34);
  // Row objects sit at a row's empty end — only when every row leaves room,
  // all drawn alike (one salt) so no row stands out.
  const objS = Math.floor(clamp(rowH - 28, 0, 96));
  const rowRight = (t: string) => {
    const fit = fitText({ text: t, face: F.display, maxW: textW, base: size, min: Math.min(28, size), maxLines, lh, track: look.type.track });
    return PAD_LEFT + MARK + 26 + Math.max(0, ...fit.lines.map((ln) => textWidth(ln, F.display.m, fit.size, look.type.track)));
  };
  const objs = items && items.length === n && objS >= 64 && rows.every((t) => PAD_W - 28 - rowRight(t) >= objS + 18) ? items : null;
  const rowSalt = saltFor(look, beat, slotItem(0));
  return (
    <Placed at={a} id={beat.index * 100 + 1} look={look} dy={1150} rest={-1.1} amp={1.4} style={{ position: "absolute", left: X0 + 10, top, width: PAD_W }}>
      <Torn id={beat.index * 100 + 2} bg={pal.card} rim={pal.card} edges={[true, false, false, false]} depth={9} nx={30} ny={4}>
        <div style={{ position: "absolute", left: PAD_LEFT - 24, top: 0, bottom: 0, width: 3, background: pal.markCard, opacity: 0.75 }} />
        <div style={{ height: HEAD, display: "flex", alignItems: "center", justifyContent: "space-around", padding: "10px 40px 0", borderBottom: `2px solid ${line}`, boxSizing: "border-box" }}>
          {Array.from({ length: 11 }, (_, i) => (
            <div key={i} style={{ width: 22, height: 22, borderRadius: "50%", background: pal.paper, boxShadow: "inset 0 2px 3px rgba(0,0,0,0.35)" }} />
          ))}
        </div>
        {prompt && (
          <div style={{ height: promptH, paddingLeft: PAD_LEFT, display: "flex", alignItems: "center", borderBottom: `2px solid ${line}`, boxSizing: "border-box" }}>
            <Lines {...promptSpec} look={look} color={pal.ink} at={a + 8} id={beat.index * 100 + 3} still />
          </div>
        )}
        {rows.map((text, i) => {
          const at = a + 10 + i * STAG;
          const id = beat.index * 100 + 10 + i;
          return (
            <div key={i} style={{ height: rowH, paddingLeft: PAD_LEFT, display: "flex", alignItems: "center", gap: 26, borderBottom: `2px solid ${line}`, boxSizing: "border-box", ...(objs ? { position: "relative" } : null) }}>
              {mode === "ticks" ? (
                <div style={{ position: "relative", width: MARK, height: MARK, flexShrink: 0, opacity: shown(f, at) ? 1 : 0 }}>
                  <div style={{ position: "absolute", inset: 4, border: `4px solid ${pal.ink}`, transform: `rotate(${((hash(id, 1) - 0.5) * 5).toFixed(1)}deg)` }} />
                  <Draw d={tickPath(MARK, id)} p={ent(f, tk0 + i * tkGap, 8)} color={pal.markCard} width={10} w={MARK} h={MARK} opacity={1} style={{ left: 2, top: -6 }} />
                </div>
              ) : (
                <div style={{ opacity: shown(f, at) ? 1 : 0, flexShrink: 0 }}>
                  <Roundel letter={LETTERS[i] ?? ""} size={MARK + 4} F={F} look={look} />
                </div>
              )}
              <Lines text={text} face={F.display} look={look} maxW={textW} base={size} min={Math.min(28, size)} maxLines={maxLines} lh={lh} track={look.type.track} color={pal.ink} at={at} id={id} still={mode === "letters"} travel={0.3} />
              {objs && <Thing look={look} beat={beat} id={objs[i]} size={objS} at={at + 6} slot={slotItem(i)} salt={rowSalt} style={{ left: PAD_W - 28 - objS, top: (rowH - objS) / 2 }} />}
            </div>
          );
        })}
        <div style={{ height: 30 }} />
      </Torn>
    </Placed>
  );
};

/** Frame the first tick is drawn (shared with the sound cue). */
export const firstTickAt = (beat: Beat, a: number) => a + Math.min(30, Math.round(beat.dur * 0.3));

const GatesScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const F = facesOf(look);
  const a = startOf(beat, enterAt);
  return (
    <>
      <Slug text={beat.content.kicker} look={look} faces={F} at={a} />
      {beat.content.items.length > 0 && <Pad beat={beat} look={look} F={F} a={a} rows={beat.content.items} prompt="" mode="ticks" items={beat.objects.items} />}
    </>
  );
};

const OptionsScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const F = facesOf(look);
  const a = startOf(beat, enterAt);
  return (
    <>
      <Slug text={beat.content.kicker} look={look} faces={F} at={a} />
      {beat.content.items.length > 0 && <Pad beat={beat} look={look} F={F} a={a} rows={beat.content.items} prompt={beat.content.head} mode="letters" items={beat.objects.items} />}
    </>
  );
};

// ---------------------------------------------------------------------------
// bars — an inked chart: hatched bars with their own figures; the largest
// is cross-hatched over a marker wash and its label gets the highlighter.
// ---------------------------------------------------------------------------
const decimalsOf = (v: number) => Math.min(6, (String(v).split(".")[1] ?? "").length);

const BarsScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  const a = startOf(beat, enterAt);
  const data = c.data;
  const n = data.length;
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1e-9);
  const dense = n >= 5;
  const barH = dense ? 38 : 46;
  const rowGap = dense ? 24 : 34;
  const labelSize = dense ? 38 : 42;
  const labelH = Math.round(labelSize * 1.24);
  const growEnd = a + 8 + (n - 1) * STAG + 24;
  // A withheld ranking leader is named at its frame; any other leader is
  // marked as soon as the chart has grown.
  const markAt = beat.withholdUntil >= 0 ? beat.withholdUntil : growEnd + 2;
  const flip = beat.withholdUntil >= 0 ? stampStep(f, beat.withholdUntil) : 9;
  return (
    <>
      <Slug text={c.kicker} look={look} faces={F} at={a} />
      <Area top={BODY_TOP} align="left">
        {data.map((d, i) => {
          const at = a + 8 + i * STAG;
          const g = ent(f, at, 24);
          const dec = decimalsOf(d.value);
          const final = groupDigits(d.value, dec);
          const shownVal = g >= 1 ? final : groupDigits(d.value * g, dec);
          const vSize = fitOneLine(final, F.display.m, { maxW: 380, base: dense ? 52 : 58, tabular: true });
          const vH = Math.round(vSize * 1.1);
          const vW = textWidth(final, F.display.m, vSize, 0, true);
          const lead = i === beat.leader;
          const neg = d.value < 0;
          const ink = rgba(pal.ink, 0.92);
          return (
            <div key={i} style={{ width: TEXT_W, marginTop: i === 0 ? 0 : rowGap, flexShrink: 0 }}>
              <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", height: Math.max(labelH, vH), marginBottom: 8 }}>
                <div style={{ transform: lead ? `scale(${flip === 0 ? 1.12 : flip === 1 ? 1.04 : 1})` : undefined, transformOrigin: "0% 100%" }}>
                  <Lines text={barLabelAt(beat, i, f)} face={F.body} look={look} maxW={TEXT_W - vW - 30} base={labelSize} min={8} maxLines={1} lh={1.24} color={pal.ink} at={at} id={beat.index * 100 + 10 + i} hi={lead ? { mode: "all", at: markAt } : null} travel={0.3} />
                </div>
                <div
                  style={{
                    whiteSpace: "nowrap",
                    fontSize: vSize,
                    height: vH,
                    lineHeight: `${vH}px`,
                    marginBottom: baseFromBottom(F.body, labelSize, labelH) - baseFromBottom(F.display, vSize, vH),
                    fontVariantNumeric: "tabular-nums",
                    ...faceCss(F.display),
                    color: pal.ink,
                    opacity: shown(f, at) ? 1 : 0,
                  }}
                >
                  {shownVal}
                </div>
              </div>
              <div
                style={{
                  height: barH,
                  width: Math.max(12, (Math.abs(d.value) / max) * TEXT_W * g),
                  boxSizing: "border-box",
                  border: `3px solid ${pal.ink}`,
                  background: lead ? `${hatch(ink, 11, 3, -45)}, ${hatch(ink, 11, 3, 45)}, ${pal.marker}` : hatch(ink, 11, 3, neg ? 45 : -45),
                  opacity: shown(f, at) ? 1 : 0,
                }}
              />
            </div>
          );
        })}
        {c.sub && n > 0 && <Gap h={40} />}
        <Aside text={c.sub} look={look} faces={F} at={a + 8 + n * STAG + 6} id={beat.index * 100 + 5} maxW={TEXT_W - 40} />
      </Area>
    </>
  );
};

// ---------------------------------------------------------------------------
// icon — the subject stamped on the page as a halftone roundel, the
// statement set beside the impression.
// ---------------------------------------------------------------------------
const IconScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const current = React.useContext(CurrentPlanContext);
  const main = beat.objects.main;
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  const a = startOf(beat, enterAt);
  const center = look.align === "center";
  const S = 320;
  const rw = S + 76;
  const rh = S + 60;
  return (
    <>
      <Slug text={c.kicker} look={look} faces={F} at={a} />
      <Area top={BODY_TOP} align={look.align}>
        <div style={{ position: "relative", width: S, height: S, flexShrink: 0, marginLeft: center ? 0 : 8 }}>
          {main ? (
            <Thing look={look} beat={beat} id={main} size={S} at={a + 2} slot={SLOT_MAIN} style={{ left: 0, top: 0 }} />
          ) : (
            <IconStamp look={look} icon={beat.icon} size={S} at={a + 2} tilt={-7} id={beat.index * 100 + 1} />
          )}
          {/* A scene the planner flags as a risk gets the stamp ringed. */}
          {beat.risk && !current && <Draw d={ringPath(rw, rh, beat.index * 100 + 2)} p={ent(f, a + 24)} color={pal.accent} width={10} w={rw} h={rh} style={{ left: (S - rw) / 2, top: (S - rh) / 2 }} />}
          {current && beat.risk && <Mark look={look} beat={beat} role="ring" w={rw} h={rh} at={a + 24} style={{ left: (S - rw) / 2, top: (S - rh) / 2 }} />}
          {current && !beat.risk && <Mark look={look} beat={beat} role="accent" w={84} h={84} at={a + 22} style={{ left: S - 40, top: -30 }} />}
        </div>
        <Gap h={46} />
        <Lines {...displaySpec(look, F, c.head, 116, center ? CENTER_W : TEXT_W, 3, 46)} look={look} color={pal.ink} align={look.align} at={a + 10} id={beat.index * 100 + 3} />
        <Gap h={24} />
        <Aside text={c.sub} look={look} faces={F} at={a + 20} id={beat.index * 100 + 4} maxW={center ? CENTER_W : TEXT_W - 40} align={look.align} />
      </Area>
    </>
  );
};

// ---------------------------------------------------------------------------
// card — a typed index card held down with tape. accent: the marker goes
// over the key word once it is typed. alert: a carbon-black card.
// ---------------------------------------------------------------------------
const CardScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const current = React.useContext(CurrentPlanContext);
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  const a = startOf(beat, enterAt);
  const dark = beat.tone === "alert";
  const stock = dark ? pal.ink : pal.card;
  const ink = dark ? pal.card : pal.ink;
  const CW = 860;
  const PX = 48;
  const HEAD = 92;
  const head: TextSpec = { text: c.head, face: F.label, maxW: CW - PX * 2, base: Math.round(82 * look.typeScale), min: 34, maxLines: 5, lh: 1.34 };
  const hf = fitText(head);
  const typeAt = a + 12;
  const rate = typeRate(c.head, clamp(Math.round(beat.dur * 0.26), 12, 36));
  const doneAt = typeAt + Math.ceil(c.head.length / rate) + 2;
  const penNote = look.note && !dark;
  const sub: TextSpec = { text: c.sub, face: F.label, maxW: CW - PX * 2, base: 38, min: 26, maxLines: 3, lh: 1.34 };
  const subH = !c.sub ? 0 : penNote ? fitText({ text: c.sub, face: F.label, maxW: CW - PX * 2 - 80, base: 68, min: 38, maxLines: 3, lh: 1.02 }).height + 30 : fitText(sub).height + 30;
  const height = HEAD + 3 + 26 + hf.height + subH + 44;
  const top = BODY_TOP + Math.max(0, (BOTTOM - BODY_TOP - height) * 0.44);
  const rest = (hash(look.kindSalt, beat.index) < 0.5 ? -1 : 1) * 1.3;
  // An accent object in the band under the card, when the band is deep enough.
  const main = beat.objects.main;
  const band = BOTTOM - (top + height) - 30;
  const objS = main ? Math.floor(Math.min(220, band - 20)) : 0;
  // Ruled lines sit just under each typed baseline.
  const ruleY = (baselineEm(F.label, 1.34) + 0.2) * hf.size;
  const ruled: React.CSSProperties = {
    backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${hf.lineH - 2}px, ${rgba(ink, 0.26)} ${hf.lineH - 2}px, ${rgba(ink, 0.26)} ${hf.lineH}px)`,
    backgroundPosition: `0px ${(ruleY - hf.lineH + 2).toFixed(1)}px`,
  };
  return (
    <>
      <Slug text="" look={look} faces={F} at={a} />
      <Placed at={a} id={beat.index * 100 + 1} look={look} dx={1040} rest={rest} amp={2} style={{ position: "absolute", left: X0 + 4, top, width: CW }}>
        <div style={{ background: stock, borderRadius: 10, boxShadow: "0 12px 20px rgba(0,0,0,0.2), 0 1px 2px rgba(0,0,0,0.28)", padding: `0 ${PX}px 44px`, boxSizing: "border-box" }}>
          <div style={{ height: HEAD, display: "flex", alignItems: "flex-end", paddingBottom: 12, boxSizing: "border-box" }}>
            <Label text={c.kicker} fc={F.label} look={look} maxW={CW - PX * 2} size={30} color={ink} at={a + 8} />
          </div>
          <div style={{ height: 3, margin: `0 ${-PX}px`, background: pal.markCard }} />
          <div style={{ height: 26 }} />
          <Lines {...head} look={look} color={ink} at={typeAt} id={beat.index * 100 + 2} typed={{ rate }} hi={beat.tone === "accent" ? { mode: "key", at: doneAt + 2, surface: "card" } : null} style={ruled} />
          {c.sub && <div style={{ height: 30 }} />}
          {c.sub && penNote && <Aside text={c.sub} look={look} faces={F} at={doneAt + 2} id={beat.index * 100 + 3} maxW={CW - PX * 2 - 20} />}
          {c.sub && !penNote && <Lines {...sub} look={look} color={ink} at={doneAt + 2} id={beat.index * 100 + 3} typed={{ rate: typeRate(c.sub, 14) }} />}
        </div>
        {current ? <Mark look={look} beat={beat} role="frame" w={CW} h={height} at={a + UNIT} style={{ left: 0, top: 0 }} /> : <Tape id={beat.index * 100 + 4} color={pal.markCard} style={{ left: CW / 2 - 85, top: -20 }} />}
      </Placed>
      {main && objS >= 130 && <Thing look={look} beat={beat} id={main} size={objS} at={a + UNIT + 6} slot={SLOT_MAIN} style={{ left: X0 + CW - objS - 24, top: top + height + 30 + Math.max(0, (band - objS) * 0.25) }} />}
    </>
  );
};

// ---------------------------------------------------------------------------
// excerpt — a cutting pasted on the page with its source under it. The
// attribution is built from content.via and nothing else.
// ---------------------------------------------------------------------------
const ExcerptScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const current = React.useContext(CurrentPlanContext);
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  const a = startOf(beat, enterAt);
  const CW = 850;
  const spec = displaySpec(look, F, c.head, 92, CW - 56 - 44 - 50, 6, 38);
  return (
    <>
      <Slug text={c.kicker} look={look} faces={F} at={a} />
      <Area top={BODY_TOP} align="left">
        <Placed at={a} id={beat.index * 100 + 1} look={look} dx={-1040} rest={1.1} amp={2} style={{ width: CW, position: "relative", flexShrink: 0 }}>
          <Torn id={beat.index * 100 + 2} bg={pal.card} rim={pal.card} depth={11} nx={26} ny={12} pad="46px 50px 46px 56px">
            <div style={{ display: "flex", gap: 34 }}>
              <div style={{ width: 10, background: pal.markCard, boxShadow: `inset 0 0 0 1.5px ${rgba(pal.ink, 0.5)}`, flexShrink: 0 }} />
              <Lines {...spec} lh={look.type.lh + 0.05} look={look} color={pal.ink} at={-999} id={beat.index * 100 + 3} hi={{ mode: "numbers", at: a + UNIT + STAG, surface: "card" }} />
            </div>
          </Torn>
          {current ? (
            <Mark look={look} beat={beat} role="frame" w={CW} h={fitText({ ...spec, lh: look.type.lh + 0.05 }).height + 92} at={a + UNIT} style={{ left: 0, top: 0 }} />
          ) : (
            <Tape id={beat.index * 100 + 4} color={pal.markCard} rot={-5} style={{ left: 40, top: -18 }} />
          )}
        </Placed>
        {c.via && <Gap h={30} />}
        <Label text={c.via ? `— ${c.via}` : ""} fc={F.label} look={look} maxW={760} size={32} color={pal.ink} at={a + UNIT + 2} style={{ alignSelf: "flex-end", marginRight: 50 }} />
        {c.sub && <Gap h={30} />}
        <Aside text={c.sub} look={look} faces={F} at={a + UNIT + 8} id={beat.index * 100 + 5} maxW={TEXT_W - 40} />
      </Area>
    </>
  );
};

// ---------------------------------------------------------------------------
// slam — the script's own statement in large italic between rules. No quote
// marks: it is not a quotation.
// ---------------------------------------------------------------------------
const SlamScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  const a = startOf(beat, enterAt);
  const k = look.type.italic === "InstrumentSerif-400i" ? 1.22 : 1;
  const spec: TextSpec = { text: c.head, face: F.italic, maxW: CENTER_W, base: Math.round(150 * look.typeScale * k), min: 56, maxLines: 4, lh: 1.12, track: -0.01 };
  const sf = fitText(spec);
  const n = sf.lines.length;
  const main = beat.objects.main;
  const blockH = 15.5 + 44 + sf.height + 48 + 15.5 + (c.sub ? 34 + asideHeight(c.sub, look, F, CENTER_W) : 0);
  const objS = main ? Math.floor(Math.min(220, BOTTOM - BODY_TOP - blockH - 70)) : 0;
  return (
    <>
      <Slug text={c.kicker} look={look} faces={F} at={a} />
      <Area top={BODY_TOP} align="center">
        {main && objS >= 140 && (
          <>
            <div style={{ position: "relative", width: objS, height: objS, flexShrink: 0 }}>
              <Thing look={look} beat={beat} id={main} size={objS} at={a + 2} slot={SLOT_MAIN} style={{ left: 0, top: 0 }} />
            </div>
            <Gap h={30} />
          </>
        )}
        <Rule p={ent(f, a + 2)} color={pal.ink} kind="thick-thin" origin="center" width={CENTER_W} />
        <Gap h={44} />
        <Lines {...spec} look={look} color={pal.ink} align="center" at={a + 6} id={beat.index * 100 + 1} inked />
        <Gap h={48} />
        <Rule p={ent(f, a + 6 + n * STAG)} color={pal.ink} kind="thin-thick" origin="center" width={CENTER_W} />
        {c.sub && <Gap h={34} />}
        <Aside text={c.sub} look={look} faces={F} at={a + 12 + n * STAG} id={beat.index * 100 + 2} maxW={CENTER_W} align="center" />
      </Area>
    </>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action as a rubber stamp with uneven ink, pressed
// onto the page under the question.
// ---------------------------------------------------------------------------
const StampScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const current = React.useContext(CurrentPlanContext);
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  const a = startOf(beat, enterAt);
  const center = look.align === "center";
  const lands = stampLands(beat, a);
  const badge = fitText({ text: c.badge, face: F.display, upper: true, maxW: 690, base: Math.round(112 * look.typeScale * look.type.k), min: 40, maxLines: 3, lh: 1.08, track: 0.02 });
  const badgeEl = (style: React.CSSProperties) => (
    <RubberStamp at={lands} id={beat.index * 100 + 2} tilt={look.stampTilt} color={pal.accentInk} border={10} radius={20} pad="20px 34px 12px" style={style}>
      {badge.lines.map((ln, i) => (
        <div key={i} style={{ whiteSpace: "nowrap", textAlign: "center", fontSize: badge.size, height: badge.lineH, lineHeight: `${badge.lineH}px`, letterSpacing: "0.02em", ...faceCss(F.display) }}>
          {ln}
        </div>
      ))}
    </RubberStamp>
  );
  // A pointer at the badge from the left, when the column leaves room beside it.
  const badgeW = badge.lines.length ? Math.max(...badge.lines.map((ln) => textWidth(ln, F.display.m, badge.size, 0.02))) + 2 * (10 + 7 + 3 + 34) : 0;
  const badgeH = badge.lines.length * badge.lineH + 72;
  const ptrW = current && badge.lines.length ? Math.floor(Math.min(220, (COLUMN_W - badgeW) / 2 - 48)) : 0;
  return (
    <>
      <Slug text="" look={look} faces={F} at={a} />
      <Area top={BODY_TOP} align={look.align}>
        <Lines {...displaySpec(look, F, c.head, 112, center ? CENTER_W : TEXT_W, 3, 48)} look={look} color={pal.ink} align={look.align} at={a + 2} id={beat.index * 100 + 1} />
        {c.head && badge.lines.length > 0 && <Gap h={70} />}
        {badge.lines.length > 0 && (ptrW >= 120 ? <div style={{ position: "relative", alignSelf: "center", flexShrink: 0 }}>{badgeEl({})}<Mark look={look} beat={beat} role="pointer" w={ptrW} h={90} at={lands + 6} style={{ left: -ptrW - 30, top: (badgeH - 90) / 2 }} /></div> : badgeEl({ alignSelf: "center", flexShrink: 0 }))}
        {c.sub && <Gap h={66} />}
        <Aside text={c.sub} look={look} faces={F} at={lands + 10} id={beat.index * 100 + 3} maxW={center ? CENTER_W : TEXT_W - 40} align={look.align} />
      </Area>
    </>
  );
};

// ---------------------------------------------------------------------------
// reveal — the answer, set large and circled by the marker. A quiz answer
// carries its letter in the same roundel the options used.
// ---------------------------------------------------------------------------
const RevealScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const current = React.useContext(CurrentPlanContext);
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  const a = startOf(beat, enterAt);
  const center = look.align === "center";
  const spec = displaySpec(look, F, c.head, 200, 700, 3, 60);
  const fit = fitText(spec);
  const rw = fit.width + 150;
  const rh = fit.height + 84;
  const ringAt = revealRingAt(a);
  return (
    <>
      <Slug text={c.kicker} look={look} faces={F} at={a} />
      <Area top={BODY_TOP} align={look.align}>
        {beat.answerLetter && (
          <>
            <Placed at={a + 2} id={beat.index * 100 + 1} look={look} dy={-50} style={{ marginLeft: center ? 0 : 60, flexShrink: 0 }}>
              <Roundel letter={beat.answerLetter} size={128} F={F} look={look} />
            </Placed>
            <Gap h={54} />
          </>
        )}
        {fit.lines.length > 0 && (
          <div style={{ position: "relative", marginLeft: center ? 0 : 60, flexShrink: 0 }}>
            <Lines {...spec} look={look} color={pal.ink} align="center" at={a + 6} id={beat.index * 100 + 2} inked />
            {current ? (
              <Mark look={look} beat={beat} role="ring" w={rw} h={rh} at={ringAt} style={{ left: `calc(50% - ${rw / 2}px)`, top: `calc(50% - ${rh / 2}px)` }} />
            ) : (
              <Draw d={ringPath(rw, rh, beat.index * 100 + 3, 3.6)} p={ent(f, ringAt)} color={pal.accent} width={12} w={rw} h={rh} style={{ left: `calc(50% - ${rw / 2}px)`, top: `calc(50% - ${rh / 2}px)` }} />
            )}
          </div>
        )}
        {c.sub && <Gap h={76} />}
        <Aside text={c.sub} look={look} faces={F} at={ringAt + 6} id={beat.index * 100 + 4} maxW={center ? CENTER_W : TEXT_W - 60} align={look.align} hi={{ mode: "numbers", at: ringAt + UNIT + 8 }} />
      </Area>
    </>
  );
};

// ---------------------------------------------------------------------------
// payoff — the closing line, set large, its last line underlined by a
// scribble; an end mark closes the story.
// ---------------------------------------------------------------------------
const PayoffScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const current = React.useContext(CurrentPlanContext);
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  const a = startOf(beat, enterAt);
  const center = look.align === "center";
  const spec = displaySpec(look, F, c.head, 156, center ? CENTER_W : TEXT_W, 3, 52);
  const fit = fitText(spec);
  const n = fit.lines.length;
  const lastW = n ? textWidth(fit.lines[n - 1], F.display.m, fit.size, look.type.track) / 1.03 : 0;
  const sw = Math.max(120, lastW);
  const scribAt = a + 4 + n * STAG + 10;
  const endAt = scribAt + UNIT;
  const main = beat.objects.main;
  const blockH = fit.height + (n > 0 ? 50 : 0) + (c.sub ? 34 + asideHeight(c.sub, look, F, center ? CENTER_W : TEXT_W - 40) : 0) + 64;
  const objS = main ? Math.floor(Math.min(220, BOTTOM - BODY_TOP - blockH - 70)) : 0;
  return (
    <>
      <Slug text={c.kicker} look={look} faces={F} at={a} />
      <Area top={BODY_TOP} align={look.align}>
        {main && objS >= 140 && (
          <>
            <div style={{ position: "relative", width: objS, height: objS, flexShrink: 0 }}>
              <Thing look={look} beat={beat} id={main} size={objS} at={a + 2} slot={SLOT_MAIN} style={{ left: 0, top: 0 }} />
            </div>
            <Gap h={30} />
          </>
        )}
        <Lines {...spec} look={look} color={pal.ink} align={look.align} at={a + 4} id={beat.index * 100 + 1} inked />
        {n > 0 && (
          <div style={{ position: "relative", width: sw, height: 44, marginTop: 6, flexShrink: 0 }}>
            {current ? (
              <Mark look={look} beat={beat} role="underline" w={sw} h={44} at={scribAt} style={{ left: 0, top: 0 }} />
            ) : (
              <Draw d={scribblePath(sw, 44, beat.index * 100 + 2)} p={ent(f, scribAt)} color={pal.accent} width={9} w={sw} h={44} />
            )}
          </div>
        )}
        {c.sub && <Gap h={34} />}
        <Aside text={c.sub} look={look} faces={F} at={scribAt + 4} id={beat.index * 100 + 3} maxW={center ? CENTER_W : TEXT_W - 40} align={look.align} />
        <Gap h={40} />
        <div style={{ width: 24, height: 24, background: pal.ink, flexShrink: 0, opacity: shown(f, endAt) ? 1 : 0 }} />
      </Area>
    </>
  );
};

// ---------------------------------------------------------------------------
// logo — the nameplate: the channel name between rules, the marker across
// it, the handle typed under it.
// ---------------------------------------------------------------------------
const LogoScene: React.FC<Ctx> = ({ beat, look, enterAt }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const F = facesOf(look);
  const c = beat.content;
  const a = startOf(beat, enterAt);
  return (
    <Area top={TOP} align="center">
      <Rule p={ent(f, a)} color={pal.ink} kind="thin" origin="center" width={CENTER_W} />
      <Gap h={30} />
      <Lines {...displaySpec(look, F, titleCase(CHANNEL_NAME), 196, CENTER_W - 40, 2, 80)} look={look} color={pal.ink} align="center" at={a + 2} id={beat.index * 100 + 1} hi={{ mode: "all", at: Math.max(a + UNIT + 2, LOGO_SWIPE_AT) }} inked />
      <Gap h={30} />
      <Rule p={ent(f, a + STAG)} color={pal.ink} kind={look.rule} origin="center" width={CENTER_W} />
      <Gap h={40} />
      <Label text={c.handle} fc={F.label} look={look} maxW={CENTER_W} size={42} color={pal.ink} at={a + UNIT + 6} upper={false} />
      <Gap h={44} />
      <div style={{ display: "flex" }}>
        <Diamonds look={look} at={a + UNIT + 10} />
      </div>
    </Area>
  );
};

export const SCENES: Record<BeatKind, React.FC<Ctx>> = {
  hook: HookScene,
  ticker: TickerScene,
  dial: DialScene,
  versus: VersusScene,
  gates: GatesScene,
  options: OptionsScene,
  bars: BarsScene,
  icon: IconScene,
  card: CardScene,
  excerpt: ExcerptScene,
  slam: SlamScene,
  stamp: StampScene,
  reveal: RevealScene,
  payoff: PayoffScene,
  logo: LogoScene,
};
