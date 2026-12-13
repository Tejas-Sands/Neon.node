// styles/terminal/scenes.tsx — what the console prints for each beat.
//
// GROUNDING: a scene prints only beat.content (filled by the engine's planner
// from the scene's own script fields), bar labels through barLabelAt, the
// script's own numbers, the channel name, the scene number, option letters,
// the engine's alert label and this style's chrome words (look.ts
// CHROME_WORDS). It never authors copy, numbers or verdicts: every bar and
// meter shows a real quantity (a count's own progress, a list's own length)
// and prints no number of its own.
//
// MOTION: nothing eases. Each scene lays out its final picture once — every
// block has a fixed height on the row grid — and a Tape decides the frame at
// which each piece is printed. One cursor rides the print head.
//
// OBJECTS (art.tsx), current plans only: the hook's hero prints under the
// deck when the group leaves whole rows free; the icon beat's pixel grid
// becomes the library object; checklist and option rows carry their objects
// at the right end only when the list keeps its size and every line count
// beside them. One ornament: a typed rule under a slam with no detail.
import React from "react";
import { useCurrentFrame } from "remotion";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../../engine/library/picks";
import { CurrentPlanContext } from "../../engine/SceneTrack";
import { barLabelAt } from "../../engine/plan";
import { hash } from "../../engine/rng";
import { ALERT_LABEL, CHANNEL_NAME, SAFE } from "../../engine/safe";
import type { Beat, BeatKind, SceneCtx } from "../../engine/types";
import {
  COL_W,
  COL_X,
  Cells,
  Check,
  Frame,
  GROUP_BOTTOM,
  GROUP_Y,
  Gap,
  Line,
  Marquee,
  PixelIcon,
  Q,
  RH,
  Row,
  Rule,
  TEXT_W,
  Tag,
  Txt,
  Typed,
  Window,
  bloomOf,
  charCount,
  checkEm,
  fitBody,
  fitDisplay,
  fitLabel,
  fitList,
  frameInner,
  glowBox,
  glowText,
  ink,
  kitOf,
  leadOf,
  linesAt,
  marqueeCells,
  sizeAt,
  tallOf,
  widthOf,
  type DFit,
  type Kit,
} from "./kit";
import { TerminalObject, TerminalOrnament, art } from "./art";
import { deadlineOf, introOf, promptLine, type TermLook } from "./look";
import { Tape, caretOn, countString, decimalsOf, formatValue, frac, on, shown, typeFrames, type Span } from "./tape";

type Ctx = SceneCtx<TermLook>;

// --- The object library ---------------------------------------------------------
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;
/** A right-end object's margin from the column's right edge to the rail. */
const RAIL_GAP = COL_X + COL_W - RIGHT;
const saltFor = (look: TermLook, beat: Beat, slot: number) => slotSalt(look.kindSalt, beat.index, slot);

/** A library object in a size x size box. */
const Thing: React.FC<{ look: TermLook; beat: Beat; id: string; size: number; at: number; slot: number; variant?: number; salt?: number; style?: React.CSSProperties }> = ({ look, beat, id, size, at, slot, variant, salt, style }) => {
  const sl = salt ?? saltFor(look, beat, slot);
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0, pointerEvents: "none", ...style }}>
      <TerminalObject look={look} id={id} size={size} variant={variant ?? treatmentPick(sl, art.treatments.length)} at={at} salt={sl} risk={beat.risk} />
    </div>
  );
};

/** The scene's one library ornament in a w x h box. */
const Orn: React.FC<{ look: TermLook; beat: Beat; role: OrnamentRole; w: number; h: number; at: number; style?: React.CSSProperties }> = ({ look, beat, role, w, h, at, style }) => {
  const sl = saltFor(look, beat, SLOT_ORNAMENT);
  return (
    <div style={{ position: "relative", width: w, height: h, flexShrink: 0, pointerEvents: "none", ...style }}>
      <TerminalOrnament look={look} role={role} w={w} h={h} variant={variantPick(sl, art.ornaments[role])} at={at} salt={sl} />
    </div>
  );
};

/** The first frame step i of a steps() run is printed. */
const stepAt = (s: Span, i: number) => (s.end - s.at <= 0 ? s.at : Math.floor(s.at - 1 + (i * (s.end - s.at)) / Math.max(1, s.n)) + 1);

/** Rows available to a scene group (prompt line included). */
const GROUP_ROWS = (GROUP_BOTTOM - GROUP_Y) / RH;
/** Rows the prompt line and its gap take, and the rows left under a group. */
const PROMPT_ROWS = 1.5;
const LIFT_ROWS = 1.5;
const LETTERS = "ABCD";

// ---------------------------------------------------------------------------
// Scaffolding shared by every scene
// ---------------------------------------------------------------------------
/** The scene group: the prompt line, then the output, stacked on the row
 * grid and set a little above the middle of the column. */
const Group: React.FC<{ children: React.ReactNode; lift?: number }> = ({ children, lift = LIFT_ROWS }) => (
  <div
    style={{
      position: "absolute",
      left: COL_X,
      top: GROUP_Y,
      width: COL_W,
      height: GROUP_BOTTOM - GROUP_Y,
      boxSizing: "border-box",
      paddingBottom: lift * RH,
      display: "flex",
      flexDirection: "column",
      justifyContent: "safe center",
      alignItems: "flex-start",
    }}
  >
    {children}
  </div>
);

interface Opened {
  f: number;
  k: Kit;
  tape: Tape;
  prompt: Span;
  promptText: string;
  /** Frame by which this scene must be fully printed. */
  deadline: number;
}

/** Start a scene's tape: wait for the transition, type the prompt line. */
function open(ctx: Ctx, f: number): Opened {
  const { beat, look, enterAt } = ctx;
  const k = kitOf(look);
  const start = enterAt + introOf(look, beat.index);
  const tape = new Tape(start);
  const promptText = promptLine(beat, look);
  const prompt = tape.type(promptText.length, typeFrames(promptText.length, look.cpf * 2, 3, 4));
  tape.wait(1);
  // Scene 0 is the cover: its print-out finished before frame 0.
  const deadline = enterAt < 0 ? -2 : start + deadlineOf(beat.dur);
  return { f, k, tape, prompt, promptText, deadline };
}

/** The chrome-only prompt line that opens every scene. */
const Prompt: React.FC<{ o: Opened }> = ({ o }) => (
  <>
    <Row>
      <Typed lines={[o.promptText]} face={o.k.body} size={o.k.B} lh={RH} color={o.k.pal.chrome} n={shown(o.prompt, o.f)} caret={caretOn(o.tape, o.prompt, o.f)} caretShape={o.k.look.cursor} caretColor={o.k.pal.ink} />
    </Row>
    <Gap rows={PROMPT_ROWS - 1} />
  </>
);

/** A script label: a lit cell, then the label in caps. Empty -> nothing. */
const Kicker: React.FC<{ k: Kit; text: string; show: boolean; color?: string; maxW?: number }> = ({ k, text, show, color, maxW = TEXT_W }) => {
  if (!text) return null;
  const up = text.toUpperCase();
  const size = fitLabel(up, k.body, maxW - k.cw * 2, k.B);
  const c = color ?? k.pal.accent;
  return (
    <>
      <Row show={show}>
        <div style={{ width: k.cw * 2, flexShrink: 0 }}>
          <div style={{ width: Math.round(k.cw * 0.7), height: Math.round(k.B * k.body.m.cap), background: c, boxShadow: glowBox(c, 0.5) }} />
        </div>
        <Txt text={up} face={k.body} size={size} h={RH} color={k.pal.dim} />
      </Row>
      <Gap rows={0.25} />
    </>
  );
};
const kickRows = (text: string) => (text ? 1.25 : 0);

