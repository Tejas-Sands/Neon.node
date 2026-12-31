// motion/engine/plan.ts — script scenes -> beats.
//
// GROUNDING: every word a style may show comes out of this file, taken from
// the scene's own script fields (title/text/subtitle/secondaryText/listItems/
// labels/chartData/...), which main.py has already run through the
// fabrication guard, the redundancy prune and the insight gate. The planner
// chooses only WHICH kind of beat a scene becomes; it never authors copy,
// numbers or verdicts.
//
// Two rule sets:
//   legacy  — exactly what the motion-explainer pack planned before the
//             engine existed. Used for props without theme.motionStyle, so
//             an old prop set keeps rendering what it rendered then.
//   current — the same order plus pack-aware beats: quiz options/reveal,
//             withheld ranking leader, people-type cards, sourced excerpts,
//             the news alert on the hook.
//
// Objects: under the current rules each beat may also draw library objects
// (engine/library) — pictures of the things its own words name, never chosen
// apart from the text, and no id twice in one video. Legacy plans draw none.
//
// Pure: no React, no Remotion, no randomness beyond hash(salt, index).
import { RISK_RE, pickIcon } from "./icons";
import { pickObject } from "./library/match";
import { parseNumber } from "./parse";
import { hash } from "./rng";
import type { Beat, BeatContent, BeatKind, BeatObjects, NumberParts, SceneData } from "./types";

export interface PlanOptions {
  /** Per-video salt for filler choice (the style's kindSalt). */
  salt: number;
  formatPack?: string;
  legacy?: boolean;
}

const QUIZ_PACK = "quiz-reveal";
const RANKINGS_PACK = "data-rankings";
const PEOPLE_PACK = "people-types";
/** Shown in place of a ranking leader's name until its reveal frame. */
export const WITHHELD = "???";
const LETTERS = "ABCD";
const FILLERS: BeatKind[] = ["icon", "card", "slam"];
const CHART_TYPES = new Set(["bar-chart", "chart", "line-chart"]);

const clean = (s: unknown): string => (typeof s === "string" ? s : "").trim();
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const same = (a: string, b: string) => a.length > 0 && a.toLowerCase() === b.toLowerCase();
const blobOf = (s: SceneData) => [s.title, s.text, s.subtitle, s.secondaryText].filter(Boolean).join(" ");

/** A list scene with no listItems may carry its items in `text`, split on
 * "|" — the prompt documents both forms (main.py scene docs) and the legacy
 * renderer reads both. Such text is items, never a headline. */
const pipedText = (s: SceneData) =>
  s.type === "list" && !(Array.isArray(s.listItems) && s.listItems.length > 0) && clean(s.text).includes("|");
const rawItemsOf = (s: SceneData): string[] =>
  (pipedText(s) ? clean(s.text).split("|") : Array.isArray(s.listItems) ? s.listItems : []).map(clean);
const itemsOf = (s: SceneData) => rawItemsOf(s).filter(Boolean);
const dataOf = (s: SceneData) =>
  (Array.isArray(s.chartData) ? s.chartData : [])
    .filter((d) => d && isNum(d.value))
    .slice(0, 5)
    .map((d) => ({ label: clean(d.label), value: d.value }));

const ratingNum = (s: SceneData): NumberParts => ({
  prefix: "",
  number: String(s.ratingValue),
  suffix: isNum(s.ratingMax) ? `/ ${s.ratingMax}` : "",
  rest: "",
});

const emptyContent = (): BeatContent => ({
  kicker: "",
  head: "",
  sub: "",
  items: [],
  data: [],
  left: { label: "", body: "" },
  right: { label: "", body: "" },
  count: null,
  num: null,
  badge: "",
  handle: "",
  via: "",
});

interface Picked {
  kind: BeatKind;
  num: NumberParts | null;
  tone: Beat["tone"];
}

/** The pre-engine rules, kept byte-for-byte in behaviour (including the
 * filler order, which the old sort left as icon, card, icon, ...). */
