import { Effect, Result } from "effect";
import { Container, Graphics, GraphicsPath, Rectangle, type PointData, type Texture } from "pixi.js";
import {
  coverageSurface,
  gridOccupancy,
  image,
  makeTextureAssets,
  mountPrepared,
  paintSurface,
  rectangleCoverage,
  rectContour,
  seamedSurface,
  sharedShadow,
  stopWorld,
  translationEquations,
  worldX,
  worldY,
  type Anchor,
  type Cell,
  type Face,
  type SpatialWorld,
  type WorldActor,
} from "../fb";
import { all, areas, backdrop, badgeUrl, car, front, HOOK, nearest, rear, skins, stripesUrl, track, turnBy, type Car } from "../caravan/parts";
import { musician } from "../parade/parts";
import { hats, puff } from "../nest/parts";
import { boot, expose, zoomRange } from "../kit/boot";
import { makeCamera, pinch } from "../kit/camera";
import { burst, emoji, ink, stepBits, type Bit } from "../kit/draw";
import { feel, feelings, feelReset } from "../kit/feel";
import { hud, intro, session } from "../kit/hud";
import { frames, isPressed, motor, stopFrames, type Motion } from "../kit/motor";
import { peek } from "../kit/peek";
import { boop, cheer, clunk, midi, pentatonic, pop, tone } from "../kit/sound";
import { onTap } from "../kit/tap";

/**
 * BEAST: every team and every div in ONE final-beast World, every law visible at once.
 *  Joint:   the train is an attach() chain, and ODiVi rides the last wagon (attached).
 *  Line:    the band holds an equal-spacing linkDistribution and a linkAlignment chain.
 *  Family:  two puff families each own one quilt (gridOccupancy → coverage → sharedShadow).
 *  Touching isn't belonging: divs take stage cells only by an explicit drop (gridOccupancy),
 *           and a family's quilt never covers another family's ground.
 *  Refusal has a reason: every refusal is a face. 🦁 asks the whole World at once; 🌙 ends the
 *  World (stopWorld) and the World itself answers "inactive" 😴; 🌅 starts a new one in place.
 */
const at0 = (n: Container): Anchor => ({ node: n, scope: n, point: { x: 0, y: 0 } });
const divIds = ["odivi-carrier", "dedivi", "lodivi", "de"] as const;
const divColors = [0x6f8f4e, 0x7b5ea7, 0xe0505a, 0xd8c3a5];
const stage = { x: -190, y: -5, w: 190, cols: 3 };
const stageCell = (c: number) => ({ x: stage.x + c * stage.w, y: stage.y });

function divCard(k: number, tex: Texture, at: PointData) {
  const node = new Container({ position: at });
  node.hitArea = new Rectangle(-70, -90, 140, 180);
  const art = new Container({ eventMode: "none" });
  const body = seamedSurface(
    [
      { contour: new GraphicsPath().roundRect(-66, -86, 132, 172, 20), treatment: { fill: { color: 0xfff3dc }, outline: { color: ink, width: 4 } } },
      { contour: new GraphicsPath().roundRect(-56, -76, 112, 112, 16), treatment: { fill: { color: divColors[k]! }, outline: { color: 0xd4a017, width: 3 } } },
    ],
    { offset: { x: 6, y: 8 }, fill: { color: 0x000000, alpha: 0.28 } },
  );
  const pic = image(tex, { anchor: 0.5, width: 108, height: 108 });
  pic.y = -20;
  art.addChild(body, pic);
  node.addChild(art);
  return { node, art, k, cell: -1, home: { x: at.x, y: at.y }, target: undefined as PointData | undefined };
}
type Div = ReturnType<typeof divCard>;

