// ============================================================================
// dev/FxLab.tsx — a gallery of the shared effects (engine/fx), one effect per
// 90-frame slot, run on a fixture's real beat content. Dev only: rendered by
//   node scripts/motion-shots.mjs --entry fxlab --fixture <f> --frames dense
// Each effect task appends its slot to SLOTS.
// ============================================================================
import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { useVoiceLevel, VoiceProvider } from "../engine/fx";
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

export const SLOTS: { name: string; Comp: React.FC<SlotProps> }[] = [{ name: "voice", Comp: VoiceSlot }];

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