/** Typed display block bound to a tape run. */
const Display: React.FC<{ o: Opened; fit: DFit; span: Span; color?: string; inv?: number; plain?: boolean; hideCaret?: boolean }> = ({ o, fit, span, color, inv, plain, hideCaret }) => {
  const c = color ?? o.k.pal.hot;
  return (
    <Typed
      lines={fit.lines}
      face={o.k.disp}
      size={fit.size}
      lh={fit.lh}
      color={c}
      shadow={plain ? undefined : glowText(bloomOf(o.k.pal, c), fit.size >= 110 ? 3 : 2)}
      n={shown(span, o.f)}
      caret={!hideCaret && caretOn(o.tape, span, o.f)}
      caretShape={o.k.look.cursor}
      caretColor={c}
      inv={inv}
      invBg={c}
      invFg={o.k.pal.glass}
    />
  );
};

/** Typed body block bound to a tape run. */
const Body: React.FC<{ o: Opened; fit: DFit; span: Span; color?: string }> = ({ o, fit, span, color }) => {
  const c = color ?? o.k.pal.ink;
  return (
    <Typed lines={fit.lines} face={o.k.body} size={fit.size} lh={fit.lh} color={c} shadow={glowText(bloomOf(o.k.pal, c), 1)} n={shown(span, o.f)} caret={caretOn(o.tape, span, o.f)} caretShape={o.k.look.cursor} caretColor={c} />
  );
};

/** A dashed rule, then a detail line typed under it. Empty -> nothing. */
const Detail: React.FC<{ o: Opened; fit: DFit; rule: Span; span: Span; color?: string }> = ({ o, fit, rule, span, color }) =>
  fit.lines.length ? (
    <>
      <Gap rows={0.25} />
      <div style={{ width: "100%", visibility: on(rule, o.f) ? undefined : "hidden" }}>
        <Rule kind="dash" color={o.k.pal.chrome} cw={o.k.cw} />
      </div>
      <Body o={o} fit={fit} span={span} color={color} />
    </>
  ) : null;
const detailRows = (fit: DFit) => (fit.lines.length ? rowsOf(fit) + 0.75 : 0);

const rowsOf = (fit: DFit) => (fit.lines.length * fit.lh) / RH;
const hidden = (show: boolean): React.CSSProperties => ({ visibility: show ? undefined : "hidden" });
const typeDisplay = (o: Opened, fit: DFit, max = 18) => o.tape.type(charCount(fit.lines), typeFrames(charCount(fit.lines), o.k.look.cpf * 0.75, 6, max));
const typeBody = (o: Opened, fit: DFit, max = 12) => o.tape.type(charCount(fit.lines), typeFrames(charCount(fit.lines), o.k.look.cpf * 1.5, 4, max));
const scaled = (look: TermLook, k: number) => Math.round(k * look.typeScale);
/** A flash is two frames lit, two dark, two lit: stepped, never a fade. */
const flashing = (f: number, at: number) => f >= at && (f - at < 2 || (f - at >= 4 && f - at < 6));

// ---------------------------------------------------------------------------
// hook — the headline in large pixel type between two banner rules. Frame 0
// is the cover: the headline has finished printing and only the cursor is
// alive; the deck types once the video runs.
// ---------------------------------------------------------------------------
const HookScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look, enterAt } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const via = c.via ? c.via.toUpperCase() : "";

  // Budget the headline against the deck at its largest; the deck is then
  // set no taller than half the headline's caps, so it never rivals it.
  const deckMax = React.useMemo(() => fitBody(c.sub, k.body, { maxW: TEXT_W, size: k.B * 1.5, maxLines: 3 }), [c.sub, k]);
  const tagRows = (beat.alert ? 1.25 : 0) + (via ? 1.25 : 0);
  const deckRows = deckMax.lines.length ? rowsOf(deckMax) + 0.25 : 0;
  const headRows = Math.max(4, Math.min(11, GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - tagRows - 1.5 - deckRows));
  const head = React.useMemo(
    () => fitDisplay(c.head.toUpperCase(), k.disp, { maxW: TEXT_W, kMax: scaled(look, 22), maxLines: 4, caret: true, maxH: headRows * RH }),
    [c.head, k, look, headRows],
  );
  const deck = React.useMemo(() => {
    const half = (0.5 * head.size * k.disp.m.cap * tallOf(k.disp)) / k.body.m.cap;
    const size = Math.max(k.B * 0.85, Math.min(k.B * 1.5, half));
    return size >= deckMax.size ? deckMax : fitBody(c.sub, k.body, { maxW: TEXT_W, size, maxLines: 3 });
  }, [c.sub, k, head, deckMax]);

  const sTag = tape.line(look.linePer);
  const sHead = typeDisplay(o, head, 22);
  tape.fit(o.deadline);
  // On the cover the deck is still to come: it types once the video runs.
  if (enterAt < 0) tape.jump(5);
  const sDeck = typeBody(o, deck, 16);
  // H: the hero prints under the deck, in whole rows the group leaves free.
  const heroId = React.useContext(CurrentPlanContext) ? beat.objects.main : null;
  const freeRows = GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - tagRows - 1.5 - rowsOf(head) - (deck.lines.length ? rowsOf(deck) + 0.25 : 0);
  const heroRows = heroId ? Math.min(6, Math.floor(freeRows - 0.5)) : 0;

  return (
    <Group>
      <Prompt o={o} />
      {beat.alert && (
        <>
          <Row show={on(sTag, f)}>
            <Tag k={k} text={ALERT_LABEL} bg={pal.alert} />
          </Row>
          <Gap rows={0.25} />
        </>
      )}
      {via && (
        <>
          <Row show={on(sTag, f)} style={{ gap: k.cw }}>
            <Tag k={k} text="VIA" bg={pal.dim} glow={false} />
            <Txt text={via} face={k.body} size={fitLabel(via, k.body, TEXT_W - k.cw * 6, k.B)} h={RH} color={pal.dim} />
          </Row>
          <Gap rows={0.25} />
        </>
      )}
      <div style={{ width: "100%", ...hidden(on(sTag, f)) }}>
        <Rule kind="double" color={pal.ink} cw={k.cw} glow={pal.glow} />
      </div>
      <Gap rows={0.25} />
      <Display o={o} fit={head} span={sHead} />
      <Gap rows={0.25} />
      <div style={{ width: "100%", ...hidden(on(sTag, f)) }}>
        <Rule kind="double" color={pal.ink} cw={k.cw} glow={pal.glow} />
      </div>
      {deck.lines.length > 0 && (
        <>
          <Gap rows={0.25} />
          <Body o={o} fit={deck} span={sDeck} />
        </>
      )}
      {heroId && heroRows >= 3 && (
        <>
          <Gap rows={0.5} />
          <Thing look={look} beat={beat} id={heroId} size={heroRows * RH} at={enterAt + 2} slot={SLOT_MAIN} />
        </>
      )}
    </Group>
  );
};

// ---------------------------------------------------------------------------
// ticker — the script's number, counted up over a meter of its own progress.
// Settles on the script's exact string.
// ---------------------------------------------------------------------------
/** A number's share of the whole the script stated with it: "/ 10" -> n/10,
 * "%" -> n/100. 1 when no whole was given or the number exceeds it. */
