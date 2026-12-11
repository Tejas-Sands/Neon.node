// engine/fx — effects shared by every motion style. Each takes the calling
// style's colours, faces and timing as props; none has a look of its own.
// Effects print only the strings they are given (grounding).
export { smoothLevels } from "./levels";
export { VoiceProvider, useVoiceLevel } from "./voice";
export { assignTargets, morphPoint } from "./particles";
export { ParticleMorph, type ParticleMorphProps } from "./ParticleMorph";
export { baselineOf, COUNTER_GLYPHS, enclosedHole, holes, pickCounterGlyph, pickInkCircle, type Circle } from "./counter";
export { findCounter, useCounterTarget, ZoomThroughWrap, type CounterSpec, type CounterTarget } from "./ZoomThrough";
export { iconStarts, lerpPolyline, resampleIcon } from "./iconPath";
export { IconMorph, type IconMorphProps } from "./IconMorph";
export { recapCells, recapOrder, type Cell, type RecapLayout } from "./recap";
export { RecapGrid, settledFrame, type RecapGridProps } from "./RecapGrid";
export { breathAt } from "./breath";
export { Breathe } from "./Breathe";
export { WindowRevealWrap, type HeadlineLayout } from "./WindowReveal";
export { flapSpec, SplitFlap, splitFlapLockAt, type FlapSpec, type SplitFlapProps } from "./SplitFlap";
export { Odometer, type OdometerProps } from "./Odometer";
export { Scramble, type ScrambleProps } from "./Scramble";
export { ParticleObject, type ObjectKind } from "./ParticleObject";
