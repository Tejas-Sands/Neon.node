// ============================================================================
// dev/FxLab.tsx — a gallery of the shared effects (engine/fx), one effect per
// 90-frame slot, run on a fixture's real beat content. Dev only: rendered by
//   node scripts/motion-shots.mjs --entry fxlab --fixture <f> --frames dense
// Each effect task appends its slot to SLOTS.
// ============================================================================
import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { IconMorph, ParticleMorph, pickCounterGlyph, RecapGrid, useCounterTarget, useVoiceLevel, VoiceProvider, ZoomThroughWrap } from "../engine/fx";
import { face, faceCss, type FaceKey } from "../engine/fonts";
import { SceneTrack, type SceneWrapProps } from "../engine/SceneTrack";
import { planBeats } from "../engine/plan";
import type { Beat, SceneData } from "../engine/types";
import { poster } from "../styles/poster";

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
  /** The fixture itself, for slots that plan with a real style. */
  scenes: SceneData[];
  formatPack?: string;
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

interface ZoomScene {
  text: string;
  size: number;
  bg: string;
  color: string;
}
const ZOOM_FACE: FaceKey = "ArchivoBlack-400";
const zoomSpec = (z: ZoomScene) => ({
  lines: [z.text],
  face: ZOOM_FACE,
  size: z.size,
  x: 540,
  top: 960 - z.size / 2,
  lineHeight: z.size,
  align: "center" as const,
});

const ZoomCard: React.FC<ZoomScene> = ({ text, size, bg, color }) => (
  <AbsoluteFill style={{ background: bg }}>
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 960 - size / 2,
        height: size,
        lineHeight: `${size}px`,
        fontSize: size,
        textAlign: "center",
        whiteSpace: "nowrap",
        color,
        ...faceCss(face(ZOOM_FACE)),
      }}
    >
      {text}
    </div>
  </AbsoluteFill>
);

/** Three scenes, hard cuts: the hero head (no counter glyph: a plain cut),
 * the first number with a counter (dives through it), the next number. */
const ZoomSlot: React.FC<SlotProps> = ({ beats }) => {
  const nums = numberStrings(beats);
  const dive = nums.find((t) => pickCounterGlyph([t])) ?? "";
  const after = nums.find((t) => t !== dive) ?? "";
  const scenes: ZoomScene[] = [
    { text: beats[0]?.content.head ?? "", size: 150, bg: LAB.ground, color: LAB.ink },
    { text: dive, size: 260, bg: LAB.panel, color: LAB.accent },
    { text: after, size: 150, bg: LAB.ground, color: LAB.accent2 },
  ];
  const t0 = useCounterTarget(zoomSpec(scenes[0]));
  const t1 = useCounterTarget(zoomSpec(scenes[1]));
  const t2 = useCounterTarget(zoomSpec(scenes[2]));
  const durs = [28, 38, 24];
  const labBeats = durs.map((dur, i) => ({ ...beats[Math.min(i, beats.length - 1)], dur }));
  const Wrap = React.useMemo(() => {
    const targets = [t0, t1, t2];
    const W: React.FC<SceneWrapProps> = (p) => <ZoomThroughWrap {...p} target={targets[p.index]} dur={12} />;
    return W;
  }, [t0, t1, t2]);
  return (
    <>
      <SceneTrack beats={labBeats} starts={[0, 28, 66]} renderScene={(i) => <ZoomCard {...scenes[i]} />} Wrap={Wrap} />
      <Tag>
        {scenes[0].text}: {t0 ? "dive" : "cut"} · {scenes[1].text}: {t1 ? "dive" : "cut"}
      </Tag>
    </>
  );
};

/** lock → shield → key → bolt, 20 frames each step. */
const ICON_CHAIN = ["lock", "shield", "key", "bolt"];
const IconSlot: React.FC<SlotProps> = () => (
  <>
    {ICON_CHAIN.slice(1).map((to, i) => (
      <Sequence key={to} from={i * 28} durationInFrames={i === ICON_CHAIN.length - 2 ? SLOT - i * 28 : 28} layout="none">
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <IconMorph from={ICON_CHAIN[i]} to={to} color={LAB.accent2} strokeWidth={1.6} start={4} dur={20} size={640} />
        </AbsoluteFill>
      </Sequence>
    ))}
    <Tag>{ICON_CHAIN.join(" → ")}</Tag>
  </>
);

/** Poster's scenes as tiles: bento (lands over 36 frames), then strip. */
const RecapSlot: React.FC<SlotProps> = ({ scenes, seed, formatPack }) => {
  const look = React.useMemo(() => poster.deriveLook(seed), [seed]);
  const beats = React.useMemo(() => planBeats(scenes, { salt: poster.kindSalt(look), formatPack }), [scenes, look, formatPack]);
  const starts = beats.reduce<number[]>((a, b, i) => [...a, i === 0 ? 0 : a[i - 1] + beats[i - 1].dur], []);
  const renderScene = (i: number) => {
    const Scene = poster.scenes[beats[i].kind];
    const sc = look.schemes[(look.offset + i) % look.schemes.length];
    return (
      <AbsoluteFill style={{ background: sc.ground }}>
        <Scene beat={beats[i]} look={look} enterAt={0} />
      </AbsoluteFill>
    );
  };
  const grid = { beats, starts, renderScene, gap: 18, radius: 22, ground: LAB.ground };
  return (
    <>
      <Sequence durationInFrames={50} layout="none">
        <RecapGrid {...grid} at={0} dur={36} layout="bento" />
      </Sequence>
      <Sequence from={50} durationInFrames={40} layout="none">
        <RecapGrid {...grid} at={0} dur={30} layout="strip" />
      </Sequence>
      <Tag>poster, {beats.length} scenes</Tag>
    </>
  );
};

export const SLOTS: { name: string; Comp: React.FC<SlotProps> }[] = [
  { name: "voice", Comp: VoiceSlot },
  { name: "particle morph", Comp: MorphSlot },
  { name: "zoom-through", Comp: ZoomSlot },
  { name: "icon morph", Comp: IconSlot },
  { name: "recap grid", Comp: RecapSlot },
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
              <Comp beats={beats} seed={seed} scenes={scenes} formatPack={formatPack} />
              <div style={{ position: "absolute", right: 60, top: 60, font: "700 34px/1.2 sans-serif", color: LAB.ink }}>{name}</div>
            </AbsoluteFill>
          </Sequence>
        ))}
      </AbsoluteFill>
    </VoiceProvider>
  );
};