const shareOf = (num: { number: string; suffix: string }): number => {
  const v = Number.parseFloat(num.number.replace(/,/g, ""));
  const unit = num.suffix.trim();
  const over = /^\/\s*(\d+(?:\.\d+)?)$/.exec(unit);
  const whole = over ? Number.parseFloat(over[1]) : unit === "%" ? 100 : 0;
  return Number.isFinite(v) && v >= 0 && whole > 0 && v <= whole ? v / whole : 1;
};

const TickerScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
  // A short unit rides the number ("40%"); a longer one ("/ 10") is set small.
  const glued = num.suffix.length <= 2 && !num.suffix.startsWith("/");
  const main = `${num.prefix}${num.number}${glued ? num.suffix : ""}`;
  const loose = glued ? "" : num.suffix.toUpperCase();
  const LOOSE = 0.42;

  const numFit = React.useMemo(() => {
    const kMax = scaled(look, 22);
    const first = fitLabel(main, k.disp, TEXT_W, sizeAt(k.disp, kMax), true);
    const looseW = loose ? widthOf(loose, k.disp, first * LOOSE) + first * 0.3 : 0;
    const best = loose ? fitLabel(main, k.disp, TEXT_W - looseW, first, true) : first;
    // Snap down to the quarter-row ladder.
    let kk = kMax;
    while (kk > 3 && sizeAt(k.disp, kk) > best) kk--;
    return { size: Math.min(best, sizeAt(k.disp, kk)), lh: kk * Q, k: kk };
  }, [main, loose, k, look]);

  // The number is the picture: its label is never set larger than 3/4 of it.
  const headK = num.number ? Math.min(scaled(look, 11), Math.max(4, Math.floor(numFit.k * 0.75))) : scaled(look, 14);
  const head = React.useMemo(() => fitDisplay(c.head.toUpperCase(), k.disp, { maxW: TEXT_W, kMax: headK, maxLines: 3 }), [c.head, k, headK]);
  const sub = React.useMemo(() => fitBody(c.sub, k.body, { maxW: TEXT_W, size: k.B, maxLines: 3 }), [c.sub, k]);

  const sKick = tape.line(look.linePer);
  const sHead = tape.fork(1, 0);
  const sCount = tape.steps(1, Math.max(14, Math.min(40, Math.round(beat.dur * 0.3))));
  tape.wait(2);
  const sRule = tape.line(0);
  const sSub = typeBody(o, sub);
  tape.fit(o.deadline + 6);

  // Counted on twos: the value holds for two frames, then steps.
  const ff = sCount.at + Math.floor(Math.max(0, f - sCount.at) / 2) * 2;
  const locked = f >= sCount.end;
  const p = locked ? 1 : Math.min(0.999, frac(sCount, ff));
  const count = countString(num.number, p, hash(ff, 7));
  const flash = flashing(f, sCount.end);
  // The meter ends at the number's real share when the script gave the whole
  // ("8.6 / 10", "40%"); a bare count fills it, as its own progress.
  const share = shareOf(num);

  return (
    <Group>
      <Prompt o={o} />
      <Kicker k={k} text={c.kicker} show={on(sKick, f)} />
      {num.number && (
        <Line
          face={k.disp}
          size={numFit.size}
          h={numFit.lh}
          color={flash ? pal.glass : pal.hot}
          shadow={flash ? undefined : glowText(pal.glow, 3)}
          tabular
          style={{ width: "fit-content", background: flash ? pal.hot : undefined, boxShadow: flash ? glowBox(pal.glow) : undefined, ...hidden(on(sCount, f)) }}
        >
          {ink(k.disp, num.prefix)}
          {count.pad > 0 && <span style={{ color: pal.faint, textShadow: "none" }}>{ink(k.disp, count.text.slice(0, count.pad))}</span>}
          {ink(k.disp, count.text.slice(count.pad))}
          {glued ? ink(k.disp, num.suffix) : ""}
          {loose && <span style={{ fontSize: `${LOOSE}em`, marginLeft: "0.3em", color: flash ? pal.glass : pal.dim, textShadow: "none" }}>{ink(k.disp, loose)}</span>}
        </Line>
      )}
      {num.number && (
        <Row show={on(sCount, f)}>
          <Cells n={k.cols} filled={Math.floor(p * share * k.cols)} cw={k.cw} h={Q * 2} color={locked ? pal.accent : pal.ink} track={pal.faint} kind={look.cell} glow={locked ? pal.accent : pal.glow} />
        </Row>
      )}
      {head.lines.length > 0 && (
        <div style={hidden(on(sHead, f))}>
          <Typed lines={head.lines} face={k.disp} size={head.size} lh={head.lh} color={pal.ink} shadow={glowText(pal.glow, 2)} />
        </div>
      )}
      <Detail o={o} fit={sub} rule={sRule} span={sSub} color={pal.dim} />
    </Group>
  );
};

// ---------------------------------------------------------------------------
// dial — a large count inside a marquee of cells. The cells that are lit are
// the count's own progress; a three-cell runner circles while it counts.
// ---------------------------------------------------------------------------
const fixed = (v: number, dec: number): string => {
  const raw = dec > 0 ? v.toFixed(dec) : String(Math.round(v));
  const neg = raw.startsWith("-");
  const [int, frac2] = (neg ? raw.slice(1) : raw).split(".");
  const grouped = int.length >= 5 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : int;
  return (neg ? "-" : "") + grouped + (frac2 ? "." + frac2 : "");
};

const DialScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const from = c.count?.from ?? 0;
  const to = c.count?.to ?? 0;
  const suffix = (c.count?.suffix ?? "").toUpperCase();
  const dec = Math.max(decimalsOf(from), decimalsOf(to));
  const widest = fixed(from, dec).length >= fixed(to, dec).length ? fixed(from, dec) : fixed(to, dec);
  const SUFFIX = 0.4;

  const head = React.useMemo(() => fitDisplay(c.head.toUpperCase(), k.disp, { maxW: TEXT_W, kMax: scaled(look, 10), maxLines: 2 }), [c.head, k, look]);
  const headRows = head.lines.length ? rowsOf(head) + 0.5 : 0;
  const ringRows = Math.max(6, Math.min(10, Math.floor(GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - kickRows(c.kicker) - headRows)));
  const nx = k.cols;
  const ny = ringRows * 2;
  const cells = marqueeCells(nx, ny);
  const innerW = COL_W - k.cw * 6;
  const numFit = React.useMemo(() => {
    const kMax = Math.min(scaled(look, 26), (ringRows - 1.5) * 4);
    const base = sizeAt(k.disp, kMax);
    const first = fitLabel(widest, k.disp, innerW, base, true);
    const sufW = suffix ? widthOf(suffix, k.disp, first * SUFFIX) + first * 0.2 : 0;
    return suffix ? fitLabel(widest, k.disp, innerW - sufW, first, true) : first;
  }, [widest, suffix, k, look, ringRows, innerW]);

  const sKick = tape.line(look.linePer);
  const sRing = tape.line(look.linePer);
  const sHead = tape.line(0);
  tape.fit(o.deadline);

  // The count runs the length of the scene: it IS the scene.
  const cStart = sRing.at + 2;
  const cEnd = Math.max(cStart + 12, beat.dur - 18);
  const span = cEnd - cStart;
  const steps = Math.abs(to - from);
  const whole = dec === 0 && steps >= 1 && steps <= span / 3;
  let p: number;
  let value: string;
  if (whole) {
    // Every value holds for the same time; the last one is the script's.
    const idx = Math.max(0, Math.min(steps, Math.floor(((f - cStart) / span) * (steps + 1))));
    p = idx / steps;
    value = fixed(from + Math.sign(to - from) * idx, 0);
  } else {
    const t = Math.max(0, Math.min(1, (Math.floor((f - cStart) / 2) * 2) / span));
    p = f >= cEnd ? 1 : Math.min(0.999, t);
    value = p >= 1 ? formatValue(to) : fixed(from + (to - from) * p, dec);
  }
  const done = p >= 1;
  const doneAt = whole ? cStart + Math.ceil((span * steps) / (steps + 1)) : cEnd;
  // On the last value the marquee blinks dark twice, then holds lit.
  const since = f - doneAt;
  const dark = done && ((since >= 2 && since < 4) || (since >= 6 && since < 8));
  const lit = dark ? 0 : Math.floor(p * cells);
  const runner = done || f < cStart ? -1 : (f - cStart) % cells;
  const color = done ? pal.accent : pal.hot;

  return (
    <Group>
      <Prompt o={o} />
      <Kicker k={k} text={c.kicker} show={on(sKick, f)} />
      <div style={hidden(on(sRing, f))}>
        <Marquee w={COL_W} h={ringRows * RH} nx={nx} ny={ny} lit={lit} head={runner} color={done ? pal.accent : pal.dim} hot={pal.accent} track={pal.faint} glow={done ? pal.accent : pal.glow}>
          <Line face={k.disp} size={numFit} h={Math.ceil((numFit * leadOf(k.disp)) / Q) * Q} color={color} shadow={glowText(bloomOf(pal, color), 3)} tabular>
            {ink(k.disp, value)}
            {suffix && <span style={{ fontSize: `${SUFFIX}em`, marginLeft: "0.2em", color: pal.dim, textShadow: "none" }}>{ink(k.disp, suffix)}</span>}
          </Line>
        </Marquee>
      </div>
      {head.lines.length > 0 && (
        <>
          <Gap rows={0.5} />
          <div style={hidden(on(sHead, f))}>
            <Typed lines={head.lines} face={k.disp} size={head.size} lh={head.lh} color={pal.ink} shadow={glowText(pal.glow, 2)} />
          </div>
        </>
      )}
    </Group>
  );
};

