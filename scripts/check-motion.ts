// Static checks for the motion engine (src/remotion/motion).
//
//   npx tsx@latest scripts/check-motion.ts            every section
//   npx tsx@latest scripts/check-motion.ts plan text  only those sections
//   STYLE=paper npx tsx@latest scripts/check-motion.ts styles   one style only
//
// Sections: plan (scene -> beat planner), text (measured-font fitter),
// resolve (style id fallback), styles (looks: determinism, contrast, streams,
// chrome words), fx (shared effects: pure helpers + forbidden patterns),
// library (objects, motion, ornaments), moves (big moves: fit, timing, shards).
// Exit code 1 on any failure.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const MOTION = path.join(ROOT, "src/remotion/motion");
const fixture = (name: string) => JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures", name), "utf8"));

let failures = 0;
let checks = 0;
const ok = (cond: unknown, what: string) => {
  checks++;
  if (!cond) {
    failures++;
    console.error(`  FAIL ${what}`);
  }
};
const eq = (got: unknown, want: unknown, what: string) => {
  const a = JSON.stringify(got);
  const b = JSON.stringify(want);
  ok(a === b, `${what}: got ${a}, want ${b}`);
};

const sc = (type: string, extra: Record<string, unknown> = {}) => ({
  type,
  text: "",
  imageUrl: "",
  durationInFrames: 120,
  ...extra,
});
const FILLERS = ["icon", "card", "slam"];

async function plan() {
  const { planBeats, barLabelAt } = await import(path.join(MOTION, "engine/plan.ts"));
  const kinds = (beats: any[]) => beats.map((b) => b.kind);

  // Legacy mode = what the motion-explainer pack planned before the engine.
  const news = fixture("motion-explainer.json").scenes;
  for (const salt of [1, 77, 123456, 0x7ffffff0]) {
    const k = kinds(planBeats(news, { salt, legacy: true }));
    eq([k[0], k[1], k[3], k[4], k[6]], ["hook", "ticker", "versus", "gates", "payoff"], `legacy news fixed kinds (salt ${salt})`);
    ok(FILLERS.includes(k[2]) && FILLERS.includes(k[5]), `legacy news fillers (salt ${salt}): ${k[2]}, ${k[5]}`);
  }
  const all = kinds(planBeats(fixture("motion-allbeats.json").scenes, { salt: 5, legacy: true }));
  eq(all, ["hook", "ticker", "dial", "bars", "versus", "gates", "ticker", "stamp", "logo"], "legacy all-beats kinds");
  const legacyHook = planBeats(news, { salt: 5, legacy: true })[0];
  eq(legacyHook.content.via, "arstechnica.com", "legacy hook via");
  eq(legacyHook.alert, false, "legacy hook never alerts");
  const run = [sc("hero", { text: "a" }), sc("split", { text: "b" }), sc("split", { text: "c" }), sc("split", { text: "d" }), sc("split", { text: "e" }), sc("split", { text: "f" })];
  for (const salt of [3, 9001, 424242]) {
    const k = kinds(planBeats(run, { salt, legacy: true }));
    for (let i = 2; i < k.length - 1; i++) ok(k[i] !== k[i - 1], `legacy fillers never repeat (salt ${salt}, scene ${i}): ${k.join(" ")}`);
  }

  // Quiz: lettered options that say nothing about the answer; the reveal carries it.
  const quizScenes = [
    sc("hero", { title: "Quick quiz", text: "Which chip is fastest?", newsAlert: true }),
    sc("list", { title: "Pick one", listItems: ["Alpha", "Bravo", "Charlie", "Delta"], correctIndex: 2 }),
    sc("countdown", { text: "", countFrom: 3, countTo: 1, durationInFrames: 90 }),
    sc("metric", { title: "Answer", text: "Charlie", secondaryText: "By a wide margin" }),
  ];
  const quiz = planBeats(quizScenes, { salt: 5, formatPack: "quiz-reveal" });
  eq(kinds(quiz), ["hook", "options", "dial", "reveal"], "quiz kinds");
  eq(quiz[1].content.items, ["Alpha", "Bravo", "Charlie", "Delta"], "quiz option items");
  ok(!JSON.stringify(quiz[1]).includes("correctIndex"), "quiz options beat does not mention correctIndex");
  eq(quiz[1].answerLetter, "", "quiz options beat carries no answer letter");
  eq(quiz[3].answerLetter, "C", "quiz reveal carries the answer letter");
  eq(quiz[0].alert, false, "quiz hook never shows the news alert");
  const quizBad = planBeats(
    [quizScenes[0], sc("list", { listItems: ["A", "B"], correctIndex: 7 }), quizScenes[2], quizScenes[3]],
    { salt: 5, formatPack: "quiz-reveal" },
  );
  eq(quizBad[3].answerLetter, "", "out-of-range correctIndex gives no letter");

  // A list written the prompt's other documented way: items in `text`,
  // split on "|" (main.py scene docs; the legacy renderer reads both). A
  // posted reel printed "Pincer hands|Reaches tables|Clears clutter" raw.
  // findNumber: the first stat anywhere in a line (a hook's hero number).
  const { findNumber } = await import(path.join(MOTION, "engine/parse.ts"));
  eq(findNumber("Coffee machine used 1TB of data"), { sym: "", number: "1", suffix: "TB" }, "findNumber: mid-line number with a unit");
  eq(findNumber("A $1.2B deal"), { sym: "$", number: "1.2", suffix: "B" }, "findNumber: currency and scale");
  eq(findNumber("Linux kernel has 100+ bugs"), { sym: "", number: "100", suffix: "" }, "findNumber: a plus sign is not a unit");
  eq(findNumber("Prices fell 40% in March"), { sym: "", number: "40", suffix: "%" }, "findNumber: percent");
  eq(findNumber("GPT-5 beats M4 chips"), null, "findNumber: digits glued to a name are not stats");
  eq(findNumber("In 2026 the law changes"), null, "findNumber: a bare year is not a stat");
  eq(findNumber("In 2026 it cost 3x more"), { sym: "", number: "3", suffix: "x" }, "findNumber: skips the year for the stat");
  eq(findNumber("Robot vacuums now grow arms"), null, "findNumber: none");
  eq(findNumber("iPhone 17 drops the SIM tray"), null, "findNumber: a spaced model number is a name");
  eq(findNumber("Postgres 18"), null, "findNumber: a versioned name in a sub line");
  eq(findNumber("Apple sold 10 million"), { sym: "", number: "10", suffix: "" }, "findNumber: a count after a verb");
  eq(findNumber("Windows 11 uses 4GB more"), { sym: "", number: "4", suffix: "GB" }, "findNumber: skips the model number for the stat");
  eq(findNumber("v1.2 ships, 3 minutes"), { sym: "", number: "3", suffix: "" }, "findNumber: a version is not a stat; no unit from a word");

  const pipedScenes = [
    sc("hero", { title: "Robot arms", text: "A vacuum that tidies up" }),
    sc("list", { title: "Tidying up", text: "Pincer hands| Reaches tables |Clears clutter|" }),
    sc("outro", { text: "" }),
  ];
  const piped = planBeats(pipedScenes, { salt: 5 });
  eq(piped[1].kind, "gates", "a piped list scene plans as gates");
  eq(piped[1].content.items, ["Pincer hands", "Reaches tables", "Clears clutter"], "piped list items are split and trimmed");
  ok(!JSON.stringify(piped.map((b: any) => b.content)).includes("|"), "no pipe reaches the screen");
  eq(planBeats(pipedScenes, { salt: 5, legacy: true })[1].kind, "gates", "legacy mode reads piped lists too");
  const quizPiped = planBeats(
    [quizScenes[0], sc("list", { title: "Pick one", text: "Alpha|Bravo|Charlie|Delta", correctIndex: 1 }), quizScenes[2], quizScenes[3]],
    { salt: 5, formatPack: "quiz-reveal" },
  );
  eq(quizPiped[1].content.items, ["Alpha", "Bravo", "Charlie", "Delta"], "piped quiz options");
  eq(quizPiped[1].content.head, "", "piped quiz options: the item text is not also the question");
  eq(quizPiped[3].answerLetter, "B", "piped quiz options keep the answer letter");
  const plainList = planBeats([pipedScenes[0], sc("list", { title: "One thing", text: "Just a sentence" }), pipedScenes[2]], { salt: 5 });
  ok(plainList[1].kind !== "gates", "a list scene with plain text and no items is unchanged");

  // Rankings: the leader's name is withheld inside the beat itself.
  const rankScenes = [
    sc("hero", { title: "Top three", text: "Fastest laptops" }),
    sc("split", { text: "How it was tested" }),
    sc("bar-chart", { title: "Score", chartData: [{ label: "Bronze", value: 10 }, { label: "Silver", value: 20 }, { label: "Gold", value: 30 }], durationInFrames: 150 }),
    sc("metric", { title: "Winner", text: "Gold" }),
  ];
  const rank = planBeats(rankScenes, { salt: 5, formatPack: "data-rankings" });
  eq([rank[0].kind, rank[2].kind, rank[3].kind], ["hook", "bars", "reveal"], "rankings kinds");
  ok(FILLERS.includes(rank[1].kind), `rankings filler: ${rank[1].kind}`);
  const bars = rank[2];
  eq(bars.leader, 2, "rankings leader index");
  eq(bars.content.data[bars.leader].label, "???", "rankings leader label is masked in the beat");
  eq(bars.leaderLabel, "Gold", "rankings real leader label");
  eq(bars.withholdUntil, Math.max(30, 150 - 45), "rankings reveal frame");
  ok(!JSON.stringify(bars.content).includes("Gold"), "rankings beat content never contains the leader name");
  eq(barLabelAt(bars, bars.leader, bars.withholdUntil - 1), "???", "leader label one frame before reveal");
  eq(barLabelAt(bars, bars.leader, bars.withholdUntil), "Gold", "leader label at reveal");
  eq(barLabelAt(bars, 0, 0), "Bronze", "other labels always shown");
  const plainBars = planBeats(rankScenes, { salt: 5, formatPack: "motion-explainer" })[2];
  eq([plainBars.kind, plainBars.withholdUntil, plainBars.leaderLabel, plainBars.content.data[2].label], ["bars", -1, "", "Gold"], "bars outside rankings are not withheld");
  const shortBars = planBeats([rankScenes[0], { ...rankScenes[2], durationInFrames: 60 }, rankScenes[3]], { salt: 5, formatPack: "data-rankings" })[1];
  eq(shortBars.withholdUntil, 30, "short ranking scene reveals at frame 30");

  // People types: fixed beat shape and tones.
  const people = planBeats(
    [
      sc("hero", { title: "The Fixer", text: "Every team has one" }),
      sc("split", { text: "Always has a plan" }),
      sc("split", { text: "Never asks for help" }),
      sc("split", { text: "Fixer vs Finisher" }),
      sc("cta", { title: "Know one?", text: "They need to see this", ctaText: "SEND THIS TO THEM" }),
    ],
    { salt: 5, formatPack: "people-types" },
  );
  eq(kinds(people), ["hook", "card", "card", "slam", "stamp"], "people kinds");
  eq([people[1].tone, people[2].tone], ["accent", "alert"], "people card tones");
  eq([people[4].content.head, people[4].content.badge, people[4].content.sub], ["Know one?", "SEND THIS TO THEM", "They need to see this"], "people stamp slots");

  // Sourced body scenes become excerpts under the new rules only.
  const sourced = [sc("hero", { title: "T", text: "x" }), sc("split", { title: "What they said", text: "The patch ships Friday", secondaryText: "For every model", sourceDomain: "example.org" }), sc("split", { text: "end" })];
  const ex = planBeats(sourced, { salt: 5, formatPack: "motion-explainer" })[1];
  eq([ex.kind, ex.content.via, ex.content.head, ex.content.sub], ["excerpt", "example.org", "The patch ships Friday", "For every model"], "v2 sourced body scene");
  ok(planBeats(sourced, { salt: 5, legacy: true })[1].kind !== "excerpt", "legacy never plans excerpt");

  // News alert rides on the hook outside quiz/rankings.
  const alertScenes = [sc("hero", { title: "Big", text: "x", newsAlert: true }), sc("split", { text: "y" })];
  eq(planBeats(alertScenes, { salt: 5, formatPack: "motion-explainer" })[0].alert, true, "news hook alerts");
  eq(planBeats(alertScenes, { salt: 5, formatPack: "data-rankings" })[0].alert, false, "rankings hook never alerts");

  // A scene before the outro is the payoff under the new rules.
  const withOutro = [sc("hero", { title: "T", text: "x" }), sc("split", { text: "middle" }), sc("split", { text: "last words" }), sc("outro", { text: "@handle" })];
  eq(kinds(planBeats(withOutro, { salt: 5, formatPack: "motion-explainer" })).slice(2), ["payoff", "logo"], "v2 payoff before outro");
  eq(planBeats(withOutro, { salt: 5 })[3].content.handle, "@handle", "logo handle");

  // Content hygiene.
  const dup = planBeats([sc("hero", { title: "T", text: "x" }), sc("split", { title: "Same Words", text: "same words" }), sc("split", { title: "Head", text: "Body" })], { salt: 5 });
  eq(dup[1].content.kicker, "", "kicker equal to head is dropped");
  eq([dup[2].kind, dup[2].content.kicker, dup[2].content.head], ["payoff", "Head", "Body"], "payoff slots");
  const metric = planBeats([sc("hero", { text: "x" }), sc("metric", { title: "Speed", text: "$2.5B deal signed", subtitle: "sub" }), sc("split", { text: "z" })], { salt: 5 })[1];
  eq([metric.kind, metric.content.num, metric.content.head, metric.content.sub], ["ticker", { prefix: "$", number: "2.5", suffix: "B", rest: "deal signed" }, "deal signed", "sub"], "ticker slots");
  const rating = planBeats([sc("hero", { text: "x" }), sc("rating", { ratingValue: 8.6, ratingMax: 10 }), sc("split", { text: "z" })], { salt: 5 })[1];
  eq([rating.kind, rating.content.num], ["ticker", { prefix: "", number: "8.6", suffix: "/ 10", rest: "" }], "rating slots");

  // Missing optional fields: no throw, never the string "undefined".
  const bare = [{ type: "hero", text: "", imageUrl: "", durationInFrames: 60 }, { type: "list", text: "", imageUrl: "", durationInFrames: 60, listItems: ["only one", "  "] }, { type: "bar-chart", text: "", imageUrl: "", durationInFrames: 60, chartData: [] }, { type: "countdown", text: "", imageUrl: "", durationInFrames: 60 }, { type: "comparison", text: "", imageUrl: "", durationInFrames: 60 }, { type: "cta", text: "", imageUrl: "", durationInFrames: 60 }];
  for (const opts of [{ salt: 5, legacy: true }, { salt: 5 }, { salt: 5, formatPack: "quiz-reveal" }, { salt: 5, formatPack: "data-rankings" }, { salt: 5, formatPack: "people-types" }]) {
    let out: any[] = [];
    try {
      out = planBeats(bare, opts);
    } catch (err) {
      ok(false, `bare scenes throw under ${JSON.stringify(opts)}: ${err}`);
    }
    eq(out.length, bare.length, `bare scenes all planned under ${JSON.stringify(opts)}`);
    ok(!JSON.stringify(out).includes("undefined"), `no "undefined" text under ${JSON.stringify(opts)}`);
    ok(out.every((b) => b.total === bare.length && b.dur === 60), "index/total/dur filled");
  }
  eq(planBeats([], { salt: 5 }), [], "no scenes, no beats");

  // --- library objects on beats ------------------------------------------------
  const { CONCEPTS } = await import(path.join(MOTION, "engine/library/concepts.ts"));
  const { pickIcon } = await import(path.join(MOTION, "engine/icons.ts"));
  const drawsFrom = (id: string): string[] => CONCEPTS.find((c: any) => c.id === id)?.objects ?? [];
  const objectIds = (beats: any[]) => beats.flatMap((b) => [b.objects.main, ...(b.objects.items ?? []), ...(b.objects.sides ?? [])]).filter(Boolean);
  // Legacy plans never draw library objects: icons as snapshot before beats carried objects.
  const LEGACY_ICONS_BY_FIXTURE: Record<string, string> = {
    "motion-allbeats.json": "chip,bolt,rocket,node,node,node,node,node,node",
    "motion-explainer.json": "lock,node,lock,key,node,node,node",
    "motion-fxedge.json": "node,coin,bolt,node,eye,node,clock",
    "motion-legacy-outro.json": "bolt,bolt,node,bolt,node,node,bolt,rocket,node",
    "motion-people.json": "clock,code,clock,node,eye",
    "motion-quiz.json": "rocket,node,node,rocket",
    "motion-rankings.json": "bolt,eye,bolt,bolt",
    "motion-stress.json": "key,bolt,node,node,key,key,chip,node,node,node",
    "story-motion.json": "chip,chip,chip,db,node",
  };
  for (const [name, icons] of Object.entries(LEGACY_ICONS_BY_FIXTURE)) {
    for (const salt of [5, 0x7ffffff0]) {
      const beats = planBeats(fixture(name).scenes, { salt, legacy: true });
      eq(beats.map((b: any) => b.icon).join(","), icons, `legacy ${name} icons unchanged (salt ${salt})`);
      eq(beats.filter((b: any) => JSON.stringify(b.objects) !== '{"main":null,"items":null,"sides":null}').map((b: any) => b.index), [], `legacy ${name}: no beat carries objects (salt ${salt})`);
    }
  }
  // A beat names a thing: it draws one of that thing's objects, as its icon too.
  const objScenes = fixture("motion-objects.json").scenes;
  for (const salt of [5, 77, 123456, 0x7ffffff0]) {
    const beats = planBeats(objScenes, { salt, formatPack: "motion-explainer" });
    ok(drawsFrom("robot-vacuum").includes(beats[0].objects.main), `motion-objects hook draws a robot vacuum (salt ${salt}): ${beats[0].objects.main}`);
    eq(beats[0].icon, beats[0].objects.main, `the hook's icon is its main object (salt ${salt})`);
    ok(beats.every((b: any) => b.objects.main === null || b.icon === b.objects.main), `every icon is its beat's main object when there is one (salt ${salt})`);
    const ids = objectIds(beats);
    eq(ids.length, new Set(ids).size, `no object repeats in a video (salt ${salt}): ${ids.join(" ")}`);
    eq(planBeats(objScenes, { salt, formatPack: "motion-explainer" }).map((b: any) => b.objects), beats.map((b: any) => b.objects), `same salt, same objects (salt ${salt})`);
    const vs = beats.find((b: any) => b.kind === "versus");
    ok(vs && drawsFrom("smartphone").includes(vs.objects.sides?.[0]) && vs.objects.sides?.[1] === "device-laptop", `fixture versus draws a phone and the laptop (salt ${salt}): ${JSON.stringify(vs?.objects.sides)}`);
    ok(vs && [...drawsFrom("smartphone"), ...drawsFrom("computer")].includes(vs.objects.main), `a versus main reads its own side labels, not an incidental "desk" (salt ${salt}): ${vs?.objects.main}`);
  }
  const plainHook = sc("hero", { title: "Three choices", text: "Pick one" });
  const around = (mid: any) => [plainHook, mid, sc("split", { text: "The end" })];
  const g3 = planBeats(around(sc("list", { title: "Options", text: "Battery|Solar panel|Wind turbine" })), { salt: 5 });
  eq(g3[1].kind, "gates", "energy list plans as gates");
  ok(drawsFrom("battery").includes(g3[1].objects.items?.[0]) && drawsFrom("solar").includes(g3[1].objects.items?.[1]) && drawsFrom("wind-power").includes(g3[1].objects.items?.[2]), `three matched gate items draw three objects in item order: ${JSON.stringify(g3[1].objects.items)}`);
  eq(new Set(g3[1].objects.items ?? []).size, 3, "gate item objects are distinct");
  eq(planBeats(around(sc("list", { title: "Options", text: "Battery|Good intentions|Wind turbine" })), { salt: 5 })[1].objects.items, null, "one unmatched gate item: no item objects at all");
  eq([g3[0].objects.main, g3[0].icon], [null, pickIcon("Three choices Pick one")], "an unmatched beat keeps pickIcon's icon");
  const sameThing = planBeats([sc("hero", { title: "Battery news", text: "x" }), ...["prices", "storage", "recycling", "life"].map((w) => sc("split", { title: `Battery ${w}`, text: "y" }))], { salt: 9, formatPack: "motion-explainer" });
  const mains = sameThing.map((b: any) => b.objects.main);
  ok(mains.every((m: string) => drawsFrom("battery").includes(m)) && new Set(mains).size === mains.length, `five battery beats draw five different batteries: ${mains.join(" ")}`);
  const quizObj = planBeats([plainHook, sc("list", { title: "Pick one", listItems: ["Battery", "Solar panel", "Wind turbine"], correctIndex: 1 }), sc("countdown", { countFrom: 3, countTo: 1 }), sc("metric", { title: "Answer", text: "Solar panel" })], { salt: 5, formatPack: "quiz-reveal" });
  eq([quizObj[1].kind, quizObj[1].objects.items?.length], ["options", 3], "matched quiz options draw an object each");
  eq([quizObj[3].kind, quizObj[3].objects.main], ["reveal", null], "a reveal beat never draws a main object");
  const vsMiss = planBeats(around(sc("comparison", { title: "Where", leftLabel: "Phone", text: "Always in your pocket", rightLabel: "Good intentions", secondaryText: "Hard to say" })), { salt: 5 })[1];
  eq([vsMiss.kind, vsMiss.objects.sides], ["versus", null], "one unmatched versus side: no sides");
  const energyChart = [sc("hero", { title: "Top three", text: "Cheapest power" }), sc("bar-chart", { title: "Cost", chartData: [{ label: "Battery", value: 10 }, { label: "Solar panel", value: 20 }, { label: "Wind turbine", value: 30 }] }), sc("metric", { title: "Winner", text: "Wind turbine" })];
  const rankObj = planBeats(energyChart, { salt: 5, formatPack: "data-rankings" })[1];
  eq([rankObj.kind, rankObj.objects.items], ["bars", null], "ranking bars never draw item objects (they would name the withheld leader)");
  eq(planBeats(energyChart, { salt: 5, formatPack: "motion-explainer" })[1].objects.items?.length, 3, "the same bars outside rankings draw an object per bar");
  eq(planBeats([plainHook, sc("split", { text: "x" }), sc("outro", { text: "Robot vacuum fans" })], { salt: 5 })[2].objects.main, null, "a logo beat never draws a main object");
}

