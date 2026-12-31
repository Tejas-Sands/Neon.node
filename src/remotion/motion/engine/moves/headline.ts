// motion/engine/moves/headline.ts — where a scene put its headline, read from
// the DOM, so a move can aim at it in any style without layout math. The
// scene must be drawn untransformed and settled inside `ref` (Moves draws a
// transparent copy); the render holds until the answer is in.
import { useEffect, useState, type RefObject } from "react";
import { cancelRender, continueRender, delayRender } from "remotion";
import { rankCounterGlyphs } from "../fx/counter";
import { counterIn } from "../fx/ZoomThrough";
import { facesReady } from "../fonts";
import { SAFE } from "../safe";

export interface Headline {
  /** Centre of the headline block, stage px. */
  x: number;
  y: number;
  /** A closed letter's hole to dive into; with none, a small spot at the
   * block's centre. */
  hole: { x: number; y: number; r: number };
}

const flat = (s: string) => s.toLowerCase().replace(/\s+/g, "");

function measure(root: HTMLElement, head: string): Headline {
  const base = root.getBoundingClientRect();
  const k = base.width / SAFE.W || 1;
  const want = flat(head);
  const runs: { node: Text; size: number; css: CSSStyleDeclaration }[] = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode as Text;
    const text = flat(node.data);
    if (!text || !want.includes(text)) continue;
    const css = getComputedStyle(node.parentElement!);
    runs.push({ node, size: parseFloat(css.fontSize), css });
  }
  const size = Math.max(0, ...runs.map((r) => r.size));
  const main = runs.filter((r) => r.size >= size * 0.98);
  if (!main.length) {
    const x = SAFE.W / 2;
    const y = SAFE.H * 0.41;
    return { x, y, hole: { x, y, r: 8 } };
  }
  const rectOf = (node: Text, from = 0, to = node.length) => {
    const range = document.createRange();
    range.setStart(node, from);
    range.setEnd(node, to);
    const r = range.getBoundingClientRect();
    return { x: (r.left - base.left) / k, y: (r.top - base.top) / k, w: r.width / k, h: r.height / k };
  };
  const rects = main.map((r) => rectOf(r.node));
  const left = Math.min(...rects.map((r) => r.x));
  const right = Math.max(...rects.map((r) => r.x + r.w));
  const top = Math.min(...rects.map((r) => r.y));
  const bottom = Math.max(...rects.map((r) => r.y + r.h));
  const x = (left + right) / 2;
  const y = (top + bottom) / 2;
  const probe = document.createElement("canvas").getContext("2d")!;
  for (const pick of rankCounterGlyphs(main.map((r) => r.node.data))) {
    const { node, css } = main[pick.line];
    const chars = Array.from(node.data);
    const from = chars.slice(0, pick.index).join("").length;
    const font = `${css.fontStyle} ${css.fontWeight} ${size}px ${css.fontFamily}`;
    probe.font = font;
    const m = probe.measureText(chars[pick.index]);
    const c = counterIn(chars[pick.index], font, size, m.fontBoundingBoxAscent, m.fontBoundingBoxDescent);
    if (!c) continue;
    // A glyph's box is its content area: the baseline is one ascent down.
    const g = rectOf(node, from, from + chars[pick.index].length);
    return { x, y, hole: { x: g.x + c.x, y: g.y + m.fontBoundingBoxAscent + c.y, r: c.r } };
  }
  return { x, y, hole: { x, y, r: Math.max(4, size * 0.06) } };
}

/** The headline drawn inside `ref`; null until it is measured. */
export function useHeadline(ref: RefObject<HTMLElement | null>, head: string): Headline | null {
  const [handle] = useState(() => delayRender("big move: find the headline"));
  const [found, setFound] = useState<Headline | null>(null);
  useEffect(() => {
    let alive = true;
    facesReady()
      .then(() => document.fonts.ready)
      .then(() => {
        if (alive && ref.current) setFound(measure(ref.current, head));
      })
      .catch((e) => cancelRender(e));
    return () => {
      alive = false;
    };
  }, [ref, head]);
  // Released only once the answer is on screen, and if the scene unmounts.
  useEffect(() => {
    if (found) continueRender(handle);
  }, [found, handle]);
  useEffect(() => () => continueRender(handle), [handle]);
  return found;
}
