import { Effect, Result } from "effect";
import { Container, Graphics, Rectangle } from "pixi.js";
import { all, areas, backdrop, badgeUrl, car, cellAt, cellCentre, front, gravelUrl, HOOK, nearest, rear, skins, speeds, stripesUrl, track, turnBy, yard, yardPad, type Car } from "./parts";
import { feel, reasonOf } from "../../kit/feel";
import { peek } from "../../kit/peek";
import { finger } from "../../kit/hit";
import { chooseSnap, defineSnapRules, gridOccupancy, makeTextureAssets, mountPrepared, paintSurface, rectContour, type Anchor, type SpatialWorld, type WorldActor } from "../../engine";
import { shell } from "../../kit/stage";
import { boot, expose, zoomRange } from "../../kit/boot";
import { loadSkin } from "../../kit/neon";
import { trail } from "../../kit/fx";
import { makeCamera, pinch, type Area } from "../../kit/camera";
import { burst, emoji, face, ink, stepBits, type Bit } from "../../kit/draw";
import { ghost } from "../../kit/ghost";
import { hud, intro } from "../../kit/hud";
import { frames, isPressed, motor, value } from "../../kit/motor";
import { boop, cheer, clunk, midi, noise, pop, tone } from "../../kit/sound";
import { onTap } from "../../kit/tap";

/**
 * CARAVAN — the Joint team. An engine and its wagons are a chain of final-beast attach():
 * each wagon's front hook coincides with the car ahead's rear hook. Grab any car and the
 * whole chain comes with it; turn one and its neighbours swing around the pin. Loose wagons
 * only join when you tap the glowing hitch: touching is not belonging.
 */
const runCaravan = (world: WorldActor) =>
  mountPrepared(
    world,
    // Textures load outside the World edit (makeTextureAssets), as final-beast requires.
    Effect.gen(function* () {
      const assets = yield* makeTextureAssets();
      yield* loadSkin(ink);
      const [stripes, badge, gravel] = yield* Effect.all([assets.pattern(stripesUrl), assets.image(badgeUrl), assets.pattern(gravelUrl)], { concurrency: 3 });
      skins.stripes = stripes;
      skins.badge = badge;
      return () => {
        const root = backdrop();
        root.addChild(yardPad(gravel));
        return root;
      };
    }),
    {
    bind: (space) =>
      Effect.gen(function* () {
        const belly = yield* space.mount(() => new Graphics({ eventMode: "none" }));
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
          { cell: { column: -4, row: 0 }, k: 4 },
          { cell: { column: 0, row: 0 }, k: 5 },
          { cell: { column: 4, row: 0 }, k: 6 },
        ];
        // The yard starts as a valid occupancy map (one wagon per cell).
        value(gridOccupancy(parks.map((p) => ({ owner: p.k, cells: [p.cell] }))));
        for (const park of parks) {
          const w = car(park.k);
          w.node.position.copyFrom(cellCentre(park.cell));
          w.cell = park.cell;
          yield* space.mount(() => w.node);
          space.bindGrab({ node: w.node, scope: w.node, point: { x: 0, y: 0 } }, w.node);
          loose.push(w);
        }
        const fx = yield* space.mount(() => new Container({ eventMode: "none" }));
        const knobs = yield* space.mount(() => new Container());
        yield* Effect.sync(() => play(world, space, train, loose, fx, knobs, s0, belly));
      }),
    },
  );