let divTex: Texture[] = [];
const runBeast = (world: WorldActor) =>
  mountPrepared(
    world,
    Effect.gen(function* () {
      const assets = yield* makeTextureAssets();
      const [stripes, badge] = yield* Effect.all([assets.pattern(stripesUrl), assets.image(badgeUrl)], { concurrency: 2 });
      skins.stripes = stripes;
      skins.badge = badge;
      divTex = yield* Effect.all(divIds.map((id) => assets.image(`../divis/art/${id}.png`)), { concurrency: 4 });
      return () => {
        const root = backdrop();
        // The stage for the divs: three cells (a gridOccupancy row).
        for (let c = 0; c < stage.cols; c++) {
          const p = stageCell(c);
          root.addChild(new Graphics().roundRect(p.x - 85, p.y - 105, 170, 210, 26).fill({ color: 0x2a1b47, alpha: 0.75 }).stroke({ color: 0xffd166, width: 5 }));
        }
        return root;
      };
    }),
    {
      bind: (space) =>
        Effect.gen(function* () {
          const quilts = yield* space.mount(() => new Container({ eventMode: "none" }));
          // Joint: engine + three wagons.
          const train: Car[] = [];
          const s0 = nearest({ x: 0, y: 640 });
          const engine = car("engine");
          const p0 = track(s0);
          engine.node.position.set(p0.x, p0.y);
          engine.node.rotation = p0.angle;
          yield* space.mount(() => engine.node);
          train.push(engine);
          for (let k = 0; k < 3; k++) {
            const w = car(k);
            w.rider.visible = false;
            const p = track(s0 - 140 * (k + 1));
            w.node.position.set(p.x, p.y);
            w.node.rotation = p.angle;
            yield* space.mount(() => w.node);
            yield* space.attach(front(w), rear(train[train.length - 1]!));
            train.push(w);
          }
          for (const c of train) space.bindGrab(at0(c.node), c.node);
          // Line: four musicians.
          const band = [0, 1, 2, 3].map((i) => {
            const m = musician(i);
            m.node.position.set(-255 + i * 170, -215);
            return m;
          });
          for (const m of band) yield* space.mount(() => m.node);
          yield* space.linkDistribution({ anchors: band.map((m) => at0(m.node)), axis: worldX, spacing: { kind: "equal" }, references: [0, 3] });
          for (let i = 1; i < band.length; i++) yield* space.linkAlignment(at0(band[i]!.node), at0(band[i - 1]!.node), worldY);
          for (const m of band) space.bindGrab(at0(m.node), m.node);
          // Family: five puffs, two families.
          const spots = [[-330, 390], [-180, 430], [-300, 470], [180, 400], [320, 440]];
          const puffs = spots.map(([x, y], i) => puff(i, { x: x!, y: y! }));
          for (const p of puffs) {
            yield* space.mount(() => p.node);
            space.bindGrab(at0(p.node), p.node);
          }
          // The divs: ODiVi rides the last wagon (a Joint); the others wait beside the stage.
          const divs = divIds.map((_, k) => divCard(k, divTex[k]!, k === 0 ? { x: train[3]!.node.x, y: train[3]!.node.y } : { x: -190 + (k - 1) * 190, y: 205 }));
          for (const d of divs) {
            yield* space.mount(() => d.node);
            space.bindGrab(at0(d.node), d.node);
          }
          yield* space.attach(at0(divs[0]!.node), at0(train[3]!.node));
          const fx = yield* space.mount(() => new Container({ eventMode: "none" }));
          yield* Effect.sync(() => play(world, space, train, band, puffs, divs, quilts, fx, s0));
        }),
    },
  );