// ---------------------------------------------------------------------------
// versus — two prompts, A> and B>. A prints, then B; when B prints, A drops
// to the dim phosphor.
// ---------------------------------------------------------------------------
const VersusScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const L = c.left;
  const R = c.right;
  const hasL = !!(L.label || L.body);
  const hasR = !!(R.label || R.body);
  const sides = (hasL ? 1 : 0) + (hasR ? 1 : 0);
  const each = (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - kickRows(c.kicker) - (sides === 2 ? 1 : 0)) / Math.max(1, sides) - 1.25;

  const [a, b] = React.useMemo(() => {
    const fit = (t: string, kMax: number) => fitDisplay(t.toUpperCase(), k.disp, { maxW: TEXT_W, kMax, maxLines: 4, caret: true, maxH: each * RH });
    let x = fit(L.body, scaled(look, 13));
    let y = fit(R.body, scaled(look, 13));
    // One size for both sides.
    if (x.lines.length && y.lines.length && x.lh !== y.lh) {
      const kk = Math.max(3, Math.floor(Math.min(x.lh, y.lh) / Q));
      x = fit(L.body, kk);
      y = fit(R.body, kk);
    }
    return [x, y];
  }, [L.body, R.body, k, look, each]);

  const sKick = tape.line(look.linePer);
  const sA = tape.line(hasL ? look.linePer : 0);
  const sAb = typeDisplay(o, a, 14);
  tape.wait(hasL && hasR ? 4 : 0);
  const sVs = tape.line(look.linePer);
  const sB = tape.line(hasR ? look.linePer : 0);
  const sBb = typeDisplay(o, b, 14);
  tape.fit(o.deadline + 6);

  const aDim = hasR && on(sB, f);
  const side = (tag: string, label: string, fit: DFit, sLabel: Span, sBody: Span, dim: boolean, hot: boolean) => {
    const up = label.toUpperCase();
    const tone = dim ? pal.chrome : hot ? pal.accent : pal.dim;
    return (
      <>
        <Row show={on(sLabel, f)} style={{ gap: k.cw }}>
          <Tag k={k} text={tag} bg={tone} glow={!dim} />
          {up && <Txt text={up} face={k.body} size={fitLabel(up, k.body, TEXT_W - k.cw * 5, k.B)} h={RH} color={tone} />}
        </Row>
        <Gap rows={0.25} />
        <Display o={o} fit={fit} span={sBody} color={dim ? pal.dim : pal.hot} plain={dim} />
      </>
    );
  };

  return (
    <Group>
      <Prompt o={o} />
      <Kicker k={k} text={c.kicker} show={on(sKick, f)} />
      {hasL && side("A>", L.label, a, sA, sAb, aDim, false)}
      {hasL && hasR && (
        <Row show={on(sVs, f)} style={{ width: COL_W, gap: k.cw }}>
          <div style={{ flex: 1 }}>
            <Rule kind="dash" color={pal.chrome} cw={k.cw} />
          </div>
          <Tag k={k} text="VS" bg={pal.chrome} glow={false} />
          <div style={{ flex: 1 }}>
            <Rule kind="dash" color={pal.chrome} cw={k.cw} />
          </div>
        </Row>
      )}
      {hasR && side("B>", R.label, b, sB, sBb, false, true)}
    </Group>
  );
};

// ---------------------------------------------------------------------------
// gates — a checklist. Every row prints unticked; then the boxes tick one by
// one. The meter under the list is the list's own count.
// ---------------------------------------------------------------------------
const GatesScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const n = c.items.length;
  const gap = Q * 2;
  const list = React.useMemo(
    () => fitList(c.items.map((s) => s.toUpperCase()), k.disp, { maxW: TEXT_W, kMax: scaled(look, n <= 2 ? 13 : n === 3 ? 11 : 10), maxLines: n <= 2 ? 5 : 3, maxH: (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - kickRows(c.kicker) - 1.5) * RH, indentEm: checkEm(k.disp), gap }),
    [c.items, k, look, c.kicker, gap, n],
  );

  // L: an object at each row's right end (left of the rail) when the list
  // keeps its size and every line count beside it; one size, one treatment.
  const ids = React.useContext(CurrentPlanContext) && beat.objects.items && beat.objects.items.length === n ? beat.objects.items : null;
  const RS = Math.max(78, Math.min(140, Math.floor(list.lh / Q) * Q));
  const list1 = React.useMemo(
    () => (ids ? fitList(c.items.map((s) => s.toUpperCase()), k.disp, { maxW: RIGHT - COL_X - RS - k.cw * 2, kMax: scaled(look, n <= 2 ? 13 : n === 3 ? 11 : 10), maxLines: n <= 2 ? 5 : 3, maxH: (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - kickRows(c.kicker) - 1.5) * RH, indentEm: checkEm(k.disp), gap }) : null),
    [ids, c.items, k, look, c.kicker, gap, n, RS],
  );
  const rows = ids && list1 && list1.size === list.size && list1.items.every((l, i) => l.length === list.items[i].length) ? ids : null;
  const rowTreat = treatmentPick(saltFor(look, beat, slotItem(0)), art.treatments.length);
  const L = rows && list1 ? list1 : list;

  const sKick = tape.line(look.linePer);
  const sRows = tape.steps(n, look.linePer);
  const sBar = tape.line(look.linePer);
  tape.fit(o.deadline);

  // Ticks are spread from the end of the print-out to ~70% of the scene.
  const first = sBar.at + 6;
  const endBy = Math.min(beat.dur - 14, Math.max(first + n * 6, Math.round(beat.dur * 0.7)));
  const step = Math.max(3, (endBy - first) / Math.max(1, n));
  const tickAt = (i: number) => Math.round(first + (i + 0.6) * step);
  const done = c.items.filter((_, i) => f >= tickAt(i)).length;
  const shadow = glowText(pal.glow, list.size >= 110 ? 3 : 2);

  return (
    <Group>
      <Prompt o={o} />
      <Kicker k={k} text={c.kicker} show={on(sKick, f)} />
      {L.items.map((lines, i) => {
        const ticked = f >= tickAt(i);
        const flash = ticked && f < tickAt(i) + 2;
        return (
          <div key={i} style={{ position: rows ? "relative" : undefined, alignSelf: rows ? "stretch" : undefined, display: "flex", marginTop: i ? gap : 0, ...hidden(shown(sRows, f) > i) }}>
            <div style={{ width: L.indent, flexShrink: 0 }}>
              <Check face={k.disp} size={L.size} lh={L.lh} ticked={ticked} flash={flash} color={pal.dim} lit={pal.accent} />
            </div>
            <div>
              <Typed lines={lines} face={k.disp} size={L.size} lh={L.lh} color={pal.hot} shadow={shadow} />
            </div>
            {rows && <Thing look={look} beat={beat} id={rows[i]} size={RS} at={stepAt(sRows, i)} slot={slotItem(i)} variant={rowTreat} style={{ position: "absolute", right: RAIL_GAP, top: (lines.length * L.lh - RS) / 2 }} />}
          </div>
        );
      })}
      {n > 0 && (
        <>
          <Gap rows={0.5} />
          <Row show={on(sBar, f)}>
            <Cells n={k.cols} filled={Math.round((done / n) * k.cols)} cw={k.cw} h={Q * 2} color={done === n ? pal.accent : pal.ink} track={pal.faint} kind={look.cell} glow={done === n ? pal.accent : pal.glow} />
          </Row>
        </>
      )}
    </Group>
  );
};

