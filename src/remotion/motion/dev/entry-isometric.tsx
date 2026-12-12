// Dev entry for the "isometric" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { isometric } from "../styles/isometric";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(isometric));
