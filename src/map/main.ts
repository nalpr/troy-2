import { Effect } from "effect";
import { Container, Graphics, GraphicsPath, Rectangle, Text } from "pixi.js";
import { grid, linear, mountPrepared, paintSurface, rectContour, repeat, surface, type SpatialWorld, type WorldActor } from "../engine";
import catalog from "../../catalog/catalog.json";
import { boot, expose, zoomRange } from "../kit/boot";
import { makeCamera, pinch, type Area } from "../kit/camera";
import { hud, intro } from "../kit/hud";
import { frames, value } from "../kit/motor";
import { areaFrame, chamfer, floor, glow, loadSkin, repaintGlow, type Skin } from "../kit/neon";
import { breathe } from "../kit/fx";
import { onTap } from "../kit/tap";
import { tone, midi } from "../kit/sound";
import { base, font, neon } from "../style/tokens";

/**
 * MAP — the beast, mapped. Generated from catalog/catalog.json (tools/catalog.ts): one angular
 * tile per final-beast export, grouped by module, its frame lit by status (● used, ◐ partly,
 * ○ unused), its member ticks lit when used, its pips lit in the colour of each page that uses
 * it. The pages sit on top. Tap a page: its wires light every export it uses. Tap a tile: its
 * wires find the pages. Taps never move the camera. Laid out with final-beast repeat(grid|linear).
 */
type Exp = (typeof catalog.exports)[number];
const pageDefs = catalog.pages;
const accent = (k: string) => neon[k as keyof typeof neon];
const TW = 300;
const TH = 132;
const GAP = 24;
const mono = (size: number, color: number, weight = "500") => ({ fontFamily: font.mono, fontSize: size, fill: color, fontWeight: weight as "500" });

const modules = [...new Set(catalog.exports.map((e) => e.module))];
const byModule = modules.map((m) => ({ m, list: catalog.exports.filter((e) => e.module === m) }));
// Logic-driven layout: module blocks flow into the shortest column; the column count is the one
// whose map best matches the screen's shape (a phone gets a tall map, a desktop a wide one).
const narrow = innerWidth < innerHeight;
const blockW = TW + GAP * 2;
function flow(cols: number) {
  const colH = new Array(cols).fill(0) as number[];
  const placed = byModule.map((b) => {
    const c = colH.indexOf(Math.min(...colH));
    const y = colH[c]!;
    colH[c] = y + 56 + b.list.length * (TH + GAP) + 40;
    return { ...b, x: c * blockW, y };
  });
  return { placed, colH, cols };
}
const want = innerWidth / Math.max(1, innerHeight - 200);
const best = [2, 3, 4, 5, 6, 7, 8, 9, 10].map(flow).sort((a, b) => Math.abs(Math.log((a.cols * blockW) / Math.max(...a.colH) / want)) - Math.abs(Math.log((b.cols * blockW) / Math.max(...b.colH) / want)))[0]!;
const blocks = best.placed;
const COLS = best.cols;
const colH = best.colH;
const W = COLS * blockW;
const H = Math.max(...colH);
const top = -360;
const field = { x: 0, y: 0, w: W, h: H };
const all = { x: -80, y: top - 80, w: W + 160, h: H - top + 160 };
const areas: Area[] = [
  { id: "pages", rect: { x: -40, y: top - 60, w: W + 80, h: 340 }, color: "#1ee8ff", icon: "◈" },
  { id: "engine", rect: { x: -40, y: -20, w: W + 80, h: H + 40 }, color: "#b6ff2e", icon: "▦" },
];

type Tile = { e: Exp; node: Container; frame: ReturnType<typeof glow>; x: number; y: number };
type PageNode = { id: string; node: Container; frame: ReturnType<typeof glow>; x: number; y: number; color: number };

