// Dev entry for the "deco" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { deco } from "../styles/deco";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(deco));
