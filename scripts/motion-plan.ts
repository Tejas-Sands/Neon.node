// Print the beat plan a style gets for a fixture and seed(s).
//
//   npx tsx@latest scripts/motion-plan.ts <style-id> <fixture.json> [seed ...]
//
// Shows, per scene, the beat kind and the content slots the planner filled —
// exactly what the style's scene component receives. Uses the current
// planner rules (what theme.motionStyle renders get).
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const [styleId, fixtureArg, ...seedArgs] = process.argv.slice(2);
if (!styleId || !fixtureArg) {
  console.error("usage: motion-plan.ts <style-id> <fixture.json> [seed ...]");
  process.exit(2);
}

async function main() {
  const { planBeats } = await import(path.join(ROOT, "src/remotion/motion/engine/plan.ts"));
  const lookFile = path.join(ROOT, "src/remotion/motion/styles", styleId, "look.ts");
  const look = fs.existsSync(lookFile) ? await import(lookFile) : null;
  const props = JSON.parse(fs.readFileSync(path.resolve(ROOT, fixtureArg), "utf8"));
  const seeds = seedArgs.length ? seedArgs.map(Number) : [Number(props.theme?.seed ?? 11)];
  for (const seed of seeds) {
    const salt = look?.deriveLook ? Number(look.deriveLook(seed >>> 0).kindSalt ?? 0) : 0;
    const beats = planBeats(props.scenes, { salt, formatPack: props.theme?.formatPack });
    console.log(`\n${styleId} seed ${seed} (salt ${salt}) — ${path.basename(fixtureArg)}, pack ${props.theme?.formatPack ?? "-"}`);
    let start = 0;
    for (const b of beats) {
      const c = b.content;
      const slots: string[] = [];
      for (const k of ["kicker", "head", "sub", "badge", "handle", "via"] as const) if (c[k]) slots.push(`${k}=${JSON.stringify(c[k])}`);
      if (c.items.length) slots.push(`items=${JSON.stringify(c.items)}`);
      if (c.data.length) slots.push(`data=${JSON.stringify(c.data)}`);
      if (c.left.label || c.left.body) slots.push(`left=${JSON.stringify(c.left)}`);
      if (c.right.label || c.right.body) slots.push(`right=${JSON.stringify(c.right)}`);
      if (c.count) slots.push(`count=${JSON.stringify(c.count)}`);
      if (c.num) slots.push(`num=${JSON.stringify(c.num)}`);
      const flags = [b.tone !== "neutral" ? `tone=${b.tone}` : "", b.alert ? "alert" : "", b.risk ? "risk" : "", `icon=${b.icon}`, b.withholdUntil >= 0 ? `withholdUntil=${b.withholdUntil} leaderLabel=${JSON.stringify(b.leaderLabel)}` : "", b.answerLetter ? `answerLetter=${b.answerLetter}` : ""].filter(Boolean);
      console.log(`  s${b.index} ${b.kind.padEnd(8)} f${String(start).padStart(4)}-${String(start + b.dur - 1).padEnd(4)} ${slots.join("  ")}  [${flags.join(" ")}]`);
      start += b.dur;
    }
  }
}

main();