// ---------------------------------------------------------------------------
// options — A) to D). NEUTRAL BY CONTRACT: every row is printed the same —
// same colour, same size, no mark, no order of emphasis — and the beat
// carries nothing about which one is right. The cursor waits on an empty
// input line.
// ---------------------------------------------------------------------------
const OptionsScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const n = c.items.length;
  const gap = Q * 2;
  const head = React.useMemo(() => fitDisplay(c.head.toUpperCase(), k.disp, { maxW: TEXT_W, kMax: scaled(look, 9), maxLines: 2 }), [c.head, k, look]);
  const headRows = head.lines.length ? rowsOf(head) + 0.75 : 0;
  const list = React.useMemo(
    () => fitList(c.items.map((s) => s.toUpperCase()), k.disp, { maxW: TEXT_W, kMax: scaled(look, 12), maxLines: 2, maxH: (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - kickRows(c.kicker) - headRows - 1.75) * RH, prefix: "A)", gap }),
    [c.items, k, look, c.kicker, headRows, gap],
  );

  // L: an object at each option's right end only when the options keep
  // their one size and every line count beside it. NEUTRAL: every option's
  // object is drawn the same way (one salt, one size, the rows' stagger).
  const ids = React.useContext(CurrentPlanContext) && beat.objects.items && beat.objects.items.length === n ? beat.objects.items : null;
  const OS = Math.max(78, Math.min(117, Math.floor(list.lh / Q) * Q));
  const list1 = React.useMemo(
    () => (ids ? fitList(c.items.map((s) => s.toUpperCase()), k.disp, { maxW: RIGHT - COL_X - OS - k.cw * 2, kMax: scaled(look, 12), maxLines: 2, maxH: (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - kickRows(c.kicker) - headRows - 1.75) * RH, prefix: "A)", gap }) : null),
    [ids, c.items, k, look, c.kicker, headRows, gap, OS],
  );
  const rows = ids && list1 && list1.size === list.size && list1.items.every((l, i) => l.length === list.items[i].length) ? ids : null;
  const rowSalt = saltFor(look, beat, slotItem(0));
  const L = rows && list1 ? list1 : list;

  const sKick = tape.line(look.linePer);
  const sHead = typeDisplay(o, head, 10);
  const sRows = tape.steps(n, look.linePer);
  tape.wait(2);
  const sIn = tape.type(look.prompt.length, 2);
  tape.fit(o.deadline);
  const shadow = glowText(pal.glow, list.size >= 110 ? 3 : 2);

  return (
    <Group>
      <Prompt o={o} />
      <Kicker k={k} text={c.kicker} show={on(sKick, f)} />
      {head.lines.length > 0 && (
        <>
          <Display o={o} fit={head} span={sHead} color={pal.ink} />
          <div style={{ width: "100%", ...hidden(on(sHead, f)) }}>
            <Rule kind="dash" color={pal.chrome} cw={k.cw} />
          </div>
          <Gap rows={0.25} />
        </>
      )}
      {L.items.map((lines, i) => (
        <div key={i} style={{ position: rows ? "relative" : undefined, alignSelf: rows ? "stretch" : undefined, display: "flex", marginTop: i ? gap : 0, ...hidden(shown(sRows, f) > i) }}>
          <div style={{ width: L.indent, flexShrink: 0 }}>
            <Typed lines={[`${LETTERS[i] ?? ""})`]} face={k.disp} size={L.size} lh={L.lh} color={pal.dim} />
          </div>
          <div>
            <Typed lines={lines} face={k.disp} size={L.size} lh={L.lh} color={pal.hot} shadow={shadow} />
          </div>
          {rows && <Thing look={look} beat={beat} id={rows[i]} size={OS} at={stepAt(sRows, i)} slot={slotItem(i)} salt={rowSalt} style={{ position: "absolute", right: RAIL_GAP, top: (lines.length * L.lh - OS) / 2 }} />}
        </div>
      ))}
      <Gap rows={0.5} />
      <Row>
        <Typed lines={[look.prompt]} face={k.body} size={k.B} lh={RH} color={pal.chrome} n={shown(sIn, f)} caret={caretOn(tape, sIn, f)} caretShape={look.cursor} caretColor={pal.ink} />
      </Row>
    </Group>
  );
};

// ---------------------------------------------------------------------------
// bars — rows of cells. Labels only through barLabelAt: a withheld ranking
// leader reads "???" until its frame, then its row flashes and names it.
// ---------------------------------------------------------------------------
interface BarLayout {
  size: number;
  rowH: number;
  barH: number;
  /** Long labels: each takes the full width and the value sits by its bar. */
  stacked: boolean;
  labelSize: number;
  lines: string[][];
  valueW: number;
  height: number;
}

/** Lay a chart out at one scale. Every row's label is set at ONE size, and a
 * withheld leader's row is sized for its real name, so nothing moves when it
 * is revealed. */
function barLayout(k: Kit, beat: Ctx["beat"], values: string[], scale: number): BarLayout {
  const data = beat.content.data;
  const size = k.B * scale;
  const rowH = RH * scale;
  const barH = Math.round(Q * 2 * scale);
  const gap = Q * 2;
  const W = TEXT_W;
  const valueW = Math.ceil(Math.max(0, ...values.map((v) => widthOf(v, k.body, size, true))));
  const full = (i: number) => (i === beat.leader && beat.leaderLabel ? beat.leaderLabel : data[i].label).toUpperCase();
  const beside = W - valueW - k.cw * 2;
  const inline = Math.min(size, ...data.map((d, i) => Math.min(fitLabel(full(i), k.body, beside, size), fitLabel(d.label.toUpperCase(), k.body, beside, size))));
  if (inline >= size * 0.72) {
    return { size, rowH, barH, stacked: false, labelSize: inline, lines: data.map((_, i) => [full(i)]), valueW, height: data.length * (rowH + barH) + Math.max(0, data.length - 1) * gap };
  }
  const fits = data.map((_, i) => fitBody(full(i), k.body, { maxW: W, size, maxLines: 2 }));
  const labelSize = Math.min(size, ...fits.map((r) => r.size), ...data.map((d) => fitLabel(d.label.toUpperCase(), k.body, W, size)));
  const lines = data.map((_, i) => linesAt(full(i), k.body, labelSize, W, 2));
  return { size, rowH, barH, stacked: true, labelSize, lines, valueW, height: lines.reduce((h, l) => h + (l.length + 1) * rowH, 0) + Math.max(0, data.length - 1) * gap };
}

const BarsScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const data = c.data;
  const n = data.length;
  const max = Math.max(0, ...data.map((d) => Math.abs(d.value))) || 1;
  const W = TEXT_W;
  const sign = (i: number) => (data[i].value < 0 ? "-" : "");
  const values = data.map((d) => formatValue(Math.abs(d.value)));
  const sub = React.useMemo(() => fitBody(c.sub, k.body, { maxW: TEXT_W, size: k.B, maxLines: 2 }), [c.sub, k]);
  const L = React.useMemo(() => {
    const budget = (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - kickRows(c.kicker) - detailRows(sub)) * RH;
    const signed = beat.content.data.map((d) => (d.value < 0 ? "-" : "") + formatValue(Math.abs(d.value)));
    const scales = n <= 3 ? [1.5, 1.25, 1, 0.85] : n === 4 ? [1.25, 1, 0.85] : [1, 0.85];
    let pick = barLayout(k, beat, signed, scales[0]);
    for (let i = 1; i < scales.length && pick.height > budget; i++) pick = barLayout(k, beat, signed, scales[i]);
    return pick;
  }, [k, beat, c.kicker, sub, n]);
  const nCells = Math.floor((L.stacked ? W - L.valueW - k.cw : W) / k.cw);

  const sKick = tape.line(look.linePer);
  const rows = data.map(() => {
    const grow = tape.fork(1, 12);
    const row = tape.line(look.linePer);
    return { row, grow };
  });
  tape.wait(10);
  const sRule = tape.line(0);
  const sSub = typeBody(o, sub);
  tape.fit(o.deadline);

  const named = beat.withholdUntil < 0 || f >= beat.withholdUntil;
  const flip = beat.withholdUntil >= 0 && flashing(f, beat.withholdUntil);

  return (
    <Group>
      <Prompt o={o} />
      <Kicker k={k} text={c.kicker} show={on(sKick, f)} />
      {data.map((d, i) => {
        const { row, grow } = rows[i];
        const g = frac(grow, f);
        const lead = i === beat.leader;
        const tone = d.value < 0 ? pal.alert : lead ? pal.accent : pal.ink;
        // The ONLY source of a bar's label: masked until the engine's frame.
        const label = barLabelAt(beat, i, f).toUpperCase();
        const labelColor = lead ? (named ? pal.accent : pal.dim) : pal.ink;
        const inverse = lead && flip;
        const count = countString(values[i], g >= 1 ? 1 : Math.min(0.999, g));
        const filled = d.value === 0 ? 0 : Math.max(1, Math.round((Math.abs(d.value) / max) * nCells * g));
        // What is printed is always barLabelAt's string, wrapped at the
        // chart's one label size; the row's height was reserved for the
        // full label, so a mask simply leaves part of it empty.
        const lines = L.stacked ? linesAt(label, k.body, L.labelSize, W, 2) : [label];
        const labelShadow = inverse ? undefined : glowText(bloomOf(pal, labelColor), 1);
        const value = (
          <Line face={k.body} size={L.size} h={L.rowH} color={inverse ? pal.glass : tone} shadow={inverse ? undefined : glowText(bloomOf(pal, tone), 1)} tabular>
            {sign(i)}
            {count.pad > 0 && <span style={{ color: pal.faint, textShadow: "none" }}>{count.text.slice(0, count.pad)}</span>}
            {count.text.slice(count.pad)}
          </Line>
        );
        const cells = <Cells n={nCells} filled={filled} cw={k.cw} h={L.barH} color={tone} track={pal.faint} kind={look.cell} glow={bloomOf(pal, tone)} />;
        return (
          <div key={i} style={{ width: W, marginTop: i ? Q * 2 : 0, ...hidden(on(row, f)) }}>
            {L.stacked ? (
              <>
                <div style={{ height: L.lines[i].length * L.rowH, background: inverse ? pal.accent : undefined }}>
                  {lines.map((line, j) => (
                    <Txt key={j} text={line} face={k.body} size={L.labelSize} h={L.rowH} color={inverse ? pal.glass : labelColor} shadow={labelShadow} />
                  ))}
                </div>
                <div style={{ height: L.rowH, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  {cells}
                  {value}
                </div>
              </>
            ) : (
              <>
                <div style={{ height: L.rowH, display: "flex", alignItems: "center", justifyContent: "space-between", background: inverse ? pal.accent : undefined }}>
                  <Txt text={label} face={k.body} size={L.labelSize} h={L.rowH} color={inverse ? pal.glass : labelColor} shadow={labelShadow} />
                  {value}
                </div>
                {cells}
              </>
            )}
          </div>
        );
      })}
      <Detail o={o} fit={sub} rule={sRule} span={sSub} color={pal.dim} />
    </Group>
  );
};

// ---------------------------------------------------------------------------
// icon — the scene's line icon rasterised onto a pixel grid and printed row
// by row, its label beside it, the statement beneath.
// ---------------------------------------------------------------------------
const ICON_N = 26;

const IconScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const iconRows = c.head.length > 70 ? 4 : c.head.length > 36 ? 5 : 6;
  const iconPx = iconRows * RH;
  const cell = iconPx / ICON_N;
  const tone = beat.risk ? pal.alert : pal.hot;
  const sub = React.useMemo(() => fitBody(c.sub, k.body, { maxW: TEXT_W, size: k.B, maxLines: 3 }), [c.sub, k]);
  const head = React.useMemo(
    () => fitDisplay(c.head.toUpperCase(), k.disp, { maxW: TEXT_W, kMax: scaled(look, 13), maxLines: 7, caret: true, maxH: (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - iconRows - 0.5 - detailRows(sub)) * RH }),
    [c.head, k, look, iconRows, sub],
  );
  const label = c.kicker.toUpperCase();
  const sideW = TEXT_W - iconPx - k.cw * 2;

  const sIcon = tape.fork(ICON_N, Math.ceil(ICON_N / 2));
  tape.wait(3);
  // I: the library object in the pixel grid's place.
  const main = React.useContext(CurrentPlanContext) ? beat.objects.main : null;
  const sKick = tape.line(look.linePer);
  const sHead = typeDisplay(o, head);
  const sRule = tape.line(look.linePer);
  const sSub = typeBody(o, sub);
  tape.fit(o.deadline);

  return (
    <Group>
      <Prompt o={o} />
      <div style={{ display: "flex", alignItems: "center", gap: k.cw * 2, height: iconPx, flexShrink: 0 }}>
        {main ? (
          <Thing look={look} beat={beat} id={main} size={iconPx} at={sIcon.at} slot={SLOT_MAIN} />
        ) : (
          /* The pixel grid the icon is printed on. */
          <div style={{ position: "relative", width: iconPx, height: iconPx, flexShrink: 0, ...hidden(on(sIcon, f)) }}>
            <div style={{ position: "absolute", inset: 0, backgroundImage: `radial-gradient(circle, ${pal.faint} 0, ${pal.faint} 1.5px, transparent 2.2px)`, backgroundSize: `${cell}px ${cell}px` }} />
            <PixelIcon name={beat.icon} n={ICON_N} size={iconPx} color={tone} glow={bloomOf(pal, tone)} rows={shown(sIcon, f)} />
          </div>
        )}
        {label && (
          <div style={{ width: sideW, ...hidden(on(sKick, f)) }}>
            <div style={{ width: Math.round(k.cw * 0.7), height: Math.round(k.B * k.body.m.cap), background: pal.accent, boxShadow: glowBox(pal.accent, 0.5) }} />
            <Gap rows={0.25} />
            <Txt text={label} face={k.body} size={fitLabel(label, k.body, sideW, k.B)} h={RH} color={pal.dim} />
            <Rule kind="single" color={pal.chrome} cw={k.cw} />
          </div>
        )}
      </div>
      <Gap rows={0.5} />
      <Display o={o} fit={head} span={sHead} />
      <Detail o={o} fit={sub} rule={sRule} span={sSub} />
    </Group>
  );
};

