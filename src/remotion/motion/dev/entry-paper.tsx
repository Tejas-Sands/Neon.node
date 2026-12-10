// Dev entry for the "paper" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { paper } from "../styles/paper";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(paper));
