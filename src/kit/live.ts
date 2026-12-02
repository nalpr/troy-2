import type { LiveWorld } from "../engine";

/** The current page's LiveWorld, set by boot once the session is free. Camera, feel, and
 *  pinch read the engine Lens and clock from here instead of poking Pixi containers. */
let current: LiveWorld | undefined;
export const adopt = (live: LiveWorld) => {
  current = live;
};
export const drop = () => {
  current = undefined;
};
export const live = (): LiveWorld => {
  if (!current) throw new Error("LiveWorld is not ready");
  return current;
};
export const liveNow = () => current;
