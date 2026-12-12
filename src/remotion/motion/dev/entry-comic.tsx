// Dev entry for the "comic" style — see DevComp.tsx.
import { registerRoot } from "remotion";
import { comic } from "../styles/comic";
import { makeDevRoot } from "./DevComp";

registerRoot(makeDevRoot(comic));
