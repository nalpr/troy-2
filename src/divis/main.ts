import { Effect, Result } from "effect";
import { Circle, Container, Graphics, GraphicsPath, Rectangle, Text, type PointData, type Texture } from "pixi.js";
import {
  coverageSurface,
  grid,
  gridOccupancy,
  image,
  linear,
  makeTextureAssets,
  worldX,
  worldY,
  mountPrepared,
  radial,
  rectangleCoverage,
  repeat,
  seamedSurface,
  sharedShadow,
  surface,
  type Cell,
  type SpatialWorld,
  type WorldActor,
} from "../fb";
import { boot, expose, zoomRange } from "../kit/boot";
import { makeCamera, pinch, type Area } from "../kit/camera";
import { burst, emoji, ink, stepBits, type Bit } from "../kit/draw";
import { feel, feelings, reasonOf } from "../kit/feel";
import { ghost } from "../kit/ghost";
import { hud, intro } from "../kit/hud";
import { frames, isPressed, motor, value, type Motion } from "../kit/motor";
import { cheer, midi, pop, tone } from "../kit/sound";
import { onTap } from "../kit/tap";

/**
 * DIVIS — the Loop team. Nima's Divis: "the collective; each individual is a div (دیو)".
 * Seven monsters plus DiViS the maker. "Different instincts. Same direction."
 * Their world is the workshop loop from the Divis mythology and the "3D Print My Way Up" board:
 *   LOOK → WANT → ORGANIZE → PREPARE → PRINT → FAIL → GIVE OUT → REPEAT.
 * A div only works in the seat of its own instinct. When the loop meets an empty or wrong seat it
 * waits. Failing sends the work back to PRINT once; then De has learned. What is given out lands
 * on oDivi's shelf (a final-beast gridOccupancy), where neighbouring prints join into one set.
 */
const areas: Area[] = [
  { id: "street", rect: { x: -1800, y: -550, w: 1200, h: 1100 }, color: "#3d2b6b", icon: "🌃" },
  { id: "loop", rect: { x: -600, y: -550, w: 1200, h: 1100 }, color: "#ff9f1c", icon: "🔁" },
  { id: "shelf", rect: { x: 600, y: -550, w: 1200, h: 1100 }, color: "#2ec4b6", icon: "📦" },
];
const all = { x: -1800, y: -550, w: 3600, h: 1100 };

/** The eight divs in loop order (sources: Drive "DiViS: 3D Print My Way Up", Mythology doc). */
const crew = [
  { id: "dedivi", name: "DeDiVi", step: "look", icon: "👀", color: 0x7b5ea7, note: 50, wave: "sawtooth" },
  { id: "lodivi", name: "LODiVi", step: "want", icon: "❤️", color: 0xe0505a, note: 67, wave: "square" },
  { id: "odivi-carrier", name: "ODiVi", step: "organize", icon: "🧺", color: 0x6f8f4e, note: 55, wave: "triangle" },
  { id: "cudivi", name: "cudivi", step: "prepare", icon: "✂️", color: 0x2bb3c0, note: 62, wave: "square" },
  { id: "divis", name: "DiViS", step: "print", icon: "🖨️", color: 0x9b5de5, note: 60, wave: "sine" },
  { id: "de", name: "De", step: "fail", icon: "💥", color: 0xd8c3a5, note: 48, wave: "triangle" },
  { id: "odivi", name: "oDivi", step: "give", icon: "🎁", color: 0xf08a24, note: 64, wave: "triangle" },
  { id: "tidivi", name: "TiDivi", step: "repeat", icon: "🔭", color: 0x4f86c6, note: 72, wave: "sine" },
] as const;
type Wave = OscillatorType;

const ringR = 370;
const seatAt = (k: number) => ({ x: Math.cos(-Math.PI / 2 + (k / 8) * Math.PI * 2) * ringR, y: Math.sin(-Math.PI / 2 + (k / 8) * Math.PI * 2) * ringR });
const street = [3, 6, 1, 7, 0, 5, 2, 4].map((k, i) => ({ k, x: -1200 + ((i % 3) - 1) * 250 + (i >= 6 ? 125 : 0), y: -300 + Math.floor(i / 3) * 290 }));
const shelf = { x: 760, y: -440, cell: 160, cols: 6, rows: 5 };
const kinds = ["cube", "star", "heart", "gear", "ring"] as const;
type Kind = (typeof kinds)[number];
feelings.role = { face: "🤨", pitch: 0.9, meaning: "this is not my instinct's seat" };

const cardPath = (w: number, h: number) => new GraphicsPath().roundRect(-w / 2, -h / 2, w, h, 26);

