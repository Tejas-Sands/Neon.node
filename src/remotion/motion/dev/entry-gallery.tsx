// Dev entry for the object-library Gallery — see Gallery.tsx. Registers the
// composition id motion-shots.mjs expects for --entry gallery ("Gallery");
// props are { style, seed, page }.
import { Composition, registerRoot } from "remotion";
import { GALLERY_FRAMES, Gallery, type GalleryProps } from "./Gallery";

registerRoot(() => (
  <Composition
    id="Gallery"
    component={Gallery}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={GALLERY_FRAMES}
    defaultProps={{ style: "paper", seed: 11, page: "objects" } as GalleryProps}
  />
));
