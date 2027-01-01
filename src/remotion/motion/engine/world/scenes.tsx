// motion/engine/world/scenes.tsx — every beat kind, laid out once for the
// world styles (world.ts says what a world brings).
//
// GROUNDING: a scene prints only beat.content, bar labels through barLabelAt,
// the answer letter (WITHHELD until the reveal), list ordinals, option
// letters, the channel name, the engine's alert label, and VIA / VS.
//
// LAYOUT: a scene is a stack of blocks whose heights are known before
// anything is drawn (fitted type), centred in the content column. A library
// object is added only when the room left over holds it, so words never give
// way to a picture. OPTIONS ARE NEUTRAL: every option is drawn alike.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { face } from "../fonts";
import { Odometer } from "../fx/Odometer";
import { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, treatmentPick, variantPick } from "../library/picks";
import type { OrnamentRole } from "../library/ornaments";
import { WITHHELD, barLabelAt } from "../plan";
import { clamp, hash } from "../rng";
import { ALERT_LABEL, CHANNEL_NAME } from "../safe";
import { CurrentPlanContext } from "../SceneTrack";
import { textWidth } from "../text";
import { EASE, prog } from "../timeline";
import type { Beat, BeatKind, SceneCtx, SfxCue, StyleArt } from "../types";
import { COL, Lines, decimalsOf, fit, fitOne, formatValue, keyWordIndex, meterShare, typeCss, type Fitted } from "./type";
import type { Box, Target, Tone, World, WorldLook } from "./world";

const LETTERS = "ABCD";
/** Gap between a scene's words and its object, and between small blocks. */
const GAP = 34;
const abs = (b: Box): React.CSSProperties => ({ position: "absolute", left: b.x, top: b.y, width: b.w, height: b.h });

interface Block {
  h: number;
  w?: number;
  /** Left edge within the column; by default the world's alignment. */
  x?: number;
  /** Space above. */
  gap?: number;
  /** Frame it arrives, when it is worth a visit (World.Over). */
  at?: number;
  /** The block World.Behind plays to. */
  focus?: boolean;
  draw: (b: Box) => React.ReactNode;
}
const heightOf = (blocks: Block[]) => blocks.reduce((n, b, i) => n + b.h + (i ? b.gap ?? GAP : 0), 0);

// ---------------------------------------------------------------------------
// When things land, scene-local. Shared with the sound cues below.
// ---------------------------------------------------------------------------
type Beats = Pick<World<WorldLook>, "U" | "STAG" | "ENTER">;
const settleAt = (w: Beats, dur: number, at: number) => at + clamp(Math.round(dur * 0.34), w.ENTER + w.U, 48);
const secondAt = (w: Beats, dur: number, at: number) => at + clamp(Math.round(dur * 0.22), w.ENTER, 34);
const rowPace = (w: Beats, dur: number, at: number, n: number) => {
  const first = at + w.STAG * 2;
  return { first, step: n > 1 ? clamp(Math.floor((dur * 0.42 - first) / (n - 1)), w.STAG * 2, w.U * 2) : 0 };
};
const countPace = (dur: number, at: number, n: number) => {
  const t0 = at + 10;
  const t1 = Math.max(t0 + n * 4, dur - 14);
  const segmented = n >= 2 && n <= 13;
  return { t0, t1, step: (t1 - t0) / n, segmented };
};
const buttonAt = (w: Beats, at: number, words: boolean) => at + (words ? w.U * 2 : 0);
const answerAt = (w: Beats, at: number, letter: boolean) => at + (letter ? w.ENTER + w.U * 2 : 0);

/** The sounds of a world scene: one cue per landing. `cut` is the sound of
 * the style's own transition. */
export function worldSfx(w: Beats, beat: Beat, cut: SfxCue): SfxCue[] {
  if (beat.index === 0) {
    return [{ file: "impact", at: 0, volume: 0.3 }, ...(beat.total > 1 ? [{ file: "riser" as const, at: Math.max(0, beat.dur - 18), volume: 0.2 }] : [])];
  }
  const c = beat.content;
  const at = 2;
  const end = w.ENTER - 2;
  const n = c.items.length;
  const rows = rowPace(w, beat.dur, at, n);
  const cues: SfxCue[] = [cut];
  const add = (file: SfxCue["file"], t: number, volume: number) => {
    if (t > 0 && t < beat.dur - 4) cues.push({ file, at: Math.round(t), volume });
  };
  if (beat.kind === "ticker") add("tick", settleAt(w, beat.dur, at), 0.24);
  else if (beat.kind === "dial") add("tick", countPace(beat.dur, at, Math.abs(Math.round(c.count?.to ?? 0) - Math.round(c.count?.from ?? 0)) + 1).t1, 0.22);
  else if (beat.kind === "versus") add("pop", secondAt(w, beat.dur, at) + end, 0.22);
  else if (beat.kind === "gates") for (const j of new Set([0, n - 1])) add("pop", rows.first + j * rows.step + end, 0.2);
  else if (beat.kind === "options") add("tick", rows.first + end, 0.16);
  else if (beat.kind === "bars") add(beat.withholdUntil >= 0 ? "pop" : "tick", beat.withholdUntil >= 0 ? beat.withholdUntil : at + w.U * 4, 0.24);
  else if (beat.kind === "icon") add("pop", at + end, 0.18);
  else if (beat.kind === "slam" || beat.kind === "payoff") add("impact", at + end, 0.24);
  else if (beat.kind === "stamp") add("impact", buttonAt(w, at, Boolean(c.head || c.sub)) + end, 0.26);
  else if (beat.kind === "reveal") add("impact", answerAt(w, at, Boolean(beat.answerLetter)), 0.28);
  else if (beat.kind === "logo") add("sting", at + end, 0.4);
  return cues;
}