function play(
  world: WorldActor,
  space: SpatialWorld,
  train: Car[],
  band: ReturnType<typeof musician>[],
  puffs: ReturnType<typeof puff>[],
  divs: Div[],
  quilts: Container,
  fx: Container,
  s0: number,
) {
  const mount = document.getElementById("world")!;
  const camera = makeCamera(space, mount, areas, all, zoomRange);
  pinch(space, () => mount.querySelector("canvas"), zoomRange);
  const move = motor(world);
  const bits: Bit[] = [];
  const engine = train[0]!;
  const sp = (a: Anchor) => space.point(a);
  let s = s0;
  let wasPressed = false;
  let boost = 0;
  const inside = { x: -600, y: -560, w: 1200, h: 1260 };
  hud(camera, { focus: () => inside });

  // ---------- Family ----------
  const families = [[0, 1, 2], [3, 4]];
  const famOf = (i: number) => families.findIndex((f) => f.includes(i));
  puffs.forEach((p, i) => {
    p.hat.clear().poly([-22, -34, 0, -86, 22, -34]).fill(hats[famOf(i)]!).stroke({ color: ink, width: 3 }).circle(0, -88, 8).fill(0xffffff);
    p.hat.visible = true;
  });
  const famCentre = (f: number) => {
    const m = families[f]!.map((i) => puffs[i]!.node);
    return { x: m.reduce((a, n) => a + n.x, 0) / m.length, y: m.reduce((a, n) => a + n.y, 0) / m.length };
  };
  const quiltNodes = families.map(() => quilts.addChild(new Container()));
  const G = 40;
  let quiltRefusedAt = 0;
  let quiltClock = 0;
  const quilt = (t: number) => {
    const claims: { owner: number; cells: Cell[] }[] = [];
    families.forEach((fam, f) => {
      const seen = new Map<string, Cell>();
      for (const i of fam) {
        const n = puffs[i]!.node;
        for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
          const c = { column: Math.round((n.x + dx * G) / G), row: Math.round((n.y + 20 + dy * G) / G) };
          seen.set(`${c.column},${c.row}`, c);
        }
      }
      let cells = [...seen.values()];
      // Touching isn't belonging: ground another family already holds is refused.
      const tried = gridOccupancy([...claims, { owner: f, cells }]);
      if (Result.isFailure(tried)) {
        const held = new Set(claims.flatMap((c) => c.cells.map((q) => `${q.column},${q.row}`)));
        cells = cells.filter((q) => !held.has(`${q.column},${q.row}`));
        if (t - quiltRefusedAt > 3) {
          quiltRefusedAt = t;
          for (const i of fam) feel(fx, { x: puffs[i]!.node.x, y: puffs[i]!.node.y - 110 }, tried.failure.reason, puffs[i]!.face.node);
        }
      }
      claims.push({ owner: f, cells });
      const regions = rectangleCoverage(cells.map((q): Face => ({ x: q.column * G - G / 2, y: q.row * G - G / 2, width: G, height: G })));
      if (Result.isFailure(regions)) return;
      const node = quiltNodes[f]!;
      for (const old of node.removeChildren()) old.destroy();
      node.addChild(sharedShadow(regions.success, { offset: { x: 10, y: 14 }, fill: { color: 0x2a1b47, alpha: 0.22 } }));
      const cover = coverageSurface(regions.success, { fill: { color: hats[f]! }, outline: { color: ink, width: 5 } });
      cover.alpha = 0.45;
      node.addChild(cover);
    });
  };
  const chord = (f: number) => families[f]!.forEach((i, k) => tone(midi(60 + pentatonic[(i + k) % 7]!), { dur: 0.7, type: "sine", gain: 0.25, delay: k * 0.05 }));
  puffs.forEach((p, i) => onTap(p.node, () => chord(famOf(i))));

  // ---------- Touching isn't belonging: the stage ----------
  let heldDiv: Div | undefined;
  for (const d of divs.slice(1)) {
    d.node.on("pointerdown", () => (heldDiv = d));
    onTap(d.node, () => tone(midi(55 + d.k * 4), { dur: 0.25, type: "square", gain: 0.15 }));
  }
  const cellGlow = fx.addChild(new Graphics({ eventMode: "none" }));
  const cellUnder = (p: PointData) => {
    const c = Math.round((p.x - stage.x) / stage.w);
    return c >= 0 && c < stage.cols && Math.abs(p.y - stage.y) < 150 ? c : -1;
  };
  const drop = (d: Div) => {
    const c = cellUnder(d.node.position);
    if (c < 0) {
      d.cell = -1;
      return;
    }
    const map = gridOccupancy(divs.filter((o) => o !== d && o.cell >= 0).map((o) => ({ owner: o.k, cells: [{ column: o.cell, row: 0 }] })).concat([{ owner: d.k, cells: [{ column: c, row: 0 }] }]));
    if (Result.isFailure(map)) {
      feel(fx, { x: d.node.x, y: d.node.y - 130 }, map.failure.reason, d.art);
      d.target = d.cell >= 0 ? stageCell(d.cell) : d.home;
      return;
    }
    d.cell = c;
    d.target = stageCell(c);
    clunk();
  };

  // ---------- Joint: who comes with me? ----------
  let lastPeek = 0;
  const nodes = () => [...train.map((c) => c.node), ...divs.map((d) => d.node), ...band.map((m) => m.node), ...puffs.map((p) => p.node)];
  for (const c of train) onTap(c.node, () => (boost = 2), () => peek(move, c.node, nodes(), fx, { translate: { x: 0, y: -170 } }, (m, reason) => {
    lastPeek = m.length;
    if (reason) feel(fx, { x: c.node.x, y: c.node.y - 140 }, reason, c.art);
  }));
  for (const m of band) onTap(m.node, () => tone(midi(67 + m.i * 2), { dur: 0.15, type: "triangle", gain: 0.2 }), () => peek(move, m.node, nodes(), fx, { translate: { x: 0, y: -120 } }, (moved) => (lastPeek = moved.length)));

  // ---------- 🦁 BEAST: ask the whole World at once (editWorld, awaited) ----------
  const culprit = (gaps: number[]) => {
    const n = band.length;
    const xs = band.map((m) => m.node.x);
    const sys = translationEquations(n, 1e-6);
    const row = (coef: [number, number][], target: number) => {
      const values = new Float64Array(n);
      for (const [i, c] of coef) values[i]! += c;
      return { values, target };
    };
    sys.add([row([[0, 1]], 0)]);
    for (let i = 1; i < n - 1; i++) sys.add([row([[i + 1, 1], [i, -2], [i - 1, 1]], 0)]);
    for (let k = 0; k < n - 1; k++) if (!sys.add([row([[k + 1, 1], [k, -1]], gaps[k]! - (xs[k + 1]! - xs[k]!))])) return k;
    return -1;
  };
  const log: string[] = [];
  let roaring = false;
  const roar = async () => {
    if (roaring) return;
    roaring = true;
    tone(110, { dur: 0.6, type: "sawtooth", slide: 2, gain: 0.25 });
    // 1. Line: the band is asked for a zig-zag. It refuses, and the refusing link is named.
    const gaps = [80, 260, 80];
    const zig = await move.ask((sw) => sw.distributeOnce({ anchors: band.map((m) => at0(m.node)), axis: worldX, spacing: { kind: "fixed", gaps }, references: [0] }));
    if (!zig.ok) {
      log.push(`band:${zig.reason}`);
      const k = zig.reason === "conflict" ? culprit(gaps) : -1;
      for (const m of k >= 0 ? [band[k]!, band[k + 1]!] : band) feel(fx, { x: m.node.x, y: m.node.y - 250 }, zig.reason, m.puppet);
    }
    // 2. Touching isn't belonging: every waiting div asks for the middle cell at once.
    const want = divs.slice(1);
    want.forEach((d, i) => {
      if (d.cell >= 0) return;
      d.node.position;
      const map = gridOccupancy(divs.filter((o) => o.cell >= 0).map((o) => ({ owner: o.k, cells: [{ column: o.cell, row: 0 }] })).concat([{ owner: d.k, cells: [{ column: 1, row: 0 }] }]));
      if (Result.isFailure(map)) {
        log.push(`div:${map.failure.reason}`);
        return feel(fx, { x: d.node.x, y: d.node.y - 130 }, map.failure.reason, d.art);
      }
      d.cell = 1;
      d.target = stageCell(1);
      void i;
    });
    // 3. Joint: the engine whistles; the whole train (and ODiVi) ghost-lift together.
    boost = 3;
    peek(move, engine.node, nodes(), fx, { translate: { x: 0, y: -170 } }, (m, reason) => {
      lastPeek = m.length;
      log.push(`peek:${reason ?? m.length}`);
    });
    // 4. Family: both families sing.
    chord(0);
    setTimeout(() => chord(1), 300);
    for (const n of nodes()) bits.push(...burst(fx, { x: n.x, y: n.y - 60 }, [0xffe14d, 0xff6fb5, 0x2f9bff, 0xffffff], 6, 260));
    cheer();
    setTimeout(() => (roaring = false), 1200);
  };

  // ---------- 🌙 The World ends (stopWorld) and 🌅 starts again ----------
  const sleep = async () => {
    await Effect.runPromise(stopWorld(world));
    // Ask the stopped World for anything: it answers with its own reason.
    const r = await move.ask(() => Effect.void);
    const reason = r.ok ? "inactive" : r.reason;
    stopFrames();
    feelReset();
    for (const el of document.querySelectorAll(".hud, .ghost, .intro")) el.remove();
    const night = document.createElement("div");
    night.className = "night";
    night.innerHTML = `<div class="zz">${feelings[reason]?.face ?? "😴"}</div><button class="btn wake" aria-label="wake up">🌅</button>`;
    night.dataset.reason = reason;
    document.body.append(night);
    tone(220, { dur: 0.8, type: "sine", slide: 0.5, gain: 0.2 });
    night.querySelector("button")!.addEventListener("click", () => {
      night.remove();
      session.woke = true;
      boot(runBeast);
    });
  };

  const tools = document.querySelector(".tools");
  for (const [icon, label, fn] of [["🌙", "sleep", sleep], ["🦁", "beast", roar]] as const) {
    const b = document.createElement("button");
    b.className = `btn clap ${label}`;
    b.textContent = icon;
    b.setAttribute("aria-label", label);
    b.onclick = () => void fn();
    tools?.prepend(b);
  }

  intro("🦁🚂🥁🐣👀", "#ffd166", () => camera.arrive(inside, true));

  expose("__troy", {
    team: "beast",
    camera: () => camera.snapshot(),
    roar,
    sleep,
    log: () => log,
    lastPeek: () => lastPeek,
    feelings: () => ((window as unknown as { __feelings?: { reason: string }[] }).__feelings ?? []).map((f) => f.reason),
    screen: (name: string) => {
      const kind = name[0];
      const i = Number(name.slice(1));
      const n = kind === "t" ? train[i]!.node : kind === "m" ? band[i]!.node : kind === "p" ? puffs[i]!.node : divs[i]!.node;
      return space.root.toGlobal({ x: n.x, y: n.y - (kind === "m" ? 90 : 0) });
    },
    cell: (c: number) => space.root.toGlobal(stageCell(c)),
    state: () => ({ cells: divs.map((d) => d.cell), bandX: band.map((m) => Math.round(m.node.x)), odivi: [Math.round(divs[0]!.node.x - train[3]!.node.x), Math.round(divs[0]!.node.y - train[3]!.node.y)] }),
    focus: () => camera.focus(inside),
    ret: () => camera.ret(),
  });

  window.addEventListener("pointerup", () => {
    const d = heldDiv;
    heldDiv = undefined;
    if (d) setTimeout(() => drop(d), 40);
  });

  frames((t, dt) => {
    stepBits(bits, dt);
    const pressed = isPressed();
    if (wasPressed && !pressed) s = nearest(engine.node.position);
    wasPressed = pressed;
    boost = Math.max(0, boost - dt);
    if (!pressed && !move.busy) s += (boost > 0 ? 420 : 160) * dt;
    const moves: Motion[] = [];
    // Families stay close: each puff drifts toward its family (a rule of membership, not a link).
    puffs.forEach((p, i) => {
      if (pressed) return;
      const c = famCentre(famOf(i));
      const a = (i / puffs.length) * Math.PI * 2 + t * 0.3;
      const goal = { x: c.x + Math.cos(a) * 90, y: c.y + Math.sin(a) * 50 };
      const k = Math.min(1, dt * 1.2);
      moves.push({ scope: p.node, edit: { translate: { x: (goal.x - p.node.x) * k, y: (goal.y - p.node.y) * k } } });
      p.art.y = -Math.abs(Math.sin(t * 5 + i)) * 8;
    });
    for (const d of divs) {
      if (!d.target || d === heldDiv) continue;
      const dx = d.target.x - d.node.x;
      const dy = d.target.y - d.node.y;
      if (Math.hypot(dx, dy) < 1) d.target = undefined;
      else moves.push({ scope: d.node, edit: { translate: { x: dx * Math.min(1, dt * 8), y: dy * Math.min(1, dt * 8) } } });
    }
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
        yield* Effect.catch(sw.transform(engine.node, { translate: { x: dx * pull, y: dy * pull } }), () => Effect.void);
        for (const m of moves) if (!m.scope.destroyed) yield* Effect.catch(sw.transform(m.scope, m.edit), () => Effect.void);
      }),
    );
    for (const c of train) {
      c.art.scale.y = Math.cos(c.node.rotation) < 0 ? -1 : 1;
      for (const w of c.wheels) w.rotation += dt * 6;
    }
    divs[0]!.art.y = -70 - Math.abs(Math.sin(t * 9)) * 6;
    divs[0]!.art.scale.set(0.6);
    band.forEach((m, i) => (m.puppet.y = -Math.abs(Math.sin(t * 4 + i)) * 6));
    quiltClock += dt;
    if (quiltClock > 0.15) {
      quiltClock = 0;
      quilt(t);
    }
    // The stage cell under a carried div lights up (paintSurface + rectContour).
    const c = heldDiv ? cellUnder(heldDiv.node.position) : -1;
    if (c < 0) cellGlow.clear();
    else {
      const taken = divs.some((o) => o !== heldDiv && o.cell === c);
      const p = stageCell(c);
      paintSurface(cellGlow, rectContour({ x: p.x - 80, y: p.y - 100, width: 160, height: 200 }), { fill: { color: taken ? 0xff5a5a : 0xffe14d, alpha: 0.4 }, outline: { color: 0xffffff, width: 5 } });
    }
  });
  void emoji;
  void pop;
  void boop;
  void sp;
}

boot(runBeast);
