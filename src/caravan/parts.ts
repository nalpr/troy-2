import { Container, Graphics, GraphicsPath, Rectangle, type PointData, type Texture } from "pixi.js";
import { coverageSurface, grid, image, pattern, rectangleCoverage, repeat, seamedSurface, sharedShadow, surface, type Anchor, type Cell, type Face } from "../fb";
import type { Area } from "../kit/camera";
import { emoji, face, ink } from "../kit/draw";
import { value } from "../kit/motor";

export const areas: Area[] = [
  { id: "desert", rect: { x: -2200, y: -1000, w: 1450, h: 2000 }, color: "#f4b860", icon: "🌵" },
  { id: "snow", rect: { x: -750, y: -1000, w: 1500, h: 2000 }, color: "#bfe6ff", icon: "❄️" },
  { id: "jungle", rect: { x: 750, y: -1000, w: 1450, h: 2000 }, color: "#3fa34d", icon: "🌴" },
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
const paint = [0xe84a5f, 0x2f9bff, 0xffc93c, 0x8b5cf6, 0xff8a3d, 0x10b981, 0xff6fb5];

/** Skins are prepared outside the World edit (makeTextureAssets) and handed in before mounting. */
export const skins: { stripes?: Texture; badge?: Texture } = {};
export const stripesUrl = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="#fff8ec"/><path d="M-6 30L30 -6M6 30L30 6M-6 18L18 -6" stroke="#ff6fb5" stroke-width="5"/></svg>',
)}`;
export const badgeUrl = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="28" fill="#ffe14d" stroke="#2a1b47" stroke-width="5"/><path d="M32 10l6 16 17 1-13 10 5 17-15-10-15 10 5-17-13-10 17-1z" fill="#ff8a3d"/></svg>',
)}`;
const shade = { offset: { x: 10, y: 12 }, fill: { color: 0x2a1b47, alpha: 0.28 } } as const;

export function car(kind: "engine" | number) {
  const node = new Container();
  node.hitArea = new Rectangle(-80, -70, 160, 120);
  const art = new Container({ eventMode: "none" });
  const wheels: Graphics[] = [];
  for (const x of [-42, 42]) {
    const w = new Graphics().circle(0, 0, 20).fill(ink).circle(0, 0, 9).fill(0xdddddd).rect(-2, -18, 4, 36).fill(0xdddddd);
    w.position.set(x, 30);
    wheels.push(w);
  }
  const cap = new Graphics().roundRect(-64, -62, 128, 22, 11).fill(0xffffff).stroke({ color: 0xcfe8ff, width: 3 });
  cap.alpha = 0;
  let rider: Container;
  let f: ReturnType<typeof face> | undefined;
  const light = new Graphics().poly([80, -10, 520, -170, 520, 150]).fill({ color: 0xfff6b0, alpha: 0.22 });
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
    art.addChild(coverageSurface(regions, { fill: { color: 0xe84a5f }, outline: { color: ink, width: 5 } }));
    art.addChild(surface(new GraphicsPath().roundRect(-60, -84, 52, 34, 8), { fill: { color: 0x9be7ff }, outline: { color: ink, width: 3 } }));
    art.addChild(surface(new GraphicsPath().poly([80, -10, 104, 26, 80, 26]), { fill: { color: 0xffc93c }, outline: { color: ink, width: 4 } }));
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
    const roof = skins.stripes ? { fill: pattern(skins.stripes), outline: { color: ink, width: 4 } } : { fill: { color: 0xffffff }, outline: { color: ink, width: 4 } };
    art.addChild(
      seamedSurface(
        [
          { contour: new GraphicsPath().roundRect(-66, -40, 132, 70, 14), treatment: { fill: { color: c }, outline: { color: ink, width: 5 } } },
          { contour: new GraphicsPath().roundRect(-58, -50, 116, 18, 8), treatment: roof },
          { contour: new GraphicsPath().roundRect(-20, -10, 40, 26, 10), treatment: { fill: { color: 0xffffff, alpha: 0.5 }, outline: { color: ink, width: 3 } } },
        ],
        shade,
      ),
    );
    rider = emoji(animals[kind % animals.length]!, 54);
    rider.position.set(0, -50);
  }
  art.addChildAt(rider, kind === "engine" ? art.children.length : 0);
  art.addChild(...wheels, cap);
  art.addChild(new Graphics().circle(-HOOK, 0, 9).fill(0xffc93c).stroke({ color: ink, width: 3 }));
  if (kind !== "engine") art.addChild(new Graphics().circle(HOOK, 0, 9).fill(0xffc93c).stroke({ color: ink, width: 3 }));
  node.addChild(art);
  return { node, art, wheels, rider, cap, light, face: f, kind, hop: 0, snow: 0, cell: undefined as Cell | undefined };
}
export type Car = ReturnType<typeof car>;
export const front = (c: Car): Anchor => ({ node: c.node, scope: c.node, point: { x: HOOK, y: 0 } });
export const rear = (c: Car): Anchor => ({ node: c.node, scope: c.node, point: { x: -HOOK, y: 0 } });