/** A div as a tarot-like card: Nima's own art inside a frame, its instinct icon below. */
function card(i: number, tex: Texture, at: PointData) {
  const c = crew[i]!;
  const node = new Container({ position: at });
  node.hitArea = new Rectangle(-95, -120, 190, 240);
  const art = new Container({ eventMode: "none" });
  // seamedSurface: each layer draws its own silhouette shadow right before its face.
  // Tarot-like card (mood from Nima's Pinterest saves): cream card, gold inner frame, colour plate.
  // seamedSurface: each piece draws its own silhouette shadow right before its face.
  const body = seamedSurface(
    [
      { contour: cardPath(184, 236), treatment: { fill: { color: 0xfff3dc }, outline: { color: ink, width: 5 } } },
      { contour: new GraphicsPath().roundRect(-80, -106, 160, 212, 18), treatment: { outline: { color: 0xd4a017, width: 3 } } },
      { contour: new GraphicsPath().roundRect(-74, -100, 148, 148, 20), treatment: { fill: { color: c.color }, outline: { color: 0xd4a017, width: 3 } } },
    ],
    { offset: { x: 8, y: 10 }, fill: { color: 0x000000, alpha: 0.28 } },
  );
  const corners = value(repeat(value(grid({ x: -70, y: 94 }, { x: 140, y: 0 }, { x: 0, y: 0 }, 2, 1)), () =>
    new Graphics().poly(starPts(4, 9, 3), true).fill(0xd4a017)));
  body.addChild(corners.root);
  const pic = image(tex, { anchor: 0.5, width: 142, height: 142 });
  pic.y = -26;
  const face = new Container();
  face.addChild(pic);
  const badge = new Graphics().circle(0, 88, 24).fill(c.color).stroke({ color: ink, width: 4 });
  const icon = emoji(c.icon, 28);
  icon.y = 88;
  art.addChild(body, face, badge, icon);
  node.addChild(art);
  return { node, art, face, i, c, seat: -1, target: undefined as PointData | undefined, from: { x: at.x, y: at.y }, act: 0, actKind: "" };
}
type Card = ReturnType<typeof card>;

const starPts = (n: number, r: number, q: number) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const d = i % 2 ? q : r;
    return [Math.cos(a) * d, Math.sin(a) * d];
  }).flat();

function printShape(kind: Kind, color: number) {
  const p = new GraphicsPath();
  if (kind === "cube") p.roundRect(-44, -44, 88, 88, 12);
  else if (kind === "star") p.poly(starPts(5, 56, 24), true);
  else if (kind === "heart") p.moveTo(0, 40).bezierCurveTo(-70, -10, -40, -60, 0, -26).bezierCurveTo(40, -60, 70, -10, 0, 40);
  else if (kind === "gear") p.poly(starPts(9, 54, 40), true);
  else p.circle(0, 0, 50);
  return surface(p, { fill: { color }, outline: { color: ink, width: 5 } });
}

