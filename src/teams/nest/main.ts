import { Effect, Result } from "effect";
import { Circle, Container, Graphics, GraphicsContext, GraphicsPath, type PointData } from "pixi.js";
import type { Texture } from "pixi.js";
import { coverageSurface, gridOccupancy, makeTextureAssets, mountPrepared, pattern, radial, rectangleCoverage, repeat, grid, sharedShadow, surface, type Cell, type Face, type SpatialWorld, type WorldActor } from "../../engine";
import { feel } from "../../kit/feel";
import { hats, puff, type Puff } from "./parts";
import { boot, expose, zoomRange } from "../../kit/boot";
import { areaFrame, floor, glow } from "../../kit/neon";
import { base, hex, neon } from "../../style/tokens";
import { loadSkin } from "../../kit/neon";
import { breathe, trail } from "../../kit/fx";
import { makeCamera, pinch, type Area } from "../../kit/camera";
import { burst, face, ink, stepBits, type Bit } from "../../kit/draw";
import { ghost } from "../../kit/ghost";
import { hud, intro } from "../../kit/hud";
import { frames, isPressed, motor, value, type Motion } from "../../kit/motor";
import { boop, cheer, midi, pentatonic, pop, tone } from "../../kit/sound";
import { onTap } from "../../kit/tap";
import { GestureRejected, lifetime } from "../../kit/gesture";

/**
 * NEST — the Family team. Fluffy puffs wander, bump and blush. Bumping is only contact:
 * touching is not belonging. Hold still on empty ground, then draw a loop around puffs, and
 * they become a family: same hat, hands held, they stay together, sing one chord, and come
 * running when one of them is carried away. Families are membership, not geometry, so they
 * use no constraint: every step is a final-beast transform the team asks the World for.
 */
const areas: Area[] = [
  { id: "pond", rect: { x: -1800, y: -550, w: 1200, h: 1100 }, color: hex(neon.cyan), icon: "💧" },
  { id: "meadow", rect: { x: -600, y: -550, w: 1200, h: 1100 }, color: hex(neon.acid), icon: "🌷" },
  { id: "breeze", rect: { x: 600, y: -550, w: 1200, h: 1100 }, color: hex(neon.violet), icon: "🍃" },
];
const all = { x: -1800, y: -550, w: 3600, h: 1100 };
const rule: Record<string, { speed: number; drift: PointData; bob: number }> = {
  pond: { speed: 45, drift: { x: 0, y: 0 }, bob: 1 },
  meadow: { speed: 90, drift: { x: 0, y: 0 }, bob: 0 },
  breeze: { speed: 70, drift: { x: 14, y: -6 }, bob: 0.4 },
};

const tulipLooks = [neon.acid, neon.magenta, neon.cyan, neon.amber].map((c) =>
  new GraphicsContext().moveTo(0, 0).lineTo(0, -34).stroke({ color: base.dim, width: 2 }).poly([-12, -34, -12, -56, -4, -48, 0, -60, 4, -48, 12, -56, 12, -34]).stroke({ color: c, width: 2.5 }),
);
/** The tulip field, `f` times denser on each side: a `grid` placement fed to `repeat`. */
const tulipField = (f: number) =>
  Result.flatMap(grid({ x: -560, y: -480 }, { x: 140 / f, y: 0 }, { x: 60 / f, y: 170 / f }, 8 * f, 6 * f), (slots) =>
    repeat(slots, ({ index }) => {
      const g = new Graphics(tulipLooks[index % 4]!);
      g.scale.set(Math.max(0.3, 1 / Math.sqrt(f)));
      return g;
    }),
  );

