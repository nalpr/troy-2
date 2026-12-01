import { Effect } from "effect";
import { Container, Graphics, GraphicsPath, Rectangle, type PointData } from "pixi.js";
import { grid, mountPrepared, repeat, surface, type Anchor, type SpatialWorld, type WorldActor } from "../fb";
import { boot, expose, zoomRange } from "../kit/boot";
import { makeCamera, pinch, type Area } from "../kit/camera";
import { burst, emoji, face, ink, stepBits, type Bit } from "../kit/draw";
import { ghost } from "../kit/ghost";
import { hud, intro } from "../kit/hud";
import { frames, isPressed, motor, value } from "../kit/motor";
import { boop, cheer, clunk, midi, noise, pop, tone } from "../kit/sound";
import { onTap } from "../kit/tap";

/**
 * CARAVAN — the Joint team. An engine and its wagons are a chain of final-beast attach():
 * each wagon's front hook coincides with the car ahead's rear hook. Grab any car and the
 * whole chain comes with it; turn one and its neighbours swing around the pin. Loose wagons
 * only join when you tap the glowing hitch: touching is not belonging.
 */
const areas: Area[] = [
  { id: "desert", rect: { x: -2200, y: -1000, w: 1450, h: 2000 }, color: "#f4b860", icon: "🌵" },
  { id: "snow", rect: { x: -750, y: -1000, w: 1500, h: 2000 }, color: "#bfe6ff", icon: "❄️" },
  { id: "jungle", rect: { x: 750, y: -1000, w: 1450, h: 2000 }, color: "#3fa34d", icon: "🌴" },
];
const all = { x: -2200, y: -1000, w: 4400, h: 2000 };
const speeds: Record<string, number> = { desert: 300, snow: 120, jungle: 200 };
const HOOK = 70;

