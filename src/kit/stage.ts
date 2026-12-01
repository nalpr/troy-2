import type { Container } from "pixi.js";
import type { SpatialWorld } from "../engine";
import { zoomRange } from "./boot";
import { makeCamera, pinch, type Area, type Rect } from "./camera";
import { ink } from "./draw";
import { trail } from "./fx";
import { hud } from "./hud";

/**
 * The shared page shell every World page used to copy: final-beast's camera container driven by
 * the ZDi verbs, pinch zoom, the neon grab trail and the wordless HUD. One call per page.
 */
export function shell(space: SpatialWorld, fx: Container, areas: readonly Area[], all: Rect, focus: () => Rect) {
  const mount = document.getElementById("world")!;
  const camera = makeCamera(space, mount, areas, all, zoomRange);
  const pinching = pinch(space, () => mount.querySelector("canvas"), zoomRange);
  trail(space, fx, ink);
  hud(camera, { focus });
  return { mount, camera, pinching };
}
