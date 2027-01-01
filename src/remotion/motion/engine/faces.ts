// motion/engine/faces.ts — every typeface a motion style may use.
//
// Pure data (no imports) so scripts can read it. A face is one family at one
// real weight; styles refer to it by key and never hardcode a family or a
// weight (Chrome synthesizes missing weights — faux bold reads cheap).
// `family` is the name @remotion/google-fonts registers.
//
// Adding a face: add the line here, add its loader to fonts.ts, then run
//   python3 scripts/measure-fonts.py
// which regenerates fontMetrics.ts (real letter widths for the line fitter).
export interface FaceSpec {
  module: string;
  family: string;
  weight: number;
  italic: boolean;
}

const f = (module: string, family: string, weight: number, italic = false): FaceSpec => ({ module, family, weight, italic });

export const FACES = {
  // --- Blueprint: condensed engineering display + drafting mono + hand note
  "BarlowCondensed-700": f("BarlowCondensed", "Barlow Condensed", 700),
  "SairaCondensed-700": f("SairaCondensed", "Saira Condensed", 700),
  "BigShoulders-800": f("BigShoulders", "Big Shoulders", 800),
  "Oswald-600": f("Oswald", "Oswald", 600),
  "ChakraPetch-700": f("ChakraPetch", "Chakra Petch", 700),
  "Teko-600": f("Teko", "Teko", 600),
  "IBMPlexMono-500": f("IBMPlexMono", "IBM Plex Mono", 500),
  "RedHatMono-500": f("RedHatMono", "Red Hat Mono", 500),
  "MartianMono-500": f("MartianMono", "Martian Mono", 500),
  "ShareTechMono-400": f("ShareTechMono", "Share Tech Mono", 400),
  "JetBrainsMono-500": f("JetBrainsMono", "JetBrains Mono", 500),
  "ArchitectsDaughter-400": f("ArchitectsDaughter", "Architects Daughter", 400),

  // --- Paper: editorial display serif + text serif (+ italic) + typewriter + pen
  "Fraunces-900": f("Fraunces", "Fraunces", 900),
  "PlayfairDisplay-800": f("PlayfairDisplay", "Playfair Display", 800),
  "DMSerifDisplay-400": f("DMSerifDisplay", "DM Serif Display", 400),
  "InstrumentSerif-400": f("InstrumentSerif", "Instrument Serif", 400),
  "InstrumentSerif-400i": f("InstrumentSerif", "Instrument Serif", 400, true),
  "BodoniModa-800": f("BodoniModa", "Bodoni Moda", 800),
  "Gloock-400": f("Gloock", "Gloock", 400),
  "YoungSerif-400": f("YoungSerif", "Young Serif", 400),
  "Newsreader-500": f("Newsreader", "Newsreader", 500),
  "Newsreader-500i": f("Newsreader", "Newsreader", 500, true),
  "SourceSerif4-500": f("SourceSerif4", "Source Serif Four", 500),
  "SourceSerif4-500i": f("SourceSerif4", "Source Serif Four", 500, true),
  "IBMPlexSerif-500": f("IBMPlexSerif", "IBM Plex Serif", 500),
  "IBMPlexSerif-500i": f("IBMPlexSerif", "IBM Plex Serif", 500, true),
  "LibreCaslonText-400": f("LibreCaslonText", "Libre Caslon Text", 400),
  "LibreCaslonText-400i": f("LibreCaslonText", "Libre Caslon Text", 400, true),
  "Bitter-500": f("Bitter", "Bitter", 500),
  "Bitter-500i": f("Bitter", "Bitter", 500, true),
  "SpecialElite-400": f("SpecialElite", "Special Elite", 400),
  "CourierPrime-700": f("CourierPrime", "Courier Prime", 700),
  "SpaceMono-400": f("SpaceMono", "Space Mono", 400),
  "Caveat-700": f("Caveat", "Caveat", 700),

  // --- Poster: heavy display + grotesque text
  "ArchivoBlack-400": f("ArchivoBlack", "Archivo Black", 400),
  "Anton-400": f("Anton", "Anton", 400),
  "BebasNeue-400": f("BebasNeue", "Bebas Neue", 400),
  "BigShoulders-900": f("BigShoulders", "Big Shoulders", 900),
  "LeagueGothic-400": f("LeagueGothic", "League Gothic", 400),
  "Syne-800": f("Syne", "Syne", 800),
  "Syne-600": f("Syne", "Syne", 600),
  "Unbounded-900": f("Unbounded", "Unbounded", 900),
  "DelaGothicOne-400": f("DelaGothicOne", "Dela Gothic One", 400),
  "Archivo-600": f("Archivo", "Archivo", 600),
  "InterTight-600": f("InterTight", "Inter Tight", 600),
  "SpaceGrotesk-600": f("SpaceGrotesk", "Space Grotesk", 600),
  "HankenGrotesk-600": f("HankenGrotesk", "Hanken Grotesk", 600),
  "Epilogue-600": f("Epilogue", "Epilogue", 600),

  // --- Terminal: pixel / CRT display + code mono
  "VT323-400": f("VT323", "VTThreeTwoThree", 400),
  "PixelifySans-700": f("PixelifySans", "Pixelify Sans", 700),
  "Silkscreen-700": f("Silkscreen", "Silkscreen", 700),
  "JetBrainsMono-800": f("JetBrainsMono", "JetBrains Mono", 800),
  "IBMPlexMono-700": f("IBMPlexMono", "IBM Plex Mono", 700),
  "Jersey10-400": f("Jersey10", "Jersey OneZero", 400),
  "Doto-900": f("Doto", "Doto", 900),
  "FiraCode-500": f("FiraCode", "Fira Code", 500),
  "DMMono-500": f("DMMono", "DM Mono", 500),

  // --- Glass: soft geometric sans, two weights each
  "PlusJakartaSans-800": f("PlusJakartaSans", "Plus Jakarta Sans", 800),
  "PlusJakartaSans-500": f("PlusJakartaSans", "Plus Jakarta Sans", 500),
  "Manrope-800": f("Manrope", "Manrope", 800),
  "Manrope-500": f("Manrope", "Manrope", 500),
  "Outfit-700": f("Outfit", "Outfit", 700),
  "Outfit-400": f("Outfit", "Outfit", 400),
  "Sora-700": f("Sora", "Sora", 700),
  "Sora-400": f("Sora", "Sora", 400),
  "Figtree-800": f("Figtree", "Figtree", 800),
  "Figtree-500": f("Figtree", "Figtree", 500),
  "Urbanist-800": f("Urbanist", "Urbanist", 800),
  "Urbanist-500": f("Urbanist", "Urbanist", 500),
  "Onest-700": f("Onest", "Onest", 700),
  "Onest-500": f("Onest", "Onest", 500),
  "Geist-700": f("Geist", "Geist", 700),
  "GeistMono-500": f("GeistMono", "Geist Mono", 500),

  // --- Neon: rounded monoline display (the tubes) + a soft sans for painted labels
  "TiltNeon-400": f("TiltNeon", "Tilt Neon", 400),
  "Comfortaa-700": f("Comfortaa", "Comfortaa", 700),
  "Quicksand-700": f("Quicksand", "Quicksand", 700),
  "Quicksand-600": f("Quicksand", "Quicksand", 600),
  "Nunito-800": f("Nunito", "Nunito", 800),
  "Nunito-700": f("Nunito", "Nunito", 700),

  // --- Sketch: marker and handwriting faces (display) + a legible hand for copy
  "PermanentMarker-400": f("PermanentMarker", "Permanent Marker", 400),
  "Kalam-700": f("Kalam", "Kalam", 700),
  "Kalam-400": f("Kalam", "Kalam", 400),
  "CaveatBrush-400": f("CaveatBrush", "Caveat Brush", 400),
  "PatrickHand-400": f("PatrickHand", "Patrick Hand", 400),
  "GochiHand-400": f("GochiHand", "Gochi Hand", 400),

  // --- Transit: wayfinding sans faces (signage display, hyperlegible copy)
  "Overpass-800": f("Overpass", "Overpass", 800),
  "Overpass-600": f("Overpass", "Overpass", 600),
  "RedHatDisplay-900": f("RedHatDisplay", "Red Hat Display", 900),
  "RedHatDisplay-700": f("RedHatDisplay", "Red Hat Display", 700),
  "PublicSans-800": f("PublicSans", "Public Sans", 800),
  "AtkinsonHyperlegible-700": f("AtkinsonHyperlegible", "Atkinson Hyperlegible", 700),
  "AtkinsonHyperlegible-400": f("AtkinsonHyperlegible", "Atkinson Hyperlegible", 400),

  // --- Isometric: chunky toy display faces + a rounded, legible copy face
  "Lexend-800": f("Lexend", "Lexend", 800),
  "Lexend-500": f("Lexend", "Lexend", 500),
  "Lexend-400": f("Lexend", "Lexend", 400),
  "Fredoka-700": f("Fredoka", "Fredoka", 700),
  "Fredoka-500": f("Fredoka", "Fredoka", 500),
  "Rubik-800": f("Rubik", "Rubik", 800),
  "Rubik-500": f("Rubik", "Rubik", 500),

  // --- Dither: pixel display faces (+ Silkscreen-700, PixelifySans-700 above)
  // and a monospace copy face (+ GeistMono-500 above)
  "Tiny5-400": f("Tiny5", "TinyFive", 400),
  "PressStart2P-400": f("PressStart2P", "Press Start TwoP", 400),
  "GeistMono-400": f("GeistMono", "Geist Mono", 400),

  // --- Brutal: a wide mono display face (+ ArchivoBlack-400, DelaGothicOne-400
  // above) and Space Grotesk for copy and stickers (+ SpaceGrotesk-600 above)
  "RubikMonoOne-400": f("RubikMonoOne", "Rubik Mono One", 400),
  "SpaceGrotesk-500": f("SpaceGrotesk", "Space Grotesk", 500),
  "SpaceGrotesk-700": f("SpaceGrotesk", "Space Grotesk", 700),

  // --- Comic: two lettering display faces and Comic Neue for narration copy
  "Bangers-400": f("Bangers", "Bangers", 400),
  "LuckiestGuy-400": f("LuckiestGuy", "Luckiest Guy", 400),
  "ComicNeue-700": f("ComicNeue", "Comic Neue", 700),
  "ComicNeue-400": f("ComicNeue", "Comic Neue", 400),

  // --- Riso: a poster display face (+ RubikMonoOne-400 above) over Space
  // Grotesk copy (+ SpaceGrotesk-500/700 above). Anybody failed the proof.
  "BowlbyOne-400": f("BowlbyOne", "Bowlby One", 400),

  // --- Chrome: wide display faces for liquid-metal type (+ Syne-800/600 and
  // Unbounded-900 above)
  "Michroma-400": f("Michroma", "Michroma", 400),
  "KronaOne-400": f("KronaOne", "Krona One", 400),

  // --- Tiles: geometric sans faces (+ Unbounded-900 above)
  "LeagueSpartan-800": f("LeagueSpartan", "League Spartan", 800),
  "Jost-700": f("Jost", "Jost", 700),
  "Jost-500": f("Jost", "Jost", 500),

  // --- Liquid: swollen display faces (+ Fredoka-700/500 above)
  "BagelFatOne-400": f("BagelFatOne", "Bagel Fat One", 400),
  "DynaPuff-700": f("DynaPuff", "DynaPuff", 700),

  // --- Papercut: soft heavy display faces + a friendly geometric copy face
  "TitanOne-400": f("TitanOne", "Titan One", 400),
  "LilitaOne-400": f("LilitaOne", "Lilita One", 400),
  "Gabarito-900": f("Gabarito", "Gabarito", 900),
  "Gabarito-600": f("Gabarito", "Gabarito", 600),

  // --- Deco: 1920s display faces + a geometric copy face
  "Limelight-400": f("Limelight", "Limelight", 400),
  "Righteous-400": f("Righteous", "Righteous", 400),
  "JosefinSans-700": f("JosefinSans", "Josefin Sans", 700),
  "JosefinSans-600": f("JosefinSans", "Josefin Sans", 600),

  // --- Desktop: system-font display (+ Jersey10-400, PixelifySans-700 above)
  "Tektur-800": f("Tektur", "Tektur", 800),
  "IBMPlexSans-500": f("IBMPlexSans", "IBM Plex Sans", 500),
  "IBMPlexSans-700": f("IBMPlexSans", "IBM Plex Sans", 700),
} as const satisfies Record<string, FaceSpec>;

export type FaceKey = keyof typeof FACES;