function backdrop() {
  const root = new Container({ eventMode: "none" });
  root.addChild(new Graphics().rect(-1800, -550, 1200, 1100).fill(0x221640).rect(-600, -550, 1200, 1100).fill(0x2e1d4f).rect(600, -550, 1200, 1100).fill(0x1c2f45));
  // Street: a night city (repeat linear towers, grid of lit windows) — "Look outside. Something's happening."
  const towers = value(repeat(value(linear({ x: -1760, y: 550 }, { x: 150, y: 0 }, 8)), ({ index }) => {
    const h = 380 + ((index * 137) % 260);
    const t = new Graphics().rect(0, -h, 120, h).fill(0x150d2b);
    const lit = value(repeat(value(grid({ x: 18, y: -h + 24 }, { x: 34, y: 0 }, { x: 0, y: 44 }, 3, Math.floor((h - 40) / 44))), ({ index: w }) =>
      new Graphics().rect(0, 0, 18, 22).fill({ color: 0xffd166, alpha: (w * 7 + index) % 5 === 0 ? 0.9 : 0.12 })));
    t.addChild(lit.root);
    return t;
  }));
  towers.root.alpha = 0.9;
  root.addChild(towers.root);
  const moon = new Graphics().circle(-760, -430, 60).fill(0xfff3c4);
  root.addChild(moon);
  // Loop: eight seats on a radial repeat, plus the road between them.
  root.addChild(new Graphics().circle(0, 0, ringR).stroke({ color: 0xffd166, width: 14, alpha: 0.25 }));
  const dots = value(repeat(value(radial({ x: 0, y: 0 }, { count: 48, radius: ringR, start: 0, sweep: Math.PI * 2, facing: "radial" })), () =>
    new Graphics().roundRect(-6, -3, 12, 6, 3).fill({ color: 0xffd166, alpha: 0.6 })));
  root.addChild(dots.root);
  const seats = value(repeat(value(radial({ x: 0, y: 0 }, { count: 8, radius: ringR, start: -Math.PI / 2, sweep: Math.PI * 2, facing: "fixed" })), ({ index }) => {
    const s = new Container();
    const pad = new Graphics().circle(0, 0, 138).fill({ color: crew[index]!.color, alpha: 0.35 }).stroke({ color: crew[index]!.color, width: 6 });
    const ico = emoji(crew[index]!.icon, 46);
    ico.y = -96;
    s.addChild(pad, ico);
    return s;
  }));
  root.addChild(seats.root);
  // Shelf: oDivi's grid of cells (repeat grid), the same cells gridOccupancy counts.
  root.addChild(new Graphics().roundRect(shelf.x - 30, shelf.y - 30, shelf.cols * shelf.cell + 60, shelf.rows * shelf.cell + 60, 30).fill(0x6b4226).stroke({ color: ink, width: 6 }));
  const cells = value(repeat(value(grid({ x: shelf.x, y: shelf.y }, { x: shelf.cell, y: 0 }, { x: 0, y: shelf.cell }, shelf.cols, shelf.rows)), () =>
    new Graphics().roundRect(8, 8, shelf.cell - 16, shelf.cell - 16, 18).fill(0x8a5a3b).stroke({ color: 0x4a2c17, width: 4 })));
  root.addChild(cells.root);
  for (const x of [-600, 600]) root.addChild(new Graphics().rect(x - 4, -550, 8, 1100).fill({ color: 0xffffff, alpha: 0.25 }));
  return { root, seats: seats.copies.map((c) => c.node), windows: towers.copies, moon };
}

const runDivis = (world: WorldActor) => {
  let decor!: ReturnType<typeof backdrop>;
  let textures: Texture[] = [];
  return mountPrepared(
    world,
    Effect.gen(function* () {
      // final-beast texture assets: Nima's Divis art, loaded and owned by the composition scope.
      const assets = yield* makeTextureAssets();
      textures = yield* Effect.all(crew.map((c) => assets.image(`./art/${c.id}.png`)), { concurrency: 8 });
      return () => {
        decor = backdrop();
        return decor.root;
      };
    }),
    {
      bind: (space) =>
        Effect.gen(function* () {
          const sets = yield* space.mount(() => new Container({ eventMode: "none" }));
          const cards: Card[] = [];
          for (const s of street) {
            const c = card(s.k, textures[s.k]!, s);
            yield* space.mount(() => c.node);
            space.bindGrab({ node: c.node, scope: c.node, point: { x: 0, y: 0 } }, c.node);
            cards[s.k] = c;
          }
          const fx = yield* space.mount(() => new Container({ eventMode: "none" }));
          yield* Effect.sync(() => play(world, space, cards, sets, fx, decor, textures));
        }),
    },
  );
};

type Print = { node: Container; art: Container; kind: Kind; cell: Cell; target?: PointData; from: PointData };

