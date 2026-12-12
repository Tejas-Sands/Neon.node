// Dev entry for the "studio" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { studio } from "../styles/studio";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(studio));
