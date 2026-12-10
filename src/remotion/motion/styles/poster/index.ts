// styles/poster — NOT BUILT YET. Placeholder so the registry compiles: until
// this style lands, "poster" renders as Instrument.
import type { MotionStyle } from "../../engine/types";
import { instrument } from "../instrument";

export const poster: MotionStyle = { ...instrument, id: "poster" };
