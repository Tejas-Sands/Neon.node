// Dev entry for the "terminal" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { terminal } from "../styles/terminal";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(terminal));
