// Dev entry for the "sketch" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { sketch } from "../styles/sketch";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(sketch));
