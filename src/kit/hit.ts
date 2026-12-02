import { Circle, Rectangle, type Container } from "pixi.js";

/** A finger-sized grab target. Glyph art stays eventMode "none"; the node gets a disc at least `r` (default 46). */
export function finger(node: Container, r = 46) {
  const area = node.hitArea;
  let radius = r;
  if (area instanceof Circle) radius = Math.max(area.radius, r);
  else if (area instanceof Rectangle) radius = Math.max(r, Math.hypot(area.width, area.height) / 4);
  node.hitArea = new Circle(0, 0, radius);
  if (node.eventMode === "none") node.eventMode = "static";
  return node;
}