function backdrop() {
  const root = floor(all);
  for (const ar of areas) root.addChild(areaFrame(ar.rect, Number(`0x${ar.color.slice(1)}`)).node);
  // Pond: concentric scan rings; lily pads are a radial repeat of hexes.
  for (const [rx, ry, a] of [[500, 400, 0.9], [410, 320, 0.5], [300, 230, 0.3]] as const)
    root.addChild(glow(new GraphicsPath().ellipse(-1200, 0, rx, ry), neon.cyan, 2, neon.cyan, a === 0.9 ? 0.05 : 0).node);
  const pads = value(repeat(value(radial({ x: -1200, y: 0 }, { count: 7, radius: 300, start: 0.3, sweep: Math.PI * 2, facing: "radial" })), () =>
    surface(new GraphicsPath().regularPoly(0, 0, 34, 6, 0), { fill: { color: neon.cyan, alpha: 0.08 }, outline: { color: neon.cyan, width: 2 } })));
  root.addChild(pads.root);
  const field = new Container();
  field.addChild(value(tulipField(1)).root);
  root.addChild(field);
  // Breeze: drifting dashes (repeat grid) instead of clouds.
  const clouds = value(repeat(value(grid({ x: 700, y: -470 }, { x: 330, y: 60 }, { x: -120, y: 260 }, 3, 4)), () =>
    surface(new GraphicsPath().moveTo(-60, 0).lineTo(20, 0).moveTo(34, 0).lineTo(60, 0).moveTo(-30, 18).lineTo(30, 18), { outline: { color: neon.violet, width: 2.5, alpha: 0.7 } })));
  root.addChild(clouds.root);
  return { root, clouds: clouds.copies.map((c) => c.frame), field };
}

/** One quilt pattern per family colour: hearts on the family's own colour. */
const quiltUrl = (c: number) => {
  const hex = `#${c.toString(16).padStart(6, "0")}`;
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="#0c0a16"/><rect width="48" height="48" fill="${hex}" fill-opacity=".14"/><path d="M12 10l6 8-6 8-6-8z" fill="none" stroke="${hex}" stroke-width="2"/><path d="M36 34l6 8-6 8-6-8z" fill="none" stroke="${hex}" stroke-width="2"/><rect x="35" y="13" width="3" height="3" fill="${hex}"/><rect x="11" y="39" width="3" height="3" fill="${hex}"/></svg>`,
  )}`;
};
let quilts: Texture[] = [];

const runNest = (world: WorldActor) => {
  let decor!: ReturnType<typeof backdrop>;
  return mountPrepared(
    world,
    Effect.gen(function* () {
      const assets = yield* makeTextureAssets();
      yield* loadSkin(ink);
      quilts = [];
      for (const h of hats) quilts.push(yield* assets.pattern(quiltUrl(h)));
      return () => {
        decor = backdrop();
        return decor.root;
      };
    }),
    {
      bind: (space) =>
        Effect.gen(function* () {
          const puffs: Puff[] = [];
          const spots = [
            [-1400, -220], [-1100, 220], [-900, -60], [-1350, 260],
            [-300, -250], [200, -150], [-100, 220], [350, 180],
            [900, -220], [1200, 60], [1500, -180], [1000, 280],
          ];
          for (const [k, [x, y]] of spots.entries()) {
            const p = puff(k, { x: x!, y: y! });
            yield* space.mount(() => p.node);
            space.bindGrab({ node: p.node, scope: p.node, point: { x: 0, y: 0 } }, p.node);
            puffs.push(p);
          }
          const strings = yield* space.mount(() => new Container({ eventMode: "none" }));
          space.root.setChildIndex(strings, 1);
          const fx = yield* space.mount(() => new Container({ eventMode: "none" }));
          yield* Effect.sync(() => play(world, space, puffs, strings, fx, decor));
        }),
    },
  );
};

const inside = (poly: PointData[], p: PointData) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
};

