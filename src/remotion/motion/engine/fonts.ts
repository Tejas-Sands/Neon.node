// motion/engine/fonts.ts — lazy font loading for the motion styles.
//
// face(key) loads ONE family at ONE real weight (latin subset) the first time
// a style asks for it and returns the CSS family, the weight to set, and the
// measured metrics the line fitter needs. Nothing is fetched for faces a
// video's look did not pick, and legacy renders — which reach this module
// only through Main.tsx's import graph — never call face() at all.
//
// The loader table must list every module named in faces.ts
// (scripts/check-motion.ts "styles" checks it).
import { loadFont as BarlowCondensed } from "@remotion/google-fonts/BarlowCondensed";
import { loadFont as SairaCondensed } from "@remotion/google-fonts/SairaCondensed";
import { loadFont as BigShoulders } from "@remotion/google-fonts/BigShoulders";
import { loadFont as Oswald } from "@remotion/google-fonts/Oswald";
import { loadFont as ChakraPetch } from "@remotion/google-fonts/ChakraPetch";
import { loadFont as Teko } from "@remotion/google-fonts/Teko";
import { loadFont as IBMPlexMono } from "@remotion/google-fonts/IBMPlexMono";
import { loadFont as RedHatMono } from "@remotion/google-fonts/RedHatMono";
import { loadFont as MartianMono } from "@remotion/google-fonts/MartianMono";
import { loadFont as ShareTechMono } from "@remotion/google-fonts/ShareTechMono";
import { loadFont as JetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as ArchitectsDaughter } from "@remotion/google-fonts/ArchitectsDaughter";
import { loadFont as Fraunces } from "@remotion/google-fonts/Fraunces";
import { loadFont as PlayfairDisplay } from "@remotion/google-fonts/PlayfairDisplay";
import { loadFont as DMSerifDisplay } from "@remotion/google-fonts/DMSerifDisplay";
import { loadFont as InstrumentSerif } from "@remotion/google-fonts/InstrumentSerif";
import { loadFont as BodoniModa } from "@remotion/google-fonts/BodoniModa";
import { loadFont as Gloock } from "@remotion/google-fonts/Gloock";
import { loadFont as YoungSerif } from "@remotion/google-fonts/YoungSerif";
import { loadFont as Newsreader } from "@remotion/google-fonts/Newsreader";
import { loadFont as SourceSerif4 } from "@remotion/google-fonts/SourceSerif4";
import { loadFont as IBMPlexSerif } from "@remotion/google-fonts/IBMPlexSerif";
import { loadFont as LibreCaslonText } from "@remotion/google-fonts/LibreCaslonText";
import { loadFont as Bitter } from "@remotion/google-fonts/Bitter";
import { loadFont as SpecialElite } from "@remotion/google-fonts/SpecialElite";
import { loadFont as CourierPrime } from "@remotion/google-fonts/CourierPrime";
import { loadFont as SpaceMono } from "@remotion/google-fonts/SpaceMono";
import { loadFont as Caveat } from "@remotion/google-fonts/Caveat";
import { loadFont as ArchivoBlack } from "@remotion/google-fonts/ArchivoBlack";
import { loadFont as Anton } from "@remotion/google-fonts/Anton";
import { loadFont as BebasNeue } from "@remotion/google-fonts/BebasNeue";
import { loadFont as LeagueGothic } from "@remotion/google-fonts/LeagueGothic";
import { loadFont as Syne } from "@remotion/google-fonts/Syne";
import { loadFont as Unbounded } from "@remotion/google-fonts/Unbounded";
import { loadFont as DelaGothicOne } from "@remotion/google-fonts/DelaGothicOne";
import { loadFont as Archivo } from "@remotion/google-fonts/Archivo";
import { loadFont as InterTight } from "@remotion/google-fonts/InterTight";
import { loadFont as SpaceGrotesk } from "@remotion/google-fonts/SpaceGrotesk";
import { loadFont as HankenGrotesk } from "@remotion/google-fonts/HankenGrotesk";
import { loadFont as Epilogue } from "@remotion/google-fonts/Epilogue";
import { loadFont as VT323 } from "@remotion/google-fonts/VT323";
import { loadFont as PixelifySans } from "@remotion/google-fonts/PixelifySans";
import { loadFont as Silkscreen } from "@remotion/google-fonts/Silkscreen";
import { loadFont as Jersey10 } from "@remotion/google-fonts/Jersey10";
import { loadFont as Doto } from "@remotion/google-fonts/Doto";
import { loadFont as FiraCode } from "@remotion/google-fonts/FiraCode";
import { loadFont as DMMono } from "@remotion/google-fonts/DMMono";
import { loadFont as PlusJakartaSans } from "@remotion/google-fonts/PlusJakartaSans";
import { loadFont as Manrope } from "@remotion/google-fonts/Manrope";
import { loadFont as Outfit } from "@remotion/google-fonts/Outfit";
import { loadFont as Sora } from "@remotion/google-fonts/Sora";
import { loadFont as Figtree } from "@remotion/google-fonts/Figtree";
import { loadFont as Urbanist } from "@remotion/google-fonts/Urbanist";
import { loadFont as Onest } from "@remotion/google-fonts/Onest";
import { loadFont as Geist } from "@remotion/google-fonts/Geist";
import { loadFont as GeistMono } from "@remotion/google-fonts/GeistMono";
import { loadFont as TiltNeon } from "@remotion/google-fonts/TiltNeon";
import { loadFont as Comfortaa } from "@remotion/google-fonts/Comfortaa";
import { loadFont as Quicksand } from "@remotion/google-fonts/Quicksand";
import { loadFont as Nunito } from "@remotion/google-fonts/Nunito";
import { loadFont as PermanentMarker } from "@remotion/google-fonts/PermanentMarker";
import { loadFont as Kalam } from "@remotion/google-fonts/Kalam";
import { loadFont as CaveatBrush } from "@remotion/google-fonts/CaveatBrush";
import { loadFont as PatrickHand } from "@remotion/google-fonts/PatrickHand";
import { loadFont as GochiHand } from "@remotion/google-fonts/GochiHand";
import { loadFont as Overpass } from "@remotion/google-fonts/Overpass";
import { loadFont as RedHatDisplay } from "@remotion/google-fonts/RedHatDisplay";
import { loadFont as PublicSans } from "@remotion/google-fonts/PublicSans";
import { loadFont as AtkinsonHyperlegible } from "@remotion/google-fonts/AtkinsonHyperlegible";
import { loadFont as Lexend } from "@remotion/google-fonts/Lexend";
import { loadFont as Fredoka } from "@remotion/google-fonts/Fredoka";
import { loadFont as Rubik } from "@remotion/google-fonts/Rubik";
import { loadFont as Tiny5 } from "@remotion/google-fonts/Tiny5";
import { loadFont as PressStart2P } from "@remotion/google-fonts/PressStart2P";
import { loadFont as RubikMonoOne } from "@remotion/google-fonts/RubikMonoOne";
import { loadFont as Bangers } from "@remotion/google-fonts/Bangers";
import { loadFont as LuckiestGuy } from "@remotion/google-fonts/LuckiestGuy";
import { loadFont as ComicNeue } from "@remotion/google-fonts/ComicNeue";
import { loadFont as BowlbyOne } from "@remotion/google-fonts/BowlbyOne";
import { loadFont as Michroma } from "@remotion/google-fonts/Michroma";
import { loadFont as KronaOne } from "@remotion/google-fonts/KronaOne";
import { loadFont as LeagueSpartan } from "@remotion/google-fonts/LeagueSpartan";
import { loadFont as Jost } from "@remotion/google-fonts/Jost";
import { loadFont as BagelFatOne } from "@remotion/google-fonts/BagelFatOne";
import { loadFont as DynaPuff } from "@remotion/google-fonts/DynaPuff";
import { loadFont as TitanOne } from "@remotion/google-fonts/TitanOne";
import { loadFont as LilitaOne } from "@remotion/google-fonts/LilitaOne";
import { loadFont as Gabarito } from "@remotion/google-fonts/Gabarito";
import { loadFont as Limelight } from "@remotion/google-fonts/Limelight";
import { loadFont as Righteous } from "@remotion/google-fonts/Righteous";
import { loadFont as JosefinSans } from "@remotion/google-fonts/JosefinSans";
import { loadFont as Tektur } from "@remotion/google-fonts/Tektur";
import { loadFont as IBMPlexSans } from "@remotion/google-fonts/IBMPlexSans";
import { cancelRender, continueRender, delayRender } from "remotion";
import { FACES, type FaceKey } from "./faces";
import { metricsOf, type FaceMetrics } from "./text";

