// Dev entry for the "instrument" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { instrument } from "../styles/instrument";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(instrument));
