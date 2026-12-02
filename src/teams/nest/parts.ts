import { Circle, Container, Graphics, GraphicsPath, Rectangle, type PointData } from "pixi.js";
import { pentatonic } from "../../kit/sound";
import { linear, radial, repeat, surface } from "../../engine";
import { cream, emoji, face, ink } from "../../kit/draw";
import { value } from "../../kit/motor";
import { finger } from "../../kit/hit";

import { base, neon } from "../../style/tokens";

/** Neon fur and family colours (design tokens). */
export const fur = [neon.cyan, neon.magenta, neon.acid, neon.amber, neon.violet, neon.red, 0x7dfcff, 0xff8af0];
export const hats = [neon.red, neon.acid, neon.amber, neon.violet, neon.cyan, neon.magenta];

export function puff(i: number, at: PointData) {
  const node = new Container({ position: at });
  node.hitArea = new Circle(0, 0, 76);
  finger(node, 50);
  const art = new Container({ eventMode: "none", scale: 1.35 });
  const color = fur[i % fur.length]!;
  // Fluff: a radial repeat of tufts around the body.
  const tufts = value(repeat(value(radial({ x: 0, y: 0 }, { count: 14, radius: 36, start: i, sweep: Math.PI * 2, facing: "radial" })), () =>
    surface(new GraphicsPath().poly([-9, 4, 0, -14, 9, 4], true), { fill: { color, alpha: 0.85 } })));
  // spiky fluff around a dark core with a neon rim: still a puff, a little devilish
  const body = surface(new GraphicsPath().circle(0, 0, 40), { fill: { color: base.deep }, outline: { color, width: 3.5 } });
  const feet = surface(new GraphicsPath().poly([-26, 36, -6, 36, -16, 48], true).poly([6, 36, 26, 36, 16, 48], true), { fill: { color } });
  const hat = new Graphics();
  hat.visible = false;
  const ripple = surface(new GraphicsPath().ellipse(0, 40, 64, 16), { outline: { color: neon.cyan, width: 2.5, alpha: 0.8 } });
  ripple.alpha = 0;
  const f = face(34);
  f.node.position.set(0, -2);
  art.addChild(ripple, feet, tufts.root, body, f.node, hat);
  node.addChild(art);
  return {
    node,
    art,
    face: f,
    hat,
    ripple,
    i,
    v: { x: Math.cos(i * 2.4) * 40, y: Math.sin(i * 2.4) * 40 },
    wander: i,
    family: -1,
    blush: 0,
    hop: 0,
    sing: 0,
    note: pentatonic[i % 7]!,
  };
}
export type Puff = ReturnType<typeof puff>;