function tile(e: Exp, x: number, y: number): Tile {
  const node = new Container({ position: { x, y } });
  node.hitArea = new Rectangle(0, 0, TW, TH);
  const art = new Container({ eventMode: "none", position: { x: TW / 2, y: TH / 2 } });
  node.addChild(art);
  const color = e.status === "used" ? neon.cyan : e.status === "partly" ? neon.amber : base.dim;
  const frame = glow(chamfer({ x: -TW / 2, y: -TH / 2, w: TW, h: TH }, 18), color, e.status === "unused" ? 1.2 : 2, color, e.status === "unused" ? 0.03 : 0.08);
  art.addChild(frame.node);
  const mark = e.status === "used" ? "●" : e.status === "partly" ? "◐" : "○";
  const label = new Text({ text: `${mark} ${e.name}`, style: mono(e.name.length > 18 ? 18 : 21, e.status === "unused" ? 0x8a84b0 : base.bone, "600") });
  label.position.set(-TW / 2 + 16, -TH / 2 + 12);
  const kind = new Text({ text: `${e.kind}${e.uses.length ? ` ×${e.uses.length}` : ""}`, style: mono(14, color) });
  kind.position.set(-TW / 2 + 16, -TH / 2 + 42);
  art.addChild(label, kind);
  // member ticks: lit when used
  if (e.members.length) {
    const ticks = value(repeat(value(linear({ x: -TW / 2 + 16, y: 16 }, { x: Math.min(26, (TW - 40) / e.members.length), y: 0 }, e.members.length)), ({ index }) =>
      surface(rectContour({ x: 0, y: 0, width: Math.min(20, (TW - 40) / e.members.length - 4), height: 8 }), { fill: { color: e.members[index]!.used ? neon.acid : base.dim } })));
    art.addChild(ticks.root);
  }
  // page pips: lit in each page's own accent
  const pips = value(repeat(value(linear({ x: -TW / 2 + 16, y: TH / 2 - 26 }, { x: 34, y: 0 }, pageDefs.length)), ({ index }) => {
    const p = pageDefs[index]!;
    const on = e.pages.includes(p.id);
    return surface(new GraphicsPath().poly([0, 6, 6, 0, 26, 0, 26, 8, 20, 14, 0, 14], true), on ? { fill: { color: accent(p.accent) } } : { outline: { color: base.dim, width: 1.2 } });
  }));
  art.addChild(pips.root);
  return { e, node, frame, x, y };
}

function pageNode(p: (typeof pageDefs)[number], x: number, y: number): PageNode {
  const color = accent(p.accent);
  const node = new Container({ position: { x, y } });
  node.hitArea = new Rectangle(-110, -90, 220, 180);
  const art = new Container({ eventMode: "none" });
  const frame = glow(new GraphicsPath().regularPoly(0, 0, 84, 6, Math.PI / 6), color, 2.5, color, 0.1);
  const t = new Text({ text: p.title.toUpperCase(), style: mono(20, color, "700") });
  t.anchor.set(0.5);
  t.y = 112;
  const n = new Text({ text: String(catalog.exports.filter((e) => e.pages.includes(p.id)).length), style: mono(46, base.bone, "700") });
  n.anchor.set(0.5);
  art.addChild(frame.node, n, t);
  node.addChild(art);
  return { id: p.id, node, frame, x, y, color };
}

const runMap = (world: WorldActor) => {
  let skin: Skin | undefined;
  return mountPrepared(
    world,
    Effect.gen(function* () {
      skin = yield* loadSkin(neon.cyan);
      return () => {
        const root = floor(all, skin);
        for (const a of areas) root.addChild(areaFrame(a.rect, accent(a.id === "pages" ? "cyan" : "acid")).node);
        for (const b of blocks) {
          const h = new Text({ text: `/${b.m}`, style: mono(22, neon.magenta, "700") });
          h.position.set(b.x + GAP, b.y + 14);
          root.addChild(h);
          root.addChild(surface(rectContour({ x: b.x + GAP, y: b.y + 48, width: TW, height: 2 }), { fill: { color: neon.magenta, alpha: 0.5 } }));
        }
        const t = catalog.totals;
        const head = new Text({ text: `● ${t.used}   ◐ ${t.partly}   ○ ${t.unused}   / ${t.exports}`, style: mono(34, base.bone, "700") });
        head.position.set(0, top - 40);
        root.addChild(head);
        return root;
      };
    }),
    {
      bind: (space) =>
        Effect.gen(function* () {
          const wires = yield* space.mount(() => new Container({ eventMode: "none" }));
          const tiles: Tile[] = [];
          for (const b of blocks) {
            // each block's tiles: a final-beast grid (1 column) placement
            const slots = value(grid({ x: b.x + GAP, y: b.y + 64 }, { x: TW, y: 0 }, { x: 0, y: TH + GAP }, 1, b.list.length));
            for (const s of slots) {
              const t = tile(b.list[s.index]!, s.x, s.y);
              yield* space.mount(() => t.node);
              tiles.push(t);
            }
          }
          const spots = value(linear({ x: W / (pageDefs.length * 2), y: top + 140 }, { x: W / pageDefs.length, y: 0 }, pageDefs.length));
          const nodes: PageNode[] = [];
          for (const s of spots) {
            const n = pageNode(pageDefs[s.index]!, s.x, s.y);
            yield* space.mount(() => n.node);
            nodes.push(n);
          }
          yield* Effect.sync(() => play(space, tiles, nodes, wires));
        }),
    },
  );
};

