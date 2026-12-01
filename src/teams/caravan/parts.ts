import { Container, Graphics, GraphicsPath, Rectangle, type PointData, type Texture } from "pixi.js";
import { coverageSurface, grid, image, pattern, rectangleCoverage, rectContour, repeat, seamedSurface, sharedShadow, surface, type Anchor, type Cell, type Face } from "../../engine";
import type { Area } from "../../kit/camera";
import { emoji, face, ink } from "../../kit/draw";
import { value } from "../../kit/motor";
import { areaFrame, chamfer, floor, glow, svgUrl } from "../../kit/neon";
import { base, hex, neon } from "../../style/tokens";

export const areas: Area[] = [
  { id: "desert", rect: { x: -2200, y: -1000, w: 1450, h: 2000 }, color: hex(neon.amber), icon: "🌵" },
  { id: "snow", rect: { x: -750, y: -1000, w: 1500, h: 2000 }, color: hex(neon.cyan), icon: "❄️" },
  { id: "jungle", rect: { x: 750, y: -1000, w: 1450, h: 2000 }, color: hex(neon.acid), icon: "🌴" },
];
export const all = { x: -2200, y: -1000, w: 4400, h: 2000 };
export const speeds: Record<string, number> = { desert: 300, snow: 120, jungle: 200 };
export const HOOK = 70;

// The track: a closed wavy loop, sampled once and walked by arc length.
export const samples: { x: number; y: number; s: number }[] = [];
{
  let s = 0;
  let prev: PointData | undefined;
  for (let i = 0; i <= 1200; i++) {
    const u = (i / 1200) * Math.PI * 2;
    const p = { x: Math.cos(u) * 1750, y: Math.sin(u) * 620 + Math.sin(u * 3) * 110 + 40 };
    if (prev) s += Math.hypot(p.x - prev.x, p.y - prev.y);
    samples.push({ ...p, s });
    prev = p;
  }
}
export const loop = samples[samples.length - 1]!.s;
export function track(s: number) {
  s = ((s % loop) + loop) % loop;
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid]!.s < s) lo = mid;
    else hi = mid;
  }
  const a = samples[lo]!;
  const b = samples[hi]!;
  const k = (s - a.s) / (b.s - a.s || 1);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}
export const nearest = (p: PointData) => {
  let best = samples[0]!;
  let d = Infinity;
  for (const q of samples) {
    const e = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
    if (e < d) {
      d = e;
      best = q;
    }
  }
  return best.s;
};
export const turnBy = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const animals = ["🐻", "🐰", "🦁", "🐼", "🐪", "🐧", "🐘"];
const paint = [neon.magenta, neon.cyan, neon.amber, neon.violet, neon.acid, neon.red, neon.cyan];

/** Skins are prepared outside the World edit (makeTextureAssets) and handed in before mounting. */
export const skins: { stripes?: Texture; badge?: Texture } = {};
export const stripesUrl = svgUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="#0c0a16"/><path d="M-6 30L30 -6M6 30L30 6M-6 18L18 -6" stroke="#ff2bd6" stroke-width="3"/></svg>',
);
/** The engine's badge: a devil-red sigil. */
export const badgeUrl = svgUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><path d="M32 4 60 32 32 60 4 32Z" fill="#05040a" stroke="#ff2448" stroke-width="4"/><path d="M32 16l5 11 12 1-9 8 3 12-11-7-11 7 3-12-9-8 12-1z" fill="#ff2448"/></svg>',
);
const shade = { offset: { x: 10, y: 12 }, fill: { color: 0x000000, alpha: 0.55 } } as const;

