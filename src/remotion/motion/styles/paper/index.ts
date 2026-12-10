// styles/paper — NOT BUILT YET. Placeholder so the registry compiles: until
// this style lands, "paper" renders as Instrument.
import type { MotionStyle } from "../../engine/types";
import { instrument } from "../instrument";

export const paper: MotionStyle = { ...instrument, id: "paper" };