export type { FaceKey } from "./faces";

type Loader = (
  style: "normal" | "italic",
  options: { weights: string[]; subsets: string[] },
) => { fontFamily: string; fonts: Record<string, Record<string, Record<string, string>>>; waitUntilDone: () => Promise<unknown> };

const LOADERS = {
  BarlowCondensed,
  SairaCondensed,
  BigShoulders,
  Oswald,
  ChakraPetch,
  Teko,
  IBMPlexMono,
  RedHatMono,
  MartianMono,
  ShareTechMono,
  JetBrainsMono,
  ArchitectsDaughter,
  Fraunces,
  PlayfairDisplay,
  DMSerifDisplay,
  InstrumentSerif,
  BodoniModa,
  Gloock,
  YoungSerif,
  Newsreader,
  SourceSerif4,
  IBMPlexSerif,
  LibreCaslonText,
  Bitter,
  SpecialElite,
  CourierPrime,
  SpaceMono,
  Caveat,
  ArchivoBlack,
  Anton,
  BebasNeue,
  LeagueGothic,
  Syne,
  Unbounded,
  DelaGothicOne,
  Archivo,
  InterTight,
  SpaceGrotesk,
  HankenGrotesk,
  Epilogue,
  VT323,
  PixelifySans,
  Silkscreen,
  Jersey10,
  Doto,
  FiraCode,
  DMMono,
  PlusJakartaSans,
  Manrope,
  Outfit,
  Sora,
  Figtree,
  Urbanist,
  Onest,
  Geist,
  GeistMono,
  TiltNeon,
  Comfortaa,
  Quicksand,
  Nunito,
  PermanentMarker,
  Kalam,
  CaveatBrush,
  PatrickHand,
  GochiHand,
  Overpass,
  RedHatDisplay,
  PublicSans,
  AtkinsonHyperlegible,
  Lexend,
  Fredoka,
  Rubik,
  Tiny5,
  PressStart2P,
  RubikMonoOne,
  Bangers,
  LuckiestGuy,
  ComicNeue,
  BowlbyOne,
  Michroma,
  KronaOne,
  LeagueSpartan,
  Jost,
  BagelFatOne,
  DynaPuff,
  TitanOne,
  LilitaOne,
  Gabarito,
  Limelight,
  Righteous,
  JosefinSans,
  Tektur,
  IBMPlexSans,
} as unknown as Record<string, Loader>;