export function car(kind: "engine" | number) {
  const node = new Container();
  node.hitArea = new Rectangle(-80, -70, 160, 120);
  const art = new Container({ eventMode: "none" });
  const wheels: Graphics[] = [];
  for (const x of [-42, 42]) {
    const w = surface(new GraphicsPath().circle(0, 0, 20), { fill: { color: base.void }, outline: { color: ink, width: 3 } });
    w.addChild(surface(rectContour({ x: -2, y: -18, width: 4, height: 36 }), { fill: { color: ink } }));
    w.position.set(x, 30);
    wheels.push(w);
  }
  const cap = surface(chamfer({ x: -64, y: -62, w: 128, h: 22 }, 8), { fill: { color: 0xe8e6ff }, outline: { color: 0x1ee8ff, width: 3 } });
  cap.alpha = 0;
  let rider: Container;
  let f: ReturnType<typeof face> | undefined;
  const light = surface(new GraphicsPath().poly([80, -10, 520, -170, 520, 150], true), { fill: { color: 0xffb020, alpha: 0.22 } });
  light.alpha = 0;
  if (kind === "engine") {
    art.addChild(light);
    // The engine is ONE connected surface: boiler, cab and chimney share a seamless outline
    // (rectangleCoverage + coverageSurface) and one shared shadow (sharedShadow).
    const faces: Face[] = [
      { x: -70, y: -40, width: 150, height: 70 },
      { x: -70, y: -92, width: 72, height: 52 },
      { x: 30, y: -86, width: 26, height: 46 },
    ];
    const regions = value(rectangleCoverage(faces));
    art.addChild(sharedShadow(regions, shade));
    art.addChild(coverageSurface(regions, { fill: { color: 0x2a0710 }, outline: { color: neon.red, width: 4 } }));
    art.addChild(surface(new GraphicsPath().roundRect(-60, -84, 52, 34, 8), { fill: { color: neon.cyan, alpha: 0.35 }, outline: { color: neon.cyan, width: 2 } }));
    art.addChild(surface(new GraphicsPath().poly([80, -10, 104, 26, 80, 26]), { fill: { color: neon.red }, outline: { color: neon.red, width: 2 } }));
    if (skins.badge) art.addChild(image(skins.badge, { x: -48, y: -30, width: 40, height: 40 }));
    f = face(30);
    f.node.position.set(40, -4);
    art.addChild(f.node);
    rider = emoji("🐵", 40);
    rider.position.set(-36, -64);
  } else {
    const c = paint[kind % paint.length]!;
    // A wagon is a seamed surface: body, roof band and nose each keep their own seam and
    // silhouette, so the segments of the creature read as plates.
    const roof = skins.stripes ? { fill: pattern(skins.stripes), outline: { color: c, width: 2 } } : { fill: { color: base.deep }, outline: { color: c, width: 2 } };
    art.addChild(
      seamedSurface(
        [
          { contour: new GraphicsPath().roundRect(-66, -40, 132, 70, 14), treatment: { fill: { color: base.deep }, outline: { color: c, width: 3.5 } } },
          { contour: new GraphicsPath().roundRect(-58, -50, 116, 18, 8), treatment: roof },
          { contour: new GraphicsPath().roundRect(-20, -10, 40, 26, 10), treatment: { fill: { color: c, alpha: 0.25 }, outline: { color: c, width: 2 } } },
        ],
        shade,
      ),
    );
    rider = emoji(animals[kind % animals.length]!, 54);
    rider.position.set(0, -50);
  }
  art.addChildAt(rider, kind === "engine" ? art.children.length : 0);
  art.addChild(...wheels, cap);
  const hook = (x: number) => surface(new GraphicsPath().circle(x, 0, 8), { fill: { color: base.void }, outline: { color: neon.amber, width: 3 } });
  art.addChild(hook(-HOOK));
  if (kind !== "engine") art.addChild(hook(HOOK));
  node.addChild(art);
  return { node, art, wheels, rider, cap, light, face: f, kind, hop: 0, snow: 0, cell: undefined as Cell | undefined };
}
export type Car = ReturnType<typeof car>;
export const front = (c: Car): Anchor => ({ node: c.node, scope: c.node, point: { x: HOOK, y: 0 } });
export const rear = (c: Car): Anchor => ({ node: c.node, scope: c.node, point: { x: -HOOK, y: 0 } });

