// Dev entry for the "chrome" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { chrome } from "../styles/chrome";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(chrome));