function play(world: WorldActor, space: SpatialWorld, cards: Card[], sets: Container, fx: Container, decor: ReturnType<typeof backdrop>, textures: Texture[]) {
  const mount = document.getElementById("world")!;
  const camera = makeCamera(space, mount, areas, all, zoomRange);
  pinch(space, () => mount.querySelector("canvas"), zoomRange);
  const move = motor(world);
  const bits: Bit[] = [];
  const prints: Print[] = [];
  const areaOf = (p: PointData) => camera.areaAt(p)?.id ?? "loop";
  const voice = (c: Card, k = 0) => tone(midi(c.c.note + k), { dur: 0.25, type: c.c.wave as Wave, gain: 0.25 });
  hud(camera, { focus: () => ({ x: -560, y: -540, w: 1120, h: 1080 }) });

  // ---- seats: a final-beast gridOccupancy of one row, column = instinct ----
  const seated = () => cards.filter((c) => c.seat >= 0).map((c) => ({ owner: c.i, cells: [{ column: c.seat, row: 0 }] }));
  const trySeat = (c: Card, k: number): string | undefined => {
    const others = seated().filter((p) => p.owner !== c.i);
    const r = gridOccupancy([...others, { owner: c.i, cells: [{ column: k, row: 0 }] }]);
    if (Result.isFailure(r)) return r.failure.reason;
    if (k !== c.i) return "role";
    return undefined;
  };
  const nearestSeat = (p: PointData) => {
    let best = -1;
    let bd = 170;
    for (let k = 0; k < 8; k++) {
      const s = seatAt(k);
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < bd) [best, bd] = [k, d];
    }
    return best;
  };

  // ---- shelf: gridOccupancy of prints; neighbours become one connected set ----
  const shelfMap = () => gridOccupancy(prints.map((p, owner) => ({ owner, cells: [p.cell] })));
  const cellCentre = (c: Cell) => ({ x: shelf.x + (c.column + 0.5) * shelf.cell, y: shelf.y + (c.row + 0.5) * shelf.cell });
  const cellAt = (p: PointData): Cell => ({ column: Math.floor((p.x - shelf.x) / shelf.cell), row: Math.floor((p.y - shelf.y) / shelf.cell) });
  const onShelf = (c: Cell) => c.column >= 0 && c.row >= 0 && c.column < shelf.cols && c.row < shelf.rows;
  let setCount = 0;
  const redrawSets = () => {
    sets.removeChildren().forEach((n) => n.destroy());
    const map = shelfMap();
    if (Result.isFailure(map)) return;
    let count = 0;
    for (const comp of map.success.components) {
      if (comp.length < 2) continue;
      count++;
      const faces = comp.map((c) => ({ x: shelf.x + c.column * shelf.cell + 4, y: shelf.y + c.row * shelf.cell + 4, width: shelf.cell - 8, height: shelf.cell - 8 }));
      const regions = value(rectangleCoverage(faces));
      sets.addChild(sharedShadow(regions, { offset: { x: 10, y: 12 }, fill: { color: 0x000000, alpha: 0.35 } }));
      sets.addChild(coverageSurface(regions, { fill: { color: 0xffe9a8, alpha: 0.9 }, outline: { color: 0xffd166, width: 8 } }));
    }
    if (count > setCount) cheer();
    setCount = count;
  };
  const freeCell = (): Cell | undefined => {
    for (let row = 0; row < shelf.rows; row++)
      for (let column = 0; column < shelf.cols; column++) if (!prints.some((p) => p.cell.column === column && p.cell.row === row)) return { column, row };
  };
  const printNode = (kind: Kind, color: number, at: PointData) => {
    const node = new Container({ position: at });
    node.hitArea = new Circle(0, 0, 70);
    const art = new Container({ eventMode: "none" });
    art.addChild(printShape(kind, color));
    node.addChild(art);
    return { node, art };
  };
  /** A print joins the shelf. `held` is a print already in the World (the one ODiVi carried). */
  const addPrint = (kind: Kind, color: number, held?: { node: Container; art: Container }) => {
    const cell = freeCell();
    if (!cell) return;
    const at = cellCentre(cell);
    const { node, art } = held ?? printNode(kind, color, at);
    const p: Print = { node, art, kind, cell, from: at, target: held ? at : undefined };
    prints.push(p);
    const wire = () => {
      space.bindGrab({ node, scope: node, point: { x: 0, y: 0 } }, node);
      node.on("pointerdown", () => (heldPrint = p));
      onTap(node, () => { tone(midi(72 + kinds.indexOf(kind) * 2), { dur: 0.2, type: "sine", gain: 0.3 }); art.scale.set(1.25); });
    };
    if (held) {
      wire();
      setTimeout(redrawSets, 900);
    } else move.edit((sp) => Effect.asVoid(sp.mount(() => node)), (ok) => ok && (wire(), redrawSets()));
    bits.push(...burst(fx, held ? node.position : at, [color, 0xffffff, 0xffd166], 16));
  };

  // ---- grabbing and dropping ----
  let held: Card | undefined;
  let heldPrint: Print | undefined;
  const wireCard = (c: Card) => {
    c.node.on("pointerdown", () => {
      held = c;
      c.from = { x: c.node.x, y: c.node.y };
      c.target = undefined;
    });
    onTap(c.node, () => perform(c, true));
  };
  cards.forEach(wireCard);
  window.addEventListener("pointerup", () => {
    const c = held;
    held = undefined;
    if (c) {
      // Holding hands in a line, or carrying a print: a drop is just a drop, not a seat.
      if (lined || (carry && c === cards[2])) return;
      if (Math.hypot(c.node.x - c.from.x, c.node.y - c.from.y) < 16) return;
      const k = nearestSeat(c.node.position);
      if (k < 0) {
        if (c.seat >= 0) { c.seat = -1; pop(); }
        c.target = { x: Math.max(-1720, Math.min(1720, c.node.x)), y: Math.max(-440, Math.min(440, c.node.y)) };
        return;
      }
      const why = trySeat(c, k);
      if (why) {
        // Refusal has a reason: the card wobbles and goes back where it came from.
        feel(fx, { x: c.node.x, y: c.node.y - 150 }, why, c.art);
        c.target = { ...c.from };
        return;
      }
      c.seat = k;
      c.target = seatAt(k);
      voice(c, 12);
      bits.push(...burst(fx, seatAt(k), [c.c.color, 0xffffff], 18));
      if (cards.every((d) => d.seat === d.i)) cheer();
    }
    const p = heldPrint;
    heldPrint = undefined;
    if (p) {
      const cell = cellAt(p.node.position);
      if (cell.column === p.cell.column && cell.row === p.cell.row) { p.target = cellCentre(p.cell); return; }
      const reason = !onShelf(cell)
        ? "coordinate"
        : (() => {
            const r = gridOccupancy(prints.map((q, owner) => ({ owner, cells: [q === p ? cell : q.cell] })));
            return Result.isFailure(r) ? r.failure.reason : undefined;
          })();
      if (reason) {
        feel(fx, { x: p.node.x, y: p.node.y - 100 }, reason, p.art);
        p.target = cellCentre(p.cell);
        return;
      }
      p.cell = cell;
      p.target = cellCentre(cell);
      tone(midi(76), { dur: 0.12, type: "sine", gain: 0.25 });
      redrawSets();
    }
  });

  // ---- the loop ----
  const loop = { color: 0xffffff, at: 0, t: 0, lap: 0, idea: undefined as Kind | undefined, stage: 0, learned: new Set<Kind>(), waiting: false, made: 0 };
  const spark = new Graphics().star(0, 0, 6, 30, 14).fill(0xffe14d).stroke({ color: ink, width: 3 });
  fx.addChild(spark);
  const ideaView = new Container();
  ideaView.alpha = 0;
  fx.addChild(ideaView);
  const setIdea = (k: Kind | undefined, color = 0xffffff) => {
    ideaView.removeChildren().forEach((n) => n.destroy());
    loop.idea = k;
    loop.color = color;
    if (k) ideaView.addChild(printShape(k, color));
  };
  /** Each div's playable feature, from its Drive dossier. */
  function perform(c: Card, byTap = false) {
    c.act = 0.001;
    c.actKind = c.c.step;
    voice(c);
    if (byTap) return;
    const s = seatAt(c.i);
    switch (c.c.step) {
      case "look": bits.push(...burst(fx, s, [0xffffff, 0xb8a1e3], 10, 160)); break;
      case "want": {
        const k = kinds[loop.lap % kinds.length]!;
        setIdea(k, crew[(loop.lap * 3) % 8]!.color);
        ideaView.alpha = 0.25;
        loop.stage = 1;
        bits.push(...burst(fx, s, [0xff4d6d, 0xff8fab], 12, 200));
        break;
      }
      case "organize": ideaView.alpha = 0.4; bits.push(...burst(fx, { x: 0, y: 0 }, [0x6f8f4e, 0xffd166], 10, 140)); break;
      case "prepare": ideaView.alpha = 0.6; break;
      case "print": ideaView.alpha = 1; ideaView.scale.set(0.2); loop.stage = 2; break;
      case "fail":
        if (loop.idea && !loop.learned.has(loop.idea)) {
          // "I try. I fail. I learn." The first print of a new idea crumbles; back to PRINT.
          loop.learned.add(loop.idea);
          // The print tries to wear its picture, but a new idea has none yet: final-beast's texture
          // loader really fails (TextureUnavailable) and De shows it. Next time De has learned.
          const de = c;
          void Effect.runPromise(Effect.result(Effect.scoped(Effect.gen(function* () {
            const assets = yield* makeTextureAssets();
            // The idea's picture is still blank (four empty bytes): it cannot be decoded.
            return yield* assets.image(`data:image/png;base64,AAAA#${loop.idea}`);
          })))).then((r) => {
            if (Result.isFailure(r)) feel(fx, { x: de.node.x, y: de.node.y - 160 }, reasonOf(r.failure), de.art);
          });
          bits.push(...burst(fx, { x: 0, y: 0 }, [0xd8c3a5, 0x9a8a74, 0xffffff], 26, 320));
          ideaView.alpha = 0.3;
          tone(140, { dur: 0.4, type: "sawtooth", slide: 0.4, gain: 0.25 });
          return "retry";
        }
        break;
      case "give":
        // ODiVi carries the print to oDivi (sheet: "ODiVi carries"; the boards disagree on who
        // organizes and who carries: kept open, see the INDEX conflicts). The loop waits.
        if (loop.idea) {
          carry = { stage: "fetch", kind: loop.idea, color: loop.color, busy: false };
          return "carry";
        }
        break;
      case "repeat": loop.lap++; break;
    }
    return undefined;
  }

  // ---- ODiVi carries the print: a Joint (attach). Letting go keeps the pose (remove + twin). ----
  type Carry = { stage: "fetch" | "walk" | "home"; kind: Kind; color: number; busy: boolean; print?: { node: Container; art: Container } };
  let carry: Carry | undefined;
  let carries = 0;
  const top = { x: 0, y: -175 };
  const centre = { x: 0, y: 60 };
  const giveSpot = () => {
    const s = seatAt(6);
    return { x: s.x * 0.62, y: s.y * 0.62 + 40 };
  };
  const driveCarry = () => {
    if (!carry || carry.busy) return;
    const od = cards[2]!;
    const dest = carry.stage === "fetch" ? centre : carry.stage === "walk" ? giveSpot() : seatAt(2);
    if (Math.hypot(od.node.x - dest.x, od.node.y - dest.y) > 6) {
      if (od !== held) od.target = dest;
      return;
    }
    const k = carry;
    if (k.stage === "fetch") {
      // Pick up: the print is mounted on ODiVi's back and attached there.
      k.busy = true;
      const print = printNode(k.kind, k.color, { x: od.node.x + top.x, y: od.node.y + top.y });
      move.edit(
        (sw) =>
          Effect.gen(function* () {
            yield* sw.mount(() => print.node);
            yield* sw.attach({ node: print.node, scope: print.node, point: { x: 0, y: 0 } }, { node: od.node, scope: od.node, point: top });
          }),
        (ok, reason) => {
          k.busy = false;
          if (!ok) return feel(fx, { x: od.node.x, y: od.node.y - 200 }, reason ?? "conflict", od.art);
          k.print = print;
          k.stage = "walk";
          setIdea(undefined);
          ideaView.alpha = 0;
          perform(od, true);
        },
      );
    } else if (k.stage === "walk") {
      // Hand over: final-beast has no detach, so the print is removed and a twin is mounted at the
      // very same pose (dec-006). oDivi gives it out to the shelf.
      k.busy = true;
      const old = k.print!;
      const twin = printNode(k.kind, k.color, { x: old.node.x, y: old.node.y });
      twin.node.rotation = old.node.rotation;
      move.edit(
        (sw) =>
          Effect.gen(function* () {
            yield* sw.remove(old.node);
            yield* sw.mount(() => twin.node);
          }),
        (ok, reason) => {
          k.busy = false;
          if (!ok) return feel(fx, { x: od.node.x, y: od.node.y - 200 }, reason ?? "busy", od.art);
          lastHandover = { x: Math.round(twin.node.x), y: Math.round(twin.node.y) };
          perform(cards[6]!, true);
          addPrint(k.kind, k.color, twin);
          loop.made++;
          k.stage = "home";
        },
      );
    } else {
      carry = undefined;
      carries++;
      loop.at = 7;
      loop.t = 0;
    }
  };
  let lastHandover: PointData | undefined;

  // ---- 🟰 The crew lines up: a Line (linkDistribution equal + linkAlignment chain) ----
  let lined = false;
  const at0 = (n: Container) => ({ node: n, scope: n, point: { x: 0, y: 0 } });
  const lineUp = () => {
    if (carry) return feel(fx, cards[2]!.node.position, "busy", cards[2]!.art);
    if (!lined) {
      const crewNodes = cards.map((c) => c.node);
      const start = { x: -1700, y: 400 };
      move.edit(
        (sw) =>
          Effect.gen(function* () {
            yield* sw.transform(crewNodes[0]!, { translate: { x: start.x - crewNodes[0]!.x, y: start.y - crewNodes[0]!.y } });
            yield* sw.distributeOnce({ anchors: crewNodes.map(at0), axis: worldX, spacing: { kind: "fixed", gaps: 215 }, references: [0] });
            for (const n of crewNodes.slice(1)) yield* sw.alignOnce(at0(n), at0(crewNodes[0]!), worldY);
            yield* sw.linkDistribution({ anchors: crewNodes.map(at0), axis: worldX, spacing: { kind: "equal" }, references: [0, 7] });
            for (let i = 1; i < 8; i++) yield* sw.linkAlignment(at0(crewNodes[i]!), at0(crewNodes[i - 1]!), worldY);
          }),
        (ok, reason) => {
          if (!ok) return cards.forEach((c) => feel(fx, { x: c.node.x, y: c.node.y - 150 }, reason ?? "conflict", c.art));
          lined = true;
          for (const c of cards) {
            c.seat = -1;
            c.target = undefined;
            voice(c, 7);
          }
          cheer();
        },
      );
      return;
    }
    // Let go of hands: every div is removed and a twin mounted at its pose (no detach).
    const twins = cards.map((c) => {
      const t = card(c.i, textures[c.i]!, { x: c.node.x, y: c.node.y });
      return t;
    });
    move.edit(
      (sw) =>
        Effect.gen(function* () {
          for (const [i, c] of cards.entries()) {
            yield* sw.remove(c.node);
            yield* sw.mount(() => twins[i]!.node);
            sw.bindGrab(at0(twins[i]!.node), twins[i]!.node);
          }
          sw.root.setChildIndex(fx, sw.root.children.length - 1);
        }),
      (ok, reason) => {
        if (!ok) return feel(fx, cards[0]!.node.position, reason ?? "busy");
        twins.forEach((t, i) => {
          cards[i] = t;
          wireCard(t);
        });
        lined = false;
        pop();
      },
    );
  };
  const lineBtn = document.createElement("button");
  lineBtn.className = "btn clap";
  lineBtn.textContent = "🟰";
  lineBtn.setAttribute("aria-label", "line up the crew");
  lineBtn.onclick = lineUp;
  document.querySelector(".tools")?.prepend(lineBtn);

  expose("__troy", {
    lineUp,
    lined: () => lined,
    carry: () => (carry ? carry.stage : carries),
    handover: () => lastHandover,
    xs: () => cards.map((c) => Math.round(c.node.x)),
    team: "divis",
    camera: () => camera.snapshot(),
    screen: (name: string) => {
      if (name.startsWith("seat")) return space.root.toGlobal(seatAt(Number(name.slice(4))));
      if (name.startsWith("p")) return space.root.toGlobal(prints[Number(name.slice(1))]!.node.position);
      if (name.startsWith("cell")) { const [c, r] = name.slice(4).split(",").map(Number); return space.root.toGlobal(cellCentre({ column: c!, row: r! })); }
      return space.root.toGlobal(cards[crew.findIndex((c) => c.id === name)]!.node.position);
    },
    state: () => ({
      seats: cards.map((c) => c.seat),
      loop: { at: loop.at, lap: loop.lap, idea: loop.idea, waiting: loop.waiting, made: loop.made, learned: [...loop.learned] },
      prints: prints.map((p) => [p.kind, p.cell.column, p.cell.row]),
      printNodes: prints.map((p) => [Math.round(p.node.x), Math.round(p.node.y), p.node.destroyed, p.node.parent ? 1 : 0, p.art.scale.x]),
      sets: setCount,
      feelings: (window as unknown as { __feelings: { reason: string }[] }).__feelings.map((f) => f.reason),
      sent: move.stats(),
    }),
    seatAll: () => { for (const c of cards) { c.seat = c.i; c.target = seatAt(c.i); } },
    approach: (id: string) => camera.approach(areas.find((a) => a.id === id)!),
    ret: () => camera.ret(),
  });

  const g = ghost([
    () => {
      const c = cards.find((d) => d.seat < 0 && !cards.some((o) => o.seat === d.i));
      if (!c) return undefined;
      const a = space.root.toGlobal(c.node.position);
      const b = space.root.toGlobal(seatAt(c.i));
      return [{ at: a, ms: 400 }, { at: a, down: true, ms: 300 }, { at: b, down: true, ms: 1300 }, { at: b, ms: 300 }];
    },
    () => {
      const c = cards[5]!;
      const a = space.root.toGlobal(c.node.position);
      return [{ at: a, ms: 400 }, { at: a, down: true, ms: 200 }, { at: a, ms: 300 }];
    },
    () => {
      if (prints.length < 2 || camera.current?.id !== "shelf") return undefined;
      const p = prints[prints.length - 1]!;
      const a = space.root.toGlobal(p.node.position);
      const free = freeCell();
      if (!free) return undefined;
      const b = space.root.toGlobal(cellCentre(free));
      return [{ at: a, ms: 400 }, { at: a, down: true, ms: 300 }, { at: b, down: true, ms: 1000 }, { at: b, ms: 300 }];
    },
  ]);
  intro("👀❤️🖨️💥🎁", "#9b5de5", () => {
    camera.arrive({ x: -1800, y: -550, w: 1200, h: 1100 });
    g.start(2400);
  });

  const step = 1.1;
  frames((t, dt) => {
    stepBits(bits, dt);
    driveCarry();
    // Loop: the spark walks seat to seat and waits where the right div is missing.
    const here = cards[loop.at]!;
    const ready = here.seat === loop.at && !carry;
    loop.waiting = !ready;
    if (ready) {
      loop.t += dt;
      if (loop.t >= step) {
        loop.t = 0;
        const r = perform(here);
        loop.at = r === "retry" ? 4 : r === "carry" ? loop.at : (loop.at + 1) % 8;
      }
    } else loop.t = 0;
    const a = seatAt(loop.at);
    const nxt = seatAt((loop.at + 1) % 8);
    const k = ready ? Math.min(1, loop.t / step) : 0;
    spark.position.set(a.x + (nxt.x - a.x) * k * 0.15, a.y + (nxt.y - a.y) * k * 0.15 - 150);
    spark.rotation += dt * 3;
    spark.scale.set(loop.waiting ? 1 + Math.sin(t * 8) * 0.25 : 1);
    decor.seats.forEach((s, i) => (s.alpha = i === loop.at && loop.waiting ? 0.6 + Math.sin(t * 8) * 0.4 : cards[i]!.seat === i ? 1 : 0.55));
    if (ideaView.scale.x < 1) ideaView.scale.set(Math.min(1, ideaView.scale.x + dt * 1.2));
    ideaView.rotation = Math.sin(t) * 0.1;
    // Puppetry (unconstrained art layer) and snapping (World transforms).
    const moves: Motion[] = [];
    for (const c of cards) {
      const ar = areaOf(c.node.position);
      if (c.act > 0) {
        c.act += dt / 0.8;
        if (c.act >= 1) c.act = 0;
      }
      const e = Math.sin(Math.PI * c.act);
      c.face.rotation = 0;
      c.face.scale.set(1);
      switch (c.actKind) {
        case "look": c.face.scale.x = c.act > 0 ? Math.cos(c.act * Math.PI * 2) : 1; break; // two-faced flip
        case "want": case "prepare": c.face.scale.set(1 + e * 0.18, 1 - e * 0.12); break; // chomp
        case "fail": c.art.rotation = Math.sin(c.act * 18) * 0.35 * (1 - c.act); break; // self-righting wobble
        case "repeat": c.face.rotation = Math.round(c.act * 8) * (Math.PI / 4); break; // indexed rotating head
        case "organize": case "give": c.face.y = -e * 18; break; // shell / tray opens
        case "print": c.art.alpha = 0.7 + e * 0.3; break;
      }
      // Each area has its own rule: the street sleeps, the loop keeps the beat, the shelf is still.
      const sway = ar === "street" ? Math.sin(t * 1.2 + c.i) * 4 : ar === "loop" && c.seat === c.i ? -Math.abs(Math.sin(t * Math.PI / step)) * 8 : 0;
      c.art.y = sway - e * 30;
      c.art.alpha = ar === "street" ? 0.85 : 1;
      if (c !== held && c.target) {
        const dx = c.target.x - c.node.x;
        const dy = c.target.y - c.node.y;
        const d = Math.hypot(dx, dy);
        if (d < 1) c.target = undefined;
        else if (carry && c === cards[2]) {
          // ODiVi walks (carrying), it does not snap.
          const k = Math.min(1, (300 * dt) / d);
          moves.push({ scope: c.node, edit: { translate: { x: dx * k, y: dy * k } } });
          c.art.rotation = Math.sin(t * 10) * 0.06;
        } else moves.push({ scope: c.node, edit: { translate: { x: dx * Math.min(1, dt * 9), y: dy * Math.min(1, dt * 9) } } });
      }
    }
    for (const p of prints) {
      p.art.scale.set(p.art.scale.x + (1 - p.art.scale.x) * Math.min(1, dt * 6));
      p.art.rotation = Math.sin(t * 2 + p.cell.column) * 0.05;
      if (p !== heldPrint && p.target && !p.node.destroyed) {
        const dx = p.target.x - p.node.x;
        const dy = p.target.y - p.node.y;
        if (Math.hypot(dx, dy) < 1) p.target = undefined;
        else moves.push({ scope: p.node, edit: { translate: { x: dx * Math.min(1, dt * 9), y: dy * Math.min(1, dt * 9) } } });
      }
    }
    if (!isPressed()) move.send(moves);
    decor.moon.alpha = 0.8 + Math.sin(t) * 0.2;
  });
  void Text;
}

boot(runDivis);