function play(world: WorldActor, space: SpatialWorld, train: Car[], loose: Car[], fx: Container, knobs: Container, s0: number, belly: Graphics) {
  const goals = new Map<Car, { x: number; y: number }>();
  let dropped: Car | undefined;
  let lastFeel = 0;
  // Yard snap guides (final-beast chooseSnap): a wagon latches onto a cell and stays until it leaves.
  const yardRules = () => {
    const guides = [];
    for (let r = yard.rows[0]; r <= yard.rows[1]; r++)
      for (let c = yard.cols[0]; c <= yard.cols[1]; c++)
        guides.push({ id: `${c},${r}`, at: cellCentre({ column: c, row: r }), priority: 1 });
    return defineSnapRules({ enter: 90, leave: 140, guides });
  };
  let latched: string | undefined;
  const snapCell = (p: { x: number; y: number }) => {
    const hit = chooseSnap(yardRules(), p, latched);
    latched = hit?.id;
    if (!hit) return undefined;
    const [c, r] = hit.id.split(",").map(Number) as [number, number];
    return { column: c, row: r };
  };
  /** Law: touching isn't belonging, and refusal has a reason. A dropped wagon asks the yard's
   * gridOccupancy for a cell; a taken cell is refused (OccupancyRejected "occupied"). */
  const park = (w: Car) => {
    const target = snapCell(w.node.position);
    latched = undefined;
    if (!target) {
      w.cell = undefined;
      return;
    }
    const map = gridOccupancy([
      ...loose.filter((o) => o !== w && o.cell).map((o) => ({ owner: o, cells: [o.cell!] })),
      { owner: w, cells: [target] },
    ]);
    if (Result.isFailure(map)) {
      feel(fx, { x: w.node.x, y: w.node.y - 120 }, map.failure.reason, w.art);
      goals.set(w, w.cell ? cellCentre(w.cell) : { x: w.node.x, y: w.node.y - yard.h * 2.2 });
      if (!w.cell) w.cell = undefined;
      return;
    }
    w.cell = target;
    goals.set(w, cellCentre(target));
    clunk();
  };
  const freeCell = (w: Car) => {
    for (let r = yard.rows[0]; r <= yard.rows[1]; r++)
      for (let c = yard.cols[0]; c <= yard.cols[1]; c++) {
        const cell = { column: c, row: r };
        const map = gridOccupancy([...loose.filter((o) => o !== w && o.cell).map((o) => ({ owner: o, cells: [o.cell!] })), { owner: w, cells: [cell] }]);
        if (Result.isSuccess(map)) return cell;
      }
    return undefined;
  };
  const { mount, camera } = shell(space, fx, areas, all, () => trainRect());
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
  const refuse = (c: Car, e: unknown) => {
    if (performance.now() - lastFeel < 1200) return;
    lastFeel = performance.now();
    feel(fx, { x: c.node.x, y: c.node.y - 130 }, reasonOf(e), c.art);
  };
  const areaOf = (c: Car) => camera.areaAt(c.node.position)?.id ?? "desert";
  const trainRect = () => {
    const xs = train.map((c) => c.node.x);
    const ys = train.map((c) => c.node.y);
    const x = Math.min(...xs) - 260;
    const y = Math.min(...ys) - 260;
    return { x, y, w: Math.max(...xs) + 260 - x, h: Math.max(...ys) + 260 - y };
  };

  // Hitch: the explicit act that couples. A knob glows where a loose wagon touches the tail.
  const hitch = new Graphics();
  hitch.hitArea = new Rectangle(-60, -60, 120, 120);
  finger(hitch, 60); knobs.addChild(hitch);
  let hitchFor: Car | undefined;
  // Unhitch: a knob on the last coupling lets the tail go.
  const unhitch = new Graphics();
  unhitch.hitArea = new Rectangle(-40, -40, 80, 80);
  finger(unhitch, 50); knobs.addChild(unhitch);

  // The cell under a carried wagon lights up: one Graphics repainted in place (paintSurface) with
  // the cell's own contour (rectContour): yellow when free, red when somebody already parks there.
  const cellGlow = new Graphics({ eventMode: "none" });
  knobs.addChildAt(cellGlow, 0);
  let carried: Car | undefined;
  const glowCell = (t: number) => {
    const target = carried && loose.includes(carried) ? snapCell(carried.node.position) : undefined;
    if (!target) return void cellGlow.clear();
    const taken = Result.isFailure(gridOccupancy([...loose.filter((o) => o !== carried && o.cell).map((o) => ({ owner: o, cells: [o.cell!] })), { owner: carried, cells: [target] }]));
    const c = cellCentre(target);
    const pad = 14 - Math.sin(t * 8) * 4;
    paintSurface(cellGlow, rectContour({ x: c.x - yard.w / 2 + pad, y: c.y - yard.h / 2 + pad, width: yard.w - pad * 2, height: yard.h - pad * 2 }), {
      fill: { color: taken ? 0xff2448 : 0xffb020, alpha: 0.45 },
      outline: { color: taken ? 0xff2448 : 0xe8e6ff, width: 6 },
    });
  };
  /** Double-tap a car: who comes with me? (SpatialWorld.begin → preview → restore.) */
  const whoComes = (c: Car) =>
    peek(move, c.node, [...train, ...loose].map((o) => o.node), fx, { translate: { x: 0, y: -150 } }, (moved, reason) => {
      if (reason) feel(fx, { x: c.node.x, y: c.node.y - 130 }, reason, c.art);
      else tone(midi(72 + Math.min(moved.length, 6) * 2), { dur: 0.2, type: "sine", gain: 0.2 });
      lastPeek = moved.length;
    });
  let lastPeek = 0;
  const wire = (c: Car) => {
    c.node.on("pointerdown", () => (carried = c));
    c.node.on("pointerup", () => loose.includes(c) && (dropped = c));
    c.node.on("pointerupoutside", () => loose.includes(c) && (dropped = c));
    onTap(c.node, () => {
      if (c.kind === "engine") {
        tone(midi(79), { dur: 0.35, type: "square", gain: 0.12 });
        tone(midi(83), { dur: 0.5, type: "square", gain: 0.12, delay: 0.3 });
        boost = 2.5;
      } else {
        boop(0.8 + (Number(c.kind) % 5) * 0.15);
        c.hop = 0.001;
      }
    }, () => whoComes(c));
  };
  for (const c of [...train, ...loose]) wire(c);

  onTap(hitch, () => {
    const w = hitchFor;
    if (!w) return;
    const tail = train[train.length - 1]!;
    move.edit(
      (sp) => sp.attach(front(w), rear(tail)),
      (ok, reason) => {
        if (!ok) {
          feel(fx, { x: w.node.x, y: w.node.y - 120 }, reason ?? "conflict", w.art);
          return;
        }
        w.cell = undefined;
        goals.delete(w);
        loose.splice(loose.indexOf(w), 1);
        train.push(w);
        couplings++;
        hitchFor = undefined;
        clunk();
        cheer();
        bits.push(...burst(fx, sp(rear(tail)), [0xffb020, 0xe8e6ff, 0xff2448], 24));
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
          const cell = freeCell(twin);
          if (cell) {
            twin.cell = cell;
            goals.set(twin, cellCentre(cell));
          }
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
    cellScreen: (c: number, r: number) => space.root.toGlobal(cellCentre({ column: c, row: r })),
    tailRear: () => space.root.toGlobal(sp(rear(train[train.length - 1]!))),
    peek: (name: string) => {
      const [kind, i] = [name[0], Number(name.slice(1))];
      whoComes((kind === "t" ? train[i] : loose[i])!);
    },
    lastPeek: () => lastPeek,
    hitch: () => (hitch.visible ? space.root.toGlobal(hitch.position) : undefined),
    unhitch: () => space.root.toGlobal(unhitch.position),
    state: () => ({
      cars: train.length,
      loose: loose.length,
      couplings,
      waiting: waiting > 0,
      area: areaOf(engine),
      yard: loose.map((w) => (w.cell ? `${w.cell.column},${w.cell.row}` : "-")),
      feelings: ((window as unknown as { __feelings?: { reason: string }[] }).__feelings ?? []).map((f) => f.reason),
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
  intro(() => {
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
        for (const [w, g] of goals) {
          if (!loose.includes(w)) {
            goals.delete(w);
            continue;
          }
          const ex = g.x - w.node.x;
          const ey = g.y - w.node.y;
          const k = Math.min(1, dt * 7);
          yield* Effect.catch(sw.transform(w.node, { translate: { x: ex * k, y: ey * k }, turn: -w.node.rotation * k }), (e) => Effect.sync(() => refuse(w, e)));
          if (Math.hypot(ex, ey) < 0.5 && Math.abs(w.node.rotation) < 0.01) goals.delete(w);
        }
        const dx = head.x - engine.node.x;
        const dy = head.y - engine.node.y;
        const pull = Math.hypot(dx, dy) > 30 ? Math.min(1, dt * 5) : 1;
        yield* Effect.catch(sw.transform(engine.node, { translate: { x: dx * pull, y: dy * pull } }), () => Effect.void);
      }),
    );

    if (!pressed) carried = undefined;
    glowCell(t);
    if (dropped && !pressed && !move.busy) {
      park(dropped);
      dropped = undefined;
    }
    // One long creature: a soft spine runs under every hook of the chain.
    belly.clear();
    if (train.length > 1) {
      const pts = [sp({ node: engine.node, scope: engine.node, point: { x: 40, y: 0 } }), ...train.slice(1).map((c) => sp({ node: c.node, scope: c.node, point: { x: 0, y: 0 } }))];
      belly.moveTo(pts[0]!.x + 12, pts[0]!.y + 14);
      for (const q of pts.slice(1)) belly.lineTo(q.x + 12, q.y + 14);
      belly.stroke({ color: 0x000000, width: 70, alpha: 0.18, cap: "round", join: "round" });
      belly.moveTo(pts[0]!.x, pts[0]!.y);
      for (const q of pts.slice(1)) belly.lineTo(q.x, q.y);
      belly.stroke({ color: 0xffb020, width: 26, alpha: 0.9, cap: "round", join: "round" });
    }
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
      // Heading left, the car's art flips so its roof stays up (decoration only, not the scope).
      const up = Math.cos(c.node.rotation) < -0.05 ? -1 : Math.cos(c.node.rotation) > 0.05 ? 1 : Math.sign(c.art.scale.y) || 1;
      c.art.scale.y += (up - c.art.scale.y) * Math.min(1, dt * 10);
      c.rider.scale.y = Math.sign(c.art.scale.y) || 1;
    }
    engine.face?.set({ x: 1, y: 0 }, waiting ? 1 : 0.5, boost > 0);
    // Smoke and the weather of each area live in an unconstrained fx layer.
    puff -= dt * (speed / 60 + 1);
    if (puff <= 0) {
      puff = 1;
      const chimney = space.point({ node: engine.node, scope: engine.node, point: { x: 43, y: -90 } });
      const g = new Graphics().circle(0, 0, 18).fill({ color: 0xe8e6ff, alpha: 0.8 });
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
      const f = new Graphics().circle(0, 0, 5 + Math.random() * 5).fill(0xe8e6ff);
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
      hitch.clear().circle(0, 0, r + 14).fill({ color: 0xffb020, alpha: 0.35 }).circle(0, 0, r).fill(0xffb020).stroke({ color: ink, width: 5 });
      hitch.moveTo(-14, 0).lineTo(14, 0).stroke({ color: ink, width: 8, cap: "round" });
    }
    unhitch.visible = train.length > 1;
    if (unhitch.visible) {
      const a = sp(front(tail));
      unhitch.position.set(a.x, a.y - 4);
      unhitch.clear().circle(0, 0, 16).fill(0xe8e6ff).stroke({ color: ink, width: 4 }).circle(0, 0, 6).fill(0xff2448);
    }
  });
}

boot(runCaravan);
