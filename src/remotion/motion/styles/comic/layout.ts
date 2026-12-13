// styles/comic/layout.ts — the page layout of the sign scenes (hook, slam,
// card, payoff), computed without a frame so the stage can find where the
// hook's headline sits (the zoom-through dives into one of its counters).
import type { CounterSpec } from "../../engine/fx";
import { ALERT_LABEL } from "../../engine/safe";
import type { Beat } from "../../engine/types";
import { COL, PAD_X, fitBlock, fitRole, innerOf, kitOf, letterPad, narrH, shellOf, stack, type Fitted, type Kit, type Rect } from "./kit";
import type { ComicLook } from "./look";

/** Narration-box text size for labels and kickers, px. */
export const LABEL = 34;
/** Height a label box takes at the top of a panel, with its gap. */
export const labelRoom = (label: string) => (label ? narrH(LABEL) + 18 : 0);
/** The payoff arrow's width, px. */
export const ARROW = 120;
const SUB_GAP = 34;
/** A library object under the words in the first panel: the hook's hero,
 * or the accent of a slam, card or payoff. Gap above it and sizes, px. */
const OBJ_GAP = 36;
const OBJ = { hook: [150, 240], slam: [130, 200], card: [130, 200], payoff: [130, 200] } as const;

export interface SignLayout {
  /** Stage px. The first panel holds the label and the headline. */
  panels: Rect[];
  label: string;
  head: Fitted;
  /** Top of the headline's first line box and its centre line, stage px. */
  headTop: number;
  headCx: number;
  sub: Fitted | null;
  /** Whether the deck sits under the headline in the first panel (else it
   * has the second panel). */
  subIn: boolean;
  subTop: number;
  /** The payoff's arrow: in the first panel under the headline, or beside
   * the deck in the second. */
  arrow: boolean;
  /** Focus lines round the headline (hook and slam). */
  rays: boolean;
  /** The library object's square (stage px) under the words in the first
   * panel; null with no object (every legacy plan) or no room. It takes only
   * the room the words leave: they never shrink for it. */
  obj: { x: number; y: number; s: number } | null;
  /** Height of the words' block in the first panel (head, deck, arrow). */
  blockH: number;
}

export function signLayout(k: Kit, beat: Beat): SignLayout {
  const look = k.look;
  const c = beat.content;
  const kind = beat.kind as "hook" | "slam" | "card" | "payoff";
  const label = kind === "hook" ? (beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "") : c.kicker;
  const base = Math.round({ hook: 150, slam: 170, card: 110, payoff: 120 }[kind] * look.typeScale);
  const two = Boolean(c.sub) && ((kind === "hook" && look.hook === "tiers") || kind === "card" || kind === "payoff");
  const innerW = COL.w - 2 * (k.line + PAD_X);
  const headW = innerW - letterPad(base) * 2;
  const labelH = labelRoom(label);
  const shell = shellOf(k);
  const arrow = kind === "payoff";
  const arrowH = Math.round(ARROW * 0.72);
  let sub: Fitted | null = null;
  if (c.sub) sub = fitRole(k, "copy", c.sub, { maxW: two && arrow ? innerW - ARROW - 34 : innerW, base: two ? 50 : 44, min: 30, maxLines: 3 });
  let head: Fitted;
  let panels: Rect[];
  if (two && sub) {
    const bMin = shell + Math.max(sub.height, arrow ? arrowH : 0);
    head = fitBlock(k, "display", c.head, { maxW: headW, base, min: 44, maxLines: 5 }, COL.h - look.gutter - bMin - shell - labelH - 40);
    panels = stack(k, [shell + labelH + head.height + 40, bMin], [3, 1]);
  } else {
    const below = (sub ? sub.height + SUB_GAP : 0) + (arrow ? arrowH + SUB_GAP : 0);
    head = fitBlock(k, "display", c.head, { maxW: headW, base, min: 44, maxLines: 5 }, COL.h - shell - labelH - below - 40);
    panels = [{ x: COL.x, y: COL.top, w: COL.w, h: COL.h }];
  }
  const subIn = Boolean(sub) && panels.length === 1;
  const inA = innerOf(k, panels[0]);
  const blockH = head.height + (subIn && sub ? SUB_GAP + sub.height : 0) + (arrow && panels.length === 1 ? SUB_GAP + arrowH : 0);
  const [oMin, oMax] = OBJ[kind];
  const oS = beat.objects.main ? Math.floor(Math.min(oMax, inA.h - labelH - blockH - OBJ_GAP)) : 0;
  const objS = oS >= oMin ? oS : 0;
  const group = blockH + (objS ? OBJ_GAP + objS : 0);
  const headTop = Math.round(Math.max(inA.y + labelH, inA.y + (inA.h - group) / 2));
  return {
    panels,
    label,
    head,
    headTop,
    headCx: inA.x + inA.w / 2,
    sub,
    subIn,
    subTop: Math.round(headTop + head.height + SUB_GAP),
    arrow,
    rays: kind === "hook" || kind === "slam",
    obj: objS ? { x: Math.round(inA.x + inA.w / 2 - objS / 2), y: headTop + blockH + OBJ_GAP, s: objS } : null,
    blockH,
  };
}

/** The hook's headline as the zoom-through needs it, or null when this beat
 * does not dive (only the hook does, and only when the look says so). */
export function counterSpecOf(look: ComicLook, beat: Beat): CounterSpec | null {
  if (beat.kind !== "hook" || !look.zoom) return null;
  const k = kitOf(look);
  const L = signLayout(k, beat);
  const fit = L.head;
  return {
    lines: fit.lines,
    face: fit.spec.face.key,
    size: fit.size,
    x: L.headCx,
    top: L.headTop,
    lineHeight: parseFloat((fit.size * fit.spec.lh).toFixed(1)),
    align: "center",
    trackingEm: fit.spec.track,
  };
}