function legacyKind(s: SceneData, i: number, n: number, prev: BeatKind | undefined, salt: number): Picked {
  const parsed = parseNumber(clean(s.text));
  let kind: BeatKind;
  let num: NumberParts | null = null;
  if (s.type === "outro") kind = "logo";
  else if (i === 0) kind = "hook";
  else if (s.type === "list" && itemsOf(s).length >= 2) kind = "gates";
  else if (CHART_TYPES.has(String(s.type)) && (s.chartData?.length ?? 0) >= 2) kind = "bars";
  else if (s.type === "comparison" && (clean(s.leftLabel) || clean(s.rightLabel))) kind = "versus";
  else if (s.type === "countdown" && typeof s.countFrom === "number" && typeof s.countTo === "number") kind = "dial";
  else if (s.type === "rating" && typeof s.ratingValue === "number") {
    kind = "ticker";
    num = ratingNum(s);
  } else if (parsed && (s.type === "metric" || i < n - 1)) {
    kind = "ticker";
    num = parsed;
  } else if (s.type === "cta" && clean(s.ctaText || s.text)) kind = "stamp";
  else if (i === n - 1) kind = "payoff";
  else {
    const r = hash(salt, i);
    const order = [...FILLERS].sort((a, b) => hash(salt + a.length, i) - hash(salt + b.length, i));
    kind = order.find((k) => k !== prev) ?? FILLERS[Math.floor(r * 3)];
  }
  return { kind, num, tone: "neutral" };
}

interface Shape {
  n: number;
  /** Last scene that is not an outro, or -1. */
  lastContent: number;
  /** Quiz/rankings: the last metric/split scene after the hook, or -1. */
  revealAt: number;
  pack: string;
}

function currentKind(s: SceneData, i: number, shape: Shape, prev: BeatKind | undefined, salt: number): Picked {
  const type = String(s.type ?? "");
  const pick = (kind: BeatKind, num: NumberParts | null = null, tone: Beat["tone"] = "neutral"): Picked => ({ kind, num, tone });
  if (type === "outro") return pick("logo");
  if (i === 0) return pick("hook");

  const items = itemsOf(s);
  const points = dataOf(s);
  const hasCount = type === "countdown" && isNum(s.countFrom) && isNum(s.countTo);

  if (shape.pack === QUIZ_PACK) {
    if (type === "list" && items.length >= 2) return pick("options");
    if (hasCount) return pick("dial");
    if (i === shape.revealAt) return pick("reveal");
  }
  if (shape.pack === RANKINGS_PACK) {
    if (CHART_TYPES.has(type) && points.length >= 2) return pick("bars");
    if (i === shape.revealAt) return pick("reveal");
  }
  if (shape.pack === PEOPLE_PACK && type !== "cta") {
    if (i === 1) return pick("card", null, "accent");
    if (i === 2) return pick("card", null, "alert");
    if (i === 3) return pick("slam");
  }

  if (type === "list" && items.length >= 1) return pick("gates");
  if (CHART_TYPES.has(type) && points.length >= 2) return pick("bars");
  if (type === "comparison" && (clean(s.leftLabel) || clean(s.rightLabel))) return pick("versus");
  if (hasCount) return pick("dial");
  if (type === "rating" && isNum(s.ratingValue)) return pick("ticker", ratingNum(s));
  if (clean(s.sourceDomain) && clean(s.text)) return pick("excerpt");
  const parsed = parseNumber(clean(s.text));
  if (parsed && (type === "metric" || i < shape.lastContent)) return pick("ticker", parsed);
  if (type === "cta" && (clean(s.ctaText) || clean(s.text))) return pick("stamp");
  if (i === shape.lastContent) return pick("payoff");
  // Filler: seeded order, never the same kind twice running.
  const order = FILLERS.map((k, j) => ({ k, r: hash(salt + 7919 * (j + 1), i) })).sort((a, b) => a.r - b.r);
  return pick((order.find((o) => o.k !== prev) ?? order[0]).k);
}

