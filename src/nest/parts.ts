import { Circle, Container, Graphics, GraphicsPath, Rectangle, type PointData } from "pixi.js";
import { pentatonic } from "../kit/sound";
import { linear, radial, repeat, surface } from "../fb";
import { cream, emoji, face, ink } from "../kit/draw";
import { value } from "../kit/motor";

export const fur = [0xffadad, 0xffd6a5, 0xfdffb6, 0xcaffbf, 0x9bf6ff, 0xa0c4ff, 0xbdb2ff, 0xffc6ff];
export const hats = [0xe63946, 0x2a9d8f, 0xf4a261, 0x6a4c93, 0x1982c4, 0xff595e];

export function puff(i: number, at: PointData) {
  const node = new Container({ position: at });
  node.hitArea = new Circle(0, 0, 76);
  const art = new Container({ eventMode: "none", scale: 1.35 });
  const color = fur[i % fur.length]!;
  // Fluff: a radial repeat of tufts around the body.
  const tufts = value(repeat(value(radial({ x: 0, y: 0 }, { count: 14, radius: 36, start: i, sweep: Math.PI * 2, facing: "radial" })), () =>
    new Graphics().circle(0, 0, 14).fill(color)));
  const body = surface(new GraphicsPath().circle(0, 0, 40), { fill: { color }, outline: { color: ink, width: 4 } });
  const feet = new Graphics().ellipse(-16, 40, 12, 7).fill(ink).ellipse(16, 40, 12, 7).fill(ink);
  const hat = new Graphics();
  hat.visible = false;
  const ripple = new Graphics().ellipse(0, 40, 64, 16).stroke({ color: 0xffffff, width: 4, alpha: 0.7 });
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
