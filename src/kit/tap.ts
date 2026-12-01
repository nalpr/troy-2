import type { Container, FederatedPointerEvent, PointData } from "pixi.js";
import { Effect } from "effect";
import { GestureRejected, lifetime } from "./gesture";

/**
 * A tap is a short, still press. It makes the thing react; it never moves the camera.
 * Its pointer lifetime is final-beast's gestureMachine; a long or moving press ends as
 * GestureRejected "pointer" (not a tap), which is quietly ignored.
 */
export function onTap(node: Container, fn: (at: PointData) => void, twice?: (at: PointData) => void) {
  if (node.eventMode !== "static") node.eventMode = "static";
  let last = 0;
  const life = lifetime((press) => {
    const t = performance.now();
    return Effect.succeed({
      finish: (end) => {
        if (end.type === "CANCEL") return Effect.void;
        if (Math.hypot(end.at.x - press.at.x, end.at.y - press.at.y) >= 16 || performance.now() - t >= 450) return new GestureRejected({ reason: "pointer" });
        return Effect.sync(() => {
          const now = performance.now();
          if (twice && now - last < 380) {
            last = 0;
            twice(end.at);
          } else {
            last = now;
            fn(end.at);
          }
        });
      },
    });
  });
  node.on("pointerdown", (e: FederatedPointerEvent) => life.begin(e.pointerId, e.global));
  node.on("pointerup", (e: FederatedPointerEvent) => life.release(e.global));
  node.on("pointerupoutside", () => life.cancel());
}
