// ============================================================================
// dev/FxLab.tsx — a gallery of the shared effects (engine/fx), one effect per
// 90-frame slot, run on a fixture's real beat content. Dev only: rendered by
//   node scripts/motion-shots.mjs --entry fxlab --fixture <f> --frames dense
// Each effect task appends its slot to SLOTS.
// ============================================================================
import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { ParticleMorph, useVoiceLevel, VoiceProvider } from "../engine/fx";
import { planBeats } from "../engine/plan";
import type { Beat, SceneData } from "../engine/types";

export const SLOT = 90;

/** A neutral look for the lab: effects take every colour from their caller. */
export const LAB = {
  ground: "#101216",
  panel: "#1d2026",
  ink: "#f2f4f8",
  mute: "#9aa3ae",
  accent: "#ff5a2c",
  accent2: "#2ee8ff",
} as const;

export interface SlotProps {
  beats: Beat[];
  seed: number;
}

const Tag: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ position: "absolute", left: 60, top: 60, font: "600 34px/1.2 sans-serif", color: LAB.mute, whiteSpace: "nowrap" }}>
    {children}
  </div>
);

const VoiceSlot: React.FC<SlotProps> = () => {
  const level = useVoiceLevel();
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 140, height: 900, background: LAB.panel, position: "relative", borderRadius: 20, overflow: "hidden" }}>
        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: `${level * 100}%`, background: LAB.accent2 }} />
      </div>
      <Tag>voice level {level.toFixed(2)}</Tag>
    </AbsoluteFill>
  );
};

/** Numbers and number-led heads from the fixture, in plan order. */
const numberStrings = (beats: Beat[]): string[] =>
  beats
    .filter((b) => b.content.num || /\d/.test(b.content.head))
    .map((b) => (b.content.num ? `${b.content.num.prefix}${b.content.num.number}${b.content.num.suffix}` : b.content.head));

const MorphSlot: React.FC<SlotProps> = ({ beats, seed }) => {
  const [a = "", b = "", c = ""] = numberStrings(beats);
  const box = (from: string, to: string) => (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <ParticleMorph from={from} to={to} face="ArchivoBlack-400" size={260} colors={[LAB.accent, LAB.accent2]} start={8} dur={30} seed={seed} width={960} height={600} />
    </AbsoluteFill>
  );
  return (
    <>
      <Sequence durationInFrames={45} layout="none">{box(a, b)}</Sequence>
      <Sequence from={45} durationInFrames={45} layout="none">{box(b, c)}</Sequence>
      <Tag>{[a, b, c].join("  →  ")}</Tag>
    </>
  );
};

export const SLOTS: { name: string; Comp: React.FC<SlotProps> }[] = [
  { name: "voice", Comp: VoiceSlot },
  { name: "particle morph", Comp: MorphSlot },
];

export const FxLab: React.FC<{ scenes: SceneData[]; seed: number; formatPack?: string; voiceoverSrc?: string }> = ({
  scenes,
  seed,
  formatPack,
  voiceoverSrc,
}) => {
  const beats = React.useMemo(() => planBeats(scenes, { salt: 0, formatPack }), [scenes, formatPack]);
  return (
    <VoiceProvider src={voiceoverSrc}>
      <AbsoluteFill style={{ background: LAB.ground }}>
        {SLOTS.map(({ name, Comp }, i) => (
          <Sequence key={name} from={i * SLOT} durationInFrames={SLOT} layout="none">
            <AbsoluteFill>
              <Comp beats={beats} seed={seed} />
              <div style={{ position: "absolute", right: 60, top: 60, font: "700 34px/1.2 sans-serif", color: LAB.ink }}>{name}</div>
            </AbsoluteFill>
          </Sequence>
        ))}
      </AbsoluteFill>
    </VoiceProvider>
  );
};
