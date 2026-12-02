import { Circle, Rectangle, type Container } from "pixi.js";

/**
 * A finger-sized grab target. Glyph art stays eventMode "none"; the node's
 * hit area is kept (a tall card stays a tall card) and grown so the smaller
 * span is at least `2 * r` (default 46).
 */
export function finger(node: Container, r = 46) {
  const area = node.hitArea;
  if (area instanceof Circle) {
    node.hitArea = new Circle(area.x, area.y, Math.max(area.radius, r));
  } else if (area instanceof Rectangle) {
    const pad = Math.max(0, r - Math.min(area.width, area.height) / 2);
    node.hitArea = new Rectangle(area.x - pad, area.y - pad, area.width + pad * 2, area.height + pad * 2);
  } else {
    node.hitArea = new Circle(0, 0, r);
  }
  if (node.eventMode === "none") node.eventMode = "static";
  return node;
}