export interface Face {
  key: FaceKey;
  /** CSS font-family. */
  family: string;
  /** The only weight loaded for this face — always set it explicitly. */
  weight: number;
  style: "normal" | "italic";
  /** Measured metrics for engine/text.ts. */
  m: FaceMetrics;
  /** Resolves once the font files are loaded (never rejects; a failed font
   * fails the render through the loader itself). Canvas effects wait on it
   * before measuring or drawing text: CSS text needs no wait. */
  ready: Promise<void>;
  /** The face's whole weight range, when one file holds every weight. */
  range: { url: string; min: number; max: number } | null;
}

/** The weights of a family that ships them all in the file already loaded. */
function rangeOf(files: Record<string, Record<string, string>>, weight: number): Face["range"] {
  const all = Object.keys(files).map(Number).sort((a, b) => a - b);
  const url = files[String(weight)]?.latin;
  return url && all.length > 1 && all.every((w) => files[String(w)].latin === url) ? { url, min: all[0], max: all[all.length - 1] } : null;
}

const cache = new Map<FaceKey, Face>();

export function face(key: FaceKey): Face {
  const hit = cache.get(key);
  if (hit) return hit;
  const spec = FACES[key];
  const load = LOADERS[spec.module];
  if (!load) throw new Error(`fonts.ts has no loader for "${spec.module}"`);
  const style = spec.italic ? "italic" : "normal";
  const { fontFamily, fonts, waitUntilDone } = load(style, { weights: [String(spec.weight)], subsets: ["latin"] });
  const ready = waitUntilDone().then(
    () => undefined,
    () => undefined,
  );
  const out: Face = { key, family: fontFamily, weight: spec.weight, style, m: metricsOf(key), ready, range: rangeOf(fonts[style], spec.weight) };
  cache.set(key, out);
  return out;
}

const stretched = new Map<FaceKey, string>();

/** The CSS family of a face registered over its whole weight range, so its
 * weight can be animated. Holds the render until it is loaded. Only for a
 * face whose `range` is not null. */
export function flexFamily(f: Face): string {
  const hit = stretched.get(f.key);
  if (hit) return hit;
  const { url, min, max } = f.range!;
  const family = `${f.family} Flex`;
  stretched.set(f.key, family);
  const handle = delayRender(`stretchable ${f.key}`);
  new FontFace(family, `url(${url}) format("woff2")`, { weight: `${min} ${max}`, style: f.style })
    .load()
    .then((loaded) => {
      document.fonts.add(loaded);
      continueRender(handle);
    })
    .catch((e) => cancelRender(e));
  return family;
}

/** Resolves once every face asked for so far is loaded: DOM text can then be
 * measured. */
export const facesReady = (): Promise<unknown> => Promise.all([...cache.values()].map((f) => f.ready));

/** CSS for a face: family, weight and style in one spread. */
export const faceCss = (f: Face): { fontFamily: string; fontWeight: number; fontStyle: "normal" | "italic" } => ({
  fontFamily: f.family,
  fontWeight: f.weight,
  fontStyle: f.style,
});

export const LOADER_MODULES = Object.keys(LOADERS);