function contentFor(kind: BeatKind, s: SceneData, num: NumberParts | null, legacy: boolean): BeatContent {
  const c = emptyContent();
  const title = clean(s.title);
  const text = clean(s.text);
  const detail = clean(s.secondaryText) || clean(s.subtitle);
  switch (kind) {
    case "hook":
      c.head = title || text;
      c.sub = title ? text : clean(s.subtitle);
      c.via = clean(s.sourceDomain);
      break;
    case "ticker":
      c.kicker = title;
      c.num = num;
      c.head = num?.rest ?? "";
      c.sub = detail;
      break;
    case "dial":
      c.kicker = title;
      c.head = text;
      c.count = { from: isNum(s.countFrom) ? s.countFrom : 0, to: isNum(s.countTo) ? s.countTo : 0, suffix: clean(s.countSuffix) };
      break;
    case "versus":
      c.kicker = title;
      c.left = { label: clean(s.leftLabel), body: text };
      c.right = { label: clean(s.rightLabel), body: detail };
      break;
    case "gates":
      c.kicker = title;
      c.items = itemsOf(s).slice(0, 5);
      break;
    case "options":
      c.kicker = title;
      c.head = pipedText(s) ? "" : text;
      c.items = itemsOf(s).slice(0, 4);
      break;
    case "bars":
      c.kicker = title;
      c.sub = text;
      c.data = dataOf(s);
      break;
    case "icon":
    case "card":
      c.kicker = title;
      c.head = legacy ? text : text || title;
      c.sub = detail;
      break;
    case "excerpt":
      c.kicker = title;
      c.head = text;
      c.sub = detail;
      c.via = clean(s.sourceDomain);
      break;
    case "slam":
      c.kicker = title;
      c.head = text || title;
      c.sub = detail;
      break;
    case "stamp":
      c.head = title;
      c.badge = clean(s.ctaText) || text;
      c.sub = !legacy && clean(s.ctaText) ? text : "";
      break;
    case "reveal":
      c.kicker = title;
      c.head = text || title;
      c.sub = detail;
      break;
    case "payoff":
      c.kicker = text && title ? title : "";
      c.head = text || title;
      c.sub = detail;
      break;
    case "logo":
      c.handle = text || clean(s.subtitle);
      break;
  }
  if (!legacy) {
    // Never print the same words twice in one beat.
    if (same(c.kicker, c.head)) c.kicker = "";
    if (same(c.sub, c.head) || same(c.sub, c.badge) || same(c.sub, c.kicker)) c.sub = "";
  }
  return c;
}

const noObjects = (): BeatObjects => ({ main: null, items: null, sides: null });

/** One object per text, distinct from `used` and from each other; null when
 * there are no texts or any text names nothing. Never mutates `used`. */
function pickEach(texts: string[], salt: number, used: ReadonlySet<string>): string[] | null {
  if (!texts.length) return null;
  const taken = new Set(used);
  const out: string[] = [];
  for (const text of texts) {
    const id = pickObject(text, salt, taken);
    if (!id) return null;
    out.push(id);
    taken.add(id);
  }
  return out;
}

/** The library objects for one beat. Adds what it picks to `used`. The
 * parts (list rows, versus sides) pick first and the beat's main object
 * takes what is left: the main reads the same words, and picked first it
 * took the one drawing a part has (a laptop side drew a keyboard). */
function objectsFor(kind: BeatKind, content: BeatContent, blob: string, salt: number, pack: string, used: Set<string>): BeatObjects {
  const o = noObjects();
  if (kind === "gates" || kind === "options") o.items = pickEach(content.items, salt, used);
  if (kind === "bars" && pack !== RANKINGS_PACK) o.items = pickEach(content.data.map((d) => d.label), salt, used);
  if (kind === "versus") {
    const sides = pickEach([`${content.left.label} ${content.left.body}`, `${content.right.label} ${content.right.body}`], salt, used);
    if (sides) o.sides = [sides[0], sides[1]];
  }
  for (const id of [...(o.items ?? []), ...(o.sides ?? [])]) used.add(id);
  // A versus beat's own words include its side labels ("Phone", "Laptop").
  const words = kind === "versus" ? `${content.left.label} ${content.right.label} ${blob}` : blob;
  if (kind !== "logo" && kind !== "reveal") o.main = pickObject(words, salt, used);
  if (o.main) used.add(o.main);
  return o;
}

