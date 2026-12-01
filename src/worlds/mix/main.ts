import { Effect, Result } from "effect";
import { Container, EventBoundary, Graphics, Rectangle, type PointData } from "pixi.js";
import { gridOccupancy, makeTextureAssets, mountPrepared, paintSurface, rectContour, type Anchor, type Cell, type SpatialWorld, type WorldActor } from "../../engine";
import { all, areas, backdrop, badgeUrl, car, front, HOOK, nearest, rear, skins, stripesUrl, track, turnBy, type Car } from "../../teams/caravan/parts";
import { musician } from "../../teams/parade/parts";
import { puff } from "../../teams/nest/parts";
import { boot, expose, zoomRange } from "../../kit/boot";
import { chamfer, glow } from "../../kit/neon";
import { neon } from "../../style/tokens";
import { loadSkin } from "../../kit/neon";
import { breathe, trail } from "../../kit/fx";
import { makeCamera, pinch } from "../../kit/camera";
import { burst, ink, stepBits, type Bit } from "../../kit/draw";
import { feel, reasonOf } from "../../kit/feel";
import { hud, intro } from "../../kit/hud";
import { frames, isPressed, motor } from "../../kit/motor";
import { boop, cheer, clunk, midi, pentatonic, tone } from "../../kit/sound";
import { onTap } from "../../kit/tap";
import { peek } from "../../kit/peek";

/**
 * MIX — the teams meet. The Caravan's train (a chain of attach() joints) comes round; Parade
 * musicians and Nest puffs wait on the platform. Touching a wagon is not riding it. Drop a rider
 * on a glowing seat (an explicit act): the seat map (gridOccupancy, one rider per seat) must
 * agree, then the rider is attached to the wagon (a Joint) and goes wherever the train goes.
 * A taken seat says no (🙅 occupied). Tap a rider to hop off (remove + mount: the joint is gone).
 */
type Rider = { kind: "band" | "puff"; node: Container; art: Container; head: Container; i: number; seat?: number; home: PointData; hop: number };

const seat = (w: Car): Anchor => ({ node: w.node, scope: w.node, point: { x: 0, y: 0 } });
const foot = (r: Rider): Anchor => ({ node: r.node, scope: r.node, point: { x: 0, y: 0 } });
const WAGONS = 4;

function rider(kind: "band" | "puff", i: number, home: PointData): Rider {
  if (kind === "band") {
    const m = musician(i);
    m.node.position.copyFrom(home);
    m.node.hitArea = new Rectangle(-42, -190, 84, 200);
    m.puppet.scale.set(0.8);
    m.puppet.eventMode = "none";
    return { kind, node: m.node, art: m.puppet, head: m.face.node, i, home, hop: 0 };
  }
  const p = puff(i, home);
  p.node.hitArea = new Rectangle(-50, -70, 100, 100);
  p.art.scale.set(1);
  p.art.y = -30;
  return { kind, node: p.node, art: p.art, head: p.face.node, i, home, hop: 0 };
}

