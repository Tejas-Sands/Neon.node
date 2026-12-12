// motion/engine/icons.ts — line-icon paths and the keyword -> icon choice.
// Shared so every style picks the SAME subject icon for a scene; how the
// icon is drawn (stroke, fill, animation) is the style's business.
// ---------------------------------------------------------------------------
// Line icons (24x24, stroke-only so they draw on). Circles are written as
// paths so every element shares the pathLength draw-on trick.
// ---------------------------------------------------------------------------
import { OBJECTS } from "./library/objects";

const circ = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

/** The original 16 line icons. Legacy plans draw only these, picked by
 * pickIcon; their paths are pinned by check-motion "library". */
export const LEGACY_ICONS: Record<string, string[]> = {
  lock: ["M6 11h12v9H6z", "M8.5 11V8a3.5 3.5 0 0 1 7 0v3", "M12 14.5v2.5"],
  shield: ["M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", "m8.5 12 2.5 2.5L16 9.5"],
  key: [circ(8, 8, 5), "M11.5 11.5 21 21", "M17 17l2-2", "M15 19l2-2"],
  chip: ["M7 7h10v10H7z", "M10 10h4v4h-4z", "M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"],
  bolt: ["M13 2 4 14h7l-1 8 9-12h-7z"],
  globe: [circ(12, 12, 9), "M3 12h18", "M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"],
  coin: [circ(12, 12, 9), "M12 6.5v11", "M15 9.5h-4a1.75 1.75 0 0 0 0 3.5h2a1.75 1.75 0 0 1 0 3.5H9"],
  phone: ["M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z", "M11 18.5h2"],
  code: ["M8 7 3 12l5 5", "M16 7l5 5-5 5", "M14 4l-4 16"],
  db: ["M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z", "M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6", "M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"],
  eye: ["M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z", circ(12, 12, 3)],
  rocket: ["M12 2c3 2 5 6 5 10l-2 4H9l-2-4c0-4 2-8 5-10z", "M9 16l-3 4h4M15 16l3 4h-4", circ(12, 9, 1.6)],
  warn: ["M12 3 2 20h20z", "M12 9v5", "M12 17v.5"],
  clock: [circ(12, 12, 9), "M12 7v5l3 2"],
  chart: ["M4 20V10", "M10 20V4", "M16 20v-7", "M22 20H2"],
  node: ["M12 2l8.7 5v10L12 22l-8.7-5V7z", circ(12, 12, 3), "M12 2v7M12 15v7M3.3 7l6 3.5M14.7 13.5l6 3.5"],
};

/** Every drawable icon: the object library (engine/library, Tabler) plus the
 * legacy icons, which win any name collision. */
export const ICONS: Record<string, string[]> = { ...OBJECTS, ...LEGACY_ICONS };

// Keyword -> icon. First match wins; checked against title + text + subtitle.
const ICON_RULES: [RegExp, string][] = [
  [/\b(breach|hack|hacker|password|encrypt|privacy|leak|leaked|malware|ransom|vulnerab|exploit|backdoor|scam)/i, "lock"],
  [/\b(secur|protect|defen|safe|guard|patch)/i, "shield"],
  [/\b(key|login|auth|passkey|credential|sign)/i, "key"],
  [/\b(ai|model|gpu|chip|neural|llm|gpt|claude|gemini|nvidia|processor|cpu|robot)/i, "chip"],
  [/\b(speed|fast|faster|power|battery|energy|charg|watt|electric)/i, "bolt"],
  [/\b(price|cost|\$|money|billion|million|revenue|pay|fund|deal|stock|dollar|fine)/i, "coin"],
  [/\b(phone|iphone|android|app|mobile|ios|pixel|galaxy)/i, "phone"],
  [/\b(code|developer|api|open.?source|github|software|bug|linux|rust|python|javascript|programm)/i, "code"],
  [/\b(data|database|storage|memory|cloud|server|disk|byte)/i, "db"],
  [/\b(camera|vision|watch|surveil|track|video|image|see)/i, "eye"],
  [/\b(launch|space|nasa|rocket|satellite|asteroid|orbit|moon|mars|star)/i, "rocket"],
  [/\b(warn|risk|danger|fail|outage|crash|broke|threat|attack)/i, "warn"],
  [/\b(time|year|hour|minute|delay|late|deadline|decade)/i, "clock"],
  [/\b(internet|network|web|global|world|countr|browser|online)/i, "globe"],
  [/\b(growth|percent|share|rank|chart|record)/i, "chart"],
];

export const pickIcon = (blob: string): string => {
  for (const [re, name] of ICON_RULES) if (re.test(blob)) return name;
  return "node";
};

export const RISK_RE = /\b(breach|hack|leak|fail|outage|crash|broke|break|threat|attack|vulnerab|exploit|scam|risk|danger|warn|ban|banned|lawsuit|fine)/i;
