import type { Container, FederatedPointerEvent, PointData } from "pixi.js";

/** A tap is a short, still press. It makes the thing react; it never moves the camera. */
export function onTap(node: Container, fn: (at: PointData) => void) {
  if (node.eventMode !== "static") node.eventMode = "static";
  let down: { x: number; y: number; t: number } | undefined;
  node.on("pointerdown", (e: FederatedPointerEvent) => {
    down = { x: e.global.x, y: e.global.y, t: performance.now() };
  });
  const up = (e: FederatedPointerEvent) => {
    if (down && Math.hypot(e.global.x - down.x, e.global.y - down.y) < 16 && performance.now() - down.t < 450)
      fn({ x: e.global.x, y: e.global.y });
    down = undefined;
  };
  node.on("pointerup", up);
  node.on("pointerupoutside", () => (down = undefined));
}
