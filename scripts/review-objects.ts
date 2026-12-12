// scripts/review-objects.ts — precision review of the object library on real
// headlines: every topic title / display title / subject the channel posted
// (public/post_ledger.json) and every story it processed
// (public/processed_news_stories.json), as `text → concept → object` or `—`.
//
//   npx tsx@latest scripts/review-objects.ts [--matched | --unmatched]
//
// Read it line by line: a wrong concept is a bug in concepts.ts (a pattern
// that is too loose, or a table order that lets a topic beat a thing).
import fs from "node:fs";
import path from "node:path";
import { matchConcepts, pickObject } from "../src/remotion/motion/engine/library/match";

const ROOT = path.resolve(__dirname, "..");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));

const texts: string[] = [];
for (const e of read("public/post_ledger.json").entries ?? []) {
  const t = e.topic ?? {};
  for (const k of ["title", "display_title", "subject"]) if (typeof t[k] === "string" && t[k].trim()) texts.push(t[k].trim());
}
for (const s of read("public/processed_news_stories.json")) if (typeof s?.title === "string" && s.title.trim()) texts.push(s.title.trim());

const mode = process.argv[2] ?? "";
let matched = 0;
const unique = [...new Set(texts)];
for (const text of unique) {
  const concepts = matchConcepts(text);
  const obj = pickObject(text, 0, new Set());
  if (concepts.length) matched++;
  if (mode === "--matched" && !concepts.length) continue;
  if (mode === "--unmatched" && concepts.length) continue;
  const chain = concepts.map((c) => c.id).join(",");
  console.log(concepts.length ? `${text} → ${chain} → ${obj}` : `${text} → —`);
}
console.log(`\n${unique.length} texts, ${matched} matched (${Math.round((100 * matched) / Math.max(1, unique.length))}%)`);
