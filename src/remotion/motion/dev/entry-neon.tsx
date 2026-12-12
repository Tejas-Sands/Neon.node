// Dev entry for the "neon" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { neon } from "../styles/neon";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(neon));