const runMix = (world: WorldActor) =>
  mountPrepared(
    world,
    Effect.gen(function* () {
      const assets = yield* makeTextureAssets();
      yield* loadSkin(ink);
      const [stripes, badge] = yield* Effect.all([assets.pattern(stripesUrl), assets.image(badgeUrl)], { concurrency: 2 });
      skins.stripes = stripes;
      skins.badge = badge;
      return () => {
        const root = backdrop();
        // The platform: where riders wait (inside the loop, under the top straight).
        root.addChild(glow(chamfer({ x: -760, y: -470, w: 1520, h: 230 }, 34), neon.violet, 2.5, neon.violet, 0.08).node);
        return root;
      };
    }),
    {
      bind: (space) =>
        Effect.gen(function* () {
          const train: Car[] = [];
          const s0 = nearest({ x: -1300, y: -520 });
          const engine = car("engine");
          const p0 = track(s0);
          engine.node.position.set(p0.x, p0.y);
          engine.node.rotation = p0.angle;
          yield* space.mount(() => engine.node);
          train.push(engine);
          for (let k = 0; k < WAGONS; k++) {
            const w = car(k);
            w.rider.visible = false;
            const p = track(s0 - 140 * (k + 1));
            w.node.position.set(p.x, p.y);
            w.node.rotation = p.angle;
            yield* space.mount(() => w.node);
            yield* space.attach(front(w), rear(train[train.length - 1]!));
            train.push(w);
          }
          for (const c of train) space.bindGrab({ node: c.node, scope: c.node, point: { x: 0, y: 0 } }, c.node);
          const riders: Rider[] = [];
          const kinds: ("band" | "puff")[] = ["band", "puff", "band", "puff", "band", "puff"];
          for (const [k, kind] of kinds.entries()) {
            const narrow = innerWidth < innerHeight;
            const r = rider(kind, kind === "band" ? k : k + 3, { x: narrow ? -270 + k * 108 : -600 + k * 240, y: -280 });
            yield* space.mount(() => r.node);
            space.bindGrab(foot(r), r.node);
            riders.push(r);
          }
          const fx = yield* space.mount(() => new Container({ eventMode: "none" }));
          yield* Effect.sync(() => play(world, space, train, riders, fx, s0));
        }),
    },
  );

