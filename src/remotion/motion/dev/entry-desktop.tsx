// Dev entry for the "desktop" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { desktop } from "../styles/desktop";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(desktop));
