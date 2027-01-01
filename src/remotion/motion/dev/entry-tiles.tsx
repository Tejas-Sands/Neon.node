// Dev entry for the "tiles" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { tiles } from "../styles/tiles";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(tiles));
