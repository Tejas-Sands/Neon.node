// Dev entry for the "dither" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { dither } from "../styles/dither";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(dither));