async function text() {
  const { FACES } = await import(path.join(MOTION, "engine/faces.ts"));
  const { FONT_METRICS } = await import(path.join(MOTION, "engine/fontMetrics.ts"));
  const { fitLines, fitOneLine, metricsOf, textWidth } = await import(path.join(MOTION, "engine/text.ts"));
  const { makeRng } = await import(path.join(MOTION, "engine/rng.ts"));

  const keys = Object.keys(FACES);
  ok(keys.length >= 60, `face table has ${keys.length} faces`);
  for (const k of keys) {
    ok(FONT_METRICS[k], `metrics exist for ${k}`);
    if (!FONT_METRICS[k]) continue;
    const m = metricsOf(k);
    for (const ch of ["A", "a", "0", " ", "W", ".", "%"]) ok(m.adv[ch] > 0 && m.adv[ch] < 2, `${k} advance for "${ch}": ${m.adv[ch]}`);
    ok(m.def > 0.2 && m.def < 2, `${k} default advance ${m.def}`);
    ok(m.cap > 0.3 && m.cap < 1.1, `${k} cap height ${m.cap}`);
  }
  eq(Object.keys(FONT_METRICS).filter((k) => !keys.includes(k)), [], "no metrics for unknown faces");

  const sample = ["BarlowCondensed-700", "Fraunces-900", "Unbounded-900", "VT323-400", "Manrope-500", "Caveat-700"].filter((k) => FONT_METRICS[k]);
  eq(sample.length, 6, "sample faces measured");
  const rng = makeRng(20261210);
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const specials = ["Authentication-related", "it’s", "“quoted”", "€2.5B", "9,000,000", "naïve", "façade", "—", "日本語", "100%", "A.I."];
  const word = () => {
    if (rng() < 0.15) return specials[Math.floor(rng() * specials.length)];
    const n = 1 + Math.floor(rng() * 24);
    let w = "";
    for (let i = 0; i < n; i++) w += alphabet[Math.floor(rng() * alphabet.length)];
    return w;
  };
  let bad = 0;
  const note = (cond: boolean, what: string) => {
    checks++;
    if (!cond && bad++ < 12) {
      failures++;
      console.error(`  FAIL ${what}`);
    } else if (!cond) failures++;
  };
  for (let n = 0; n < 200; n++) {
    const words = Array.from({ length: 1 + Math.floor(rng() * 16) }, word);
    const input = words.join(rng() < 0.2 ? "  " : " ");
    const maxW = 300 + Math.floor(rng() * 600);
    const base = 40 + Math.floor(rng() * 200);
    const maxLines = 1 + Math.floor(rng() * 4);
    const min = Math.round(base * 0.4);
    const trackingEm = rng() < 0.5 ? 0 : (rng() - 0.5) * 0.12;
    for (const k of sample) {
      const m = metricsOf(k);
      for (const balance of [false, true]) {
        const r = fitLines(input, m, { maxW, base, min, maxLines, trackingEm, balance });
        const tag = `${k} "${input.slice(0, 30)}" maxW=${maxW} base=${base} lines<=${maxLines} bal=${balance}`;
        note(r.lines.join(" ") === words.join(" "), `words kept whole and in order: ${tag}`);
        note(r.size <= base && r.size >= 1, `size within base: ${tag} -> ${r.size}`);
        note(r.lines.every((ln: string) => ln.length > 0 && ln === ln.trim()), `no empty/padded lines: ${tag}`);
        note(r.lines.every((ln: string) => textWidth(ln, m, r.size, trackingEm) <= maxW + 0.001), `every line fits: ${tag} -> ${r.size}px ${JSON.stringify(r.lines.map((ln: string) => Math.round(textWidth(ln, m, r.size, trackingEm))))}`);
        note(r.lines.length <= maxLines || r.size <= min, `line count (or forced at min): ${tag} -> ${r.lines.length} lines at ${r.size}`);
      }
      const one = fitOneLine(input, m, { maxW, base, trackingEm });
      note(one <= base && textWidth(input.trim().split(/\s+/).join(" "), m, one, trackingEm) <= maxW + 0.001, `fitOneLine fits: ${k} "${input.slice(0, 30)}" -> ${one}`);
    }
  }

  const m = metricsOf("BarlowCondensed-700");
  const long = fitLines("Authentication-related", m, { maxW: 300, base: 160, min: 90, maxLines: 2 });
  eq(long.lines, ["Authentication-related"], "one long word stays one piece");
  ok(long.size < 90 && textWidth(long.lines[0], m, long.size) <= 300, `long word shrinks below min to fit: ${long.size}`);
  eq(fitLines("   ", m, { maxW: 300, base: 100, maxLines: 2 }).lines, [], "blank text gives no lines");
  const cjk = textWidth("日本語", m, 100);
  ok(cjk >= m.def * 3 * 100, `unknown glyphs use the default advance: ${cjk}`);
  ok(textWidth("AB", m, 100, 0.1) > textWidth("AB", m, 100, 0), "tracking widens");
  ok(textWidth("1111", m, 100, 0, true) >= textWidth("1111", m, 100), "tabular digits never narrower");
  const loose = fitLines("ANYONE CAN LOG IN", m, { maxW: 560, base: 120, maxLines: 2, balance: false });
  const tight = fitLines("ANYONE CAN LOG IN", m, { maxW: 560, base: 120, maxLines: 2, balance: true });
  eq([tight.size, tight.lines.length], [loose.size, loose.lines.length], "balancing keeps size and line count");
  if (loose.lines.length === 2) {
    const wmax = (r: any) => Math.max(...r.lines.map((ln: string) => textWidth(ln, m, r.size)));
    ok(wmax(tight) <= wmax(loose) + 0.001, "balanced block is no wider");
  }
}

