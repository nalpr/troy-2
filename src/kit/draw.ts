import { Container, Graphics, GraphicsPath, Text } from "pixi.js";
import { surface } from "../engine";

import { accent } from "./page";
import { base } from "../style/tokens";

/** Outlines glow in the page's one accent; "cream" is now the void (dark plates). */
export const ink = accent();
export const cream = base.deep;

/** Two eyes and a mouth. `look` shifts pupils; `mood` 0 calm .. 1 delighted. */
export function face(r: number) {
  const node = new Container({ eventMode: "none" });
  const eyes = [-1, 1].map((side) => {
    const white = surface(new GraphicsPath().ellipse(side * r * 0.36, -r * 0.1, r * 0.22, r * 0.26), { fill: { color: base.void }, outline: { color: ink, width: 2.5 } });
    // a devil's slit pupil
    const pupil = surface(new GraphicsPath().ellipse(0, 0, r * 0.06, r * 0.14), { fill: { color: ink } });
    pupil.position.set(side * r * 0.36, -r * 0.08);
    node.addChild(white, pupil);
    return { pupil, x: side * r * 0.36 };
  });
  const cheeks = surface(new GraphicsPath().ellipse(-r * 0.62, r * 0.22, r * 0.16, r * 0.09).ellipse(r * 0.62, r * 0.22, r * 0.16, r * 0.09), { fill: { color: ink } });
  cheeks.alpha = 0;
  const mouth = new Graphics();
  node.addChild(cheeks, mouth);
  let lastMood = -1;
  return {
    node,
    cheeks,
    set(look: { x: number; y: number }, mood: number, open = false) {
      for (const e of eyes) e.pupil.position.set(e.x + look.x * r * 0.08, -r * 0.08 + look.y * r * 0.08);
      const key = Math.round(mood * 10) + (open ? 100 : 0);
      if (key === lastMood) return;
      lastMood = key;
      mouth.clear();
      if (open) mouth.ellipse(0, r * 0.34, r * 0.13, r * 0.15).fill(ink);
      else
        mouth
          .moveTo(-r * 0.2, r * 0.3)
          .quadraticCurveTo(0, r * 0.3 + r * 0.25 * mood, r * 0.2, r * 0.3)
          .stroke({ color: ink, width: 3.5, cap: "round" });
    },
  };
}

export const blob = (w: number, h: number, color: number, line = 4) =>
  surface(new GraphicsPath().ellipse(0, 0, w, h), { fill: { color }, outline: { color: ink, width: line } });

export function emoji(ch: string, size: number) {
  const t = new Text({ text: ch, style: { fontSize: size } });
  t.anchor.set(0.5);
  t.eventMode = "none";
  return t;
}

/** Handmade particles: final-beast has no effect layer. They live in an unconstrained layer. */
export function burst(layer: Container, at: { x: number; y: number }, colors: number[], count = 14, speed = 260) {
  const bits = Array.from({ length: count }, (_, i) => {
    const g = new Graphics({ eventMode: "none" });
    if (i % 2) g.circle(0, 0, 6).fill(colors[i % colors.length]!);
    else g.star(0, 0, 5, 9, 4).fill(colors[i % colors.length]!);
    g.position.set(at.x, at.y);
    layer.addChild(g);
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.4 + Math.random());
    return { g, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.6, life: 0 };
  });
  return bits;
}
export type Bit = ReturnType<typeof burst>[number];
export function stepBits(bits: Bit[], dt: number, gravity = 700) {
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i]!;
    b.life += dt;
    b.vy += gravity * dt;
    b.g.x += b.vx * dt;
    b.g.y += b.vy * dt;
    b.g.rotation += dt * 4;
    b.g.alpha = Math.max(0, 1 - b.life / 1.2);
    if (b.life > 1.2) {
      b.g.destroy();
      bits.splice(i, 1);
    }
  }
}