export function makeScenes<L extends WorldLook>(W: World<L>, art: StyleArt<L>): Record<BeatKind, React.FC<SceneCtx<L>>> {
  type Ctx = SceneCtx<L>;
  const { U, STAG, ENTER, align, pad } = W;
  const { Panel, Bar, Mark, Vs, Tag, Behind, Over } = W;
  const Obj = art.Object;
  const Orn = art.Ornament;
  const innerW = COL.w - pad.x * 2;

  const useScene = ({ beat, look, enterAt }: Ctx) => {
    const f = useCurrentFrame();
    const current = React.useContext(CurrentPlanContext);
    const i = beat.index;
    const at = enterAt + 2;
    const saltOf = (slot: number) => slotSalt(look.kindSalt, i, slot);
    return {
      f,
      i,
      at,
      current,
      c: beat.content,
      main: current ? beat.objects.main : null,
      ink: W.ink(look, i),
      soft: W.soft(look, i),
      thing: (id: string, size: number, t: number, slot: number, salt = saltOf(slot)) => (
        <Obj look={look} id={id} size={size} variant={treatmentPick(salt, art.treatments.length)} at={t} salt={salt} risk={beat.risk} />
      ),
      mark: (role: OrnamentRole, w: number, h: number, t: number) => (
        <Orn look={look} role={role} w={w} h={h} variant={variantPick(saltOf(SLOT_ORNAMENT), art.ornaments[role])} at={t} salt={saltOf(SLOT_ORNAMENT)} />
      ),
      saltOf,
      /** Type on the ground. */
      words: (ft: Fitted, t: number, color: string, extra: { keyWord?: number; keyAt?: number } = {}) => (
        <Lines fit={ft} color={color} align={align} css={ft.role === "display" && color === W.ink(look, i) ? W.big?.(look, ft.size, i) : undefined} line={(li) => W.line(look, f, t + li * STAG, li)} keyWord={extra.keyWord} keyCss={extra.keyAt !== undefined && f < extra.keyAt ? undefined : W.keyCss(look, ft.size, i)} />
      ),
    };
  };
  type Scene = ReturnType<typeof useScene>;

  /** A scene's label: part of its panel in a titled world, else a tag. */
  const labelOf = (s: Scene, ctx: Ctx, text: string, inPanel: boolean, alert = false): { title: Fitted | null; blocks: Block[] } => {
    if (!text) return { title: null, blocks: [] };
    const label = fitOne(ctx.look, "label", text, COL.w - 150, W.tag.size);
    if (W.titled && inPanel) return { title: label, blocks: [] };
    return { title: null, blocks: [{ h: W.tag.h, draw: (b) => <div style={{ ...abs(b), zIndex: 2, display: "flex", alignItems: "center", justifyContent: align === "center" ? "center" : "flex-start" }}><Tag look={ctx.look} label={label} i={s.i} f={s.f} at={s.at} alert={alert} /></div> }] };
  };
  const tagGap = (blocks: Block[]) => (blocks.length ? W.tag.gap : GAP);
  const tagRoom = (blocks: Block[]) => (blocks.length ? W.tag.h + W.tag.gap : 0);

  /** A panel holding fitted type (and anything else, drawn by `inside`). */
  const panelBlock = (
    s: Scene,
    look: L,
    o: { inner: number; tone?: Tone; j?: number; at: number; title?: Fitted | null; alert?: boolean; hits?: number[]; w?: number; x?: number; gap?: number; focus?: boolean; inside: (w: number, h: number) => React.ReactNode },
  ): Block => {
    const top = pad.y + (o.title ? pad.title : 0);
    const h = o.inner + top + pad.y;
    const w = o.w ?? COL.w;
    return {
      h,
      w,
      x: o.x,
      gap: o.gap,
      at: o.at,
      focus: o.focus,
      draw: (b) => (
        <div style={abs(b)}>
          <Panel look={look} w={w} h={h} tone={o.tone ?? "main"} i={s.i} j={o.j ?? 0} f={s.f} at={o.at} hits={o.hits ?? []} title={o.title ?? null} alert={o.alert ?? false}>
            <div style={{ position: "absolute", left: pad.x, top, width: w - pad.x * 2, height: o.inner }}>{o.inside(w - pad.x * 2, o.inner)}</div>
          </Panel>
        </div>
      ),
    };
  };

  const shellH = (title: Fitted | null) => pad.y * 2 + (title ? pad.title : 0);

  /** The stack, centred in the column, with the world's scenery. */
  const Stage: React.FC<{ ctx: Ctx; s: Scene; blocks: Block[] }> = ({ ctx, s, blocks }) => {
    let y = COL.top + Math.max(0, (COL.h - heightOf(blocks)) / 2);
    const boxes = blocks.map((b, i) => {
      if (i) y += b.gap ?? GAP;
      const w = b.w ?? COL.w;
      const box = { x: COL.x + (b.x ?? (align === "center" ? (COL.w - w) / 2 : 0)), y, w, h: b.h };
      y += b.h;
      return box;
    });
    const focus = boxes[Math.max(0, blocks.findIndex((b) => b.focus))];
    const targets: Target[] = blocks.flatMap((b, i) => (b.at === undefined ? [] : [{ ...boxes[i], at: b.at }]));
    // Isolated: nothing in a scene may rise above the style's own cut.
    return (
      <AbsoluteFill style={{ isolation: "isolate" }}>
        {Behind && focus && <Behind look={ctx.look} beat={ctx.beat} f={s.f} at={s.at} focus={focus} />}
        {blocks.map((b, i) => (
          <React.Fragment key={i}>{b.draw(boxes[i])}</React.Fragment>
        ))}
        {Over && <Over look={ctx.look} beat={ctx.beat} f={s.f} at={s.at} targets={targets} />}
      </AbsoluteFill>
    );
  };

  /** Adds the beat's object above or below the words if the room holds it. */
  const withObject = (s: Scene, ctx: Ctx, blocks: Block[], lo: number, hi: number, t: number, above: boolean): Block[] => {
    const size = Math.floor(Math.min(hi, COL.h - heightOf(blocks) - GAP));
    if (!s.main || size < lo) return blocks;
    const id = s.main;
    const obj: Block = { h: size, w: size, x: align === "center" ? undefined : above ? 0 : COL.w - size - 40, at: t, focus: ctx.beat.kind === "hook" || ctx.beat.kind === "icon", draw: (b) => <div style={abs(b)}>{s.thing(id, size, t, SLOT_MAIN)}</div> };
    return above ? [obj, { ...blocks[0], gap: GAP }, ...blocks.slice(1)] : [...blocks, obj];
  };

  // -------------------------------------------------------------------------
  // hook / card / slam / payoff — a statement
  // -------------------------------------------------------------------------
  const SAY = {
    hook: { base: 200, sub: 56, lo: 190, hi: 420 },
    card: { base: 124, sub: 50, lo: 150, hi: 300 },
    slam: { base: 184, sub: 54, lo: 150, hi: 280 },
    payoff: { base: 148, sub: 54, lo: 150, hi: 280 },
  } as const;

  const Statement: React.FC<Ctx> = (ctx) => {
    const s = useScene(ctx);
    const { beat, look } = ctx;
    const { c, at, i } = s;
    const kind = beat.kind as keyof typeof SAY;
    const k = SAY[kind];
    const alert = (kind === "hook" && beat.alert) || (kind === "card" && beat.tone === "alert");
    const inPanel = !W.bare.includes(kind);
    const text = kind === "hook" ? (beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "") : c.kicker;
    const { title, blocks: tag } = labelOf(s, ctx, text, inPanel, alert);
    const maxW = inPanel ? innerW : COL.w;
    const subIn = inPanel && (kind === "hook" || kind === "card");
    const sub = c.sub ? fit(look, "copy", c.sub, { maxW: subIn ? innerW : COL.w, base: k.sub, min: 28, maxLines: 3 }) : null;
    const fixed = tagRoom(tag) + (inPanel ? shellH(title) : 0) + (sub ? sub.height + GAP : 0) + 8;
    const head = fit(look, "display", c.head, { maxW, base: Math.round(k.base * look.typeScale), min: 46, maxLines: 5 }, COL.h - fixed - (s.main ? k.lo + (kind === "hook" ? 70 : 0) + GAP : 0));
    const t0 = at + (text ? STAG : 0);
    const typeAt = t0 + (inPanel ? STAG * 2 : 0);
    const keyAt = t0 + ENTER + STAG;
    const keyWord = kind === "slam" ? keyWordIndex(c.head) : -1;
    const headNode = (color: string) => s.words(head, typeAt, color, { keyWord, keyAt });
    const body: Block = inPanel
      ? panelBlock(s, look, {
          inner: head.height + (subIn && sub ? sub.height + GAP * 0.7 : 0),
          at: t0,
          title,
          alert,
          focus: kind !== "hook" || !s.main,
          hits: keyWord >= 0 ? [keyAt] : [],
          gap: tagGap(tag),
          inside: () => (
            <>
              {headNode(W.on(look, "main", i, 0))}
              {subIn && sub && <div style={{ marginTop: GAP * 0.7 }}>{s.words(sub, typeAt + STAG * 2, W.on(look, "main", i, 0))}</div>}
            </>
          ),
        })
      : { h: head.height, gap: tagGap(tag), at: t0, focus: kind !== "hook" || !s.main, draw: (b) => <div style={abs(b)}>{headNode(s.ink)}</div> };
    let blocks: Block[] = [...tag, body];
    if (sub && !subIn) {
      // A payoff's line follows an arrow when the two fit side by side.
      const P = 116;
      const row = kind === "payoff" && align === "left" && s.current ? fit(look, "copy", c.sub, { maxW: COL.w - P - 30, base: k.sub, min: 28, maxLines: 3 }) : null;
      const t = keyAt + STAG;
      blocks.push(
        row
          ? { h: Math.max(84, row.height), draw: (b) => <div style={{ ...abs(b), display: "flex", alignItems: "center", gap: 30 }}><div style={{ position: "relative", width: P, height: 84, flexShrink: 0 }}>{s.mark("pointer", P, 84, t)}</div>{s.words(row, t, s.soft)}</div> }
          : { h: sub.height, draw: (b) => <div style={abs(b)}>{s.words(sub, t, s.soft)}</div> },
      );
    }
    const before = blocks.length;
    blocks = withObject(s, ctx, blocks, k.lo, k.hi, kind === "hook" ? at : t0 + STAG * 2, kind === "hook" ? hash(look.kindSalt, 71) < 0.62 : hash(look.kindSalt, 90 + i) < 0.5);
    // With no object: a mark under a slam's or payoff's words.
    if (blocks.length === before && s.current && (kind === "slam" || kind === "payoff") && COL.h - heightOf(blocks) > 110) {
      const w = Math.round(Math.min(560, head.width));
      blocks.push({ h: 54, w, gap: 22, draw: (b) => <div style={abs(b)}>{s.mark("underline", w, 54, keyAt + STAG)}</div> });
    }
    return <Stage ctx={ctx} s={s} blocks={blocks} />;
  };

  // -------------------------------------------------------------------------
  // ticker — the number rolls up in a panel; a share also fills a meter
  // -------------------------------------------------------------------------
  const Ticker: React.FC<Ctx> = (ctx) => {
    const s = useScene(ctx);
    const { beat, look } = ctx;
    const { c, at, i } = s;
    const num = c.num ?? { prefix: "", number: "", suffix: "", rest: "" };
    const cur = num.prefix.match(/[$€£¥]\s*$/);
    const lead = (cur ? num.prefix.slice(0, cur.index) : num.prefix).trim();
    const digits = (cur ? cur[0].trim() : "") + num.number;
    const spec = look.type.num;
    const { m } = face(spec.face);
    const SUF = 0.5;
    const em = (size: number) => textWidth(digits, m, size, 0, true) + (num.suffix ? textWidth(num.suffix, m, size * SUF, 0) + size * 0.08 : 0);
    const size = Math.floor(Math.min(360 * look.typeScale, (100 * innerW) / em(100)));
    const settle = settleAt(W, beat.dur, at);
    const share = meterShare(num.number, num.suffix);
    const { title, blocks: tag } = labelOf(s, ctx, c.kicker, true);
    const on = W.on(look, "main", i, 0);
    const t0 = at + (c.kicker ? STAG : 0);
    const numH = Math.round(size * spec.lh);
    const suf = { ...typeCss(spec, size * SUF, "display"), color: on, marginLeft: size * 0.08, lineHeight: 1, alignSelf: "flex-end", marginBottom: numH * 0.5 - m.cap * size * 0.5 - size * SUF * 0.14 } as React.CSSProperties;
    const blocks: Block[] = [...tag];
    if (lead) {
      const ft = fitOne(look, "copy", lead, COL.w, 48);
      blocks.push({ h: ft.height, draw: (b) => <div style={abs(b)}>{s.words(ft, t0, s.ink)}</div> });
    }
    blocks.push(
      panelBlock(s, look, {
        inner: numH,
        at: t0,
        title,
        focus: true,
        hits: [settle],
        gap: lead ? GAP : tagGap(tag),
        inside: () => (
          <div style={{ display: "flex", height: numH, justifyContent: align === "center" ? "center" : "flex-start" }}>
            <Odometer text={digits} face={spec.face} size={size} color={on} at={t0} settle={settle} lh={spec.lh} step={1} />
            {num.suffix && <div style={suf}>{num.suffix}</div>}
          </div>
        ),
      }),
    );
    if (share !== null) blocks.push({ h: 60, draw: (b) => <div style={abs(b)}><div style={{ position: "relative", width: b.w, height: b.h, ...W.enter(look, s.f, t0 + STAG, 1) }}><Bar look={look} w={b.w} h={b.h} g={share * prog(s.f, t0 + STAG * 2, settle, EASE.inOut)} f={s.f} i={i} j={0} vertical={false} leader track /></div></div> });
    const head = c.head ? fit(look, "display", c.head, { maxW: COL.w, base: Math.round(80 * look.typeScale), min: 38, maxLines: 2 }) : null;
    const sub = c.sub ? fit(look, "copy", c.sub, { maxW: COL.w, base: 44, min: 28, maxLines: 3 }) : null;
    if (head) blocks.push({ h: head.height, draw: (b) => <div style={abs(b)}>{s.words(head, t0 + STAG * 2, s.ink)}</div> });
    if (sub) blocks.push({ h: sub.height, gap: 16, draw: (b) => <div style={abs(b)}>{s.words(sub, t0 + STAG * 4, s.soft)}</div> });
    return <Stage ctx={ctx} s={s} blocks={withObject(s, ctx, blocks, 150, 260, settle, false)} />;
  };

  // -------------------------------------------------------------------------
  // dial — a count: the number steps, and a cell fills as each value lands
  // -------------------------------------------------------------------------
  const Dial: React.FC<Ctx> = (ctx) => {
    const s = useScene(ctx);
    const { beat, look } = ctx;
    const { c, at, i, f } = s;
    const from = Math.round(c.count?.from ?? 0);
    const to = Math.round(c.count?.to ?? 0);
    const suffix = c.count?.suffix ?? "";
    const n = Math.abs(to - from) + 1;
    const pace = countPace(beat.dur, at, n);
    const idx = f < pace.t0 ? 0 : Math.min(n - 1, Math.floor((f - pace.t0) / pace.step));
    const val = pace.segmented ? from + Math.sign(to - from) * idx : Math.round(from + (to - from) * clamp((f - pace.t0) / Math.max(1, pace.t1 - pace.t0)));
    const { title, blocks: tag } = labelOf(s, ctx, c.kicker, true);
    const t0 = at + (c.kicker ? STAG : 0);
    const suf = suffix ? fitOne(look, "display", suffix, innerW * 0.45, 84) : null;
    const widest = String(from).length > String(to).length ? String(from) : String(to);
    const num = fitOne(look, "num", widest, innerW - (suf ? suf.width + 30 : 0), Math.round(280 * look.typeScale));
    const on = W.on(look, "main", i, 0);
    const beatAt = pace.segmented ? pace.t0 + idx * pace.step : -99;
    const q = pace.segmented ? Math.min(74, Math.floor((COL.w - (n - 1) * 14) / n)) : 0;
    const head = c.head ? fit(look, "copy", c.head, { maxW: COL.w, base: 50, min: 30, maxLines: 3 }) : null;
    const blocks: Block[] = [
      ...tag,
      panelBlock(s, look, {
        inner: num.height,
        at: t0,
        title,
        focus: true,
        gap: tagGap(tag),
        hits: pace.segmented ? Array.from({ length: n }, (_, j) => Math.ceil(pace.t0 + j * pace.step)) : [],
        inside: () => (
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: align === "center" ? "center" : "flex-start" }}>
            <div style={{ ...typeCss(num.spec, num.size, "num"), color: on, transform: `scale(${(1 + 0.05 * (1 - prog(f, beatAt, beatAt + 7))).toFixed(4)})`, transformOrigin: align === "center" ? "50% 50%" : "0 50%" }}>{val}</div>
            {suf && <div style={{ ...typeCss(suf.spec, suf.size), color: on, marginLeft: 30 }}>{suf.lines[0]}</div>}
          </div>
        ),
      }),
      pace.segmented
        ? {
            h: q,
            w: n * q + (n - 1) * 14,
            draw: (b) => (
              <div style={{ ...abs(b), display: "flex", gap: 14 }}>
                {Array.from({ length: n }, (_, j) => (
                  <div key={j} style={{ position: "relative", width: q, height: q, ...W.enter(look, f, t0 + STAG + j, j) }}>
                    <Bar look={look} w={q} h={q} g={prog(f, pace.t0 + j * pace.step - 1, pace.t0 + j * pace.step + 5)} f={f} i={i} j={j} vertical leader={j <= idx} track />
                  </div>
                ))}
              </div>
            ),
          }
        : { h: 60, draw: (b) => <div style={abs(b)}><Bar look={look} w={b.w} h={60} g={prog(f, pace.t0, pace.t1, EASE.linear)} f={f} i={i} j={0} vertical={false} leader track /></div> },
    ];
    if (head) blocks.push({ h: head.height, draw: (b) => <div style={abs(b)}>{s.words(head, t0 + STAG * 2, s.ink)}</div> });
    return <Stage ctx={ctx} s={s} blocks={withObject(s, ctx, blocks, 150, 240, t0 + STAG * 3, false)} />;
  };

  // -------------------------------------------------------------------------
  // versus — two panels and the mark between them; the second lands later
  // -------------------------------------------------------------------------
  const Versus: React.FC<Ctx> = (ctx) => {
    const s = useScene(ctx);
    const { beat, look } = ctx;
    const { c, at, i, f } = s;
    const sides = [c.left, c.right].map((sd, j) => ({ ...sd, j })).filter((sd) => sd.label || sd.body);
    const both = sides.length === 2;
    const bAt = both ? secondAt(W, beat.dur, at) : at;
    const { blocks: tag } = labelOf(s, ctx, c.kicker, false);
    const pw = both && W.versus === "stagger" ? COL.w - 90 : COL.w;
    const iw = pw - pad.x * 2;
    const seam = both ? 56 : 0;
    const title = (sd: { label: string }) => (sd.label ? fitOne(look, "label", sd.label, iw - 40, W.titled ? W.tag.size : 38) : null);
    const labelH = Math.max(0, ...sides.map((sd) => (title(sd) ? (W.titled ? pad.title : title(sd)!.height + 14) : 0)));
    const maxH = (COL.h - tagRoom(tag) - seam) / Math.max(1, sides.length) - pad.y * 2 - labelH;
    const ids = s.current && both ? beat.objects.sides : null;
    const bodyAt = (sd: { body: string }, w: number) => (sd.body ? fit(look, "display", sd.body, { maxW: w, base: Math.round(84 * look.typeScale), min: 38, maxLines: 4 }, maxH) : null);
    const O = 168;
    const full = sides.map((sd) => bodyAt(sd, iw));
    const beside = ids ? sides.map((sd) => bodyAt(sd, iw - O - 24)) : null;
    // Objects stand beside the words only when the words barely shrink.
    const show = beside?.every((ft, j) => !ft || !full[j] || (ft.size >= full[j]!.size * 0.8 && ft.height <= maxH)) ?? false;
    const fits = show && beside ? beside : full;
    const blocks: Block[] = [...tag];
    sides.forEach((sd, j) => {
      const t = j ? bAt : at + (c.kicker ? STAG : 0);
      const lab = title(sd);
      const ft = fits[j];
      const own = lab && !W.titled ? lab : null;
      const inner = Math.max(show ? O - 20 : 0, (own ? own.height + 14 : 0) + (ft?.height ?? 0));
      const tone: Tone = sd.j ? "alt" : "main";
      const on = W.on(look, tone, i, sd.j);
      blocks.push(
        panelBlock(s, look, {
          inner,
          tone,
          j: sd.j,
          at: t,
          w: pw,
          x: W.versus === "stagger" && both ? (j ? COL.w - pw : 0) : undefined,
          title: W.titled ? lab : null,
          gap: j ? seam : tagGap(tag),
          focus: j === 0,
          inside: (w, h) => (
            <div style={{ display: "flex", alignItems: "center", gap: 24, width: w, height: h }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                {own && <div style={{ marginBottom: ft ? 14 : 0 }}><Lines fit={own} color={on} align={align} line={(li) => W.line(look, f, t + STAG + li, li)} css={{ opacity: 0.86 }} /></div>}
                {ft && s.words(ft, t + STAG * 2, on)}
              </div>
              {show && ids && <div style={{ position: "relative", width: O, height: O, flexShrink: 0, margin: "-10px 0" }}>{s.thing(ids[sd.j], O, t + STAG * 2, slotItem(sd.j), s.saltOf(slotItem(0)))}</div>}
            </div>
          ),
        }),
      );
    });
    if (both) {
      const D = 128;
      const second = blocks.pop()!;
      blocks.push({ h: 0, gap: seam / 2, draw: () => null }, { ...second, gap: seam / 2, draw: (b) => <>{second.draw(b)}<div style={{ position: "absolute", left: COL.x + COL.w / 2 - D / 2, top: b.y - seam / 2 - D / 2, width: D, height: D, zIndex: 3 }}><Vs look={look} size={D} i={i} f={f} at={bAt + ENTER - 2} /></div></> });
    }
    return <Stage ctx={ctx} s={s} blocks={blocks} />;
  };

  // -------------------------------------------------------------------------
  // gates / options — rows, one after another
  // -------------------------------------------------------------------------
  const Rows: React.FC<Ctx> = (ctx) => {
    const s = useScene(ctx);
    const { beat, look } = ctx;
    const { c, at, i } = s;
    const items = c.items;
    const n = items.length;
    const quiz = beat.kind === "options";
    const tone: Tone = quiz ? "option" : "row";
    const { blocks: tag } = labelOf(s, ctx, c.kicker, false);
    const head = quiz && c.head ? fit(look, "display", c.head, { maxW: COL.w, base: Math.round(84 * look.typeScale), min: 42, maxLines: 3 }, 300) : null;
    const gap = n <= 3 ? 26 : 18;
    const M = n <= 3 ? 84 : 70;
    const py = n <= 3 ? 24 : 16;
    const room = (COL.h - tagRoom(tag) - (head ? head.height + GAP : 0) - (n - 1) * gap) / Math.max(1, n) - py * 2;
    const ids = s.current && beat.objects.items?.length === n ? beat.objects.items : null;
    const O = M + 26;
    const textW = COL.w - pad.x * 2 - M - 28;
    const all = (w: number) => {
      const one = items.map((it) => fit(look, "display", it, { maxW: w, base: Math.round((n <= 2 ? 88 : n === 3 ? 78 : 68) * look.typeScale), min: 32, maxLines: n <= 2 ? 4 : 2 }, room));
      // One size for every row: the smallest any of them needs.
      const size = Math.min(...one.map((x) => x.size));
      return items.map((it) => fit(look, "display", it, { maxW: w, base: size, min: Math.min(size, 32), maxLines: n <= 2 ? 4 : 2 }, room));
    };
    const plain = all(textW);
    const narrow = ids ? all(textW - O - 20) : null;
    const show = narrow !== null && narrow[0].size >= plain[0].size * 0.82 && narrow.every((ft) => ft.height <= room);
    const fits = show && narrow ? narrow : plain;
    // Rows take up to a third more air when the column has it.
    const need = Math.max(M, ...fits.map((x) => x.height));
    const rowH = Math.round(need + py * 2 + clamp(room - need, 0, need * 0.34));
    const pace = rowPace(W, beat.dur, at, n);
    const first = pace.first + (head ? STAG * 2 : 0);
    const step = quiz ? Math.min(pace.step, U) : pace.step;
    const blocks: Block[] = [...tag];
    if (head) blocks.push({ h: head.height, gap: tagGap(tag), draw: (b) => <div style={abs(b)}>{s.words(head, at + STAG, s.ink)}</div> });
    items.forEach((it, j) => {
      const t = first + j * step;
      const on = W.on(look, tone, i, quiz ? 0 : j);
      blocks.push({
        h: rowH,
        at: t,
        focus: j === 0,
        gap: j ? gap : head ? GAP : tagGap(tag),
        draw: (b) => (
          <div style={abs(b)}>
            <Panel look={look} w={b.w} h={rowH} tone={tone} i={i} j={quiz ? 0 : j} f={s.f} at={t} hits={[]} title={null} alert={false}>
              <div style={{ position: "absolute", left: pad.x, right: pad.x, top: 0, height: rowH, display: "flex", alignItems: "center", gap: 28 }}>
                <div style={{ position: "relative", width: M, height: M, flexShrink: 0 }}><Mark look={look} text={quiz ? LETTERS[j] : String(j + 1)} size={M} i={i} j={quiz ? 0 : j} tone={tone} /></div>
                <div style={{ flex: 1, minWidth: 0 }}><Lines fit={fits[j]} color={on} line={(li) => W.line(look, s.f, t + STAG * 2 + li, li)} /></div>
                {show && ids && <div style={{ position: "relative", width: O, height: O, flexShrink: 0, margin: "-13px 0" }}>{s.thing(ids[j], O, t + STAG * 2, slotItem(j), s.saltOf(slotItem(0)))}</div>}
              </div>
            </Panel>
          </div>
        ),
      });
    });
    return <Stage ctx={ctx} s={s} blocks={blocks} />;
  };

  // -------------------------------------------------------------------------
  // bars — columns, or rows when the labels are long. A withheld leader's
  // name is masked by the planner until its frame.
  // -------------------------------------------------------------------------
  const Bars: React.FC<Ctx> = (ctx) => {
    const s = useScene(ctx);
    const { beat, look } = ctx;
    const { c, at, i, f } = s;
    const data = c.data;
    const n = Math.max(1, data.length);
    const max = Math.max(...data.map((d) => Math.abs(d.value)), 1e-9);
    const { blocks: tag } = labelOf(s, ctx, c.kicker, false);
    const sub = c.sub ? fit(look, "copy", c.sub, { maxW: COL.w, base: 42, min: 28, maxLines: 2 }) : null;
    const first = at + STAG * 2;
    const grow = clamp(Math.round(beat.dur * 0.3), U * 3, 44);
    const names = (j: number) => [barLabelAt(beat, j, 0), j === beat.leader ? beat.leaderLabel : ""].filter(Boolean);
    const P = Math.floor(COL.w / n);
    const same = (w: number, base: number) => Math.min(base, ...data.flatMap((_, j) => names(j).map((t) => fitOne(look, "label", t, w, base).size)));
    const colSize = same(P - 20, 40);
    const columns = W.bars === "columns" && n <= 5 && colSize >= 25;
    const spec = look.type.num;
    const valueW = (size: number) => Math.max(...data.map((d) => textWidth(formatValue(d.value), face(spec.face).m, size, 0, true)));
    const room = COL.h - tagRoom(tag) - (sub ? sub.height + GAP : 0);
    const valueAt = (v: number, g: number) => (g >= 1 ? formatValue(v) : formatValue(v * g, decimalsOf(v)));
    const name = (j: number, size: number, t: number) => {
      const named = j === beat.leader && beat.withholdUntil >= 0 && f >= beat.withholdUntil;
      const pop = named ? 1 + 0.3 * (1 - prog(f, beat.withholdUntil, beat.withholdUntil + ENTER)) : 1;
      const ft = fitOne(look, "label", barLabelAt(beat, j, f), COL.w, size);
      return (
        <div style={{ ...typeCss(ft.spec, ft.size), color: s.ink, ...W.line(look, f, t, j) }}>
          <span style={{ display: "inline-block", ...(named ? { ...W.keyCss(look, size, i), transform: `scale(${pop.toFixed(4)})` } : null) }}>{ft.lines[0]}</span>
        </div>
      );
    };
    let chart: Block;
    if (columns) {
      const vs = Math.floor(Math.min(58, (58 * (P - 14)) / valueW(58)));
      const bw = Math.min(190, Math.floor(P * 0.66));
      const top = Math.ceil(vs * 1.15) + 14;
      const foot = Math.ceil(colSize * 1.3) + 26;
      const H = Math.max(200, Math.min(680, room - top - foot));
      chart = {
        h: top + H + foot,
        gap: tagGap(tag),
        at: first,
        focus: true,
        draw: (b) => (
          <div style={abs(b)}>
            {data.map((d, j) => {
              const t = first + j * STAG;
              const g = prog(f, t, t + grow, EASE.decel);
              const h = Math.max(40, Math.round((Math.abs(d.value) / max) * H));
              const x = j * P + (P - bw) / 2;
              return (
                <React.Fragment key={j}>
                  <div style={{ position: "absolute", left: x, top: top + H - h, width: bw, height: h, visibility: f < t ? "hidden" : undefined }}>
                    <Bar look={look} w={bw} h={h} g={g} f={f} i={i} j={j} vertical leader={j === beat.leader} track={false} />
                  </div>
                  <div style={{ position: "absolute", left: j * P, width: P, top: top + H - h * g - top, height: top - 14, display: "flex", alignItems: "flex-end", justifyContent: "center", visibility: g > 0 ? undefined : "hidden" }}>
                    <div style={{ ...typeCss(spec, vs, "num"), color: s.ink }}>{valueAt(d.value, g)}</div>
                  </div>
                  <div style={{ position: "absolute", left: j * P, width: P, top: top + H + 26, display: "flex", justifyContent: "center" }}>{name(j, colSize, t)}</div>
                </React.Fragment>
              );
            })}
          </div>
        ),
      };
    } else {
      const gap = n <= 3 ? 42 : 24;
      const ls = same(COL.w - 20, n <= 3 ? 50 : 42);
      const rowH = Math.min(n <= 3 ? 170 : 140, (room - (n - 1) * gap) / n);
      const bh = Math.round(rowH - ls * 1.3 - 12);
      const vs = Math.min(64, Math.round(bh * 0.86));
      const reach = COL.w - valueW(vs) - 30;
      chart = {
        h: n * rowH + (n - 1) * gap,
        gap: tagGap(tag),
        at: first,
        focus: true,
        draw: (b) => (
          <div style={abs(b)}>
            {data.map((d, j) => {
              const t = first + j * STAG;
              const g = prog(f, t, t + grow, EASE.decel);
              const w = Math.max(Math.round(bh * 1.5), Math.round((Math.abs(d.value) / max) * reach));
              return (
                <div key={j} style={{ position: "absolute", left: 0, top: j * (rowH + gap), width: COL.w, height: rowH }}>
                  <div style={{ display: "flex" }}>{name(j, ls, t)}</div>
                  <div style={{ position: "absolute", left: 0, bottom: 0, width: w, height: bh, visibility: f < t ? "hidden" : undefined }}>
                    <Bar look={look} w={w} h={bh} g={g} f={f} i={i} j={j} vertical={false} leader={j === beat.leader} track={false} />
                  </div>
                  <div style={{ position: "absolute", left: w * g + 24, bottom: (bh - vs * spec.lh) / 2, ...typeCss(spec, vs, "num"), color: s.ink, visibility: g > 0 ? undefined : "hidden" }}>{valueAt(d.value, g)}</div>
                </div>
              );
            })}
          </div>
        ),
      };
    }
    const blocks: Block[] = [...tag, chart];
    if (sub) blocks.push({ h: sub.height, draw: (b) => <div style={abs(b)}>{s.words(sub, first + grow * 0.5, s.soft)}</div> });
    return <Stage ctx={ctx} s={s} blocks={blocks} />;
  };

  // -------------------------------------------------------------------------
  // icon — the subject's picture, large, over its words
  // -------------------------------------------------------------------------
  const Icon: React.FC<Ctx> = (ctx) => {
    const s = useScene(ctx);
    const { beat, look } = ctx;
    const { c, at } = s;
    const { blocks: tag } = labelOf(s, ctx, c.kicker, false);
    const t0 = at + (c.kicker ? STAG : 0);
    const sub = c.sub ? fit(look, "copy", c.sub, { maxW: COL.w, base: 44, min: 28, maxLines: 3 }) : null;
    const head = fit(look, "display", c.head, { maxW: COL.w, base: Math.round(124 * look.typeScale), min: 44, maxLines: 4 }, COL.h - tagRoom(tag) - (sub ? sub.height + 20 : 0) - 280 - GAP);
    const blocks: Block[] = [...tag, { h: head.height, gap: tagGap(tag), at: t0 + STAG * 2, draw: (b) => <div style={abs(b)}>{s.words(head, t0 + STAG * 2, s.ink)}</div> }];
    if (sub) blocks.push({ h: sub.height, gap: 20, draw: (b) => <div style={abs(b)}>{s.words(sub, t0 + STAG * 4, s.soft)}</div> });
    return <Stage ctx={ctx} s={s.main ? s : { ...s, main: beat.icon }} blocks={withObject(s.main ? s : { ...s, main: beat.icon }, ctx, blocks, 180, 420, t0, true)} />;
  };

  // -------------------------------------------------------------------------
  // excerpt — a sourced sentence, and where it came from
  // -------------------------------------------------------------------------
  const Excerpt: React.FC<Ctx> = (ctx) => {
    const s = useScene(ctx);
    const { look } = ctx;
    const { c, at, i } = s;
    const { title, blocks: tag } = labelOf(s, ctx, c.kicker, true);
    const sub = c.sub ? fit(look, "copy", c.sub, { maxW: innerW, base: 38, min: 26, maxLines: 3 }) : null;
    const via = c.via ? fitOne(look, "label", `VIA ${c.via}`, COL.w - 150, W.tag.size) : null;
    const head = fit(look, "copy", c.head, { maxW: innerW, base: Math.round(64 * look.typeScale), min: 34, maxLines: 7 }, COL.h - tagRoom(tag) - shellH(title) - (sub ? sub.height + 24 : 0) - (via ? W.tag.h + GAP : 0));
    const t0 = at + (c.kicker ? STAG : 0);
    const on = W.on(look, "quote", i, 0);
    const blocks: Block[] = [
      ...tag,
      panelBlock(s, look, { inner: head.height + (sub ? sub.height + 24 : 0), tone: "quote", at: t0, title, focus: true, gap: tagGap(tag), inside: () => <>{s.words(head, t0 + STAG * 2, on)}{sub && <div style={{ marginTop: 24 }}>{s.words(sub, t0 + STAG * 5, on)}</div>}</> }),
    ];
    if (via) blocks.push({ h: W.tag.h, draw: (b) => <div style={{ ...abs(b), display: "flex", alignItems: "center", justifyContent: align === "center" ? "center" : "flex-start" }}><Tag look={look} label={via} i={i} f={s.f} at={t0 + ENTER} alert={false} /></div> });
    return <Stage ctx={ctx} s={s} blocks={blocks} />;
  };

  // -------------------------------------------------------------------------
  // stamp — the call to action on a button that gets pressed
  // -------------------------------------------------------------------------
  const Stamp: React.FC<Ctx> = (ctx) => {
    const s = useScene(ctx);
    const { look } = ctx;
    const { c, at, i } = s;
    const words = Boolean(c.head || c.sub);
    const land = buttonAt(W, at, words);
    const P = align === "left" && s.current ? 110 : 0;
    const head = c.head ? fit(look, "display", c.head, { maxW: COL.w, base: Math.round(140 * look.typeScale), min: 44, maxLines: 4 }) : null;
    const sub = c.sub ? fit(look, "copy", c.sub, { maxW: COL.w, base: 46, min: 28, maxLines: 3 }) : null;
    const badge = c.badge ? fit(look, "display", c.badge, { maxW: innerW - (P ? P + 30 : 0), base: words ? 72 : 92, min: 34, maxLines: 3 }) : null;
    const blocks: Block[] = [];
    if (head) blocks.push({ h: head.height, draw: (b) => <div style={abs(b)}>{s.words(head, at, s.ink)}</div> });
    if (sub) blocks.push({ h: sub.height, draw: (b) => <div style={abs(b)}>{s.words(sub, at + STAG * 2, s.soft)}</div> });
    if (badge) {
      blocks.push(
        panelBlock(s, look, {
          inner: Math.max(badge.height, P ? 78 : 0),
          tone: "button",
          at: land,
          focus: true,
          gap: 56,
          hits: [land + ENTER + U * 2, land + ENTER + U * 6],
          inside: (w, h) => (
            <div style={{ display: "flex", alignItems: "center", gap: 30, width: w, height: h, justifyContent: align === "center" ? "center" : "flex-start" }}>
              {P > 0 && <div style={{ position: "relative", width: P, height: 78, flexShrink: 0 }}>{s.mark("pointer", P, 78, land + STAG * 2)}</div>}
              {s.words(badge, land + STAG * 2, W.on(look, "button", i, 0))}
            </div>
          ),
        }),
      );
    }
    return <Stage ctx={ctx} s={s} blocks={withObject(s, ctx, blocks, 160, 280, at + STAG, true)} />;
  };

  // -------------------------------------------------------------------------
  // reveal — the answer's letter, withheld until it lands
  // -------------------------------------------------------------------------
  const Reveal: React.FC<Ctx> = (ctx) => {
    const s = useScene(ctx);
    const { beat, look } = ctx;
    const { c, at, i, f } = s;
    const letter = beat.answerLetter;
    const land = answerAt(W, at, Boolean(letter));
    const { blocks: tag } = labelOf(s, ctx, c.kicker, false);
    const T = 290;
    const sub = c.sub ? fit(look, "copy", c.sub, { maxW: COL.w, base: 46, min: 28, maxLines: 3 }) : null;
    const head = fit(look, "display", c.head, { maxW: COL.w, base: Math.round(128 * look.typeScale), min: 46, maxLines: 4 }, COL.h - tagRoom(tag) - (letter ? T + GAP : 0) - (sub ? sub.height + 20 : 0));
    const blocks: Block[] = [...tag];
    if (letter) {
      const shown = f >= land ? letter : WITHHELD;
      const ft = fitOne(look, "display", shown, T - 90, shown === letter ? 190 : 110);
      const pop = shown === letter ? 1 + 0.7 * (1 - prog(f, land, land + ENTER)) : 1;
      blocks.push({
        h: T,
        w: T,
        at: at + STAG,
        focus: true,
        gap: tagGap(tag),
        draw: (b) => (
          <div style={abs(b)}>
            <Panel look={look} w={T} h={T} tone="letter" i={i} j={0} f={f} at={at + STAG} hits={[land]} title={null} alert={false}>
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(ft.spec, ft.size), color: W.on(look, "letter", i, 0), transform: `scale(${pop.toFixed(4)})` }}>{ft.lines[0]}</div>
            </Panel>
          </div>
        ),
      });
    }
    blocks.push({ h: head.height, gap: letter ? GAP : tagGap(tag), at: land, draw: (b) => <div style={abs(b)}>{s.words(head, land + (letter ? STAG : 0), s.ink)}</div> });
    if (sub) blocks.push({ h: sub.height, gap: 20, draw: (b) => <div style={abs(b)}>{s.words(sub, land + STAG * 4, s.soft)}</div> });
    return <Stage ctx={ctx} s={s} blocks={blocks} />;
  };

  // -------------------------------------------------------------------------
  // logo — the channel signs off
  // -------------------------------------------------------------------------
  const Logo: React.FC<Ctx> = (ctx) => {
    const s = useScene(ctx);
    const { look } = ctx;
    const { at, i } = s;
    const inPanel = !W.bare.includes("logo");
    const name = fitOne(look, "display", CHANNEL_NAME, inPanel ? innerW : COL.w, Math.round(230 * look.typeScale));
    const handle = s.c.handle ? fitOne(look, "copy", s.c.handle, COL.w, 52) : null;
    const A = 170;
    const blocks: Block[] = [
      { h: A, w: A, draw: (b) => <div style={abs(b)}>{s.mark("accent", A, A, at + STAG)}</div> },
      inPanel
        ? panelBlock(s, look, { inner: name.height, at, focus: true, inside: () => s.words(name, at + STAG * 2, W.on(look, "main", i, 0)) })
        : { h: name.height, at, focus: true, draw: (b) => <div style={abs(b)}>{s.words(name, at, s.ink)}</div> },
    ];
    if (handle) blocks.push({ h: handle.height, draw: (b) => <div style={abs(b)}>{s.words(handle, at + ENTER, s.soft)}</div> });
    return <Stage ctx={ctx} s={s} blocks={blocks} />;
  };

  return { hook: Statement, card: Statement, slam: Statement, payoff: Statement, ticker: Ticker, dial: Dial, versus: Versus, gates: Rows, options: Rows, bars: Bars, icon: Icon, excerpt: Excerpt, stamp: Stamp, reveal: Reveal, logo: Logo };
}
