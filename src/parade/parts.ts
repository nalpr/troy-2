import { Circle, Container, Graphics, GraphicsPath, Rectangle, type PointData } from "pixi.js";
import { pentatonic } from "../kit/sound";
import { linear, radial, repeat, surface } from "../fb";
import { cream, emoji, face, ink } from "../kit/draw";
import { value } from "../kit/motor";

export const coats = [0xe84a5f, 0x2f9bff, 0xffc93c, 0x8b5cf6, 0x10b981, 0xff6fb5];

export function musician(i: number) {
  const node = new Container({ position: { x: -1750 + i * 120, y: 0 } });
  node.hitArea = new Rectangle(-50, -220, 100, 230);
  const puppet = new Container({ eventMode: "passive" });
  node.addChild(puppet);
  const legs = new Graphics();
  const coat = coats[i]!;
  const body = surface(new GraphicsPath().roundRect(-30, -120, 60, 80, 26), { fill: { color: coat }, outline: { color: ink, width: 4 } });
  const belt = surface(new GraphicsPath().rect(-30, -70, 60, 9), { fill: { color: 0xffe14d } });
  const head = surface(new GraphicsPath().circle(0, -148, 30), { fill: { color: 0xffd9b0 }, outline: { color: ink, width: 4 } });
  const hat = surface(new GraphicsPath().roundRect(-24, -210, 48, 46, 8), { fill: { color: ink } });
  const brim = surface(new GraphicsPath().roundRect(-30, -170, 60, 10, 5), { fill: { color: 0xffe14d } });
  const plume = new Graphics().ellipse(0, -222, 9, 20).fill(coat).stroke({ color: ink, width: 3 });
  const f = face(26);
  f.node.position.set(0, -146);
  const kit = new Container();
  const shapes: (() => Graphics)[] = [
    () => new Graphics().moveTo(30, -40).lineTo(30, -230).stroke({ color: ink, width: 5 }).poly([32, -230, 100, -205, 32, -180]).fill(0xff4d6d).stroke({ color: ink, width: 3 }),
    () => new Graphics().roundRect(-6, -95, 70, 50, 10).fill(0xffffff).stroke({ color: ink, width: 4 }).rect(-6, -80, 70, 8).fill(0xe84a5f),
    () => new Graphics().circle(40, -95, 34).fill(0xffc93c).stroke({ color: ink, width: 4 }).circle(40, -95, 18).fill(0xffe9a0),
    () => new Graphics().rect(10, -118, 50, 10).fill(0xffc93c).poly([60, -128, 84, -138, 84, -88, 60, -98]).fill(0xffc93c).stroke({ color: ink, width: 3 }),
    () => {
      const g = new Graphics().roundRect(0, -100, 76, 30, 6).fill(0x8b5a2b).stroke({ color: ink, width: 3 });
      [0xff4d6d, 0xffc93c, 0x10b981, 0x2f9bff, 0x8b5cf6].forEach((c, k) => g.rect(6 + k * 14, -96, 10, 22).fill(c));
      return g;
    },
    () => new Graphics().moveTo(26, -90).lineTo(80, -190).stroke({ color: ink, width: 6, cap: "round" }).circle(80, -190, 12).fill(0xffffff).stroke({ color: ink, width: 3 }),
  ];
  kit.addChild(shapes[i]!());
  const lantern = new Graphics().circle(0, -120, 130).fill({ color: 0xfff1a8, alpha: 0.18 }).circle(0, -120, 70).fill({ color: 0xfff1a8, alpha: 0.18 });
  lantern.alpha = 0;
  puppet.addChild(lantern, legs, body, belt, kit, head, f.node, hat, brim, plume);
  for (const c of puppet.children) if (c !== kit) c.eventMode = "none";
  const grip = kit.getLocalBounds();
  return { node, puppet, legs, kit, face: f, lantern, plume, i, blush: 0, hop: 0, held: 0, squash: 0, grip: { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 } };
}
export type Musician = ReturnType<typeof musician>;