/** Answer letter for a quiz: only when the option list maps 1:1 onto the
 * letters the options beat shows. */
function quizLetter(scenes: SceneData[]): string {
  const s = scenes.find((x, i) => i > 0 && x.type === "list" && itemsOf(x).length >= 2);
  if (!s) return "";
  const raw = rawItemsOf(s);
  const shown = itemsOf(s).slice(0, 4);
  const ci = s.correctIndex;
  if (!isNum(ci) || !Number.isInteger(ci) || ci < 0 || ci >= shown.length) return "";
  if (raw.slice(0, ci + 1).some((x) => !x)) return "";
  return LETTERS[ci];
}

export function planBeats(scenes: SceneData[], opts: PlanOptions): Beat[] {
  const legacy = opts.legacy === true;
  const pack = legacy ? "" : String(opts.formatPack ?? "");
  const n = scenes.length;
  let lastContent = -1;
  let revealAt = -1;
  scenes.forEach((s, i) => {
    if (s.type !== "outro") lastContent = i;
    if (i > 0 && (s.type === "metric" || s.type === "split")) revealAt = i;
  });
  const shape: Shape = { n, lastContent, revealAt, pack };
  const letter = pack === QUIZ_PACK ? quizLetter(scenes) : "";

  const out: Beat[] = [];
  const used = new Set<string>();
  scenes.forEach((s, i) => {
    const prev = out[out.length - 1]?.kind;
    const { kind, num, tone } = legacy ? legacyKind(s, i, n, prev, opts.salt) : currentKind(s, i, shape, prev, opts.salt);
    const content = contentFor(kind, s, num, legacy);
    const blob = blobOf(s);
    const dur = isNum(s.durationInFrames) ? s.durationInFrames : 1;
    // Before the leader mask below: ranking bars never draw items anyway.
    const objects = legacy ? noObjects() : objectsFor(kind, content, blob, opts.salt + i, pack, used);
    const icon = objects.main ?? pickIcon(blob);
    // A fallback icon is drawn too: later library picks must not repeat it.
    if (!legacy) used.add(icon);

    let leader = -1;
    let leaderLabel = "";
    let withholdUntil = -1;
    if (kind === "bars" && content.data.length) {
      leader = content.data.reduce((bi, d, j) => (Math.abs(d.value) > Math.abs(content.data[bi].value) ? j : bi), 0);
      if (pack === RANKINGS_PACK && content.data.length >= 2) {
        leaderLabel = content.data[leader].label;
        content.data[leader] = { ...content.data[leader], label: WITHHELD };
        withholdUntil = Math.max(30, dur - 45);
      }
    }

    out.push({
      kind,
      index: i,
      total: n,
      dur,
      content,
      icon,
      objects,
      risk: RISK_RE.test(blob),
      tone,
      alert: !legacy && kind === "hook" && s.newsAlert === true && pack !== QUIZ_PACK && pack !== RANKINGS_PACK,
      leader,
      leaderLabel,
      withholdUntil,
      answerLetter: kind === "reveal" ? letter : "",
      ...(!legacy && clean(s.moveHint) ? { hint: clean(s.moveHint) } : {}),
      ...(!legacy && clean(s.keyWord) ? { keyWord: clean(s.keyWord) } : {}),
    });
  });
  return out;
}

/** Label of bar `i` at scene-local `frame`: a withheld leader reads "???"
 * until its reveal frame. Styles must print bar labels through this. */
export function barLabelAt(beat: Beat, i: number, frame: number): string {
  const d = beat.content.data[i];
  if (!d) return "";
  if (i === beat.leader && beat.withholdUntil >= 0 && frame >= beat.withholdUntil) return beat.leaderLabel;
  return d.label;
}
