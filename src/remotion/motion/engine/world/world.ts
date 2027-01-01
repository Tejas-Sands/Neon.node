// motion/engine/world/world.ts — what a world style brings.
//
// The first sixteen styles each carry their own ~900-line scene file. A world
// style doesn't: world/scenes.tsx lays every beat out once (fitting, room for
// objects, grounding, timing) and asks the world for the things that make it a
// world — its surfaces, how things arrive, its bars, marks and backdrops. A
// world that wants a beat of its own overrides that one scene (index.ts).
import type React from "react";
import type { Beat, BeatKind } from "../types";
import type { Fitted, Role, TypeLook } from "./type";

export interface WorldLook extends TypeLook {
  /** Planner salt and per-scene tie-breaks. */
  kindSalt: number;
  /** Mild per-video scale on display type. */
  typeScale: number;
}

/** What a panel is for. "option" is drawn alike for every option. */
export type Tone = "main" | "alt" | "row" | "option" | "quote" | "button" | "letter";
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Target extends Box {
  at: number;
}

export interface PanelProps<L> {
  look: L;
  w: number;
  h: number;
  tone: Tone;
  /** Scene index, and which panel of the scene this is. */
  i: number;
  j: number;
  f: number;
  /** Frame it starts to arrive. */
  at: number;
  /** Frames it is pressed or struck on. */
  hits: number[];
  /** Words for the panel's own label, when the world is `titled`. */
  title: Fitted | null;
  alert: boolean;
  children: React.ReactNode;
}

export interface BarProps<L> {
  look: L;
  w: number;
  h: number;
  /** Share of this box that is filled at frame f, 0..1. */
  g: number;
  f: number;
  i: number;
  j: number;
  vertical: boolean;
  leader: boolean;
  /** A meter's whole track is drawn; a chart bar's is not. */
  track: boolean;
}

export interface World<L extends WorldLook> {
  /** Frames: a beat of the style's rhythm, a stagger, an arrival. */
  U: number;
  STAG: number;
  ENTER: number;
  align: "left" | "center";
  /** Kinds whose headline stands on the ground with no panel. */
  bare: readonly BeatKind[];
  /** Panel padding; `title` is the extra height a titled panel needs. */
  pad: { x: number; y: number; title: number };
  /** Labels are part of the panel (a window's title bar), not tags. */
  titled?: boolean;
  /** Height of a tag above a panel, and the gap under it (may be negative). */
  tag: { h: number; gap: number; size: number };
  /** Chart bars stand in columns or run along rows; versus panels share the
   * column's width or step across it. */
  bars: "columns" | "rows";
  versus: "stack" | "stagger";
  /** Type on the ground of scene i, and its quieter voice. */
  ink: (look: L, i: number) => string;
  soft: (look: L, i: number) => string;
  /** Type on a panel. */
  on: (look: L, tone: Tone, i: number, j: number) => string;
  /** CSS of something arriving from frame `at`: hidden before it, {} at rest. */
  enter: (look: L, f: number, at: number, j: number) => React.CSSProperties;
  /** CSS of one line of type arriving. */
  line: (look: L, f: number, at: number, j: number) => React.CSSProperties;
  /** Paint on display type that stands on the ground (never its size). */
  big?: (look: L, size: number, i: number) => React.CSSProperties;
  /** Paint behind or on a key word. */
  keyCss: (look: L, size: number, i: number) => React.CSSProperties;
  Tag: React.FC<{ look: L; label: Fitted; i: number; f: number; at: number; alert: boolean }>;
  Panel: React.FC<PanelProps<L>>;
  Bar: React.FC<BarProps<L>>;
  /** An ordinal or option letter in a size x size box. */
  Mark: React.FC<{ look: L; text: string; size: number; i: number; j: number; tone: Tone }>;
  /** The VS mark, centred in a size x size box. */
  Vs: React.FC<{ look: L; size: number; i: number; f: number; at: number }>;
  /** Scenery behind a scene's words; `focus` is the block it may play to. */
  Behind?: React.FC<{ look: L; beat: Beat; f: number; at: number; focus: Box }>;
  /** Something that visits the scene's parts as they arrive. */
  Over?: React.FC<{ look: L; beat: Beat; f: number; at: number; targets: Target[] }>;
}

export const spec = (face: TypeLook["type"][Role]["face"], lh: number, track = 0, upper = false) => ({ face, lh, track, upper });
