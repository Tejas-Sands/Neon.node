// Dev entry for the "poster" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { poster } from "../styles/poster";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(poster));
