// Dev entry for the "glass" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { glass } from "../styles/glass";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(glass));
