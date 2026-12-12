// Dev entry for the "transit" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { transit } from "../styles/transit";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(transit));