function play(world: WorldActor, space: SpatialWorld, puffs: Puff[], strings: Container, fx: Container, decor: ReturnType<typeof backdrop>) {
  const mount = document.getElementById("world")!;
  const camera = makeCamera(space, mount, areas, all, zoomRange);
  const pinching = pinch(space, () => mount.querySelector("canvas"), zoomRange);
  trail(space, fx, ink);
  breathe(puffs.map((p) => p.face.node));
  const move = motor(world);
  const bits: Bit[] = [];
  const lines = new Graphics();
  strings.addChild(lines);
  const ink2 = new Graphics();
  fx.addChild(ink2);
  let families = 0;
  /**
   * Each family owns a nest: a world node (mounted through the World) whose ground is a
   * gridOccupancy footprint: the cells under its members and along the hands they hold. The
   * footprint becomes one connected quilt (rectangleCoverage → coverageSurface) with one
   * sharedShadow. Two families never share ground: an overlapping claim is refused (🙅 occupied).
   * A footprint split into more than one component means someone is far away (🥺 apart).
   */
  const nests = new Map<number, { node: Container; apart: boolean; refusedAt: number; parts: number; tooBig?: boolean }>();
  const makeNest = (id: number) => {
    const node = new Container({ eventMode: "none" });
    nests.set(id, { node, apart: false, refusedAt: 0, parts: 0 });
    move.edit(
      (s) => Effect.asVoid(s.mount(() => node)),
      (ok, reason) => {
        if (ok) space.root.setChildIndex(node, 1);
        else feel(fx, centre(members(id)), reason ?? "mounted");
      },
    );
  };
  const dropNest = (id: number) => {
    const nest = nests.get(id);
    if (!nest) return;
    nests.delete(id);
    move.edit(
      (s) => s.remove(nest.node),
      (ok) => ok || nest.node.destroy({ children: true }),
    );
  };
  const G = 40;
  const footprint = (f: number) => {
    const fam = members(f);
    const c = centre(fam);
    const ring = fam.sort((a, b) => Math.atan2(a.node.y - c.y, a.node.x - c.x) - Math.atan2(b.node.y - c.y, b.node.x - c.x));
    const seen = new Map<string, Cell>();
    const add = (x: number, y: number) => {
      const cell = { column: Math.round(x / G), row: Math.round(y / G) };
      seen.set(`${cell.column},${cell.row}`, cell);
    };
    for (const p of ring) for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) add(p.node.x + dx * G, p.node.y + 20 + dy * G);
    // Hands: cells along each held string, only while they are within reach.
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k]!.node;
      const b = ring[(k + 1) % ring.length]!.node;
      if (ring.length === 2 && k === 1) break;
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d > 650) continue; // out of reach: the hand lets go
      const n = Math.ceil(d / (G / 2));
      for (let j = 0; j <= n; j++) {
        const x = a.x + ((b.x - a.x) * j) / n;
        const y = a.y + 20 + ((b.y - a.y) * j) / n;
        // A plus-shaped brush, so diagonal steps stay 4-connected for the occupancy components.
        add(x, y), add(x + G / 2, y), add(x, y + G / 2);
      }
    }
    return [...seen.values()];
  };
  let quiltClock = 0;
  const quilt = () => {
    const claims: { owner: number; cells: Cell[] }[] = [];
    for (const [id, nest] of nests) {
      if (!nest.node.parent) continue;
      const cells = footprint(id);
      // Touching is not belonging: a family claims ground only if nobody else holds it.
      const tried = gridOccupancy([...claims, { owner: id, cells }]);
      let mine = cells;
      if (tried._tag === "Failure") {
        const shared = new Set(claims.flatMap((c) => c.cells.map((q) => `${q.column},${q.row}`)));
        mine = cells.filter((q) => !shared.has(`${q.column},${q.row}`));
        if (clock - nest.refusedAt > 3) {
          nest.refusedAt = clock;
          for (const p of members(id)) feel(fx, { x: p.node.x, y: p.node.y - 110 }, tried.failure.reason, p.face.node);
        }
      }
      claims.push({ owner: id, cells: mine });
      const own = gridOccupancy([{ owner: id, cells: mine }]);
      if (own._tag === "Failure") continue;
      const parts = own.success.components.length;
      if (parts > 1 && nest.parts === 1 && clock - nest.refusedAt > 1.5) {
        nest.refusedAt = clock;
        for (const p of members(id)) feel(fx, { x: p.node.x, y: p.node.y - 110 }, "apart", p.face.node);
      }
      nest.parts = parts;
      nest.apart = parts > 1;
      const faces: Face[] = mine.map((q) => ({ x: q.column * G - G / 2, y: q.row * G - G / 2, width: G, height: G }));
      const regions = rectangleCoverage(faces);
      if (regions._tag === "Failure") {
        // One blanket is at most 256 patches: a huge family's quilt is refused (CoverageRejected
        // "limit") and they look 🫠, keeping their last blanket.
        nest.tooBig = true;
        if (clock - nest.refusedAt > 3) {
          nest.refusedAt = clock;
          for (const p of members(id)) feel(fx, { x: p.node.x, y: p.node.y - 110 }, regions.failure.reason, p.face.node);
        }
        continue;
      }
      nest.tooBig = false;
      for (const old of nest.node.removeChildren()) old.destroy();
      const tex = quilts[id % quilts.length];
      nest.node.addChild(sharedShadow(regions.success, { offset: { x: 10, y: 14 }, fill: { color: 0x000000, alpha: 0.22 } }));
      const cover = coverageSurface(regions.success, { fill: tex ? pattern(tex) : { color: hats[id % hats.length]!, alpha: 0.2 }, outline: { color: hats[id % hats.length]!, width: 3 } });
      cover.alpha = 0.55;
      nest.node.addChild(cover);
    }
  };
  let rally: { family: number; until: number } | undefined;
  let held: Puff | undefined;
  let lastLeave: { d: number; spread: number; from: number } | undefined;
  let heldFrom = 0;
  let clock = 0;
  const members = (f: number) => puffs.filter((p) => p.family === f);
  const centre = (list: Puff[]) => ({
    x: list.reduce((a, p) => a + p.node.x, 0) / list.length,
    y: list.reduce((a, p) => a + p.node.y, 0) / list.length,
  });
  const areaOf = (p: Puff) => camera.areaAt(p.node.position)?.id ?? "meadow";
  const flockRect = () => {
    const fam = puffs.filter((p) => p.family >= 0);
    const list = fam.length ? fam : puffs;
    const xs = list.map((p) => p.node.x);
    const ys = list.map((p) => p.node.y);
    const x = Math.min(...xs) - 200;
    const y = Math.min(...ys) - 200;
    return { x, y, w: Math.max(...xs) + 200 - x, h: Math.max(...ys) + 200 - y };
  };
  hud(camera, { focus: flockRect });

  const chord = (f: number) => {
    members(f).forEach((p, k) => {
      tone(midi(60 + p.note), { dur: 0.7, type: "sine", gain: 0.3, delay: k * 0.05 });
      p.hop = 0.001;
      p.sing = 1;
    });
  };
  for (const p of puffs) {
    onTap(p.node, () => {
      if (p.family >= 0) chord(p.family);
      else {
        boop(0.9 + p.note / 24);
        p.hop = 0.001;
      }
    });
    p.node.on("pointerdown", () => {
      held = p;
      const rest = p.family >= 0 ? members(p.family).filter((q) => q !== p) : [];
      const c = rest.length ? centre(rest) : p.node.position;
      heldFrom = Math.hypot(p.node.x - c.x, p.node.y - c.y);
    });
  }
  window.addEventListener("pointerup", () => {
    // Carried away? The family comes running. Too far? You have left the family.
    const p = held;
    held = undefined;
    if (!p || p.family < 0) return;
    const rest = members(p.family).filter((q) => q !== p);
    if (!rest.length) return;
    const c = centre(rest);
    const spread = Math.max(...rest.map((q) => Math.hypot(q.node.x - c.x, q.node.y - c.y)));
    const d = Math.hypot(p.node.x - c.x, p.node.y - c.y);
    lastLeave = { d: Math.round(d), spread: Math.round(spread), from: Math.round(heldFrom) };
    // Leaving is deliberate: carried a long way out, beyond the family's own reach.
    if (d - heldFrom > 500 && d > spread + 300) {
      const f = p.family;
      p.family = -1;
      p.hat.visible = false;
      pop();
      if (rest.length === 1) {
        rest[0]!.family = -1;
        rest[0]!.hat.visible = false;
        dropNest(f);
      }
      void f;
    } else rally = { family: p.family, until: clock + 2.2 };
  });

  // Lasso: hold still on empty ground, then draw. The World's own pan is cancelled through
  // its pointercancel path; the stroke is ours.
  let lasso: { id: number; pts: PointData[] } | undefined;
  let pending: { id: number; x: number; y: number; timer: number } | undefined;
  const canvas = () => mount.querySelector("canvas")!;
  const local = (e: PointerEvent) => {
    const r = canvas().getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  mount.addEventListener("pointerdown", (e) => {
    if (pinching.active || lasso) return;
    const at = space.root.toLocal(local(e));
    if (puffs.some((p) => Math.hypot(p.node.x - at.x, p.node.y - at.y) < 60)) return;
    const s = local(e);
    pending = {
      id: e.pointerId,
      x: s.x,
      y: s.y,
      timer: window.setTimeout(() => {
        if (!pending) return;
        lasso = { id: pending.id, pts: [space.root.toLocal({ x: pending.x, y: pending.y })] };
        loop.begin(pending.id, lasso.pts[0]!);
        canvas().dispatchEvent(new PointerEvent("pointercancel", { pointerId: pending.id, bubbles: true }));
        pending = undefined;
        tone(midi(84), { dur: 0.12, type: "sine", gain: 0.2 });
      }, 380),
    };
  });
  window.addEventListener("pointermove", (e) => {
    if (pending && pending.id === e.pointerId) {
      const s = local(e);
      if (Math.hypot(s.x - pending.x, s.y - pending.y) > 12 || pinching.active) {
        clearTimeout(pending.timer);
        pending = undefined;
      }
    }
    if (lasso && lasso.id === e.pointerId) {
      const p = space.root.toLocal(local(e));
      const last = lasso.pts[lasso.pts.length - 1]!;
      if (Math.hypot(p.x - last.x, p.y - last.y) > 8) lasso.pts.push(p);
    }
  });
  /**
   * The lasso's lifetime is final-beast's gestureMachine: BEGIN when the hold turns into a loop,
   * RELEASE closes it. A loop around nobody (or one puff) is GestureRejected "target" 🤷; a scribble
   * too short to be a loop is "pointer" 👆.
   */
  let lastLoop: PointData[] = [];
  const loopCentre = () => lastLoop.length ? lastLoop.reduce((a, q) => ({ x: a.x + q.x / lastLoop.length, y: a.y + q.y / lastLoop.length }), { x: 0, y: 0 }) : { x: 0, y: 0 };
  const loop = lifetime(
    () =>
      Effect.succeed({
        finish: (end) => {
          if (end.type === "CANCEL") return Effect.void;
          const pts = lastLoop;
          if (pts.length < 6) return new GestureRejected({ reason: "pointer" });
          const caught = puffs.filter((p) => inside(pts, p.node.position));
          if (caught.length < 2) return new GestureRejected({ reason: "target" });
          return Effect.sync(() => gather(caught));
        },
      }),
    (reason) => {
      const c = loopCentre();
      feel(fx, c, reason);
      bits.push(...burst(fx, c, [0xe8e6ff], 6, 120));
    },
  );
  let density = 1;
  let groundDown: { x: number; y: number; t: number } | undefined;
  mount.addEventListener("pointerdown", (e) => (groundDown = { ...local(e), t: performance.now() }));
  mount.addEventListener("pointerup", (e) => {
    const d = groundDown;
    groundDown = undefined;
    const s = local(e);
    if (!d || lasso || Math.hypot(s.x - d.x, s.y - d.y) > 12 || performance.now() - d.t > 350) return;
    const at = space.root.toLocal(s);
    if (at.x < -600 || at.x > 600 || at.y > 380 || puffs.some((p) => Math.hypot(p.node.x - at.x, p.node.y - at.y) < 90)) return;
    growTulips(at);
  });
  /** Tap the tulips: twice as many each way. Past 10 000, repeat says no (🔢) and they start over. */
  const growTulips = (at: PointData) => {
    const next = tulipField(density * 2);
    if (Result.isFailure(next)) {
      feel(fx, at, next.failure.reason);
      density = 1;
    } else density *= 2;
    const field = density === 1 ? value(tulipField(1)) : Result.isSuccess(next) ? next.success : value(tulipField(1));
    for (const old of decor.field.removeChildren()) old.destroy({ children: true });
    decor.field.addChild(field.root);
    tone(midi(72 + Math.log2(density) * 2), { dur: 0.15, type: "sine", gain: 0.2 });
    tulipCount = field.copies.length;
  };
  let tulipCount = 48;
  const finish = (e: PointerEvent) => {
    if (pending && pending.id === e.pointerId) {
      clearTimeout(pending.timer);
      pending = undefined;
    }
    if (!lasso || lasso.id !== e.pointerId) return;
    lastLoop = lasso.pts;
    lasso = undefined;
    ink2.clear();
    if (e.type === "pointercancel") loop.cancel();
    else loop.release(lastLoop[lastLoop.length - 1]!);
  };
  const gather = (caught: Puff[]) => {
    // Already exactly one family? Its nest is already mounted; asking the World to mount it again
    // is refused (CompositionRejected "mounted") and the puffs blush 😳: "we already are one".
    const fams = new Set(caught.map((p) => p.family));
    if (fams.size === 1 && !fams.has(-1) && members(caught[0]!.family).length === caught.length) {
      const nest = nests.get(caught[0]!.family)!;
      move.edit(
        (s) => Effect.asVoid(s.mount(() => nest.node)),
        (ok, reason) => {
          if (!ok) for (const p of caught) feel(fx, { x: p.node.x, y: p.node.y - 110 }, reason ?? "mounted", p.face.node);
        },
      );
      return;
    }
    // Explicit act → membership. Families inside the loop merge into one.
    const id = families++;
    for (const f of fams) if (f >= 0) dropNest(f);
    makeNest(id);
    for (const p of caught) {
      p.family = id;
      p.hat.clear().poly([-22, -34, 0, -86, 22, -34]).fill(hats[id % hats.length]!).stroke({ color: ink, width: 3 }).circle(0, -88, 8).fill(0xe8e6ff);
      p.hat.visible = true;
    }
    cheer();
    chord(id);
    bits.push(...burst(fx, centre(caught), [hats[id % hats.length]!, 0xe8e6ff, 0xffb020], 30));
  };
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", (e) => e.isTrusted && finish(e));

  expose("__troy", {
    team: "nest",
    tulips: () => tulipCount,
    grow: () => growTulips({ x: 0, y: 0 }),
    gather: (ids: number[]) => gather(ids.map((i) => puffs[i]!)),
    nests: () => [...nests].map(([id, n]) => ({ id, tooBig: !!n.tooBig, parts: n.parts, mounted: !!n.node.parent, layers: n.node.children.length })),
    feelings: () => ((window as unknown as { __feelings?: { reason: string }[] }).__feelings ?? []).map((f) => f.reason),
    camera: () => camera.snapshot(),
    screen: (name: string) => space.root.toGlobal(puffs[Number(name.slice(1))]!.node.position),
    world2screen: (x: number, y: number) => space.root.toGlobal({ x, y }),
    state: () => ({
      families: [...new Set(puffs.filter((p) => p.family >= 0).map((p) => p.family))].map((f) => members(f).map((p) => p.i)),
      blushing: puffs.filter((p) => p.blush > 0.5).length,
      pos: puffs.map((p) => [Math.round(p.node.x), Math.round(p.node.y)]),
      areas: puffs.map(areaOf),
      sent: move.stats(),
      lastLeave,
    }),
    focus: () => camera.focus(flockRect()),
    approach: (id: string) => camera.approach(areas.find((a) => a.id === id)!),
    ret: () => camera.ret(),
  });

  const g = ghost([
    () => {
      const near = puffs.filter((p) => areaOf(p) === (camera.current?.id ?? "meadow")).slice(0, 3);
      if (near.length < 2) return undefined;
      const c = centre(near);
      const r = Math.max(...near.map((p) => Math.hypot(p.node.x - c.x, p.node.y - c.y))) + 90;
      const pts = Array.from({ length: 9 }, (_, k) => space.root.toGlobal({ x: c.x + Math.cos((k / 8) * 6.28) * r, y: c.y + Math.sin((k / 8) * 6.28) * r }));
      return [{ at: pts[0]!, ms: 400 }, { at: pts[0]!, down: true, ms: 600 }, ...pts.slice(1).map((at) => ({ at, down: true, ms: 220 })), { at: pts[8]!, ms: 300 }];
    },
    () => {
      const p = puffs.find((q) => q.family >= 0) ?? puffs[5]!;
      const a = space.root.toGlobal(p.node.position);
      return [{ at: a, ms: 400 }, { at: a, down: true, ms: 300 }, { at: { x: a.x + 170, y: a.y + 40 }, down: true, ms: 900 }, { at: { x: a.x + 170, y: a.y + 40 }, ms: 300 }];
    },
    () => {
      const p = puffs.find((q) => q.family >= 0) ?? puffs[6]!;
      const a = space.root.toGlobal(p.node.position);
      return [{ at: a, ms: 400 }, { at: a, down: true, ms: 200 }, { at: a, ms: 300 }];
    },
  ]);
  intro(() => {
    camera.arrive(flockRect());
    g.start(2600);
  });

  frames((t, dt) => {
    clock += dt;
    stepBits(bits, dt);
    // Steering: wander, keep a little apart, stay with your family, obey the place.
    const moves: Motion[] = [];
    for (const p of puffs) {
      const r = rule[areaOf(p)]!;
      p.wander += (Math.random() - 0.5) * dt * 3;
      let ax = Math.cos(p.wander) * 60;
      let ay = Math.sin(p.wander) * 60;
      for (const q of puffs) {
        if (q === p) continue;
        const dx = p.node.x - q.node.x;
        const dy = p.node.y - q.node.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 130) {
          // Contact: a bump and a blush, nothing more. Touching is not belonging.
          ax += (dx / d) * (130 - d) * 9;
          ay += (dy / d) * (130 - d) * 9;
          if (d < 118 && p.blush < 0.2) {
            p.blush = 1;
            if (Math.random() < 0.3) tone(midi(72 + p.note), { dur: 0.08, type: "sine", gain: 0.12 });
          }
        }
      }
      if (p.family >= 0) {
        const fam = members(p.family);
        const c = centre(fam);
        const pull = rally?.family === p.family && clock < rally.until ? 6 : 1.2;
        const dx = c.x - p.node.x;
        const dy = c.y - p.node.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > 100 + fam.length * 28) {
          ax += (dx / d) * Math.min(400, d) * pull;
          ay += (dy / d) * Math.min(400, d) * pull;
        }
      }
      // Stay inside the world.
      if (Math.abs(p.node.x) > 1700) ax -= Math.sign(p.node.x) * 300;
      if (Math.abs(p.node.y) > 450) ay -= Math.sign(p.node.y) * 300;
      p.v.x += ax * dt;
      p.v.y += ay * dt;
      const sp = Math.hypot(p.v.x, p.v.y) || 1;
      const max = r.speed * (rally?.family === p.family && clock < (rally?.until ?? 0) ? 3.5 : 1);
      if (sp > max) {
        p.v.x = (p.v.x / sp) * max;
        p.v.y = (p.v.y / sp) * max;
      }
      if (p !== held) moves.push({ scope: p.node, edit: { translate: { x: (p.v.x + r.drift.x) * dt, y: (p.v.y + r.drift.y) * dt } } });
      // Puppetry.
      const a = areaOf(p);
      if (p.hop > 0) {
        p.hop += dt / 0.45;
        if (p.hop >= 1) p.hop = 0;
      }
      const hopping = a === "meadow" ? Math.abs(Math.sin(t * 5 + p.i)) * 10 : 0;
      p.art.y = -Math.sin(Math.PI * p.hop) * 50 - hopping + Math.sin(t * 2 + p.i) * 6 * r.bob;
      p.art.rotation = a === "breeze" ? Math.sin(t * 3 + p.i) * 0.15 + 0.12 : Math.sin(t * 2 + p.i) * 0.05;
      p.ripple.alpha += ((a === "pond" ? 1 : 0) - p.ripple.alpha) * Math.min(1, dt * 3);
      p.ripple.scale.set(1 + Math.sin(t * 3 + p.i) * 0.1);
      p.blush = Math.max(0, p.blush - dt * 0.7);
      p.sing = Math.max(0, p.sing - dt);
      p.face.cheeks.alpha = 0.3 + p.blush * 0.7;
      p.face.set({ x: Math.cos(p.wander), y: Math.sin(p.wander) }, p.family >= 0 ? 1 : 0.5, p.sing > 0.3 || p === held);
    }
    if (!lasso) move.send(moves);
    decor.clouds.forEach((c, k) => (c.x = 640 + (((((k % 3) * 330 - (k >> 2) * 120 + t * 30) % 1100) + 1100) % 1100)));
    decor.field.skew.x = Math.sin(t * 2) * 0.03;
    quiltClock += dt;
    if (quiltClock > 0.12) {
      quiltClock = 0;
      quilt();
    }
    // Families hold hands: a soft string between each member and the next.
    lines.clear();
    const seen = new Set<number>();
    for (const p of puffs) {
      if (p.family < 0 || seen.has(p.family)) continue;
      seen.add(p.family);
      // Hold hands around the circle, ordered by angle so the strings never cross.
      const ring = members(p.family);
      const c = centre(ring);
      const fam = ring.sort((a, b) => Math.atan2(a.node.y - c.y, a.node.x - c.x) - Math.atan2(b.node.y - c.y, b.node.x - c.x));
      for (let k = 0; k < fam.length; k++) {
        const a = fam[k]!.node;
        const b = fam[(k + 1) % fam.length]!.node;
        if (fam.length === 2 && k === 1) break;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2 + 30;
        lines.moveTo(a.x, a.y + 10).quadraticCurveTo(mx, my, b.x, b.y + 10).stroke({ color: hats[p.family % hats.length]!, width: 7, alpha: 0.8, cap: "round" });
      }
    }
    ink2.clear();
    if (lasso && lasso.pts.length > 1) {
      ink2.moveTo(lasso.pts[0]!.x, lasso.pts[0]!.y);
      for (const q of lasso.pts) ink2.lineTo(q.x, q.y);
      ink2.stroke({ color: 0xe8e6ff, width: 10, cap: "round", join: "round", alpha: 0.9 });
      ink2.circle(lasso.pts[0]!.x, lasso.pts[0]!.y, 16).fill({ color: 0xffb020, alpha: 0.9 });
    }
  });
}

boot(runNest);