async function resolve() {
  const { resolveStyleId, MOTION_EXPLAINER_PACK } = await import(path.join(MOTION, "engine/resolve.ts"));
  const { STYLE_IDS } = await import(path.join(MOTION, "engine/types.ts"));
  eq(MOTION_EXPLAINER_PACK, "motion-explainer", "pack name");
  for (const id of STYLE_IDS) eq(resolveStyleId(id, "legacy-news"), id, `known id ${id}`);
  eq(resolveStyleId(" Paper ", undefined), "paper", "id is trimmed and case-insensitive");
  eq(resolveStyleId("hologram", "legacy-news"), "instrument", "unknown id falls back to instrument");
  eq(resolveStyleId(undefined, "motion-explainer"), "instrument", "motion pack without a style is instrument");
  eq(resolveStyleId(undefined, "legacy-news"), null, "legacy pack without a style is not a motion render");
  eq(resolveStyleId(undefined, undefined), null, "bare props are not a motion render");
  eq(resolveStyleId("", "legacy-news"), null, "empty style is no style");
  eq(resolveStyleId(42, "facts-explainer"), null, "non-string style is no style");
  for (const id of STYLE_IDS) ok(fs.existsSync(path.join(MOTION, "styles", id, "index.ts")), `style folder exists: ${id}`);
  for (const id of STYLE_IDS) ok(fs.existsSync(path.join(MOTION, "dev", `entry-${id}.tsx`)), `dev entry exists: ${id}`);
}

