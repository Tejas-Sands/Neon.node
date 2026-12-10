// Dev entry for the "blueprint" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { blueprint } from "../styles/blueprint";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(blueprint));