// ---------------------------------------------------------------------------
// card — a statement in a box-drawing frame; the label rides the border.
// ---------------------------------------------------------------------------
const CardScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const tone = beat.tone === "alert" ? pal.alert : beat.tone === "accent" ? pal.accent : pal.ink;
  const inner = frameInner(k);
  const sub = React.useMemo(() => fitBody(c.sub, k.body, { maxW: inner, size: k.B, maxLines: 3 }), [c.sub, k, inner]);
  const head = React.useMemo(
    () => fitDisplay(c.head.toUpperCase(), k.disp, { maxW: inner, kMax: scaled(look, 14), maxLines: 5, caret: true, maxH: (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - 2.5 - detailRows(sub)) * RH }),
    [c.head, k, look, inner, sub],
  );
  const label = c.kicker.toUpperCase();

  const sFrame = tape.steps(4, 1);
  const sHead = typeDisplay(o, head);
  const sRule = tape.line(look.linePer);
  const sSub = typeBody(o, sub);
  tape.fit(o.deadline);

  return (
    <Group>
      <Prompt o={o} />
      <Frame k={k} variant={look.frame} color={tone} reveal={shown(sFrame, f) / 4} title={label ? <Tag k={k} text={label} bg={tone} size={fitLabel(label, k.body, inner - k.cw, k.B)} /> : undefined}>
        <Display o={o} fit={head} span={sHead} color={beat.tone === "neutral" ? pal.hot : tone} />
        <Detail o={o} fit={sub} rule={sRule} span={sSub} />
      </Frame>
    </Group>
  );
};

// ---------------------------------------------------------------------------
// excerpt — the script's sourced sentence, set off by a quote bar inside a
// frame, credited on the border to the domain the script carries.
// ---------------------------------------------------------------------------
const ExcerptScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const inner = frameInner(k);
  const barW = k.cw * 2;
  const sub = React.useMemo(() => fitBody(c.sub, k.body, { maxW: inner, size: k.B, maxLines: 3 }), [c.sub, k, inner]);
  const head = React.useMemo(
    () => fitDisplay(c.head.toUpperCase(), k.disp, { maxW: inner - barW, kMax: scaled(look, 12), maxLines: 6, caret: true, maxH: (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - 3 - detailRows(sub)) * RH }),
    [c.head, k, look, inner, barW, sub],
  );
  const label = c.kicker.toUpperCase();
  const credit = c.via ? `VIA ${c.via.toUpperCase()}` : "";

  const sFrame = tape.steps(4, 1);
  const sHead = typeDisplay(o, head);
  const sRule = tape.line(look.linePer);
  const sSub = typeBody(o, sub);
  const sVia = tape.line(look.linePer);
  tape.fit(o.deadline);

  return (
    <Group>
      <Prompt o={o} />
      <Frame
        k={k}
        variant={look.frame}
        color={pal.dim}
        reveal={shown(sFrame, f) / 4}
        title={label ? <Tag k={k} text={label} bg={pal.dim} size={fitLabel(label, k.body, inner - k.cw, k.B)} glow={false} /> : undefined}
        foot={credit ? <div style={hidden(on(sVia, f))}><Tag k={k} text={credit} bg={pal.accent} size={fitLabel(credit, k.body, inner - k.cw, k.B)} /></div> : undefined}
      >
        <div style={{ display: "flex" }}>
          <div style={{ width: barW, flexShrink: 0, ...hidden(on(sHead, f)) }}>
            <div style={{ width: Math.round(k.cw * 0.6), height: "100%", background: pal.accent, boxShadow: glowBox(pal.accent, 0.6) }} />
          </div>
          <div>
            <Display o={o} fit={head} span={sHead} />
          </div>
        </div>
        <Detail o={o} fit={sub} rule={sRule} span={sSub} />
      </Frame>
    </Group>
  );
};

// ---------------------------------------------------------------------------
// slam — the statement types, then goes to inverse video line by line.
// ---------------------------------------------------------------------------
const SlamScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const c = beat.content;
  const sub = React.useMemo(() => fitBody(c.sub, k.body, { maxW: TEXT_W, size: k.B, maxLines: 3 }), [c.sub, k]);
  const head = React.useMemo(
    () => fitDisplay(c.head.toUpperCase(), k.disp, { maxW: TEXT_W - 64, kMax: scaled(look, 22), maxLines: 5, caret: true, maxH: (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - kickRows(c.kicker) - detailRows(sub)) * RH }),
    [c.head, k, look, c.kicker, sub],
  );

  const sKick = tape.line(look.linePer);
  const sHead = typeDisplay(o, head);
  tape.wait(3);
  const sInv = tape.steps(head.lines.length, look.linePer);
  const sRule = tape.line(look.linePer);
  const sSub = typeBody(o, sub);
  tape.fit(o.deadline);
  // A typed rule under the headline, when there is no detail and a row free.
  const ruleW = Math.floor(Math.min(560, Math.max(...head.lines.map((l) => widthOf(l, k.disp, head.size)))) / k.cw) * k.cw;
  const under = React.useContext(CurrentPlanContext) && !sub.lines.length && GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - kickRows(c.kicker) - rowsOf(head) >= 1.5 && ruleW >= 200;

  return (
    <Group>
      <Prompt o={o} />
      <Kicker k={k} text={c.kicker} show={on(sKick, f)} />
      {/* Inset by the inverse block's own margin, so the lit block (not the
          glyphs) lines up with the column edge. */}
      <div style={{ marginLeft: Math.round(head.size * 0.1) }}>
        <Display o={o} fit={head} span={sHead} inv={shown(sInv, f)} hideCaret={on(sInv, f)} />
      </div>
      {under && <Orn look={look} beat={beat} role="underline" w={ruleW} h={RH} at={sRule.at} style={{ marginTop: RH / 4 }} />}
      <Detail o={o} fit={sub} rule={sRule} span={sSub} />
    </Group>
  );
};