// The track: a closed wavy loop, sampled once and walked by arc length.
const samples: { x: number; y: number; s: number }[] = [];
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
const loop = samples[samples.length - 1]!.s;
function track(s: number) {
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
const nearest = (p: PointData) => {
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
const turnBy = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const animals = ["🐻", "🐰", "🦁", "🐼", "🐪", "🐧", "🐘"];
const paint = [0xe84a5f, 0x2f9bff, 0xffc93c, 0x8b5cf6, 0xff8a3d, 0x10b981, 0xff6fb5];

function car(kind: "engine" | number) {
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
    art.addChild(surface(new GraphicsPath().roundRect(-70, -40, 150, 70, 18), { fill: { color: 0xe84a5f }, outline: { color: ink, width: 5 } }));
    art.addChild(surface(new GraphicsPath().roundRect(-70, -90, 70, 60, 10), { fill: { color: 0x2f9bff }, outline: { color: ink, width: 5 } }));
    art.addChild(surface(new GraphicsPath().rect(30, -84, 26, 46), { fill: { color: ink } }));
    art.addChild(surface(new GraphicsPath().poly([80, -10, 104, 26, 80, 26]), { fill: { color: 0xffc93c }, outline: { color: ink, width: 4 } }));
    f = face(30);
    f.node.position.set(34, -4);
    art.addChild(f.node);
    rider = emoji("🐵", 40);
    rider.position.set(-36, -64);
  } else {
    const c = paint[kind % paint.length]!;
    art.addChild(surface(new GraphicsPath().roundRect(-66, -40, 132, 70, 14), { fill: { color: c }, outline: { color: ink, width: 5 } }));
    art.addChild(surface(new GraphicsPath().rect(-66, -40, 132, 14), { fill: { color: 0xffffff, alpha: 0.35 } }));
    rider = emoji(animals[kind % animals.length]!, 54);
    rider.position.set(0, -44);
  }
  art.addChildAt(rider, kind === "engine" ? art.children.length : 0);
  art.addChild(...wheels, cap);
  // Hooks: small brass rings at both ends, a visible joint.
  art.addChild(new Graphics().circle(-HOOK, 10, 9).fill(0xffc93c).stroke({ color: ink, width: 3 }));
  if (kind !== "engine") art.addChild(new Graphics().circle(HOOK, 10, 9).fill(0xffc93c).stroke({ color: ink, width: 3 }));
  node.addChild(art);
  return { node, art, wheels, rider, cap, light, face: f, kind, hop: 0, snow: 0 };
}
type Car = ReturnType<typeof car>;
const front = (c: Car): Anchor => ({ node: c.node, scope: c.node, point: { x: HOOK, y: 10 } });
const rear = (c: Car): Anchor => ({ node: c.node, scope: c.node, point: { x: -HOOK, y: 10 } });

function backdrop() {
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

const runCaravan = (world: WorldActor) =>
  mountPrepared(world, Effect.succeed(backdrop), {
    bind: (space) =>
      Effect.gen(function* () {
        const train: Car[] = [];
        const s0 = -500;
        const engine = car("engine");
        const p0 = track(s0);
        engine.node.position.set(p0.x, p0.y);
        engine.node.rotation = p0.angle;
        yield* space.mount(() => engine.node);
        train.push(engine);
        for (let k = 0; k < 4; k++) {
          const w = car(k);
          const p = track(s0 - 140 * (k + 1));
          w.node.position.set(p.x, p.y);
          w.node.rotation = p.angle;
          yield* space.mount(() => w.node);
          // The Joint: this wagon's front hook is pinned to the rear hook of the car ahead.
          yield* space.attach(front(w), rear(train[train.length - 1]!));
          train.push(w);
        }
        for (const c of train) space.bindGrab({ node: c.node, scope: c.node, point: { x: 0, y: 0 } }, c.node);
        const loose: Car[] = [];
        const parks = [
          { x: -1100, y: 40, k: 4 },
          { x: 0, y: 40, k: 5 },
          { x: 1100, y: 40, k: 6 },
        ];
        for (const park of parks) {
          const w = car(park.k);
          w.node.position.set(park.x, park.y);
          w.node.rotation = -0.2;
          yield* space.mount(() => w.node);
          space.bindGrab({ node: w.node, scope: w.node, point: { x: 0, y: 0 } }, w.node);
          loose.push(w);
        }
        const fx = yield* space.mount(() => new Container({ eventMode: "none" }));
        const knobs = yield* space.mount(() => new Container());
        yield* Effect.sync(() => play(world, space, train, loose, fx, knobs, s0));
      }),
  });

function play(world: WorldActor, space: SpatialWorld, train: Car[], loose: Car[], fx: Container, knobs: Container, s0: number) {
  const mount = document.getElementById("world")!;
  const camera = makeCamera(space, mount, areas, all, zoomRange);
  pinch(space, () => mount.querySelector("canvas"), zoomRange);
  const move = motor(world);
  const bits: Bit[] = [];
  const smoke: { g: Graphics; life: number; vx: number; vy: number }[] = [];
  const flakes: Graphics[] = [];
  let s = s0;
  let boost = 0;
  let waiting = 0;
  let puff = 0;
  let wasPressed = false;
  let couplings = 0;
  const engine = train[0]!;
  const areaOf = (c: Car) => camera.areaAt(c.node.position)?.id ?? "desert";
  const trainRect = () => {
    const xs = train.map((c) => c.node.x);
    const ys = train.map((c) => c.node.y);
    const x = Math.min(...xs) - 260;
    const y = Math.min(...ys) - 260;
    return { x, y, w: Math.max(...xs) + 260 - x, h: Math.max(...ys) + 260 - y };
  };
  hud(camera, { focus: trainRect });

  // Hitch: the explicit act that couples. A knob glows where a loose wagon touches the tail.
  const hitch = new Graphics();
  hitch.hitArea = new Rectangle(-60, -60, 120, 120);
  knobs.addChild(hitch);
  let hitchFor: Car | undefined;
  // Unhitch: a knob on the last coupling lets the tail go.
  const unhitch = new Graphics();
  unhitch.hitArea = new Rectangle(-40, -40, 80, 80);
  knobs.addChild(unhitch);

  const wire = (c: Car) => {
    onTap(c.node, () => {
      if (c.kind === "engine") {
        tone(midi(79), { dur: 0.35, type: "square", gain: 0.12 });
        tone(midi(83), { dur: 0.5, type: "square", gain: 0.12, delay: 0.3 });
        boost = 2.5;
      } else {
        boop(0.8 + (Number(c.kind) % 5) * 0.15);
        c.hop = 0.001;
      }
    });
  };
  for (const c of [...train, ...loose]) wire(c);

  onTap(hitch, () => {
    const w = hitchFor;
    if (!w) return;
    const tail = train[train.length - 1]!;
    move.edit(
      (sp) => sp.attach(front(w), rear(tail)),
      (ok) => {
        if (!ok) return;
        loose.splice(loose.indexOf(w), 1);
        train.push(w);
        couplings++;
        hitchFor = undefined;
        clunk();
        cheer();
        bits.push(...burst(fx, sp(rear(tail)), [0xffc93c, 0xffffff, 0xe84a5f], 24));
      },
    );
  });
  const sp = (a: Anchor) => space.point(a);
  onTap(unhitch, () => {
    if (train.length < 2) return;
    const tail = train[train.length - 1]!;
    // final-beast has no detach: remove the tail from the World and mount a fresh twin
    // at the same World pose, so detaching keeps the pose (ZDi dec-006).
    const pose = { x: tail.node.x, y: tail.node.y, r: tail.node.rotation };
    move.edit(
      (sw) =>
        Effect.gen(function* () {
          yield* sw.remove(tail.node);
          const twin = car(tail.kind as number);
          twin.node.position.set(pose.x, pose.y);
          twin.node.rotation = pose.r;
          yield* sw.mount(() => twin.node);
          sw.root.setChildIndex(knobs, sw.root.children.length - 1);
          sw.bindGrab({ node: twin.node, scope: twin.node, point: { x: 0, y: 0 } }, twin.node);
          wire(twin);
          train.pop();
          loose.push(twin);
          // A little hop off the rails.
          yield* Effect.catch(sw.transform(twin.node, { translate: { x: Math.sin(pose.r) * 150, y: -Math.cos(pose.r) * 150 }, turn: 0.3 }), () => Effect.void);
        }),
      (ok) => ok && pop(),
    );
  });

  expose("__troy", {
    team: "caravan",
    camera: () => camera.snapshot(),
    screen: (name: string) => {
      const [kind, i] = [name[0], Number(name.slice(1))];
      const c = kind === "t" ? train[i] : loose[i];
      return c ? space.root.toGlobal(c.node.position) : undefined;
    },
    tailRear: () => space.root.toGlobal(sp(rear(train[train.length - 1]!))),
    hitch: () => (hitch.visible ? space.root.toGlobal(hitch.position) : undefined),
    unhitch: () => space.root.toGlobal(unhitch.position),
    state: () => ({
      cars: train.length,
      loose: loose.length,
      couplings,
      waiting: waiting > 0,
      area: areaOf(engine),
      engine: { x: Math.round(engine.node.x), y: Math.round(engine.node.y) },
      gaps: train.slice(1).map((c, i) => {
        const a = sp(front(c));
        const b = sp(rear(train[i]!));
        return Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 1000) / 1000;
      }),
    }),
    focus: () => camera.focus(trainRect()),
    approach: (id: string) => camera.approach(areas.find((a) => a.id === id)!),
    ret: () => camera.ret(),
  });

  const g = ghost([
    () => {
      const p = space.root.toGlobal(train[2]!.node.position);
      return [{ at: p, ms: 400 }, { at: p, down: true, ms: 300 }, { at: { x: p.x + 60, y: p.y - 150 }, down: true, ms: 1000 }, { at: { x: p.x + 60, y: p.y - 150 }, ms: 300 }];
    },
    () => {
      const w = loose[0];
      if (!w) return undefined;
      const a = space.root.toGlobal(w.node.position);
      const b = space.root.toGlobal(sp(rear(train[train.length - 1]!)));
      return [{ at: a, ms: 400 }, { at: a, down: true, ms: 300 }, { at: { x: b.x - 60, y: b.y }, down: true, ms: 1200 }, { at: { x: b.x - 60, y: b.y }, ms: 500 }, { at: b, down: true, ms: 300 }, { at: b, ms: 300 }];
    },
    () => {
      const p = space.root.toGlobal(engine.node.position);
      return [{ at: p, ms: 400 }, { at: p, down: true, ms: 200 }, { at: p, ms: 300 }];
    },
  ]);
  intro("🚂🐘🐧", "#f4b860", () => {
    camera.arrive(trainRect());
    g.start(2600);
  });

  frames((t, dt) => {
    stepBits(bits, dt);
    const pressed = isPressed();
    const area = areaOf(engine);
    boost = Math.max(0, boost - dt);
    const tail = train[train.length - 1]!;
    const tailHook = sp(rear(tail));
    // The train waits for a loose wagon that comes close to its tail.
    const near = loose.find((w) => {
      const f = sp(front(w));
      return Math.hypot(f.x - tailHook.x, f.y - tailHook.y) < 320;
    });
    waiting = near ? 1 : 0;
    if (wasPressed && !pressed) s = nearest(engine.node.position);
    wasPressed = pressed;
    const speed = waiting ? 0 : speeds[area]! * (boost > 0 ? 2 : 1);
    if (!pressed && !move.busy) s += speed * dt;

    // One live EDIT: the engine follows the rails; each wagon turns toward its stretch of
    // track. The solver keeps every hook pinned while they turn.
    move.run((sw) =>
      Effect.gen(function* () {
        const head = track(s);
        yield* Effect.catch(sw.transform(engine.node, { turn: turnBy(head.angle - engine.node.rotation) * Math.min(1, dt * 10) }), () => Effect.void);
        for (let k = 1; k < train.length; k++) {
          const c = train[k]!;
          const sf = s - HOOK - 2 * HOOK * (k - 1);
          const a = track(sf);
          const b = track(sf - 2 * HOOK);
          const want = Math.atan2(a.y - b.y, a.x - b.x);
          yield* Effect.catch(sw.transform(c.node, { turn: turnBy(want - c.node.rotation) * Math.min(1, dt * 8) }), () => Effect.void);
        }
        const dx = head.x - engine.node.x;
        const dy = head.y - engine.node.y;
        const pull = Math.hypot(dx, dy) > 30 ? Math.min(1, dt * 5) : 1;
        yield* Effect.catch(sw.transform(engine.node, { translate: { x: dx * pull, y: dy * pull } }), () => Effect.void);
      }),
    );

    // Puppetry and the rules of each place.
    for (const c of [...train, ...loose]) {
      const moving = train.includes(c) && speed > 0 && !pressed;
      for (const w of c.wheels) w.rotation += moving ? speed * dt * 0.05 : 0;
      const a = areaOf(c);
      c.snow = Math.max(0, Math.min(1, c.snow + (a === "snow" ? dt * 0.4 : a === "desert" ? -dt * 0.5 : -dt * 0.1)));
      c.cap.alpha = c.snow;
      c.light.alpha += ((a === "jungle" ? 1 : 0) - c.light.alpha) * Math.min(1, dt * 2);
      if (c.hop > 0) {
        c.hop += dt / 0.5;
        if (c.hop >= 1) c.hop = 0;
      }
      c.rider.y = (c.kind === "engine" ? -64 : -44) - Math.sin(Math.PI * c.hop) * 60 - (moving ? Math.abs(Math.sin(t * 8 + Number(c.kind === "engine" ? 0 : c.kind))) * 5 : 0);
      c.art.y = moving ? Math.sin(t * 14 + train.indexOf(c)) * 1.5 : 0;
    }
    engine.face?.set({ x: 1, y: 0 }, waiting ? 1 : 0.5, boost > 0);
    // Smoke and the weather of each area live in an unconstrained fx layer.
    puff -= dt * (speed / 60 + 1);
    if (puff <= 0) {
      puff = 1;
      const chimney = space.point({ node: engine.node, scope: engine.node, point: { x: 43, y: -90 } });
      const g = new Graphics().circle(0, 0, 18).fill({ color: 0xffffff, alpha: 0.8 });
      g.position.copyFrom(chimney);
      fx.addChild(g);
      smoke.push({ g, life: 0, vx: (Math.random() - 0.5) * 30, vy: -70 });
      if (area === "desert" && speed > 0) noise(0.05, 0.05, 600);
    }
    for (let i = smoke.length - 1; i >= 0; i--) {
      const m = smoke[i]!;
      m.life += dt;
      m.g.x += m.vx * dt;
      m.g.y += m.vy * dt;
      m.g.scale.set(1 + m.life * 1.6);
      m.g.alpha = Math.max(0, 0.8 - m.life / 2);
      if (m.life > 1.6) {
        m.g.destroy();
        smoke.splice(i, 1);
      }
    }
    if (flakes.length < 70 && Math.random() < 0.5) {
      const f = new Graphics().circle(0, 0, 5 + Math.random() * 5).fill(0xffffff);
      f.position.set(-740 + Math.random() * 1480, -1000);
      fx.addChild(f);
      flakes.push(f);
    }
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i]!;
      f.y += dt * 120;
      f.x += Math.sin(t + i) * dt * 30;
      if (f.y > 1000) {
        f.destroy();
        flakes.splice(i, 1);
      }
    }
    // Hitch and unhitch knobs.
    hitchFor = undefined;
    if (near) {
      const f = sp(front(near));
      if (Math.hypot(f.x - tailHook.x, f.y - tailHook.y) < 130 && !pressed) hitchFor = near;
    }
    hitch.visible = Boolean(hitchFor);
    if (hitchFor) {
      const f = sp(front(hitchFor));
      hitch.position.set((f.x + tailHook.x) / 2, (f.y + tailHook.y) / 2);
      const r = 34 + Math.sin(t * 8) * 6;
      hitch.clear().circle(0, 0, r + 14).fill({ color: 0xffe14d, alpha: 0.35 }).circle(0, 0, r).fill(0xffe14d).stroke({ color: ink, width: 5 });
      hitch.moveTo(-14, 0).lineTo(14, 0).stroke({ color: ink, width: 8, cap: "round" });
    }
    unhitch.visible = train.length > 1;
    if (unhitch.visible) {
      const a = sp(front(tail));
      unhitch.position.set(a.x, a.y - 4);
      unhitch.clear().circle(0, 0, 16).fill(0xffffff).stroke({ color: ink, width: 4 }).circle(0, 0, 6).fill(0xe84a5f);
    }
  });
}

boot(runCaravan);