export function backdrop() {
  const root = new Container({ eventMode: "none" });
  root.addChild(new Graphics().rect(-2200, -1000, 1450, 2000).fill(0xf6d58e).rect(-750, -1000, 1500, 2000).fill(0xeaf6ff).rect(750, -1000, 1450, 2000).fill(0x5cbf60));
  for (const x of [-750, 750]) root.addChild(new Graphics().rect(x - 5, -1000, 10, 2000).fill({ color: 0xffffff, alpha: 0.5 }));
  // Desert dunes and cacti, snowy peaks and pines, jungle palms: final-beast repeat() everywhere.
  const cacti = value(repeat(value(grid({ x: -2050, y: -850 }, { x: 330, y: 40 }, { x: 160, y: 420 }, 4, 5)), ({ index }) => {
    const g = new Graphics();
    g.roundRect(-14, -90, 28, 90, 14).fill(0x4caf50).stroke({ color: ink, width: 3 });
    g.roundRect(-44, -66, 18, 40, 9).fill(0x4caf50).roundRect(26, -76 + (index % 3) * 8, 18, 44, 9).fill(0x4caf50);
    return g;
  }));
  root.addChild(cacti.root);
  root.addChild(new Graphics().poly([-700, -380, -420, -900, -140, -380]).fill(0xb8c7d9).poly([-500, -760, -420, -900, -340, -760]).fill(0xffffff));
  root.addChild(new Graphics().poly([-200, -380, 180, -980, 560, -380]).fill(0x9fb3c8).poly([70, -800, 180, -980, 290, -800]).fill(0xffffff));
  const pines = value(repeat(value(grid({ x: -680, y: -250 }, { x: 260, y: 0 }, { x: 130, y: 360 }, 6, 4)), () =>
    new Graphics().poly([0, -110, -44, 0, 44, 0]).fill(0x2e7d5b).poly([0, -130, -20, -90, 20, -90]).fill(0xffffff).rect(-7, 0, 14, 18).fill(0x6b4f3a)));
  root.addChild(pines.root);
  const palms = value(repeat(value(grid({ x: 850, y: -820 }, { x: 300, y: 50 }, { x: 150, y: 430 }, 4, 5)), ({ index }) => {
    const g = new Graphics().moveTo(0, 0).quadraticCurveTo(14, -60, 4, -130).stroke({ color: 0x8b5a2b, width: 12, cap: "round" });
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k - 2) * 0.6 + (index % 2) * 0.1;
      g.moveTo(4, -130).quadraticCurveTo(4 + Math.cos(a) * 40, -130 + Math.sin(a) * 60 - 20, 4 + Math.cos(a) * 80, -130 + Math.sin(a) * 50 + 30).stroke({ color: 0x1b7a33, width: 10, cap: "round" });
    }
    return g;
  }));
  root.addChild(palms.root);
  // Rails and sleepers. The sleepers are repeat() over explicit placements along the loop.
  const placements = [];
  for (let s = 0, i = 0; s < loop; s += 46, i++) {
    const p = track(s);
    placements.push({ index: i, x: p.x, y: p.y, rotation: p.angle });
  }
  const sleepers = value(repeat(placements, () => new Graphics().roundRect(-8, -34, 16, 68, 4).fill(0x7a5236)));
  root.addChild(sleepers.root);
  const rails = new Graphics();
  for (const side of [-22, 22]) {
    samples.forEach((q, i) => {
      const n = track(q.s);
      const x = q.x - Math.sin(n.angle) * side;
      const y = q.y + Math.cos(n.angle) * side;
      if (i === 0) rails.moveTo(x, y);
      else rails.lineTo(x, y);
    });
    rails.stroke({ color: 0x6d6d7a, width: 7 });
  }
  root.addChild(rails);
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
  pad.addChild(sharedShadow(regions, { offset: { x: 12, y: 14 }, fill: { color: 0x2a1b47, alpha: 0.2 } }));
  pad.addChild(coverageSurface(regions, { fill: gravel ? pattern(gravel) : { color: 0xd8c3a5 }, outline: { color: ink, width: 6 } }));
  const lines = new Graphics();
  for (const f of faces) lines.roundRect(f.x + 10, f.y + 10, f.width - 20, f.height - 20, 16).stroke({ color: 0xffffff, width: 4, alpha: 0.7 });
  pad.addChild(lines);
  return pad;
}
export const gravelUrl = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#e3cfa8"/><circle cx="8" cy="9" r="3" fill="#c9ad7f"/><circle cx="28" cy="16" r="4" fill="#b89a6b"/><circle cx="16" cy="31" r="3" fill="#cdb48a"/><circle cx="35" cy="35" r="2" fill="#b89a6b"/></svg>',
)}`;
