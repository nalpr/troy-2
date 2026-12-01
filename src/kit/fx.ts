import { Container, Graphics, GraphicsPath, type FederatedPointerEvent, type PointData } from "pixi.js";
import { paintSurface, type SpatialWorld } from "../engine";
import { motion } from "../style/tokens";
import { frames, isPressed } from "./motor";

/**
 * Active motion: idle breathing, glitch on refusal, a neon trail on grab. All of it moves only
 * eventMode "none" art (never a solver-owned pose), so the laws stay exact.
 */

/** Idle breath: art containers swell and settle, each on its own phase. */
export function breathe(arts: readonly Container[], amount = 0.035) {
  const phase = arts.map((_, i) => i * 1.7);
  const base = arts.map((a) => ({ x: a.scale.x, y: a.scale.y }));
  frames((t) => {
    arts.forEach((a, i) => {
      if (a.destroyed) return;
      const k = Math.sin((t / motion.breathe) * Math.PI * 2 + phase[i]!);
      a.scale.set(base[i]!.x * (1 + k * amount), base[i]!.y * (1 - k * amount * 0.6));
    });
  });
}

const glitches = new Map<Container, { t: number; x: number; y: number; skew: number; tint: number }>();
frames((_, dt) => {
  for (const [n, g] of glitches) {
    if (n.destroyed) {
      glitches.delete(n);
      continue;
    }
    g.t += dt;
    if (g.t >= motion.glitch) {
      n.position.set(g.x, g.y);
      n.skew.x = g.skew;
      n.tint = g.tint;
      n.alpha = 1;
      glitches.delete(n);
      continue;
    }
    // stepped, not smooth: a glitch jumps
    const step = Math.floor(g.t * 40);
    const r = ((step * 7919) % 13) / 13 - 0.5;
    n.position.set(g.x + r * 22, g.y + (step % 3 === 0 ? r * 8 : 0));
    n.skew.x = g.skew + (step % 2 ? r * 0.5 : 0);
    n.tint = step % 3 === 0 ? 0xff2448 : step % 3 === 1 ? 0x1ee8ff : 0xffffff;
    n.alpha = step % 4 === 3 ? 0.45 : 1;
  }
}, true);
/** Refusal glitch on an art node (its parent keeps the pose the solver owns). */
export function glitch(art: Container | undefined) {
  if (!art || art.destroyed || glitches.has(art)) return;
  glitches.set(art, { t: 0, x: art.x, y: art.y, skew: art.skew.x, tint: art.tint });
}

/**
 * Neon trail on grab. The World's own grab feedback (final-beast grabFeedback) is a fixed ring
 * inside pixiHost; a trail is ours: on press, `space.hit` names the grabbed anchor id,
 * `space.anchor` + `space.point` follow it, `paintSurface` repaints the comet every frame.
 */
export function trail(space: SpatialWorld, layer: Container, color: number) {
  const halo = new Graphics({ eventMode: "none" });
  const core = new Graphics({ eventMode: "none" });
  layer.addChild(halo, core);
  const pts: (PointData & { t: number })[] = [];
  let grabbed: number | undefined;
  let stage: Container = space.root;
  while (stage.parent) stage = stage.parent;
  stage.on("pointerdown", (e: FederatedPointerEvent) => {
    let n: Container | null = e.target as Container | null;
    grabbed = undefined;
    while (n && grabbed === undefined) {
      grabbed = space.hit(n);
      n = n.parent;
    }
  });
  frames((t) => {
    if (halo.destroyed) return;
    const anchor = grabbed !== undefined && isPressed() ? space.anchor(grabbed) : undefined;
    if (anchor && !anchor.node.destroyed) {
      const p = space.point(anchor);
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 4) pts.push({ x: p.x, y: p.y, t });
    } else grabbed = isPressed() ? grabbed : undefined;
    while (pts.length && t - pts[0]!.t > motion.trail) pts.shift();
    if (pts.length < 2) {
      halo.clear();
      core.clear();
      return;
    }
    const path = new GraphicsPath().moveTo(pts[0]!.x, pts[0]!.y);
    for (const p of pts.slice(1)) path.lineTo(p.x, p.y);
    paintSurface(halo, path, { outline: { color, width: 26, alpha: 0.16, cap: "round", join: "round" } });
    paintSurface(core, path, { outline: { color, width: 5, alpha: 0.9, cap: "round", join: "round" } });
  });
}
