// styles/neon/layout.ts — where the "sign" scenes (hook, slam, card,
// payoff) put things, as pure math. The scenes draw at these coordinates and
// the stage reads the same numbers to dive through the headline's counter,
// so the two can never disagree.
import type { CounterSpec } from "../../engine/fx";
import { ALERT_LABEL } from "../../engine/safe";
import type { Beat } from "../../engine/types";
import { COL, fitBlock, fitRole, kitOf, type Fitted } from "./kit";
import type { Align, NeonLook } from "./look";

export const SIGN_KINDS = ["hook", "slam", "card", "payoff"] as const;
type SignKind = (typeof SIGN_KINDS)[number];
const isSign = (k: string): k is SignKind => (SIGN_KINDS as readonly string[]).includes(k);

/** Painted label row (Label at 30px). */
export const LABEL_H = 40;
const LABEL_GAP = 30;
/** Plate padding around the deck. */
export const PLATE_PAD_X = 40;
export const PLATE_PAD_Y = 26;
const PLATE_BORDER = 3;
const SUB_GAP = 50;
/** Padding inside a framed sign (tube frame or lightbox). */
export const FRAME_PAD_X = 54;
export const FRAME_PAD_Y = 50;
/** The underline swash under a sign. */
export const UNDER_GAP = 28;
export const UNDER_H = 26;

export interface SignLayout {
  kind: SignKind;
  align: Align;
  label: string;
  labelTop: number;
  head: Fitted;
  /** Left edge (align left) or centre (align center) of the head lines. */
  headX: number;
  headTop: number;
  /** CSS line height of a head line, px (as typeCss renders it). */
  lineH: number;
  hollow: boolean;
  /** Tube frame / lightbox around label + head. */
  frame: { x: number; y: number; w: number; h: number } | null;
  underlineY: number | null;
  sub: Fitted | null;
  subTop: number;
  subW: number;
}

/** Layout of a sign scene; null for any other kind. */
export function signLayout(look: NeonLook, beat: Beat): SignLayout | null {
  if (!isSign(beat.kind)) return null;
  const kind = beat.kind;
  const k = kitOf(look);
  const c = beat.content;
  const ts = look.typeScale;
  const label = kind === "hook" ? (beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "") : c.kicker;
  const preset = {
    hook: {
      base: 150,
      maxLines: 4,
      framed: look.frame === "frame",
      underline: look.frame === "underline",
      align: look.align,
    },
    slam: {
      base: 178,
      maxLines: 5,
      framed: false,
      underline: false,
      align: look.align,
    },
    card: {
      base: 124,
      maxLines: 5,
      framed: true,
      underline: false,
      align: look.align,
    },
    payoff: {
      base: 132,
      maxLines: 5,
      framed: false,
      underline: true,
      align: "center" as Align,
    },
  }[kind];
  const align = preset.align;
  const padX = preset.framed ? FRAME_PAD_X : 0;
  const padY = preset.framed ? FRAME_PAD_Y : 0;
  const innerW = COL.w - padX * 2;

  const sub = c.sub
    ? fitRole(k, "label", c.sub, {
        maxW: COL.w - PLATE_PAD_X * 2 - PLATE_BORDER * 2,
        base: 40,
        min: 28,
        maxLines: 3,
      })
    : null;
  const subH = sub ? sub.height + PLATE_PAD_Y * 2 + PLATE_BORDER * 2 : 0;
  const subW = sub ? Math.min(COL.w, Math.ceil(sub.width) + PLATE_PAD_X * 2 + PLATE_BORDER * 2 + 4) : 0;
  const labelPart = label ? LABEL_H + LABEL_GAP : 0;
  const underPart = preset.underline ? UNDER_GAP + UNDER_H : 0;
  const subPart = sub ? SUB_GAP + subH : 0;
  const headMaxH = COL.h - padY * 2 - labelPart - underPart - subPart;
  const head = fitBlock(
    k,
    "display",
    c.head,
    {
      maxW: innerW,
      base: Math.round(preset.base * ts),
      min: 44,
      maxLines: preset.maxLines,
    },
    headMaxH,
  );
  const total = padY * 2 + labelPart + head.height + underPart + subPart;
  const top0 = Math.round(COL.top + Math.max(0, (COL.h - total) / 2));
  const headTop = top0 + padY + labelPart;
  return {
    kind,
    align,
    label,
    labelTop: top0 + padY,
    head,
    headX: align === "center" ? 540 : COL.x + padX,
    headTop,
    lineH: parseFloat((head.size * head.spec.lh).toFixed(1)),
    hollow: look.form === "outline" && head.size >= 96 && kind !== "card",
    frame: preset.framed ? { x: COL.x, y: top0, w: COL.w, h: padY * 2 + labelPart + head.height } : null,
    underlineY: preset.underline ? headTop + head.height + UNDER_GAP : null,
    sub,
    subTop: headTop + head.height + padY + underPart + (sub ? SUB_GAP : 0),
    subW,
  };
}

/** The counter spec of a sign scene's headline (null for other kinds or an
 * empty headline). */
export function counterSpecOf(look: NeonLook, beat: Beat): CounterSpec | null {
  const l = signLayout(look, beat);
  if (!l || !l.head.lines.length) return null;
  return {
    lines: l.head.lines,
    face: l.head.spec.face.key,
    size: l.head.size,
    x: l.headX,
    top: l.headTop,
    lineHeight: l.lineH,
    align: l.align,
    trackingEm: l.head.spec.track,
  };
}