function play(world: WorldActor, space: SpatialWorld, train: Car[], riders: Rider[], fx: Container, s0: number) {
  const mount = document.getElementById("world")!;
  const camera = makeCamera(space, mount, areas, all, zoomRange);
  pinch(space, () => mount.querySelector("canvas"), zoomRange);
  trail(space, fx, ink);
  breathe(riders.map((r) => r.head));
  const move = motor(world);
  const bits: Bit[] = [];
  const engine = train[0]!;
  const wagons = train.slice(1);
  const sp = (a: Anchor) => space.point(a);
  let s = s0;
  let wasPressed = false;
  let beat = 0;
  let carrying: Rider | undefined;
  const glows = wagons.map(() => fx.addChild(new Graphics({ eventMode: "none" })));
  const trainRect = () => {
    const xs = [...train, ...riders].map((c) => c.node.x);
    const ys = [...train, ...riders].map((c) => c.node.y);
    const x = Math.min(...xs) - 200;
    const y = Math.min(...ys) - 240;
    return { x, y, w: Math.max(...xs) + 200 - x, h: Math.max(...ys) + 200 - y };
  };
  hud(camera, { focus: trainRect });

  /** The seat map: one cell per wagon (column k). gridOccupancy decides who may sit. */
  const seats = () => riders.filter((r) => r.seat !== undefined).map((r) => ({ owner: r, cells: [{ column: r.seat!, row: 0 } as Cell] }));
  const seatNear = (r: Rider) => {
    let best: number | undefined;
    let d = 140;
    wagons.forEach((w, k) => {
      const p = sp(seat(w));
      const e = Math.hypot(p.x - r.node.x, p.y - r.node.y);
      if (e < d) {
        d = e;
        best = k;
      }
    });
    return best;
  };
  /**
   * Precise: which wagon is under the finger? Pixi hit-tests the stage, then the World answers with
   * its own grab bindings (SpatialWorld.hit → anchor). Only a drop ON a wagon boards it.
   */
  const stage = () => {
    let n: Container = space.root;
    while (n.parent) n = n.parent;
    return n;
  };
  const wagonUnder = (r: Rider, at: PointData) => {
    const was = r.node.eventMode;
    r.node.eventMode = "none";
    const hitNode = new EventBoundary(stage()).hitTest(at.x, at.y);
    r.node.eventMode = was;
    const id = space.hit(hitNode);
    const anchor = id === undefined ? undefined : space.anchor(id);
    const k = wagons.findIndex((w) => w.node === anchor?.scope);
    if (k >= 0) return k;
    // Dropped on someone who is already riding: that is their seat.
    return riders.find((o) => o.node === anchor?.scope && o.seat !== undefined)?.seat;
  };
  let dropAt: PointData | undefined;
  const board = (r: Rider) => {
    const k = dropAt ? wagonUnder(r, dropAt) : seatNear(r);
    if (k === undefined) return; // touching (or standing near) a wagon is not riding it
    const map = gridOccupancy([...seats(), { owner: r, cells: [{ column: k, row: 0 }] }]);
    if (Result.isFailure(map)) {
      feel(fx, { x: r.node.x, y: r.node.y - 150 }, map.failure.reason, r.head);
      r.hop = 0.001;
      return;
    }
    move.edit(
      (sw) => sw.attach(foot(r), seat(wagons[k]!)),
      (ok, reason) => {
        if (!ok) return feel(fx, { x: r.node.x, y: r.node.y - 150 }, reason ?? "conflict", r.head);
        r.seat = k;
        clunk();
        cheer();
        bits.push(...burst(fx, { x: r.node.x, y: r.node.y - 60 }, [0xffb020, 0xff2bd6, 0x1ee8ff], 16));
      },
    );
  };
  /** final-beast has no detach: hopping off removes the rider (and its joint) from the World
   * and mounts a fresh twin beside the wagon. */
  const alight = (r: Rider) => {
    if (r.seat === undefined) return;
    const at = { x: r.node.x, y: r.node.y - 170 };
    const twin = rider(r.kind, r.i, r.home);
    twin.node.position.copyFrom(at);
    move.edit(
      (sw) =>
        Effect.gen(function* () {
          yield* sw.remove(r.node);
          yield* sw.mount(() => twin.node);
          sw.root.setChildIndex(fx, sw.root.children.length - 1);
          sw.bindGrab(foot(twin), twin.node);
        }),
      (ok, reason) => {
        if (!ok) return feel(fx, at, reason ?? "busy", r.head);
        riders[riders.indexOf(r)] = twin;
        wire(twin);
        boop(1.2);
        twin.hop = 0.001;
      },
    );
  };
  const wire = (r: Rider) => {
    r.node.on("pointerdown", () => r.seat === undefined && (carrying = r));
    onTap(r.node, () => {
      if (r.seat !== undefined) alight(r);
      else {
        r.hop = 0.001;
        if (r.kind === "band") tone(midi(60 + pentatonic[r.i % 7]!), { dur: 0.2, type: "triangle", gain: 0.2 });
        else boop(0.9 + r.i / 20);
      }
    });
  };
  riders.forEach(wire);
  let lastPeek = 0;
  const whoComes = (c: Car) =>
    peek(move, c.node, [...train.map((o) => o.node), ...riders.map((r) => r.node)], fx, { translate: { x: 0, y: -160 } }, (moved, reason) => {
      if (reason) feel(fx, { x: c.node.x, y: c.node.y - 130 }, reason, c.art);
      lastPeek = moved.length;
    });
  for (const c of train) onTap(c.node, () => (c.hop = 0.001), () => whoComes(c));
  window.addEventListener("pointerup", (e) => {
    const box = mount.querySelector("canvas")!.getBoundingClientRect();
    dropAt = { x: e.clientX - box.left, y: e.clientY - box.top };
    const r = carrying;
    carrying = undefined;
    if (r) setTimeout(() => board(r), 60);
  });

  const platform = innerWidth < innerHeight ? { x: -450, y: -650, w: 900, h: 600 } : { x: -900, y: -760, w: 1800, h: 640 };
  intro(() => camera.arrive(platform, true));

  expose("__troy", {
    team: "mix",
    camera: () => camera.snapshot(),
    screen: (name: string) => {
      const n = name.startsWith("r") ? riders[Number(name.slice(1))]!.node : wagons[Number(name.slice(1))]!.node;
      return space.root.toGlobal({ x: n.x, y: n.y - (name.startsWith("r") ? 40 : 0) });
    },
    seatScreen: (k: number) => space.root.toGlobal(sp(seat(wagons[k]!))),
    state: () => ({ seats: riders.map((r) => r.seat ?? null), s: Math.round(s) }),
    feelings: () => ((window as unknown as { __feelings?: { reason: string }[] }).__feelings ?? []).map((f) => f.reason),
    board: (i: number) => board(riders[i]!),
    peek: (k: number) => whoComes(train[k]!),
    lastPeek: () => lastPeek,
    focus: () => camera.focus(trainRect()),
    ret: () => camera.ret(),
    approach: (id: string) => camera.approach(areas.find((a) => a.id === id)!),
  });

  frames((t, dt) => {
    stepBits(bits, dt);
    const pressed = isPressed();
    if (wasPressed && !pressed) s = nearest(engine.node.position);
    wasPressed = pressed;
    // The train slows to a crawl along the platform, so riders can hop on.
    const atPlatform = engine.node.y < -350 && Math.abs(engine.node.x) < 900;
    if (!pressed && !move.busy) s += (atPlatform ? 70 : 220) * dt;
    move.run((sw) =>
      Effect.gen(function* () {
        const head = track(s);
        yield* Effect.catch(sw.transform(engine.node, { turn: turnBy(head.angle - engine.node.rotation) * Math.min(1, dt * 10) }), () => Effect.void);
        for (let k = 1; k < train.length; k++) {
          const c = train[k]!;
          const sf = s - HOOK - 2 * HOOK * (k - 1);
          const a = track(sf);
          const b = track(sf - 2 * HOOK);
          yield* Effect.catch(sw.transform(c.node, { turn: turnBy(Math.atan2(a.y - b.y, a.x - b.x) - c.node.rotation) * Math.min(1, dt * 8) }), () => Effect.void);
        }
        const dx = head.x - engine.node.x;
        const dy = head.y - engine.node.y;
        const pull = Math.hypot(dx, dy) > 30 ? Math.min(1, dt * 5) : 1;
        yield* Effect.catch(sw.transform(engine.node, { translate: { x: dx * pull, y: dy * pull } }), (e) => Effect.sync(() => Math.random() < 0.01 && feel(fx, { x: engine.node.x, y: engine.node.y - 140 }, reasonOf(e))));
      }),
    );
    for (const c of train) {
      const flip = Math.cos(c.node.rotation) < 0 ? -1 : 1;
      c.art.scale.y = flip;
      for (const w of c.wheels) w.rotation += dt * 6;
    }
    // Riders: the band plays on the beat while riding; puffs bounce and sing.
    beat += dt * 2.2;
    const onBeat = Math.floor(beat) !== Math.floor(beat - dt * 2.2);
    for (const r of riders) {
      r.hop = r.hop > 0 ? r.hop + dt : 0;
      if (r.hop > 0.45) r.hop = 0;
      const bob = r.seat !== undefined ? Math.abs(Math.sin(t * 9 + r.i)) * 8 : 0;
      r.art.y = (r.kind === "puff" ? -30 : 0) - Math.sin((r.hop / 0.45) * Math.PI) * 40 - bob;
      if (r.seat !== undefined && onBeat && r.kind === "band") tone(midi(60 + pentatonic[(Math.floor(beat) + r.i) % 7]!), { dur: 0.15, type: "triangle", gain: 0.12 });
      if (r.seat !== undefined && onBeat && r.kind === "puff" && Math.floor(beat) % 2 === 0) tone(midi(72 + pentatonic[r.i % 7]!), { dur: 0.3, type: "sine", gain: 0.08 });
    }
    // Free seats glow while you carry a rider.
    // Seats glow while you carry a rider: each glow is repainted in place (paintSurface) along the
    // seat's contour (rectContour), following the wagon's pose.
    const taken = new Set(riders.map((r) => r.seat));
    wagons.forEach((w, k) => {
      const g = glows[k]!;
      if (!carrying) return void g.clear();
      const p = sp(seat(w));
      const h = 26 + Math.sin(t * 8) * 4;
      g.position.copyFrom(p);
      g.rotation = w.node.rotation;
      paintSurface(g, rectContour({ x: -60, y: -h, width: 120, height: h * 2 }), { fill: { color: taken.has(k) ? neon.red : neon.acid, alpha: 0.3 }, outline: { color: taken.has(k) ? neon.red : neon.acid, width: 2.5 } });
    });
  });
}

boot(runMix);
