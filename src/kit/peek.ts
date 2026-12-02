import { Effect } from "effect";
import { Circle, Container, Graphics, Rectangle } from "pixi.js";
import { AttachmentRejected, type DriverEdit } from "../engine";
import type { Motor } from "./motor";
import { frames } from "./motor";

type PeekTx = { preview: (edit: DriverEdit) => unknown; restore: () => void };
const isPeek = (tx: unknown): tx is PeekTx =>
  typeof tx === "object" && tx !== null && typeof (tx as PeekTx).preview === "function";

/**
 * "Who comes with me?" Asks the solver directly (SpatialWorld.begin → preview → restore) what
 * would move if `scope` were pulled, then shows ghosts of exactly that joint group. Nothing
 * really moves: the preview is restored inside the same EDIT.
 */
export function peek(move: Motor, scope: Container, nodes: readonly Container[], layer: Container, edit: DriverEdit = { translate: { x: 0, y: -150 } }, done?: (moved: Container[], reason?: string) => void) {
  move.edit(
    (sw) =>
      Effect.suspend(() => {
        const tx = sw.begin(scope);
        // 9023e16: begin may return a path reflow preview or PathRejected, not only AttachmentRejected.
        if (!isPeek(tx)) return Effect.fail(tx ?? new AttachmentRejected({ reason: "scope" }));
        const before = nodes.map((n) => ({ x: n.x, y: n.y, r: n.rotation }));
        const refused = tx.preview(edit);
        const after = nodes.map((n) => ({ x: n.x, y: n.y, r: n.rotation }));
        tx.restore();
        if (refused) return Effect.fail(refused);
        const moved: Container[] = [];
        nodes.forEach((n, i) => {
          const a = before[i]!;
          const b = after[i]!;
          if (Math.hypot(b.x - a.x, b.y - a.y) < 1 && Math.abs(b.r - a.r) < 0.01) return;
          moved.push(n);
          const g = new Graphics();
          const area = n.hitArea;
          if (area instanceof Circle) g.circle(area.x, area.y, area.radius);
          else {
            const box = area instanceof Rectangle ? area : n.getLocalBounds();
            g.roundRect(box.x, box.y, box.width, box.height, 24);
          }
          g.fill({ color: 0xe8e6ff, alpha: 0.4 }).stroke({ color: 0xe8e6ff, width: 6, alpha: 0.95 });
          g.position.set(b.x, b.y);
          g.rotation = b.r;
          g.scale.copyFrom(n.scale);
          layer.addChild(g);
          let t = 0;
          const stop = frames((_, dt) => {
            t += dt;
            g.alpha = Math.max(0, 1 - Math.max(0, t - 0.8) / 0.6) * (0.75 + Math.sin(t * 12) * 0.25);
            if (t > 1.4) {
              g.destroy();
              stop?.();
            }
          });
        });
        done?.(moved);
        return Effect.void;
      }),
    (ok, reason) => !ok && done?.([], reason),
  );
}
