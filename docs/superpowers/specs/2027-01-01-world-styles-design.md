# Five more motion styles on a shared world base

Date: 2027-01-01. Branch `wild-styles`. Asked for as "go wild with more
animation styles". Live since 2027-01-01, on the user's "check and push".

## Why a shared base

The first sixteen styles each carry their own scene file (about 900 lines).
The layout logic in them is the same job done sixteen times. The new styles
share it: `src/remotion/motion/engine/world/` lays out all 15 beat kinds as
stacks of blocks of known height, and a style fills in a `World`: how a panel,
a bar, a mark, a label and a line of type look and arrive. A style is then
about 500 lines of picture and motion and no layout.

## The styles

| id | world | its cut | its signature |
|---|---|---|---|
| tiles | a wall of geometric tiles that turn a quarter at a time | tiles flood the frame | words on flat colour over a living frieze |
| liquid | shaded metaballs, a lava lamp | a wave climbs the frame | jelly panels, tubes that fill with bubbles |
| papercut | five sheets of cut paper with real depth | the holes close and open | cards that fold down, pleated bars, rosettes |
| deco | gold line on dark enamel, a turning sunburst, fans | lift doors | towers whose windows light as they rise |
| desktop | an old computer nobody made, toy programs running | a stuck window drags copies down the frame | a cursor clicks each thing open, objects as pixel art |

All five have the big moves, the object library and every beat kind.

## Decisions

- No WebGL. CI has no GPU, and `--gl=swangle` slows the whole page. Liquid's
  lamp is arithmetic on a 270x480 canvas; Desktop's pixels are small canvases.
- Words rest while the world moves (comprehension first). Liquid keeps its
  glints out of the rows words use, and every ground tone words can lie on is
  a contrast pair in the style's `look.ts`.
- Pixelify Sans is not used in Desktop: at label size 21 reads as 81 and B as
  G. Jersey 10 and Tektur keep them apart. (Terminal already avoids it for the
  same reason. Dither used it too, and moved to Jersey 10 the same day.)
- Papercut shows no landscape and Desktop no real system's look.

## In the rotation

- All five are in `motion_styles.STYLES`. people-types may use tiles, liquid
  and papercut; deco and desktop are too formal or too technical for it.
- Leanings: desktop to security (1.5) and builders (1.4), papercut to science
  (1.4), deco to money (1.5), liquid to consumer (1.5), tiles to nothing.

## Left out

Ribbons (70s stripes), embroidery, arcade and a space warp were considered and
not built. Ten older styles still have no big moves.