function play(space: SpatialWorld, tiles: Tile[], nodes: PageNode[], wires: Container) {
  const mount = document.getElementById("world")!;
  const camera = makeCamera(space, mount, areas, all, zoomRange);
  pinch(space, () => mount.querySelector("canvas"), zoomRange);
  hud(camera, { focus: () => field });
  const lines = new Graphics({ eventMode: "none" });
  const halo = new Graphics({ eventMode: "none" });
  wires.addChild(halo, lines);
  let sel: { page?: string; tile?: Tile } = {};
  let since = 0;
  const paint = () => {
    for (const t of tiles) {
      const lit = sel.page ? t.e.pages.includes(sel.page) : sel.tile ? t === sel.tile : true;
      t.node.alpha = lit ? 1 : 0.18;
    }
    for (const n of nodes) {
      const lit = sel.tile ? sel.tile.e.pages.includes(n.id) : sel.page ? n.id === sel.page : true;
      n.node.alpha = lit ? 1 : 0.25;
      repaintGlow(n.frame, n.color, n.id === sel.page ? 4 : 2.5, n.color, n.id === sel.page ? 0.3 : 0.1);
    }
  };
  const route = () => {
    const pairs: { a: { x: number; y: number }; b: { x: number; y: number }; color: number }[] = [];
    for (const n of nodes)
      for (const t of tiles)
        if ((sel.page === n.id || sel.tile === t) && t.e.pages.includes(n.id) && (sel.page ? n.id === sel.page : true))
          pairs.push({ a: { x: n.x, y: n.y + 90 }, b: { x: t.x + TW / 2, y: t.y }, color: n.color });
    return pairs;
  };
  const select = (s: typeof sel) => {
    const same = (s.page && s.page === sel.page) || (s.tile && s.tile === sel.tile);
    sel = same ? {} : s;
    since = 0;
    paint();
    tone(midi(sel.page || sel.tile ? 76 : 64), { dur: 0.1, type: "square", gain: 0.08 });
  };
  for (const n of nodes) onTap(n.node, () => select({ page: n.id }));
  for (const t of tiles) onTap(t.node, () => select({ tile: t }));
  breathe(nodes.map((n) => n.node.children[0] as Container), 0.04);
  frames((_, dt) => {
    since += dt;
    const pairs = route();
    if (!pairs.length) {
      lines.clear();
      halo.clear();
      return;
    }
    // wires draw in (a live sweep), then hum
    const k = Math.min(1, since * 2.2);
    const path = new GraphicsPath();
    for (const p of pairs) {
      const my = (p.a.y + p.b.y) / 2;
      path.moveTo(p.a.x, p.a.y).lineTo(p.a.x, p.a.y + (my - p.a.y) * k).lineTo(p.a.x + (p.b.x - p.a.x) * k, p.a.y + (my - p.a.y) * k).lineTo(p.a.x + (p.b.x - p.a.x) * k, p.a.y + (p.b.y - p.a.y) * k);
    }
    const color = pairs[0]!.color;
    paintSurface(halo, path, { outline: { color, width: 14, alpha: 0.1 + 0.05 * Math.sin(since * 8) } });
    paintSurface(lines, path, { outline: { color, width: 2.5, alpha: 0.85 } });
  });
  intro(() => camera.arrive(narrow ? { x: -40, y: top - 60, w: W + 80, h: Math.min(H, 2400) } : all, true));
  expose("__troy", {
    team: "map",
    camera: () => camera.snapshot(),
    tiles: () => tiles.length,
    select: (id: string) => select({ page: id }),
    tile: (name: string) => select({ tile: tiles.find((t) => t.e.name === name) }),
    lit: () => tiles.filter((t) => t.node.alpha === 1).map((t) => t.e.name),
    screen: (name: string) => {
      const n = nodes.find((x) => x.id === name);
      const t = tiles.find((x) => x.e.name === name);
      return space.root.toGlobal(n ? { x: n.x, y: n.y } : { x: t!.x + TW / 2, y: t!.y + TH / 2 });
    },
    ret: () => camera.ret(),
  });
}

boot(runMap);