// ---------------------------------------------------------------------------
// stamp — the call to action as an inverse block that blinks on.
// ---------------------------------------------------------------------------
const StampScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const padX = Math.round(k.cw * 1.5);
  const sub = React.useMemo(() => fitBody(c.sub, k.body, { maxW: TEXT_W, size: k.B * 1.25, maxLines: 3 }), [c.sub, k]);
  const subRows = sub.lines.length ? rowsOf(sub) + 0.25 : 0;
  const badge = React.useMemo(() => fitDisplay(c.badge.toUpperCase(), k.disp, { maxW: TEXT_W - padX * 2, kMax: scaled(look, c.head ? 12 : 18), maxLines: 3, maxH: 6 * RH }), [c.badge, c.head, k, look, padX]);
  const badgeRows = badge.lines.length ? rowsOf(badge) + 1.5 : 0;
  const head = React.useMemo(
    () => fitDisplay(c.head.toUpperCase(), k.disp, { maxW: TEXT_W, kMax: scaled(look, 16), maxLines: 4, caret: true, maxH: (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - subRows - badgeRows) * RH }),
    [c.head, k, look, subRows, badgeRows],
  );

  const sHead = typeDisplay(o, head);
  const sSub = typeBody(o, sub);
  tape.wait(3);
  const sBadge = tape.line(0);
  tape.fit(o.deadline);
  // Blinks on twice (3 lit, 2 dark), then stays.
  const since = f - sBadge.at;
  const lit = since >= 0 && !(since >= 3 && since < 5) && !(since >= 8 && since < 10);

  return (
    <Group>
      <Prompt o={o} />
      {head.lines.length > 0 && <Display o={o} fit={head} span={sHead} />}
      {sub.lines.length > 0 && (
        <>
          <Gap rows={0.25} />
          <Body o={o} fit={sub} span={sSub} color={pal.dim} />
        </>
      )}
      {badge.lines.length > 0 && (
        <>
          {(head.lines.length > 0 || sub.lines.length > 0) && <Gap rows={0.75} />}
          <div style={{ padding: `${Q * 1.5}px ${padX}px`, background: pal.accent, boxShadow: glowBox(pal.accent, 1.2), ...hidden(lit) }}>
            <Typed lines={badge.lines} face={k.disp} size={badge.size} lh={badge.lh} color={pal.glass} />
          </div>
        </>
      )}
    </Group>
  );
};

// ---------------------------------------------------------------------------
// reveal — the answer in a result window. Under quiz-reveal the engine's
// answer letter sits beside it on a lit tile.
// ---------------------------------------------------------------------------
const RevealScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const inner = frameInner(k);
  const letter = beat.answerLetter;
  const sub = React.useMemo(() => fitBody(c.sub, k.body, { maxW: inner, size: k.B, maxLines: 4 }), [c.sub, k, inner]);
  const maxH = (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - 2.75 - detailRows(sub)) * RH;
  const answer = React.useMemo(() => {
    const fit = (w: number) => fitDisplay(c.head.toUpperCase(), k.disp, { maxW: w, kMax: scaled(look, 20), maxLines: 4, maxH });
    if (!letter) return fit(inner);
    // The tile is as tall as one line of the answer: fit, then refit beside it.
    const first = fit(inner - 4 * RH);
    return fit(inner - first.lh - k.cw);
  }, [c.head, k, look, inner, letter, maxH]);
  const tile = answer.lh;

  const sWin = tape.steps(4, 1);
  const sAns = tape.line(8);
  const sRule = tape.line(look.linePer);
  const sSub = typeBody(o, sub);
  tape.fit(o.deadline);
  const flash = flashing(f, sAns.at);

  return (
    <Group>
      <Prompt o={o} />
      <Window k={k} color={pal.accent} title={c.kicker} reveal={shown(sWin, f) / 4}>
        <div style={{ display: "flex", gap: k.cw, ...hidden(on(sAns, f)) }}>
          {letter && (
            <div style={{ width: tile - 8, height: tile - 8, marginTop: 4, flexShrink: 0, background: flash ? pal.glass : pal.accent, boxShadow: flash ? undefined : glowBox(pal.accent, 0.9), display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Txt text={letter} face={k.disp} size={Math.round(answer.size * 0.82)} h={tile - 8} color={flash ? pal.accent : pal.glass} />
            </div>
          )}
          <div>
            <Typed lines={answer.lines} face={k.disp} size={answer.size} lh={answer.lh} color={pal.accent} shadow={glowText(pal.accent, answer.size >= 110 ? 3 : 2)} inv={flash ? answer.lines.length : 0} invBg={pal.accent} invFg={pal.glass} />
          </div>
        </div>
        <Detail o={o} fit={sub} rule={sRule} span={sSub} />
      </Window>
    </Group>
  );
};

// ---------------------------------------------------------------------------
// payoff — the closing line in a result window.
// ---------------------------------------------------------------------------
const PayoffScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const c = beat.content;
  const inner = frameInner(k);
  const sub = React.useMemo(() => fitBody(c.sub, k.body, { maxW: inner, size: k.B, maxLines: 3 }), [c.sub, k, inner]);
  const head = React.useMemo(
    () => fitDisplay(c.head.toUpperCase(), k.disp, { maxW: inner, kMax: scaled(look, 16), maxLines: 5, caret: true, maxH: (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - 2.75 - detailRows(sub)) * RH }),
    [c.head, k, look, inner, sub],
  );

  const sWin = tape.steps(4, 1);
  const sHead = typeDisplay(o, head);
  const sRule = tape.line(look.linePer);
  const sSub = typeBody(o, sub);
  tape.fit(o.deadline);

  return (
    <Group>
      <Prompt o={o} />
      <Window k={k} color={pal.ink} title={c.kicker} reveal={shown(sWin, f) / 4}>
        <Display o={o} fit={head} span={sHead} />
        <Detail o={o} fit={sub} rule={sRule} span={sSub} />
      </Window>
    </Group>
  );
};

// ---------------------------------------------------------------------------
// logo — the channel name as a banner, the handle on a prompt beneath it.
// ---------------------------------------------------------------------------
const LogoScene: React.FC<Ctx> = (ctx) => {
  const f = useCurrentFrame();
  const { beat, look } = ctx;
  const o = open(ctx, f);
  const { k, tape } = o;
  const pal = k.pal;
  const handle = beat.content.handle;
  const line = handle ? `${look.prompt} ${handle}` : "";
  const handleFit = React.useMemo(() => fitBody(line, k.body, { maxW: TEXT_W, size: k.B * 1.25, maxLines: 1, soft: 0.5 }), [line, k]);
  const banner = React.useMemo(
    () => fitDisplay(CHANNEL_NAME, k.disp, { maxW: TEXT_W, kMax: scaled(look, 28), maxLines: 2, caret: true, maxH: (GROUP_ROWS - PROMPT_ROWS - LIFT_ROWS - 1.5 - (handle ? 2 : 0)) * RH }),
    [k, look, handle],
  );

  const sTop = tape.line(look.linePer);
  const sName = typeDisplay(o, banner, 16);
  const sInv = tape.steps(banner.lines.length, 2);
  tape.wait(2);
  const sHandle = typeBody(o, handleFit, 10);
  tape.fit(o.deadline);
  // The banner flashes to inverse video once, line by line, then settles.
  const sweep = f >= sInv.at && f < sInv.end + 2 ? shown(sInv, f) : 0;

  return (
    <Group>
      <Prompt o={o} />
      <div style={{ width: "100%", ...hidden(on(sTop, f)) }}>
        <Rule kind="double" color={pal.ink} cw={k.cw} glow={pal.glow} />
      </div>
      <Gap rows={0.25} />
      <Display o={o} fit={banner} span={sName} inv={sweep} hideCaret={sweep > 0} />
      <Gap rows={0.25} />
      <div style={{ width: "100%", ...hidden(on(sTop, f)) }}>
        <Rule kind="double" color={pal.ink} cw={k.cw} glow={pal.glow} />
      </div>
      {handleFit.lines.length > 0 && (
        <>
          <Gap rows={0.5} />
          <Body o={o} fit={handleFit} span={sHandle} color={pal.accent} />
        </>
      )}
    </Group>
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
