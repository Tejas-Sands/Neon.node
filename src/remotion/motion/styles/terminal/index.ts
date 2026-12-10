// styles/terminal — NOT BUILT YET. Placeholder so the registry compiles: until
// this style lands, "terminal" renders as Instrument.
import type { MotionStyle } from "../../engine/types";
import { instrument } from "../instrument";

export const terminal: MotionStyle = { ...instrument, id: "terminal" };
