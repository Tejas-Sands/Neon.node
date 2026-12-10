// styles/blueprint — NOT BUILT YET. Placeholder so the registry compiles: until
// this style lands, "blueprint" renders as Instrument.
import type { MotionStyle } from "../../engine/types";
import { instrument } from "../instrument";

export const blueprint: MotionStyle = { ...instrument, id: "blueprint" };
