// styles/glass — NOT BUILT YET. Placeholder so the registry compiles: until
// this style lands, "glass" renders as Instrument.
import type { MotionStyle } from "../../engine/types";
import { instrument } from "../instrument";

export const glass: MotionStyle = { ...instrument, id: "glass" };
