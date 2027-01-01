// Dev entry for the "papercut" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { papercut } from "../styles/papercut";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(papercut));
