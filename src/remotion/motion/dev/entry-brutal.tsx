// Dev entry for the "brutal" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { brutal } from "../styles/brutal";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(brutal));
