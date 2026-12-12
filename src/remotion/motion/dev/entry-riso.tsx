// Dev entry for the "riso" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { riso } from "../styles/riso";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(riso));
