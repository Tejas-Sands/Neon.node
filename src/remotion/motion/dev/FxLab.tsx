// ============================================================================
// dev/FxLab.tsx — a gallery of the shared effects (engine/fx), one effect per
// 90-frame slot, run on a fixture's real beat content. Dev only: rendered by
//   node scripts/motion-shots.mjs --entry fxlab --fixture <f> --frames dense
// Each effect task appends its slot to SLOTS.
// ============================================================================
import React from "react";
import { AbsoluteFill, continueRender, delayRender, Sequence, useCurrentFrame } from "remotion";
import { Breathe, breathAt, IconMorph, Odometer, ParticleObject, Scramble, SplitFlap, WindowRevealWrap, type ObjectKind, ParticleMorph, pickCounterGlyph, RecapGrid, useCounterTarget, useVoiceLevel, VoiceProvider, ZoomThroughWrap } from "../engine/fx";
import { face, faceCss, type FaceKey } from "../engine/fonts";
import { SceneTrack, type SceneWrapProps } from "../engine/SceneTrack";
import { planBeats } from "../engine/plan";
import type { Beat, SceneData, Word } from "../engine/types";
import { COLUMN_W } from "../engine/safe";
import { fitLines } from "../engine/text";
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
  subtitles: Word[];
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

const BREATHE_FACE: FaceKey = "Sora-400";

/** The first spoken words (or, with no subtitles, the longest headline on an
 * even synthetic beat), fitted to 3 lines; each word swells as it is said.
 * The tag reports the browser's line widths with every word fully swollen
 * against plain: they must match. */
