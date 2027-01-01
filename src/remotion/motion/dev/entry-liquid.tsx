// Dev entry for the "liquid" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { liquid } from "../styles/liquid";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(liquid));