// Source patterns no style may contain: anything that makes a frame depend
// on more than (frame, props, seed), and anything that can split a word.
const FORBIDDEN: [RegExp, string][] = [
  [/Math\.random\s*\(/, "Math.random()"],
  [/Date\.now\s*\(|new Date\s*\(|performance\.now\s*\(/, "wall-clock time"],
  [/\bsetTimeout\s*\(|\bsetInterval\s*\(|requestAnimationFrame\s*\(/, "timers"],
  [/\btransition\s*:\s*["'`]/, "CSS transition"],
  [/\banimation\s*:\s*["'`]/, "CSS animation"],
  [/@keyframes/, "CSS keyframes"],
  [/break-all|["'`]break-word["'`]|overflowWrap\s*:\s*["'`]anywhere/, "word-splitting CSS"],
  [/\bscene\.(title|text|subtitle|secondaryText|listItems|chartData|ctaText|leftLabel|rightLabel|sourceDomain|correctIndex)\b/, "raw scene field (styles read beat.content only)"],
  [/correctIndex/, "correctIndex (the answer must never reach a style)"],
];

// Styles whose object library (styles/<id>/art.tsx) is built, in adoption
// order. A style joins this list in the same commit that gives it `art`;
// every other style must carry none, so a half-built art never ships.
const ADOPTED: readonly string[] = ["paper", "sketch", "studio", "neon", "comic", "riso", "brutal", "isometric", "poster", "glass", "chrome", "transit", "dither", "blueprint", "terminal", "instrument", "tiles", "liquid", "papercut", "deco", "desktop"];

/** The style registry, as production builds it. three's CommonJS build
 * warns once when loaded; that one warning is dropped so the check output
 * stays readable. */
async function loadStyles(): Promise<Record<string, any>> {
  const emit = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    const opts = rest[0];
    if (opts && typeof opts === "object" && (opts as { code?: unknown }).code === "THREE_CJS_DEPRECATED") return;
    return (emit as (...a: unknown[]) => void).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    return (await import(path.join(MOTION, "index.ts"))).STYLES;
  } finally {
    process.emitWarning = emit;
  }
}

async function styles() {
  const { STYLE_IDS } = await import(path.join(MOTION, "engine/types.ts"));
  const { STREAM } = await import(path.join(MOTION, "engine/rng.ts"));
  const { contrastRatio } = await import(path.join(MOTION, "engine/color.ts"));
  const { FACES } = await import(path.join(MOTION, "engine/faces.ts"));

  // Look streams: distinct from each other and from every stream in MyComp.
  const streams = Object.entries(STREAM) as [string, number][];
  eq(new Set(streams.map(([, v]) => v >>> 0)).size, streams.length, "style look streams are distinct");
  eq(streams.map(([k]) => k).sort(), [...STYLE_IDS].sort(), "one stream per style id");
  const inUse = new Set<number>();
  const myComp = path.join(ROOT, "src/remotion/MyComp");
  for (const file of fs.readdirSync(myComp)) {
    if (!/\.tsx?$/.test(file)) continue;
    for (const m of fs.readFileSync(path.join(myComp, file), "utf8").matchAll(/\^\s*(0x[0-9a-fA-F]{6,8})\b/g)) inUse.add(parseInt(m[1], 16) >>> 0);
  }
  ok(inUse.size >= 5, `found ${inUse.size} RNG stream constants in MyComp`);
  for (const [id, v] of streams) ok(!inUse.has(v >>> 0), `stream for ${id} (0x${(v >>> 0).toString(16)}) is not used by MyComp`);

  // Every font module named in faces.ts has a loader in fonts.ts.
  const fontsSrc = fs.readFileSync(path.join(MOTION, "engine/fonts.ts"), "utf8");
  const modules = [...new Set(Object.values(FACES as Record<string, { module: string }>).map((f) => f.module))];
  for (const m of modules) ok(fontsSrc.includes(`@remotion/google-fonts/${m}"`), `fonts.ts loads ${m}`);

  let built = 0;
  const only = (process.env.STYLE ?? "").trim();
  for (const id of STYLE_IDS as readonly string[]) {
    if (only && id !== only) continue;
    const dir = path.join(MOTION, "styles", id);
    const lookFile = path.join(dir, "look.ts");
    if (!fs.existsSync(lookFile)) {
      console.log(`  (style "${id}" not built yet — skipped)`);
      continue;
    }
    built++;
    const mod = await import(lookFile);
    ok(typeof mod.deriveLook === "function", `${id}: look.ts exports deriveLook`);
    ok(typeof mod.contrastPairs === "function", `${id}: look.ts exports contrastPairs`);
    ok(Array.isArray(mod.CHROME_WORDS), `${id}: look.ts exports CHROME_WORDS`);
    if (typeof mod.deriveLook !== "function" || typeof mod.contrastPairs !== "function" || !Array.isArray(mod.CHROME_WORDS)) continue;

    const lookSrc = fs.readFileSync(lookFile, "utf8");
    ok(lookSrc.includes(`STREAM.${id}`), `${id}: look.ts draws from STREAM.${id}`);

    // Determinism, variety, contrast floor over 400 seeds.
    const distinct = new Set<string>();
    const worst = new Map<string, { ratio: number; seed: number; min: number }>();
    let unstable = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const a = mod.deriveLook(seed);
      const key = JSON.stringify(a);
      if (key !== JSON.stringify(mod.deriveLook(seed))) unstable++;
      distinct.add(key);
      const pairs = mod.contrastPairs(a);
      if (!Array.isArray(pairs) || pairs.length < 3) {
        ok(false, `${id}: contrastPairs(seed ${seed}) lists at least 3 pairs`);
        break;
      }
      for (const pr of pairs) {
        const ratio = contrastRatio(pr.fg, pr.bg);
        const w = worst.get(pr.what);
        if (!w || ratio - pr.min < w.ratio - w.min) worst.set(pr.what, { ratio, seed, min: pr.min });
      }
    }
    eq(unstable, 0, `${id}: deriveLook is deterministic`);
    ok(distinct.size >= 150, `${id}: ${distinct.size} distinct looks over 400 seeds`);
    for (const [what, w] of worst) ok(w.ratio >= w.min, `${id}: contrast "${what}" is ${w.ratio.toFixed(2)}:1 at seed ${w.seed}, needs ${w.min}:1`);
    ok(mod.deriveLook(0) && mod.deriveLook(0xffffffff) && mod.deriveLook(-5), `${id}: edge seeds derive`);

    for (const w of mod.CHROME_WORDS as string[]) ok(/^[A-Z0-9 .:/>#+\-_?!&]{1,14}$/.test(w), `${id}: chrome word "${w}" is short structural text`);

    for (const file of fs.readdirSync(dir)) {
      if (!/\.tsx?$/.test(file)) continue;
      const src = fs.readFileSync(path.join(dir, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
      for (const [re, what] of FORBIDDEN) ok(!re.test(src), `${id}/${file}: no ${what}`);
    }
  }
  ok(built >= 1, "at least one style is built");
  const world = path.join(MOTION, "engine/world");
  for (const file of fs.readdirSync(world)) {
    const src = fs.readFileSync(path.join(world, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    for (const [re, what] of FORBIDDEN) ok(!re.test(src), `world/${file}: no ${what}`);
  }

  // The object library contract (types.ts StyleArt): an adopted style draws
  // at least 3 treatments, 3 variants of every ornament role, 3 entrances and
  // 2 idles from the shared lists, and its hook object (started at
  // enterAt + 2) has landed by frame 0.
  const STYLES = await loadStyles();
  const { ENTRANCES, IDLES } = await import(path.join(MOTION, "engine/library/motion.ts"));
  const { ORNAMENT_ROLES } = await import(path.join(MOTION, "engine/library/ornaments.ts"));
  for (const id of ADOPTED) ok((STYLE_IDS as readonly string[]).includes(id), `ADOPTED names a real style: ${id}`);
  for (const id of STYLE_IDS as readonly string[]) {
    if (only && id !== only) continue;
    const style = STYLES[id];
    const art = style?.art;
    if (!ADOPTED.includes(id)) {
      ok(art === undefined, `${id}: not adopted yet, so it carries no art`);
      continue;
    }
    ok(art && typeof art === "object", `${id}: adopted, so it has art`);
    if (!art || typeof art !== "object") continue;
    ok(Array.isArray(art.treatments) && art.treatments.length >= 3, `${id}: art has at least 3 treatments (${art.treatments?.length})`);
    for (const role of ORNAMENT_ROLES as readonly string[]) ok(art.ornaments?.[role] >= 3, `${id}: art has at least 3 ${role} ornaments (${art.ornaments?.[role]})`);
    ok(Array.isArray(art.entrances) && art.entrances.length >= 3, `${id}: art has at least 3 entrances`);
    for (const e of art.entrances ?? []) ok(ENTRANCES.includes(e), `${id}: entrance "${e}" is a shared entrance`);
    ok(Array.isArray(art.idles) && art.idles.length >= 2, `${id}: art has at least 2 idles`);
    for (const i of art.idles ?? []) ok(IDLES.includes(i), `${id}: idle "${i}" is a shared idle`);
    ok(Number.isInteger(art.enterDur) && art.enterDur > 0, `${id}: art.enterDur is a positive frame count (${art.enterDur})`);
    ok(art.enterDur + 2 <= -style.hookEnter, `${id}: a hook object lands by frame 0 (enterDur ${art.enterDur} + 2 <= ${-style.hookEnter})`);
    ok(typeof art.Object === "function" && typeof art.Ornament === "function", `${id}: art draws objects and ornaments`);
    ok(typeof art.ground === "function" && typeof art.ground(style.deriveLook(11)) === "string", `${id}: art.ground gives a CSS background`);
  }
  // Dither: no number in a face that misdraws it, and quiz options all one size.
  {
    const { kitOf, fitRole, fitOne, fitSame, roleOf } = await import(path.join(MOTION, "styles/dither/kit.tsx"));
    const { deriveLook } = await import(path.join(MOTION, "styles/dither/look.ts"));
    const long = "Electroencephalographic imaging of distant spiral galaxies";
    const o = { maxW: 760, base: 68, min: 28, maxLines: 2 };
    for (let seed = 1; seed <= 12; seed++) {
      const k = kitOf(deriveLook(seed));
      const used = [roleOf(k, "num"), ...["40% faster", "GPT-4", "#1", "@neon"].flatMap((t) => [fitRole(k, "display", t, o).spec, fitOne(k, "kicker", t, 760, 32).spec])];
      for (const s of used) ok(!/^(Silkscreen|PixelifySans|Tiny5)/.test(s.face.key), `dither seed ${seed}: a number is never set in ${s.face.key}`);
      for (const texts of [[long, "Saturn", "Uranus"], ["48 moons", "Saturn", long]]) {
        const fits = fitSame(k, "display", texts, o);
        eq(new Set(fits.map((x: { size: number; spec: { face: { key: string } } }) => `${x.size} ${x.spec.face.key}`)).size, 1, `dither seed ${seed}: options share one size and face`);
      }
    }
  }
  // The Gallery's sample columns all resolve (vocabulary or legacy icon).
  const { GALLERY_OBJECTS } = await import(path.join(MOTION, "dev/Gallery.tsx"));
  const { ICONS } = await import(path.join(MOTION, "engine/icons.ts"));
  eq(GALLERY_OBJECTS.length, 8, "the Gallery shows 8 sample objects");
  for (const id of GALLERY_OBJECTS) ok(id in ICONS, `Gallery object "${id}" is an ICONS name`);
}

// Shared effects (engine/fx): pure helpers tested here, every file scanned
// for the same forbidden patterns as a style.
async function fx() {
  const FX = path.join(MOTION, "engine/fx");
  ok(fs.existsSync(path.join(FX, "index.ts")), "engine/fx/index.ts exists");
  const close = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9);

  // The hook's push: frame 0 is the exact layout (the cover), the frame is
  // moving by 1.5 s, and the column's edge never reaches the rail margin.
  const { hookPushScale, HOOK_PUSH } = await import(path.join(MOTION, "engine/SceneTrack.tsx"));
  const { SAFE } = await import(path.join(MOTION, "engine/safe.ts"));
  for (const dur of [30, 60, 96, 150, 400]) {
    ok(hookPushScale(0, dur) === 1, `hook push: frame 0 is scale 1 exactly (dur ${dur})`);
    const curve = Array.from({ length: dur + 40 }, (_, f) => hookPushScale(f, dur));
    ok(curve.every((v, i) => i === 0 || v >= curve[i - 1]), `hook push: never reverses (dur ${dur})`);
    ok(Math.max(...curve) <= 1 + HOOK_PUSH + 1e-9, `hook push: capped (dur ${dur})`);
    ok(hookPushScale(45, dur) - 1 >= HOOK_PUSH * 0.6, `hook push: mostly there by 1.5 s (dur ${dur})`);
  }
  const edgeMove = (SAFE.W / 2 - SAFE.side) * HOOK_PUSH;
  ok(edgeMove < SAFE.railRight - SAFE.side, `hook push: the column edge moves ${edgeMove.toFixed(1)} px, inside the rail margin`);

  const { smoothLevels } = await import(path.join(FX, "levels.ts"));
  ok(close(smoothLevels([0, 1, 0, 1], 3), [0, 0.5, 1 / 3, 2 / 3]), "smoothLevels: trailing mean over 3 frames");
  eq(smoothLevels([0.2, 0.4, 0.9, 0.1, 0.5], 3).length, 5, "smoothLevels keeps the length");
  ok(smoothLevels([-1, 2, 0.5, 2, -1], 3).every((v: number) => v >= 0 && v <= 1), "smoothLevels stays in [0, 1]");
  eq(smoothLevels([], 3), [], "smoothLevels of no samples");

  const { assignTargets, morphPoint } = await import(path.join(FX, "particles.ts"));
  const tg = [...assignTargets(5, 3, 1)];
  eq(tg.length, 5, "assignTargets: one entry per particle, max(nFrom, nTo)");
  ok(tg.every((v: number) => Number.isInteger(v) && v >= 0 && v < 3), "assignTargets: entries index the target set");
  eq([...assignTargets(5, 3, 1)], tg, "assignTargets is deterministic");
  ok(JSON.stringify([...assignTargets(40, 40, 1)]) !== JSON.stringify([...assignTargets(40, 40, 2)]), "assignTargets depends on the seed");
  eq(assignTargets(3, 5, 1).length, 5, "assignTargets: more targets than sources still gives max(nFrom, nTo)");
  eq(new Set([...assignTargets(10, 4, 3)]).size, 4, "assignTargets: every target point gets a particle");
  eq(new Set([...assignTargets(4, 4, 9)]).size, 4, "assignTargets: equal sets map one to one");
  ok(JSON.stringify([...assignTargets(40, 40, 5)]) !== JSON.stringify([...Array(40).keys()]), "assignTargets: shuffled, not the identity");
  eq(assignTargets(0, 0, 1).length, 0, "assignTargets of nothing");
  eq(morphPoint([10, 20], [110, 220], 0, 50), [10, 20], "morphPoint at 0 is the start");
  eq(morphPoint([10, 20], [110, 220], 1, 50), [110, 220], "morphPoint at 1 is the end");
  const mid = morphPoint([0, 100], [100, 100], 0.5, 40);
  ok(Math.abs(mid[0] - 50) < 1e-9 && Math.abs(mid[1] - 60) < 1e-9, `morphPoint at 0.5 is lifted by the full arc: got ${mid}`);

  const { pickCounterGlyph, rankCounterGlyphs, enclosedHole } = await import(path.join(FX, "counter.ts"));
  eq(pickCounterGlyph(["SUNNY HILLS"]), null, "pickCounterGlyph: no counter glyph");
  eq(pickCounterGlyph(["XYZ"]), null, "pickCounterGlyph: XYZ has none");
  eq(pickCounterGlyph(["MILK TEA"]), { line: 0, index: 7 }, "pickCounterGlyph: the A of MILK TEA has a counter");
  eq(pickCounterGlyph(["40 MIN"]), { line: 0, index: 1 }, "pickCounterGlyph: nearest the centre");
  eq(pickCounterGlyph(["BIG", "ROBOT"])?.line, 1, "pickCounterGlyph: centre glyph of the line nearest the middle");
  eq(pickCounterGlyph(["xoxxO"]), { line: 0, index: 4 }, "pickCounterGlyph: uppercase preferred over a nearer lowercase");
  eq(pickCounterGlyph([]), null, "pickCounterGlyph of no lines");
  eq(pickCounterGlyph([""]), null, "pickCounterGlyph of an empty line");
  // A face can draw a counter glyph open (Tilt Neon's tube breaks), so the
  // dive tries every candidate in order, not only the first.
  eq(rankCounterGlyphs(["Router", "Backdoor"]), [{ line: 0, index: 0 }, { line: 1, index: 0 }, { line: 1, index: 4 }, { line: 0, index: 1 }, { line: 0, index: 4 }, { line: 1, index: 5 }, { line: 1, index: 1 }, { line: 1, index: 6 }], "rankCounterGlyphs: uppercase first, then by distance");
  for (const t of [["SUNNY HILLS"], ["MILK TEA"], ["40 MIN"], ["BIG", "ROBOT"], ["xoxxO"], [], [""]]) eq(rankCounterGlyphs(t)[0] ?? null, pickCounterGlyph(t), `rankCounterGlyphs(${JSON.stringify(t)}) starts with pickCounterGlyph`);

  // 1 = ink. A 20x20 mask holding rectangles of ink, minus rectangles of hole.
  const mask = (ink: number[][], holes: number[][], w = 20, h = 20) => {
    const m = new Uint8Array(w * h);
    const fill = ([x0, y0, x1, y1]: number[], v: number) => {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m[y * w + x] = v;
    };
    ink.forEach((r) => fill(r, 1));
    holes.forEach((r) => fill(r, 0));
    return m;
  };
  const ring = enclosedHole(mask([[4, 4, 15, 15]], [[8, 8, 11, 11]]), 20, 20);
  ok(ring && ring.x >= 8 && ring.x <= 12 && ring.y >= 8 && ring.y <= 12, `enclosedHole: centre inside the hole: got ${JSON.stringify(ring)}`);
  ok(ring && ring.r >= 1.5 && ring.r <= 2.5, `enclosedHole: r is the inscribed radius: got ${ring?.r}`);
  eq(enclosedHole(mask([[4, 4, 15, 15]], [[8, 8, 11, 11], [10, 0, 11, 8]]), 20, 20), null, "enclosedHole: a hole open to the edge is not a counter");
  eq(enclosedHole(mask([[4, 4, 15, 15]], []), 20, 20), null, "enclosedHole: solid ink has no counter");
  eq(enclosedHole(mask([], []), 20, 20), null, "enclosedHole: no ink");
  const two = enclosedHole(mask([[1, 1, 18, 18]], [[3, 3, 4, 4], [8, 8, 15, 15]]), 20, 20);
  ok(two && two.x >= 8 && two.y >= 8, `enclosedHole: picks the larger counter: got ${JSON.stringify(two)}`);

  const { holes, pickInkCircle, baselineOf } = await import(path.join(FX, "counter.ts"));
  const hs = holes(mask([[1, 1, 18, 18]], [[3, 3, 4, 4], [8, 8, 15, 15]]), 20, 20);
  eq(hs.length, 2, "holes: every enclosed region");
  ok(hs[0].r > hs[1].r, "holes: largest first");
  eq(holes(mask([[4, 4, 15, 15]], []), 20, 20), [], "holes: none in solid ink");
  const circles = [{ x: 0, y: 0, r: 10 }, { x: 50, y: 50, r: 7 }, { x: 52, y: 52, r: 5 }];
  eq(pickInkCircle(circles, 50, 50), circles[1], "pickInkCircle: nearest the centre among the thick ones");
  eq(pickInkCircle(circles, 0, 0), circles[0], "pickInkCircle: the thickest when it is nearest");
  eq(pickInkCircle([], 0, 0), null, "pickInkCircle of nothing");
  eq(baselineOf(0, 100, 100, { asc: 0.8, desc: 0.2 }), 80, "baselineOf: content area fills the line box");
  eq(baselineOf(0, 120, 100, { asc: 0.8, desc: 0.2 }), 90, "baselineOf: half the leading above");

  const { resampleIcon, iconStarts, lerpPolyline } = await import(path.join(FX, "iconPath.ts"));
  const { ICONS } = await import(path.join(MOTION, "engine/icons.ts"));
  for (const name of Object.keys(ICONS)) {
    const pts = resampleIcon(name);
    eq(pts.length, 160, `resampleIcon(${name}) has 160 points`);
    ok(pts.every(([x, y]: number[]) => x >= -1 && x <= 25 && y >= -1 && y <= 25), `resampleIcon(${name}) stays in the 24x24 box`);
    const st = iconStarts(name);
    const subpaths = ICONS[name].length;
    ok(st[0] === 0 && st.length >= subpaths, `iconStarts(${name}): every subpath starts somewhere (${st.length} >= ${subpaths})`);
    ok(st.every((s: number, i: number) => i === 0 || (s - st[i - 1] >= 2 && s < 160)), `iconStarts(${name}): each subpath gets 2+ points`);
  }
  eq(resampleIcon("warn", 40).length, 40, "resampleIcon honours n");
  const la = [[0, 0], [10, 10]];
  const lb = [[4, 2], [0, 20]];
  eq(lerpPolyline(la, lb, 0), la, "lerpPolyline at 0 is a");
  eq(lerpPolyline(la, lb, 1), lb, "lerpPolyline at 1 is b");
  eq(lerpPolyline(la, lb, 0.5), [[2, 1], [5, 15]], "lerpPolyline at 0.5 is the midpoint");

  const { breathAt } = await import(path.join(FX, "breath.ts"));
  const wd = { text: "solar", start: 1, end: 2 };
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  ok(near(breathAt(0.5, wd), 0) && near(breathAt(1, wd), 0), "breathAt: 0 until the word starts");
  ok(near(breathAt(1 + 2 / 30, wd), 0.5), "breathAt: halfway up 2 frames in");
  ok(near(breathAt(1 + 4 / 30, wd), 1) && near(breathAt(1.5, wd), 1) && near(breathAt(2, wd), 1), "breathAt: full from 4 frames in to the word's end");
  ok(near(breathAt(2 + 3 / 30, wd), 0.5), "breathAt: halfway down 3 frames after the end");
  ok(near(breathAt(2 + 6 / 30, wd), 0) && near(breathAt(9, wd), 0), "breathAt: 0 from 6 frames after the end");
  const blip = { text: "a", start: 1, end: 1 + 1 / 30 };
  ok([...Array(20)].every((_, i) => { const v = breathAt(1 + i / 60, blip); return v >= 0 && v <= 1; }), "breathAt: a word shorter than the rise stays in [0, 1]");

  const { recapCells, recapOrder } = await import(path.join(FX, "recap.ts"));
  eq(recapOrder(5), [1, 2, 3, 4, 0], "recapOrder: scene 0 lands last");
  eq(recapOrder(1), [0], "recapOrder of one scene");
  for (const layout of ["bento", "strip"]) {
    for (let n = 1; n <= 9; n++) {
      const cells = recapCells(n, layout, 16);
      const tag = `recapCells(${n}, ${layout})`;
      eq(cells.length, n, `${tag}: one cell per scene`);
      ok(cells.every((c: { x: number; y: number; w: number; h: number }) => c.x >= 0 && c.y >= 0 && c.x + c.w <= 1080 + 1e-6 && c.y + c.h <= 1920 + 1e-6 && c.w > 40), `${tag}: cells inside the frame, not degenerate`);
      ok(cells.every((c: { w: number; h: number }) => Math.abs(c.w / c.h - 9 / 16) < 0.01), `${tag}: cells keep 9:16`);
      const c0 = cells[0];
      ok(Math.abs(c0.x + c0.w / 2 - 540) < 1e-6 && Math.abs(c0.y + c0.h / 2 - 960) < 1e-6, `${tag}: scene 0 centred`);
      let overlap = false;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const a = cells[i], b = cells[j];
          if (a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6) overlap = true;
        }
      ok(!overlap, `${tag}: no two cells overlap`);
    }
  }

  for (const file of fs.readdirSync(FX)) {
    if (!/\.tsx?$/.test(file)) continue;
    const src = fs.readFileSync(path.join(FX, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    for (const [re, what] of FORBIDDEN) ok(!re.test(src), `fx/${file}: no ${what}`);
  }
}

// ---------------------------------------------------------------------------
// library: the object vocabulary (engine/library) and its concept table.
// ---------------------------------------------------------------------------
async function library() {
  const LIB = path.join(MOTION, "engine/library");
  const { CONCEPTS, DENY_ID } = await import(path.join(LIB, "concepts.ts"));
  const { OBJECTS, SOLIDS } = await import(path.join(LIB, "objects.ts"));
  const { ICONS, LEGACY_ICONS } = await import(path.join(MOTION, "engine/icons.ts"));

  ok(CONCEPTS.length >= 160, `the concept table has ${CONCEPTS.length} concepts (>= 160)`);
  const SINGLE_DRAWING = new Set(["laptop"]);
  const ids = new Set<string>(CONCEPTS.flatMap((c: any) => c.objects));
  ok(ids.size >= 450, `the concepts draw ${ids.size} distinct objects (>= 450)`);
  eq(new Set(CONCEPTS.map((c: any) => c.id)).size, CONCEPTS.length, "concept ids are unique");
  for (const c of CONCEPTS) {
    ok(c.re.source.includes("\\b"), `concept ${c.id}: its pattern is word-bounded`);
    ok(!c.re.global && !c.re.sticky, `concept ${c.id}: its pattern keeps no lastIndex state`);
    // A subject with one faithful drawing lists just that one (a laptop is
    // never drawn as a desktop tower for the sake of variety).
    const least = SINGLE_DRAWING.has(c.id) ? 1 : 2;
    ok(c.objects.length >= least && c.objects.length <= 6, `concept ${c.id}: ${least}-6 objects (has ${c.objects.length})`);
    for (const id of c.objects) ok(Array.isArray(ICONS[id]) && ICONS[id].length > 0, `concept ${c.id}: object ${id} is drawable`);
  }
  for (const id of ids) ok(!DENY_ID.test(id), `object ${id} is not an excluded id`);
  for (const id of Object.keys(SOLIDS)) ok(id in OBJECTS, `solid ${id} also has an outline`);
  // Bare words that mean something else in news copy never trigger alone.
  for (const w of ["watch", "train", "model", "apple", "windows", "charge", "fire", "drive", "plant", "tablet", "python", "spring", "crash"]) {
    ok(!CONCEPTS.some((c: any) => c.re.test(w)), `the bare word "${w}" matches no concept`);
  }
  for (const g of ["robot", "vacuum-cleaner", "battery-charging", "device-mobile", "coffee", "rocket", "car", "brain"]) {
    ok(ids.has(g), `gallery object ${g} is in the vocabulary`);
  }
  // The 16 legacy icons keep their exact paths (sha256 of today's record,
  // taken 2026-12-12 before the library existed), and win every collision.
  eq(Object.keys(LEGACY_ICONS).length, 16, "16 legacy icons");
  eq(createHash("sha256").update(JSON.stringify(LEGACY_ICONS)).digest("hex"),
    "406ffdf540c51790fd75a83b2ed3421094cba2531bd8e3166f5ed7696f288b0d", "the legacy icons are unchanged");
  for (const name of Object.keys(LEGACY_ICONS)) ok(ICONS[name] === LEGACY_ICONS[name], `ICONS.${name} is the legacy icon`);
  // A legacy name's Tabler twin would be dead weight, and its fill would not
  // line up with the legacy outline drawn under the same name.
  for (const name of Object.keys(LEGACY_ICONS)) ok(!(name in OBJECTS) && !(name in SOLIDS), `legacy ${name} has no Tabler twin in OBJECTS or SOLIDS`);

  // --- the matcher -----------------------------------------------------------
  const { matchConcepts, pickObject } = await import(path.join(LIB, "match.ts"));
  const byId = (id: string) => CONCEPTS.find((c: any) => c.id === id);
  const none = new Set<string>();
  const picksFrom = (text: string, concept: string) => {
    const objects = byId(concept)?.objects ?? [];
    for (let salt = 0; salt < 4; salt++) {
      const got = pickObject(text, salt, none);
      ok(objects.includes(got), `pickObject("${text}", ${salt}) draws ${concept} (got ${got})`);
    }
  };
  picksFrom("Robot vacuums now grow arms", "robot-vacuum");
  picksFrom("Coffee machine used 1TB of data", "coffee");
  picksFrom("Batteries beat gas turbines", "battery");
  picksFrom("A password of 123456 exposed Danish ID numbers", "password");
  picksFrom("Your phone can now check a text for scams", "smartphone");
  picksFrom("Solar just passed nuclear power worldwide", "solar");
  // A named machine draws that machine: a laptop is never a desktop tower.
  picksFrom("Laptop", "laptop");
  picksFrom("The new MacBook ships with 32 GB", "laptop");
  picksFrom("A desktop that fits under the TV", "desktop");
  picksFrom("Apple's new iMac", "desktop");
  for (let salt = 0; salt < 8; salt++) ok(pickObject("Laptops outsold tablets", salt, none) === "device-laptop", `a laptop story draws the laptop (salt ${salt})`);
  const never = (text: string, concepts: string[]) => {
    for (const id of concepts) ok(byId(id) !== undefined, `concept ${id} exists (a typo would pass silently)`);
    const hit = matchConcepts(text).map((c: any) => c.id).filter((id: string) => concepts.includes(id));
    eq(hit, [], `"${text}" matches none of ${concepts.join("/")}`);
  };
  never("Watch this before you update", ["smartwatch"]);
  never("The model was trained on 2 trillion tokens", ["train", "bus", "car", "truck", "plane", "ship"]);
  never("Apple erased the off switch", ["fruit-veg", "diet"]);
  never("He was charged with fraud", ["battery", "cables", "ev-charging", "ev"]);
  never("Microsoft fired 600 people", ["wildfire", "fire-emergency"]);
  for (const text of ["", "40%", "日本語のテキスト"]) {
    eq(matchConcepts(text), [], `matchConcepts(${JSON.stringify(text)}) is empty`);
    eq(pickObject(text, 3, none), null, `pickObject(${JSON.stringify(text)}) is null`);
  }
  eq(pickObject("Batteries beat gas turbines", 7, none), pickObject("Batteries beat gas turbines", 7, none), "pickObject is deterministic");
  const first = pickObject("Batteries beat gas turbines", 7, none);
  const used = new Set<string>([first]);
  const second = pickObject("Batteries beat gas turbines", 7, used);
  ok(second !== null && second !== first, `pickObject skips a used id (${first} -> ${second})`);
  eq([...used], [first], "pickObject never mutates used");
  const variants = new Set(Array.from({ length: 8 }, (_, s) => pickObject("battery", s, none)));
  ok(variants.size >= 2, `"battery" draws ${variants.size} different objects over 8 salts (>= 2)`);
  const allBattery = new Set<string>(byId("battery").objects);
  eq(pickObject("battery", 0, allBattery), null, "every battery object used: null, not a stranger");
  eq(matchConcepts("Robot vacuums now grow arms").map((c: any) => c.id).slice(0, 2), ["robot-vacuum", "robot"], "matchConcepts keeps table order (specific first)");

  // --- pinned from scripts/review-objects.ts (real headlines, verbatim) --------
  picksFrom("Robot Training Data Startup", "robot");
  picksFrom("Pentagon Data Breach Exposes Millions", "breach");
  picksFrom("Roman Telescope First Images", "telescope");
  picksFrom("U.S. Department of Energy Launches the Genesis Open Models Initiative", "government");
  picksFrom("Btrfs/ZFS/bcachefs under workloads classic benchmarks skip", "speed");
  never("Quake Shareware CD", ["volcano"]);
  never("hdiutil is deprecated in macOS 27 Golden Gate", ["bridge"]);
  never("Tailcat – Like netcat, but over Tailscale’s data plane", ["plane"]);
  never('OpenAI Feared "Optics" of what might appear on Hacker News', ["hacker", "optics"]);
  never("Cloudflare Python Workers GA", ["workers"]);
  // Figures of speech that wear a concept's word. Beats are full sentences,
  // so these turn up far more often than in headlines.
  const IDIOMS: [string, string][] = [
    ["a couple of days later", "love"], ["a virtual machine", "machinery"], ["the Wayback Machine", "machinery"],
    ["a data warehouse", "warehouse"], ["Nvidia eclipses Apple", "eclipse"], ["a seismic shift", "volcano"],
    ["a stress test", "mental-health"], ["the Great Depression", "mental-health"], ["gene therapy", "mental-health"],
    ["the Premier League", "politician"], ["data controllers", "video-games"], ["the developer console", "video-games"],
    ["a deadline extension", "browser"], ["potato chips", "chips"], ["blue-chip stocks", "chips"],
    ["a flood of fake pages", "flood"], ["flooded with spam", "flood"], ["bridge the gap", "bridge"],
    ["bread and butter", "bread"], ["bread and butter", "dairy"], ["a decision tree", "trees"],
    ["assault and battery", "battery"], ["rainbow tables", "rainbow"], ["weather the storm", "weather"],
    ["a talent magnet", "magnet"], ["the food court", "court"], ["the economy contracts", "contract"],
    ["in the same fashion", "fashion"], ["old school", "school"], ["a school of thought", "school"],
    ["a key takeaway", "restaurant"], ["a sea change", "ocean"], ["a mountain of debt", "mountain"],
    ["Iron Mountain", "mountain"], ["the tip of the iceberg", "snow"], ["low-hanging fruit", "fruit-veg"],
    ["the elephant in the room", "animals"], ["a brain drain", "brain"], ["a tough pill to swallow", "pills"],
    ["Did They Ghost You?", "halloween"], ["No Kings protests", "royal"], ["harvest your data", "farming"],
    ["bot farms", "farming"], ["gas turbines", "wind-power"], ["US sanctions", "tariffs"],
    ["filesystem benchmarks", "ai-training"], ["Microsoft fires 600", "wildfire"], ["Musk tears down the wall", "upset"],
    ["a far cry from", "upset"], ["computer fraud", "computer"], ["shifting gears", "machinery"],
    ["a timeline of events", "social-media"], ["quantum mechanics", "engine"], ["a ruling party", "party"],
  ];
  for (const [text, concept] of IDIOMS) never(text, [concept]);

  // --- shared motion ------------------------------------------------------------
  const { ENTRANCES, IDLES, REST, enterPose, idlePose, objectPose, poseTransform } = await import(path.join(LIB, "motion.ts"));
  eq([...ENTRANCES], ["draw", "pop", "drop", "slide", "spin", "flip", "wipe", "flicker", "stamp", "rise"], "entrance vocabulary");
  eq([...IDLES], ["none", "bob", "sway", "pulse", "wiggle", "drift"], "idle vocabulary");
  eq(REST, { opacity: 1, x: 0, y: 0, scale: 1, rot: 0, draw: 1, clip: 1 }, "REST pose");
  const unseen = (p: any) => p.opacity === 0 || p.draw === 0 || p.clip === 0 || p.scale === 0;
  const visible = (p: any) => p.opacity > 0.5;
  for (const k of ENTRANCES) {
    for (const [at, dur, s] of [[0, 12, 1], [17, 9, 2], [-14, 12, 3], [40, 24, 99]] as const) {
      let rest = true;
      for (let j = 0; j <= 30; j++) rest &&= JSON.stringify(enterPose(k, at + dur + j, at, dur, s)) === JSON.stringify(REST);
      ok(rest, `${k} rests exactly from at+dur (at ${at}, dur ${dur})`);
      ok([1, 5, 30].every((b) => unseen(enterPose(k, at - b, at, dur, s))), `${k} is unseen before at (at ${at})`);
      ok(unseen(enterPose(k, at, at, dur, s)), `${k} starts unseen at its first frame (at ${at})`);
      if (k !== "draw" && k !== "wipe") {
        const firstThird = Array.from({ length: Math.floor(dur / 3) + 1 }, (_, j) => enterPose(k, at + j, at, dur, s));
        ok(enterPose(k, at, at, dur, s).opacity === 0 && firstThird.some((p) => p.opacity === 1), `${k} fades from 0 to full within its first third (dur ${dur})`);
      }
      const all = Array.from({ length: dur + 40 }, (_, j) => enterPose(k, at - 5 + j, at, dur, s));
      ok(all.every((p: any) => Object.values(p).every((v) => typeof v === "number" && Number.isFinite(v))), `${k} poses are finite numbers`);
    }
  }
  for (const [dur, s] of [[24, 1], [24, 7], [45, 3], [60, 12], [90, 5]]) {
    let worst = 0;
    for (let w = 6; w < dur + 30; w++) {
      let changes = 0;
      for (let j = w + 1; j < w + 30; j++) if (visible(enterPose("flicker", j, 0, dur, s)) !== visible(enterPose("flicker", j - 1, 0, dur, s))) changes++;
      worst = Math.max(worst, changes);
    }
    ok(worst <= 3, `flicker changes visibility at most 3 times per 30 frames after its first 6 (dur ${dur}, salt ${s}): ${worst}`);
  }
  for (const idle of IDLES) {
    let my = 0, mx = 0, mr = 0, ms = 0, still = true;
    for (const s of [1, 2, 3, 4, 5]) {
      for (let f = 0; f < 400; f++) {
        const p = idlePose(idle, 100 + f, 100, s);
        my = Math.max(my, Math.abs(p.y)); mx = Math.max(mx, Math.abs(p.x)); mr = Math.max(mr, Math.abs(p.rot)); ms = Math.max(ms, Math.abs(p.scale - 1));
        still &&= p.opacity === 1 && p.draw === 1 && p.clip === 1;
      }
      ok(JSON.stringify(idlePose(idle, 99, 100, s)) === JSON.stringify(REST), `${idle} is at rest before it starts`);
    }
    ok(my <= 0.03 && mr <= (idle === "wiggle" ? 2 : 3) && ms <= 0.03 && mx <= 0.04, `${idle} stays within its caps: |y| ${my.toFixed(3)}, |x| ${mx.toFixed(3)}, |rot| ${mr.toFixed(2)}, |scale-1| ${ms.toFixed(3)}`);
    ok(still, `${idle} never touches opacity, draw or clip`);
    if (idle !== "none") ok(Array.from({ length: 120 }, (_, f) => idlePose(idle, 100 + f, 100, 3)).some((p) => JSON.stringify(p) !== JSON.stringify(REST)), `${idle} moves`);
  }
  eq(objectPose("pop", "bob", 10, 4, 12, 7), enterPose("pop", 10, 4, 12, 7), "objectPose enters before at+dur");
  eq(objectPose("pop", "bob", 40, 4, 12, 7), idlePose("bob", 40, 16, 7), "objectPose idles from at+dur");
  eq(poseTransform(REST, 120), "none", "poseTransform(REST) is none");
  ok(/translate\(.*\) rotate\(.*deg\) scale\(.*\)/.test(poseTransform({ ...REST, x: 0.1, y: -0.2, rot: 5, scale: 1.2 }, 100)), `poseTransform composes translate/rotate/scale: ${poseTransform({ ...REST, x: 0.1, y: -0.2, rot: 5, scale: 1.2 }, 100)}`);
  eq(poseTransform({ ...REST, x: 0.1 }, 100), "translate(10px, 0px)", "poseTransform translates by fractions of size");

  // --- ornaments ----------------------------------------------------------------
  const { ORNAMENT_ROLES, ORNAMENT_SHAPES, ornamentPaths, wobblePath } = await import(path.join(LIB, "ornaments.ts"));
  const { getLength, getBoundingBox } = await import("@remotion/paths");
  eq([...ORNAMENT_ROLES], ["pointer", "ring", "underline", "accent", "frame"], "ornament roles");
  eq(ORNAMENT_SHAPES, { pointer: 5, ring: 3, underline: 5, accent: 5, frame: 3 }, "ornament shape counts");
  for (const role of ORNAMENT_ROLES) {
    for (let shape = 0; shape < ORNAMENT_SHAPES[role]; shape++) {
      const shapes = new Set<string>();
      for (const [w, h] of [[300, 60], [200, 200], [640, 120], [80, 80], [420, 900]]) {
        for (const hand of [0, 0.5, 1]) {
          for (const salt of [1, 2, 3]) {
            const ds: string[] = ornamentPaths(role, shape, w, h, salt, hand);
            let good = ds.length > 0;
            for (const d of ds) {
              try {
                const b = getBoundingBox(d);
                good &&= getLength(d) > 0 && b.x1 >= -0.1 * w && b.x2 <= 1.1 * w && b.y1 >= -0.1 * h && b.y2 <= 1.1 * h;
              } catch {
                good = false;
              }
            }
            ok(good, `${role} ${shape} (${w}x${h}, hand ${hand}, salt ${salt}): every path parses, has length and stays in the box`);
            if (hand === 0 && salt === 1 && w === 200) shapes.add(ds.join(" "));
          }
        }
      }
      eq(JSON.stringify(ornamentPaths(role, shape, 300, 60, 5, 1)), JSON.stringify(ornamentPaths(role, shape, 300, 60, 5, 1)), `${role} ${shape} is deterministic`);
    }
    const looks = new Set(Array.from({ length: ORNAMENT_SHAPES[role] }, (_, k) => ornamentPaths(role, k, 200, 200, 1, 0).join(" ")));
    eq(looks.size, ORNAMENT_SHAPES[role], `${role}: every shape draws differently`);
  }
  const base = "M 10 50 L 290 50";
  eq(wobblePath(base, 4, 3), wobblePath(base, 4, 3), "wobblePath is deterministic");
  ok(wobblePath(base, 4, 3) !== wobblePath(base, 4, 4), "wobblePath differs across salts");
  ok(getLength(wobblePath("M 10 10 L 90 10 M 10 40 L 90 40", 2, 1)) < 2 * 80 * 1.2, "wobblePath keeps subpaths apart (no bridge between them)");
  // A pen wobbles over distance: a 30 px stroke (an arrowhead side) stays
  // nearly straight, while a 300 px stroke visibly wanders.
  for (let s = 1; s <= 10; s++) {
    const shortStroke = wobblePath("M 0 50 L 30 50", 3.3, s);
    const b = getBoundingBox(shortStroke);
    ok(b.y2 - b.y1 <= 2 && getLength(shortStroke) <= 31.5, `a short stroke is not squiggled (salt ${s}): height ${(b.y2 - b.y1).toFixed(2)}, length ${getLength(shortStroke).toFixed(1)}`);
  }
  ok([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].some((s) => { const b = getBoundingBox(wobblePath("M 0 50 L 300 50", 3.3, s)); return b.y2 - b.y1 > 2.5; }), "a long stroke wobbles visibly");

  // ---- picks: the seeded choices every style's art makes per slot ----
  const { SLOT_MAIN, SLOT_ORNAMENT, slotItem, slotSalt, pickIndex, treatmentPick, entrancePick, idlePick, variantPick } = await import(path.join(LIB, "picks.ts"));
  const { hash } = await import(path.join(MOTION, "engine/rng.ts"));
  eq([SLOT_MAIN, SLOT_ORNAMENT], [0, 7], "slot 0 is the main object, slot 7 the ornament");
  for (let i = 0; i < 12; i++) ok(slotItem(i) >= 1 && slotItem(i) <= 6, `item ${i} takes a slot between main and ornament (${slotItem(i)})`);
  eq([0, 1, 2, 3].map(slotItem), [1, 2, 3, 4], "items take slots 1, 2, 3, 4 in order");
  eq(slotSalt(12345, 3, 2), Math.floor(hash(12345, 3 * 8 + 2) * 0x7fffffff), "slotSalt is hash(kindSalt, index * 8 + slot) as an integer");
  const salts = new Set<number>();
  for (let b = 0; b < 12; b++) for (let s = 0; s < 8; s++) salts.add(slotSalt(777, b, s));
  ok(salts.size === 96, `every (beat, slot) pair gets its own salt (${salts.size}/96)`);
  ok([...salts].every((s) => Number.isInteger(s) && s >= 0 && s < 0x7fffffff), "slot salts are non-negative integers");
  for (const n of [1, 2, 3, 4, 5, 7]) {
    const seen = new Set<number>();
    let inRange = true;
    for (let s = 0; s < 400; s++) {
      const k = pickIndex(s * 7919, 2, n);
      inRange &&= Number.isInteger(k) && k >= 0 && k < n;
      seen.add(k);
    }
    ok(inRange, `pickIndex stays in [0, ${n})`);
    eq(seen.size, n, `pickIndex reaches every one of ${n} choices`);
  }
  eq(pickIndex(99, 4, 0), 0, "pickIndex of nothing is 0");
  const E = ["stamp", "slide", "flip", "drop"];
  for (let s = 1; s <= 30; s++) {
    eq(treatmentPick(s, 3), Math.floor(hash(s, 1) * 3), `treatment pick reads hash(salt, 1) (salt ${s})`);
    eq(entrancePick(s, E), E[Math.floor(hash(s, 2) * 4)], `entrance pick reads hash(salt, 2) (salt ${s})`);
    eq(idlePick(s, ["none", "sway"]), ["none", "sway"][Math.floor(hash(s, 3) * 2)], `idle pick reads hash(salt, 3) (salt ${s})`);
    eq(variantPick(s, 5), Math.floor(hash(s, 4) * 5), `ornament variant pick reads hash(salt, 4) (salt ${s})`);
  }
}

// ---------------------------------------------------------------------------
// moves: the big moves (engine/moves) — what fits, when, and the geometry.
// ---------------------------------------------------------------------------
async function moves() {
  const { planBeats } = await import(path.join(MOTION, "engine/plan.ts"));
  const M = await import(path.join(MOTION, "engine/moves/plan.ts"));
  const hook = (title: string, text = "", dur = 110) => planBeats([sc("hero", { title, text, durationInFrames: dur }), sc("split", { text: "b" }), sc("split", { text: "c" })], { salt: 5 })[0];

  eq([...M.OPENERS], ["shatter", "burst", "crash", "slam"], "opener vocabulary");
  ok(M.OPEN_AT === 5 && M.OPEN_END === 40 && M.READ_MIN === 30, "opener window: cover held to frame 5, over by 40, 30 left to read");

  // What a hook's own words allow.
  eq(M.heroNumber(hook("Router Backdoor", "9 million routers exposed")), ["9", "million"], "a scale word stays with its number");
  eq(M.heroNumber(hook("Coffee machine used 1TB data")), ["1TB"], "a unit stays with its number");
  eq(M.heroNumber(hook("Batteries got 40% cheaper")), ["40%"], "a percentage is whole");
  eq(M.heroNumber(hook("They raised $2.5B overnight")), ["$2.5B"], "currency stays with its number");
  for (const t of ["GPT-5 is here", "They run 24/7", "Open from 10-12 daily", "It broke at 10:30", "Took 30–50 days", "iPhone 17 is late", "It happened in 2027", "Linux battery life triples", "The best 3 phones"]) {
    eq(M.heroNumber(hook(t)), null, `"${t}" has no number worth slamming`);
    ok(!M.openersFor(hook(t)).includes("slam"), `"${t}" never slams`);
  }
  eq(M.openersFor(hook("Why this ???", "")).includes("shatter"), true, "a hook that fits nothing else still shatters");
  eq(M.openersFor(hook("Fly")), ["shatter"].concat(hook("Fly").objects.main ? ["burst"] : []), "no closed letter: no crash");
  ok(M.openersFor(hook("Robot vacuums now grow arms")).includes("burst"), "a robot story can burst its robot through");
  eq(M.openersFor(hook("Router Backdoor", "9 million routers exposed", 69)), [], "a hook too short to read afterwards gets no opener");
  ok(M.openersFor(hook("Router Backdoor", "", 70)).length > 0, "a 70-frame hook is long enough");
  const rich = hook("Robot vacuums got 40% cheaper");
  eq(M.openersFor(rich), ["shatter", "burst", "crash", "slam"], "a rich hook fits all four");
  const seen = new Set<string>();
  for (let s = 0; s < 200; s++) {
    const k = M.pickOpener(rich, s * 7919, M.OPENERS);
    seen.add(k);
    ok(k === M.pickOpener(rich, s * 7919, M.OPENERS), `the pick is deterministic (salt ${s})`);
    ok(M.pickOpener(rich, s, ["crash"]) === "crash", "a style's own list limits the pick");
  }
  eq([...seen].sort(), ["burst", "crash", "shatter", "slam"], "every opener turns up");
  eq(M.pickOpener(rich, 3, []), null, "nothing allowed: no opener");
  eq(M.pickOpener({ ...rich, kind: "card" }, 3, M.OPENERS), null, "only the hook opens");

  // Timing: the cover is untouched and every opener lands whole.
  for (const k of M.OPENERS) {
    for (let f = -40; f < 160; f++) {
      const p = M.partAt(k, f);
      ok(Number.isFinite(p) && p >= 0 && p <= 1.2, `${k} is a sane amount at ${f}: ${p}`);
      if (f < M.OPEN_AT || f >= M.OPEN_LAND[k]) ok(p === 0, `${k} is at rest at frame ${f}: ${p}`);
    }
    ok(M.OPEN_LAND[k] <= M.OPEN_END, `${k} lands by frame ${M.OPEN_END}`);
    ok(Math.max(...Array.from({ length: 40 }, (_, f) => M.partAt(k, f))) >= 1, `${k} opens fully`);
  }

  // The spoken hit.
  const beat = planBeats([sc("hero", { title: "a" }), sc("split", { text: "One shared admin password", durationInFrames: 120 }), sc("split", { text: "c" })], { salt: 5 })[1];
  const at = (text: string, start: number) => ({ text, start, end: start + 0.3 });
  eq(M.spokenHit(beat, [at("password,", 6)], 120, 30), 60, "the key word's frame, scene-local, punctuation ignored");
  eq(M.spokenHit(beat, [at("shared", 5.5), at("PASSWORD", 6)], 120, 30), 60, "the longest spoken word wins");
  eq(M.spokenHit(beat, [], 120, 30), -1, "no subtitles: no hit");
  eq(M.spokenHit(beat, [at("nothing", 6)], 120, 30), -1, "a word that is never spoken: no hit");
  eq(M.spokenHit(beat, [at("password", 4.1)], 120, 30), -1, "not while the scene is still arriving");
  eq(M.spokenHit(beat, [at("password", 7.8)], 120, 30), -1, "not into the cut");
  eq(M.spokenHit(beat, [at("password", 20)], 120, 30), -1, "not a word from another scene");
  const hk = hook("Router Backdoor");
  eq(M.spokenHit(hk, [at("backdoor", 1)], 0, 30), -1, "the hook's hit waits for its opener");
  eq(M.spokenHit(hk, [at("backdoor", 2)], 0, 30), 60, "and plays after it");
  const landings = Object.values(M.OPEN_LAND) as number[];
  for (let f = 0; f < 92; f++) {
    const h = M.spokenHit(hk, [at("backdoor", f / 30)], 0, 30);
    ok(h < 0 || landings.every((l) => h >= l + M.KICK), `the hook's hit never overlaps a landing kick (${h})`);
  }
  eq([M.kickAt(9, 10), M.kickAt(10, 10), M.kickAt(10 + M.KICK, 10), M.kickAt(50, -1)], [0, 1, 0, 0], "a kick starts full, ends at rest, and -1 never kicks");

  // The other scenes: acts and cuts (engine/moves/acts.ts).
  const A = await import(path.join(MOTION, "engine/moves/acts.ts"));
  const ALL = { openers: M.OPENERS, cuts: A.CUTS, flex: true };
  const scenes = (xs: any[], formatPack?: string) => planBeats(xs, { salt: 5, formatPack });
  const startsOf = (bs: any[]) => bs.reduce((l: number[], b: any) => [...l, l[l.length - 1] + b.dur], [0]);
  const one = (type: string, o: any) => scenes([sc("hero", { title: "Router Backdoor", text: "" }), sc(type, { durationInFrames: 170, ...o }), sc("split", { text: "The end is near" })])[1];
  eq(A.statOf(one("metric", { text: "9,000,000 routers" })), ["9,000,000", "routers"], "a stat keeps its noun");
  eq(A.shareOf(one("metric", { text: "73% of homes" })), 73, "a share of a whole");
  for (const t of ["40% faster", "40% cheaper", "up 40%", "140% of plan", "0% change"]) eq(A.shareOf(one("metric", { text: t })), null, `"${t}" is not a share to fill`);
  const bars = one("bar-chart", { text: "Watt-hours", chartData: [{ label: "Lead-acid", value: 40 }, { label: "Solid-state", value: 420 }] });
  eq(bars.kind, "bars", "the bars sample is a bars beat");
  ok(A.actsFor(bars, ALL).includes("scale"), "two values far apart can be compared in size");
  const near = { ...bars, content: { ...bars.content, data: [{ label: "A", value: 40 }, { label: "B", value: 50 }] } };
  ok(!A.actsFor(near, ALL).includes("scale"), "values close together cannot");
  const held = { ...bars, withholdUntil: 100, leaderLabel: "Solid-state" };
  eq(A.actsFor(held, ALL), [], "a withheld leader is never covered or compared");
  ok(!A.cutsFor(held, one("split", { text: "b" }), ALL).includes("grow"), "nor given away by its cut");
  for (const kind of ["hook", "options", "reveal", "dial", "logo"]) eq(A.actsFor({ ...bars, kind }, ALL), [], `${kind} gets no act`);
  ok(!A.actsFor(one("split", { text: "One shared admin password" }), { ...ALL, flex: false }).includes("heavy"), "no stretchable face: no heavy");

  const full = scenes([
    sc("hero", { title: "Robot vacuums got 40% cheaper", text: "Every robot on sale", durationInFrames: 110 }),
    sc("metric", { text: "73% of routers", secondaryText: "Found in a single scan", durationInFrames: 170 }),
    sc("split", { text: "One shared admin password for every phone", durationInFrames: 190 }),
    sc("bar-chart", { text: "Battery hours", chartData: [{ label: "Lead-acid", value: 40 }, { label: "Lithium-ion", value: 270 }, { label: "Solid-state", value: 420 }], durationInFrames: 190 }),
    sc("split", { text: "The battery catches fire in a hacked car", durationInFrames: 170 }),
    sc("split", { text: "Update your router tonight please", durationInFrames: 150 }),
  ]);
  const fs0 = startsOf(full);
  // Every shown word spoken in order, twice a second.
  const talk = full.flatMap((b: any, i: number) => [b.content.head, b.content.sub, ...b.content.data.map((d: any) => d.label)].join(" ").split(/\s+/).filter(Boolean).flatMap((w: string, k: number) => [0, 1, 2].map((r) => at(w, (fs0[i] + 20 + k * 14 + r * 60) / 30))));
  const acts = new Set<string>(), cuts = new Set<string>();
  for (let s = 0; s < 1500; s++) {
    const plan = A.planMoves(full, fs0, talk, 30, s * 7919, ALL);
    if (s < 40) eq(plan, A.planMoves(full, fs0, talk, 30, s * 7919, ALL), `the plan is deterministic (${s})`);
    const kinds = plan.flatMap((m: any) => [m.act?.kind, m.cut].filter(Boolean));
    ok(new Set(kinds).size === kinds.length, `no move repeats in a video (${s}): ${kinds}`);
    plan.forEach((m: any, i: number) => {
      const b = full[i];
      if (m.cut) { cuts.add(m.cut); ok(A.cutsFor(b, full[i + 1], ALL).includes(m.cut), `${m.cut} fits scene ${i}`); }
      // The frames the cuts on either side leave alone.
      const lo = i && plan[i - 1].cut ? A.CUT_SPAN[plan[i - 1].cut][1] : 0;
      const hi = b.dur + (m.cut ? Math.min(0, A.CUT_SPAN[m.cut][0]) : 0);
      ok(lo <= b.dur / 2 && b.dur - hi <= b.dur / 2, `scene ${i} outlasts its cuts (${lo}..${hi} of ${b.dur})`);
      if (m.act) ok(m.act.at >= lo && m.act.at + A.lenOf(m.act.kind) <= hi, `${m.act.kind} keeps clear of the cuts (${m.act.at} in ${lo}..${hi})`);
      if (m.hit >= 0) ok(m.hit >= lo && m.hit + M.KICK <= hi, `the hit keeps clear of the cuts (${m.hit} in ${lo}..${hi})`);
      for (const c of A.cutCues(plan[i - 1]?.cut ?? null, m.cut, b.dur)) ok(c.at >= 0 && c.at < b.dur && (c.at < lo || c.at >= hi), `a cut's sound plays during it (${c.file} at ${c.at})`);
      if (m.cut && A.CUT_SPAN[m.cut][0] < 0) ok(A.cutCues(null, m.cut, b.dur).length > 0, `${m.cut} is heard as it starts`);
      if (!m.act) return;
      acts.add(m.act.kind);
      const camera = A.CAMERA.includes(m.act.kind);
      const len = A.lenOf(m.act.kind);
      ok(m.act.at >= (camera ? 26 : 48), `${m.act.kind} waits until the scene is read (${m.act.at})`);
      ok(m.act.at + len <= b.dur - (camera ? 16 : 24), `${m.act.kind} gives the scene back before it ends`);
      ok(m.hit < 0 || m.hit >= m.act.at + len + M.KICK || m.hit + M.KICK <= m.act.at, `the hit keeps clear of ${m.act.kind}`);
      if (A.TYPE.includes(m.act.kind) && m.act.kind !== "cylinder") ok(m.act.word && talk.some((w: any) => w.text.replace(/[^\w-]/g, "") === m.act.word), `${m.act.kind} shows a word the narrator says: "${m.act.word}"`);
    });
    ok(!plan[plan.length - 1].cut, "nothing to cut to after the last scene");
  }
  eq([...acts].sort(), [...A.ACTS].sort(), "every act turns up");
  eq([...cuts].sort(), [...A.CUTS].sort(), "every cut turns up");
  const quiz = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/motion-quiz.json"), "utf8"));
  const qp = quiz.props ?? quiz;
  const qb = scenes(qp.scenes, qp.theme.formatPack);
  // The script's one-word hint leans the odds; it never breaks a rule.
  {
    const hinted = (hint: string | undefined, keyWord?: string) => full.map((b: any) => ({ ...b, ...(hint ? { hint } : {}), ...(keyWord ? { keyWord } : {}) }));
    const count = (hint: string | undefined, test: (m: any) => boolean) => {
      let c = 0;
      for (let s = 0; s < 300; s++) c += A.planMoves(hinted(hint), fs0, talk, 30, s * 7919, ALL).filter(test).length;
      return c;
    };
    for (const [hint, acts] of Object.entries(A.HINTS) as [string, string[]][]) {
      const wants = (m: any) => m.act && acts.includes(m.act.kind);
      ok(count(hint, wants) > count(undefined, wants) * 1.2, `"${hint}" brings its own moves out more often`);
    }
    eq(count("calm", (m) => m.act && !["depth", "orbit"].includes(m.act.kind)), 0, "calm never covers the scene");
    for (let s = 0; s < 40; s++) {
      eq(A.planMoves(hinted("banana"), fs0, talk, 30, s, ALL), A.planMoves(full, fs0, talk, 30, s, ALL), "an unknown hint changes nothing");
      const kinds = A.planMoves(hinted("explode"), fs0, talk, 30, s, ALL).flatMap((m: any) => (m.act ? [m.act.kind] : []));
      eq(new Set(kinds).size, kinds.length, "one hint for every scene still never repeats a move");
    }
    const b1 = planBeats([{ type: "hero", title: "Cover" }, { type: "split", title: "Same key", text: "One shared password", durationInFrames: 200, moveHint: "reveal", keyWord: "botnet" }] as any, { salt: 1 })[1];
    eq([b1.hint, b1.keyWord], ["reveal", "botnet"], "the script's hint and key word reach the beat");
    const said = ["Attackers", "add", "your", "password", "to", "a", "botnet."].map((text, i) => ({ text, start: 2 + i * 0.4, end: 2.3 + i * 0.4 }));
    eq(M.spokenKeys(b1, said, 0, 30)[0], { f: Math.round(4.4 * 30), word: "botnet" }, "the key word leads, even when only spoken");
    eq(M.spokenKeys({ ...b1, keyWord: "banana" }, said, 0, 30)[0].word, "password", "a key word nobody says is ignored");
  }
  for (let s = 0; s < 60; s++) ok(A.planMoves(qb, startsOf(qb), qp.subtitles ?? [], 30, s, ALL).slice(1).every((m: any) => !m.act && !m.cut), "a quiz's options, countdown and answer are left alone");
  for (let f = -5; f < 60; f++) {
    const k = A.actAt(10, 34, f);
    ok(k >= 0 && k <= 1 && (f > 10 && f < 43 ? k > 0 : k === 0), `an act is at rest outside its window (${f}: ${k})`);
  }

  // Shards tile the frame exactly.
  for (const salt of [1, 77, 123456]) {
    const list = M.shards(salt, 540, 780);
    const area = list.reduce((sum: number, s: any) => sum + Math.abs(s.pts.reduce((a: number, [x, y]: number[], i: number) => a + x * s.pts[(i + 1) % s.pts.length][1] - s.pts[(i + 1) % s.pts.length][0] * y, 0)) / 2, 0);
    ok(Math.abs(area / (1080 * 1920) - 1) < 0.005, `shards tile the frame (salt ${salt}): ${(area / (1080 * 1920)).toFixed(4)}`);
    ok(list.length >= 14 && list.length <= 24, `a sane number of shards: ${list.length}`);
    ok(list.every((s: any) => s.pts.length >= 3), "every shard is a polygon");
    eq(list, M.shards(salt, 540, 780), `shards are deterministic (salt ${salt})`);
  }

  // Every style with big moves lists real openers once each, and is wired in.
  for (const id of fs.readdirSync(path.join(MOTION, "styles"))) {
    const file = path.join(MOTION, "styles", id, "moves.tsx");
    if (!fs.existsSync(file)) continue;
    const list = (fs.readFileSync(file, "utf8").match(/openers: \[([^\]]*)\]/)?.[1].match(/\w+/g) ?? []) as string[];
    ok(list.length > 0 && new Set(list).size === list.length && list.every((k) => M.OPENERS.includes(k)), `${id}: openers are known and unique (${list})`);
    ok(/^\s*moves,/m.test(fs.readFileSync(path.join(MOTION, "styles", id, "index.ts"), "utf8")), `${id}: index.ts plays its moves`);
  }

  // Their paint, over many seeds: type on a filled shape reads, a scene's card
  // is solid, and a style that repaints its ground per scene cuts each scene's
  // card from that scene's own ground.
  const { contrastRatio, parseColor } = await import(path.join(MOTION, "engine/color.ts"));
  const { schemeFor, takeover } = await import(path.join(MOTION, "styles/poster/look.ts"));
  for (const [id, style] of Object.entries(await loadStyles()) as [string, any][]) {
    if (!style?.moves) continue;
    for (let seed = 1; seed <= 200; seed++) {
      const look = style.deriveLook(seed);
      if (id === "poster") {
        eq(style.moves.Object?.({ look }).props.scheme, takeover(look), `poster seed ${seed}: an object in a big move wears the backdrop's colours`);
        ok(takeover(look).ground !== schemeFor(look, 0).ground, `poster seed ${seed}: the backdrop isn't the hook's ground`);
        ok(contrastRatio(takeover(look).shape, style.moves.behind(look)) >= 2.5, `poster seed ${seed}: the object shows in a torn page's gap`);
      }
      const ratio = contrastRatio(style.moves.on(look), style.moves.shape(look, 0).fill);
      ok(ratio >= 3, `${id} seed ${seed}: type on a filled shape reads (${ratio.toFixed(2)})`);
      const sheen: [number, string][] = style.moves.shape(look, 0).sheen ?? [];
      for (const [at, tone] of sheen) ok(contrastRatio(style.moves.on(look), tone) >= 3, `${id} seed ${seed}: type reads on the sheen at ${at} (${tone})`);
      if (id === "chrome") ok(sheen.length > 2, `chrome seed ${seed}: a filled shape is metal, not a flat colour`);
      for (let scene = 0; scene < 6; scene++) {
        const { fill } = style.moves.shard(look, scene);
        ok(parseColor(fill)[3] === 1, `${id} seed ${seed}: scene ${scene}'s card is solid (${fill})`);
        if (id === "poster") eq(fill, schemeFor(look, scene).ground, `poster seed ${seed}: scene ${scene}'s card is its own ground`);
      }
    }
  }
  for (const id of ["neon", "brutal", "comic", "chrome", "glass", "poster"]) ok(fs.existsSync(path.join(MOTION, "styles", id, "moves.tsx")), `${id} has the big moves`);

  const dir = path.join(MOTION, "engine/moves");
  for (const file of fs.readdirSync(dir)) {
    const src = fs.readFileSync(path.join(dir, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    for (const [re, what] of FORBIDDEN) ok(!re.test(src), `moves/${file}: no ${what}`);
    ok(!/(?<!paint\.Object \?\? )style\.art[!?]?\.Object/.test(src), `moves/${file}: objects ask the style's big-move paint first`);
  }
}

const SECTIONS: Record<string, () => Promise<void>> = { plan, text, resolve, styles, fx, library, moves };

async function main() {
  const want = process.argv.slice(2);
  const names = want.length ? want : Object.keys(SECTIONS);
  for (const name of names) {
    const fn = SECTIONS[name];
    if (!fn) {
      console.error(`unknown section "${name}" (have: ${Object.keys(SECTIONS).join(", ")})`);
      process.exit(2);
    }
    const before = failures;
    const beforeChecks = checks;
    try {
      await fn();
    } catch (err) {
      failures++;
      console.error(`  FAIL ${name} crashed: ${err instanceof Error ? err.message.split("\n")[0] : err}`);
    }
    console.log(`${failures === before ? "ok  " : "FAIL"} ${name} (${checks - beforeChecks} checks)`);
  }
  if (failures) {
    console.error(`${failures} failure(s)`);
    process.exit(1);
  }
}

main();