const BreatheSlot: React.FC<SlotProps> = ({ beats, subtitles }) => {
  const t = useCurrentFrame() / 30;
  const words: Word[] = React.useMemo(() => {
    const spoken = subtitles.filter((w) => w.start < 2.4).slice(0, 10);
    if (spoken.length) return spoken;
    const head = [...beats].sort((a, b) => b.content.head.length - a.content.head.length)[0]?.content.head ?? "";
    return head.split(/\s+/).filter(Boolean).map((text, i) => ({ text, start: 0.3 + i * 0.25, end: 0.52 + i * 0.25 }));
  }, [beats, subtitles]);
  const fc = face(BREATHE_FACE);
  const fit = fitLines(words.map((w) => w.text).join(" "), fc.m, { maxW: COLUMN_W, base: 130, maxLines: 3 });
  const lineWords = fit.lines.reduce<{ at: number; out: number[][] }>(
    (acc, line) => {
      const n = line.split(" ").length;
      acc.out.push(Array.from({ length: n }, (_, j) => acc.at + j));
      acc.at += n;
      return acc;
    },
    { at: 0, out: [] },
  ).out;
  const plain = React.useRef<HTMLDivElement>(null);
  const swollen = React.useRef<HTMLDivElement>(null);
  const [handle] = React.useState(() => delayRender("breathe: measure widths"));
  const [report, setReport] = React.useState("");
  React.useEffect(() => {
    fc.ready.then(() => {
      const widths = (el: HTMLDivElement | null) => Array.from(el?.children ?? []).map((c) => c.getBoundingClientRect().width.toFixed(2));
      const a = widths(plain.current);
      const b = widths(swollen.current);
      setReport(a.join() === b.join() ? `widths identical (${a.join(", ")})` : `WIDTHS DIFFER: ${a.join(", ")} vs ${b.join(", ")}`);
      continueRender(handle);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lineStyle: React.CSSProperties = { whiteSpace: "nowrap", fontSize: fit.size, lineHeight: 1.15, ...faceCss(fc) };
  const measure = (amount: number | null, ref: React.RefObject<HTMLDivElement | null>) => (
    <div ref={ref} style={{ position: "absolute", left: 0, top: 0, visibility: "hidden" }}>
      {fit.lines.map((line, i) => (
        <div key={i} style={{ ...lineStyle, display: "inline-block" }}>
          {amount === null ? line : <Breathe amount={amount}>{line}</Breathe>}
        </div>
      ))}
    </div>
  );
  return (
    <>
      {measure(null, plain)}
      {measure(1, swollen)}
      <AbsoluteFill style={{ justifyContent: "center", paddingLeft: 90, color: LAB.ink }}>
        {lineWords.map((ids, i) => (
          <div key={i} style={lineStyle}>
            {ids.map((k, j) => (
              <React.Fragment key={k}>
                {j > 0 && " "}
                <Breathe amount={words[k] ? breathAt(t, words[k]) : 0}>{words[k]?.text}</Breathe>
              </React.Fragment>
            ))}
          </div>
        ))}
      </AbsoluteFill>
      <Tag>{report}</Tag>
    </>
  );
};

const WINDOW_FACE: FaceKey = "Anton-400";

/** The hero headline, fitted big and left-aligned; at frame 40 its letters
 * become windows onto the next scene (a gradient card) and grow over 24
 * frames. */
const WindowSlot: React.FC<SlotProps> = ({ beats }) => {
  const fc = face(WINDOW_FACE);
  const head = beats[0]?.content.head ?? "";
  const next = beats[1]?.content.kicker || beats[1]?.content.head || "";
  const fit = fitLines(head, fc.m, { maxW: COLUMN_W, base: 300, maxLines: 2 });
  const lineHeight = Math.round(fit.size * 1.05);
  const layout = { lines: fit.lines, face: WINDOW_FACE, size: fit.size, lineHeight, box: { x: 90, y: 960 - (fit.lines.length * lineHeight) / 2 } };
  const labBeats = [40, 50].map((dur, i) => ({ ...beats[Math.min(i, beats.length - 1)], dur }));
  const Wrap = React.useMemo(() => {
    const W: React.FC<SceneWrapProps> = (p) => <WindowRevealWrap {...p} {...layout} dur={24} />;
    return W;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(layout)]);
  const renderScene = (i: number) =>
    i === 0 ? (
      <AbsoluteFill style={{ background: LAB.ground }}>
        {fit.lines.map((line, k) => (
          <div
            key={k}
            style={{ position: "absolute", left: layout.box.x, top: layout.box.y + k * lineHeight, height: lineHeight, lineHeight: `${lineHeight}px`, fontSize: fit.size, whiteSpace: "nowrap", color: LAB.ink, ...faceCss(fc) }}
          >
            {line}
          </div>
        ))}
      </AbsoluteFill>
    ) : (
      <AbsoluteFill style={{ background: `linear-gradient(135deg, ${LAB.accent}, ${LAB.accent2})`, alignItems: "center", justifyContent: "center" }}>
        <div style={{ fontSize: 120, color: LAB.ground, whiteSpace: "nowrap", ...faceCss(fc) }}>{next}</div>
      </AbsoluteFill>
    );
  return (
    <>
      <SceneTrack beats={labBeats} starts={[0, 40]} renderScene={renderScene} tail={24} Wrap={Wrap} />
      <Tag>{head} → windows → {next}</Tag>
    </>
  );
};

/** The fixture's number beats (prefix/number/suffix), in plan order. */
const numBeats = (beats: Beat[]) => beats.filter((b) => b.content.num).map((b) => b.content.num!);
const NO_NUMBER = { prefix: "", number: "0", suffix: "", rest: "" };

/** Two number beats on split-flap cards, 45 frames each. */
const FlapSlot: React.FC<SlotProps> = ({ beats }) => {
  const nums = numBeats(beats);
  return (
    <>
      {[0, 1].map((i) => (
        <Sequence key={i} from={i * 45} durationInFrames={45} layout="none">
          <AbsoluteFill style={{ justifyContent: "center", paddingLeft: 90 }}>
            <SplitFlap num={nums[i] ?? NO_NUMBER} face="Anton-400" maxW={COLUMN_W} maxH={420} bg={LAB.ink} fg={LAB.ground} ground={LAB.ground} unitColor={LAB.accent} at={0} dur={45} />
          </AbsoluteFill>
        </Sequence>
      ))}
      <Tag>{nums.slice(0, 2).map((n) => n.prefix + n.number + n.suffix).join(" · ")}</Tag>
    </>
  );
};

/** Every number string of the fixture on odometer wheels, one per row. */
const OdometerSlot: React.FC<SlotProps> = ({ beats }) => {
  const rows = numberStrings(beats).slice(0, 3);
  return (
    <>
      <AbsoluteFill style={{ justifyContent: "center", paddingLeft: 90, gap: 40 }}>
        {rows.map((t, i) => (
          <Odometer key={i} text={t} face="DMSerifDisplay-400" size={170} color={LAB.ink} at={4 + i * 6} settle={40 + i * 6} lh={1.1} />
        ))}
      </AbsoluteFill>
      <Tag>{rows.join(" · ")}</Tag>
    </>
  );
};

/** Two number beats scrambling and locking, 45 frames each. */
const ScrambleSlot: React.FC<SlotProps> = ({ beats }) => {
  const nums = numBeats(beats);
  return (
    <>
      {[0, 1].map((i) => (
        <Sequence key={i} from={i * 45} durationInFrames={45} layout="none">
          <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
            <Scramble parts={nums[i] ?? NO_NUMBER} at={0} settle={12} face="SpaceGrotesk-600" ink={LAB.ink} accent={LAB.accent2} />
          </AbsoluteFill>
        </Sequence>
      ))}
      <Tag>{nums.slice(0, 2).map((n) => n.prefix + n.number + n.suffix).join(" · ")}</Tag>
    </>
  );
};

/** The five object kinds spinning; they burst apart over the last 25 frames. */
const OBJECTS: ObjectKind[] = ["torus", "sphere", "helix", "rings", "lattice"];
const ObjectSlot: React.FC<SlotProps> = () => {
  const f = useCurrentFrame();
  const burst = Math.max(0, (f - 65) / 25);
  return (
    <>
      {OBJECTS.map((kind, i) => (
        <ParticleObject key={kind} kind={kind} accent={LAB.accent2} ink={LAB.ink} alert={LAB.accent} size={340} cx={i % 2 ? 760 : 320} cy={420 + i * 280} burst={burst} count={900} />
      ))}
      <Tag>{OBJECTS.join(" · ")}</Tag>
    </>
  );
};

export const SLOTS: { name: string; Comp: React.FC<SlotProps> }[] = [
  { name: "voice", Comp: VoiceSlot },
  { name: "particle morph", Comp: MorphSlot },
  { name: "zoom-through", Comp: ZoomSlot },
  { name: "icon morph", Comp: IconSlot },
  { name: "recap grid", Comp: RecapSlot },
  { name: "breathe", Comp: BreatheSlot },
  { name: "window reveal", Comp: WindowSlot },
  { name: "split-flap", Comp: FlapSlot },
  { name: "odometer", Comp: OdometerSlot },
  { name: "scramble", Comp: ScrambleSlot },
  { name: "particle object", Comp: ObjectSlot },
];

export const FxLab: React.FC<{ scenes: SceneData[]; seed: number; formatPack?: string; subtitles?: Word[]; voiceoverSrc?: string }> = ({
  scenes,
  seed,
  formatPack,
  subtitles = [],
  voiceoverSrc,
}) => {
  const beats = React.useMemo(() => planBeats(scenes, { salt: 0, formatPack }), [scenes, formatPack]);
  return (
    <VoiceProvider src={voiceoverSrc}>
      <AbsoluteFill style={{ background: LAB.ground }}>
        {SLOTS.map(({ name, Comp }, i) => (
          <Sequence key={name} from={i * SLOT} durationInFrames={SLOT} layout="none">
            <AbsoluteFill>
              <Comp beats={beats} seed={seed} scenes={scenes} formatPack={formatPack} subtitles={subtitles} />
              <div style={{ position: "absolute", right: 60, top: 60, font: "700 34px/1.2 sans-serif", color: LAB.ink }}>{name}</div>
            </AbsoluteFill>
          </Sequence>
        ))}
      </AbsoluteFill>
    </VoiceProvider>
  );
};