export function backdrop() {
  const root = floor(all);
  for (const ar of areas) root.addChild(areaFrame(ar.rect, Number(`0x${ar.color.slice(1)}`)).node);
  // Each land keeps one sparse sign (final-beast repeat + grid): dunes ▲, peaks ⬡, fronds ✕.
  const signs: [number, number, GraphicsPath][] = [
    [-2050, neon.amber, new GraphicsPath().poly([0, -34, 30, 18, -30, 18], true)],
    [-600, neon.cyan, new GraphicsPath().regularPoly(0, 0, 30, 6, 0)],
    [900, neon.acid, new GraphicsPath().moveTo(-24, -24).lineTo(24, 24).moveTo(24, -24).lineTo(-24, 24)],
  ];
  for (const [x, color, shape] of signs) {
    const field = value(repeat(value(grid({ x: x + 100, y: -860 }, { x: 420, y: 60 }, { x: 210, y: 820 }, 3, 3)), () => surface(shape, { outline: { color, width: 2, alpha: 0.45 } })));
    root.addChild(field.root);
  }
  // Sleepers: repeat() over explicit placements along the loop. Rails: one glowing path.
  const placements = [];
  for (let s = 0, i = 0; s < loop; s += 46, i++) {
    const p = track(s);
    placements.push({ index: i, x: p.x, y: p.y, rotation: p.angle });
  }
  const sleepers = value(repeat(placements, () => surface(new GraphicsPath().rect(-3, -30, 6, 60), { fill: { color: base.dim } })));
  root.addChild(sleepers.root);
  for (const side of [-22, 22]) {
    const rail = new GraphicsPath();
    samples.forEach((q, i) => {
      const n = track(q.s);
      const x = q.x - Math.sin(n.angle) * side;
      const y = q.y + Math.cos(n.angle) * side;
      if (i === 0) rail.moveTo(x, y);
      else rail.lineTo(x, y);
    });
    root.addChild(glow(rail, neon.amber, 2.5).node);
  }
  return root;
}


/** The yard: a gridOccupancy map of parking cells inside the loop. */
export const yard = { cols: [-4, 4] as const, rows: [-1, 1] as const, w: 240, h: 170, y: 40 };
export const cellCentre = (c: Cell) => ({ x: c.column * yard.w, y: yard.y + c.row * yard.h });
export const cellAt = (p: PointData): Cell | undefined => {
  const column = Math.round(p.x / yard.w);
  const row = Math.round((p.y - yard.y) / yard.h);
  if (column < yard.cols[0] || column > yard.cols[1] || row < yard.rows[0] || row > yard.rows[1]) return undefined;
  return { column, row };
};
export function yardPad(gravel?: Texture) {
  const faces: Face[] = [];
  for (let c = yard.cols[0]; c <= yard.cols[1]; c++)
    for (let r = yard.rows[0]; r <= yard.rows[1]; r++) {
      const m = cellCentre({ column: c, row: r });
      faces.push({ x: m.x - yard.w / 2, y: m.y - yard.h / 2, width: yard.w, height: yard.h });
    }
  const regions = value(rectangleCoverage(faces));
  const pad = new Container({ eventMode: "none" });
  pad.addChild(sharedShadow(regions, { offset: { x: 12, y: 14 }, fill: { color: 0x000000, alpha: 0.6 } }));
  pad.addChild(coverageSurface(regions, { fill: gravel ? pattern(gravel) : { color: base.deep }, outline: { color: neon.amber, width: 2.5 } }));
  // parking bays: one corner-bracket per cell (seamless pad, sharp marks)
  const bays = value(repeat(faces.map((f, index) => ({ index, x: f.x + f.width / 2, y: f.y + f.height / 2, rotation: 0 })), () =>
    surface(new GraphicsPath().moveTo(-100, -50).lineTo(-100, -70).lineTo(-80, -70).moveTo(100, 50).lineTo(100, 70).lineTo(80, 70), { outline: { color: neon.amber, width: 2, alpha: 0.6 } })));
  pad.addChild(bays.root);
  return pad;
}
export const gravelUrl = svgUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#0c0a16"/><circle cx="10" cy="10" r="1.4" fill="#ffb020" fill-opacity=".45"/></svg>',
);
