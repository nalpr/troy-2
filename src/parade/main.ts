import { Effect } from "effect";
import { Container, Graphics, GraphicsPath, Rectangle, type Texture } from "pixi.js";
import {
  coverageSurface,
  makeTextureAssets,
  pattern,
  linear,
  grid,
  mountPrepared,
  origin,
  rectangleCoverage,
  repeat,
  surface,
  worldX,
  worldY,
  type Anchor,
  type Face,
  type WorldActor,
} from "../fb";
import { boot, expose, zoomRange } from "../kit/boot";
import { makeCamera, pinch, type Area } from "../kit/camera";
import { burst, cream, emoji, face, ink, stepBits, type Bit } from "../kit/draw";
import { ghost } from "../kit/ghost";
import { hud, intro } from "../kit/hud";
import { frames, motor, value, isPressed, type Motion } from "../kit/motor";
import { boop, cheer, clunk, midi, noise, pentatonic, tone } from "../kit/sound";
import { onTap } from "../kit/tap";
import { feel } from "../kit/feel";

/**
 * PARADE — the Line team. Six musicians share one final-beast linkDistribution (equal spacing
 * on World X) and a chain of linkAlignment on World Y. The band marches like an inchworm: the
 * leader steps (the line stretches, the beat slows), then the tail steps (the line squeezes,
 * the beat quickens). Spacing *is* tempo.
 */
const areas: Area[] = [
  { id: "meadow", rect: { x: -2100, y: -760, w: 1400, h: 1260 }, color: "#7ed957", icon: "🌼" },
  { id: "town", rect: { x: -700, y: -760, w: 1400, h: 1260 }, color: "#ff9f43", icon: "🏠" },
  { id: "night", rect: { x: 700, y: -760, w: 1400, h: 1260 }, color: "#4b5bd6", icon: "🌙" },
];
const all = { x: -2100, y: -760, w: 4200, h: 1260 };
/** Each area owns its rules: tempo, voice, and what lights up on the beat. */
const rules: Record<string, { tempo: number; root: number; wave: OscillatorType; gain: number }> = {
  meadow: { tempo: 1.15, root: 60, wave: "triangle", gain: 0.45 },
  town: { tempo: 0.85, root: 64, wave: "square", gain: 0.16 },
  night: { tempo: 1.3, root: 72, wave: "sine", gain: 0.5 },
};
const cobblesUrl = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="40"><rect width="60" height="40" fill="#8a6a50"/><rect x="2" y="2" width="26" height="16" rx="6" fill="#a7866a"/><rect x="32" y="2" width="26" height="16" rx="6" fill="#9b7a5e"/><rect x="-13" y="22" width="26" height="16" rx="6" fill="#9b7a5e"/><rect x="17" y="22" width="26" height="16" rx="6" fill="#a7866a"/><rect x="47" y="22" width="26" height="16" rx="6" fill="#a7866a"/></svg>',
)}`;
const coats = [0xe84a5f, 0x2f9bff, 0xffc93c, 0x8b5cf6, 0x10b981, 0xff6fb5];

function musician(i: number) {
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
type Musician = ReturnType<typeof musician>;

function friend(kind: number) {
  const x = [-1250, 150, 1500][kind]!;
  const node = new Container({ position: { x, y: 170 } });
  node.hitArea = new Rectangle(-60, -130, 120, 140);
  const puppet = new Container({ eventMode: "none" });
  const colors = [0xffd23f, 0x6ee06e, 0xff8a3d];
  const body = surface(new GraphicsPath().ellipse(0, -50, 48, 46), { fill: { color: colors[kind]! }, outline: { color: ink, width: 4 } });
  const f = face(30);
  f.node.position.set(0, -60);
  const toy = emoji(["🔔", "🪇", "📯"][kind]!, 38);
  toy.position.set(44, -30);
  puppet.addChild(new Graphics().ellipse(0, 0, 44, 10).fill({ color: 0x000000, alpha: 0.2 }), body, f.node, toy);
  if (kind === 2) puppet.addChild(new Graphics().poly([-36, -82, -20, -122, -6, -88]).fill(colors[2]!).poly([36, -82, 20, -122, 6, -88]).fill(colors[2]!));
  node.addChild(puppet);
  return { node, puppet, face: f, kind, joined: false, wiggle: 0 };
}
type Friend = ReturnType<typeof friend>;

function backdrop(cobbles?: Texture) {
  const root = new Container({ eventMode: "none" });
  const sky = new Graphics();
  sky.rect(-2100, -760, 1400, 1260).fill(0x9be7ff).rect(-700, -760, 1400, 1260).fill(0xffd59a).rect(700, -760, 1400, 1260).fill(0x1c2260);
  root.addChild(sky);
  // Meadow: repeated hills and a field of flowers (final-beast repeat + linear).
  const hills = value(repeat(value(linear({ x: -2000, y: 40 }, { x: 330, y: 0 }, 5)), ({ index }) =>
    surface(new GraphicsPath().ellipse(0, 0, 260, 150 + (index % 2) * 50), { fill: { color: index % 2 ? 0x8fe388 : 0x6fd36a } })));
  root.addChild(hills.root);
  const flowers = value(repeat(value(grid({ x: -2060, y: 60 }, { x: 70, y: 0 }, { x: 35, y: 70 }, 19, 5)), ({ index }) => {
    const g = new Graphics();
    const c = [0xff6fb5, 0xffffff, 0xffe14d, 0xb388ff][index % 4]!;
    g.moveTo(0, 0).lineTo(0, -26).stroke({ color: 0x2e8b3e, width: 4 });
    for (let k = 0; k < 5; k++) g.circle(Math.cos((k / 5) * 6.28) * 9, -30 + Math.sin((k / 5) * 6.28) * 9, 7).fill(c);
    g.circle(0, -30, 6).fill(0xffb703);
    return g;
  }));
  root.addChild(flowers.root);
  // Town: houses are one connected surface (rectangleCoverage + coverageSurface): seamless walls.
  const faces: Face[] = [];
  const windows: Graphics[] = [];
  [-620, -380, -140, 120, 360].forEach((x, k) => {
    const h = 280 + ((k * 97) % 160);
    faces.push({ x, y: -h - 40, width: 200, height: h }, { x: x + 150, y: -h * 0.6 - 40, width: 110, height: h * 0.6 });
  });
  const regions = value(rectangleCoverage(faces));
  root.addChild(coverageSurface(regions, { fill: { color: 0xe76f51 }, outline: { color: ink, width: 5 } }));
  for (const fc of faces) {
    const w = value(repeat(value(grid({ x: fc.x + 22, y: fc.y + 24 }, { x: 52, y: 0 }, { x: 0, y: 60 }, Math.floor((fc.width - 20) / 52), Math.floor((fc.height - 40) / 60))), () =>
      new Graphics().roundRect(0, 0, 30, 36, 6).fill(0xfff1a8).stroke({ color: ink, width: 3 })));
    windows.push(...w.copies.map((c) => c.node));
    root.addChild(w.root);
  }
  // Night: a radial ring of stars and a moon.
  const stars = value(repeat(value(grid({ x: 760, y: -720 }, { x: 110, y: 13 }, { x: 37, y: 95 }, 12, 6)), () => new Graphics().star(0, 0, 5, 10, 4).fill(0xfff6c2)));
  root.addChild(stars.root);
  root.addChild(new Graphics().circle(1820, -520, 90).fill(0xfff6c2).circle(1860, -545, 80).fill(0x1c2260));
  // The street.
  root.addChild(new Graphics().rect(-2100, 0, 4200, 500).fill(0x6b4f3a));
  if (cobbles) root.addChild(surface(new GraphicsPath().rect(-2100, 0, 4200, 120), { fill: pattern(cobbles) }));
  root.addChild(new Graphics().rect(-2100, 0, 4200, 14).fill(0x8a6a50));
  root.addChild(new Graphics().rect(-2100, 120, 4200, 380).fill(0x4f8f3d).rect(-700, 120, 1400, 380).fill(0xb0a090).rect(700, 120, 1400, 380).fill(0x23305e));
  // Seams: the borders are visible so the change of rules is visible.
  for (const x of [-700, 700]) root.addChild(new Graphics().rect(x - 4, -760, 8, 1260).fill({ color: 0xffffff, alpha: 0.35 }));
  return { root, flowers: flowers.copies.map((c) => c.node), windows, stars: stars.copies.map((c) => c.node) };
}

const runParade = (world: WorldActor) =>
  Effect.gen(function* () {
    let decor!: ReturnType<typeof backdrop>;
    yield* mountPrepared(
      world,
      Effect.gen(function* () {
        const assets = yield* makeTextureAssets();
        const cobbles = yield* assets.pattern(cobblesUrl);
        return () => {
          decor = backdrop(cobbles);
          return decor.root;
        };
      }),
      {
        bind: (space) =>
          Effect.gen(function* () {
            const band: Musician[] = [];
            for (let i = 0; i < 6; i++) {
              const m = musician(i);
              yield* space.mount(() => m.node);
              band.push(m);
            }
            const at = (n: Container): Anchor => ({ node: n, scope: n, point: origin });
            // The Line: one equal-spacing distribution + a chain of Y alignments.
            yield* space.linkDistribution({ anchors: band.map((m) => at(m.node)), axis: worldX, spacing: { kind: "equal" }, references: [0, 5] });
            for (let i = 1; i < band.length; i++) yield* space.linkAlignment(at(band[i]!.node), at(band[i - 1]!.node), worldY);
            for (const m of band) {
              space.bindGrab(at(m.node), m.node);
              // A second handle: grab a musician by its instrument (the anchor lives on the instrument).
              space.bindGrab({ node: m.kit, scope: m.node, point: m.grip }, m.kit);
            }
            const friends: Friend[] = [];
            for (let k = 0; k < 3; k++) {
              const fr = friend(k);
              yield* space.mount(() => fr.node);
              space.bindGrab(at(fr.node), fr.node);
              friends.push(fr);
            }
            const fx = yield* space.mount(() => new Container({ eventMode: "none" }));
            const slot = new Graphics();
            fx.addChild(slot);
            yield* Effect.sync(() => play(world, space, band, friends, fx, slot, decor));
          }),
      },
    );
  });

function play(
  world: WorldActor,
  space: import("../fb").SpatialWorld,
  band: Musician[],
  friends: Friend[],
  fx: Container,
  slot: Graphics,
  decor: ReturnType<typeof backdrop>,
) {
  const mount = document.getElementById("world")!;
  const camera = makeCamera(space, mount, areas, all, zoomRange);
  pinch(space, () => mount.querySelector("canvas"), zoomRange);
  const move = motor(world);
  const bits: Bit[] = [];
  const ends = { left: band[0]!.node as Container, right: band[5]!.node as Container };
  const members: Container[] = band.map((m) => m.node);
  let dir = 1;
  let beat = 0;
  let clock = 0;
  let nextBeat = 0.6;
  let phase = 0; // 0: leader stepping, 1: tail stepping
  let stepFrom = 0;
  let stepDur = 0.5;
  let stepped = 0;
  let owed = 0;
  let checking: Friend | undefined;
  let lastRefusal = 0;
  const stepLen = 70;
  const xs = () => members.map((n) => n.x);
  const spacing = () => Math.abs(band[5]!.node.x - band[0]!.node.x) / 5;
  const areaOf = (n: Container) => camera.areaAt({ x: n.x, y: -100 })?.id ?? "meadow";
  const bandRect = () => {
    const v = xs();
    const a = Math.min(...v) - 220;
    const b = Math.max(...v) + 220;
    return { x: a, y: band[0]!.node.y - 420, w: b - a, h: 560 };
  };
  hud(camera, { focus: bandRect });

  const sing = (m: { node: Container; puppet: Container }, n: number, area: string, solo = false) => {
    const r = rules[area]!;
    tone(midi(r.root + n), { type: r.wave, gain: r.gain * (solo ? 1.2 : 0.8), dur: solo ? 0.45 : 0.3 });
    m.puppet.scale.set(1.12, 0.9);
    const p = { x: m.node.x + 30, y: m.node.y - 230 };
    const note = emoji(["♪", "♫", "♩"][n % 3]!, 40);
    note.position.set(p.x, p.y);
    fx.addChild(note);
    bits.push({ g: note as unknown as Graphics, vx: (Math.random() - 0.5) * 60, vy: -160, life: 0 });
  };

  for (const m of band) {
    onTap(m.node, () => {
      // A tap makes the musician play a solo and hop. The Y link makes everyone hop with it.
      sing(m, pentatonic[(m.i + 3) % pentatonic.length]!, areaOf(m.node), true);
      m.hop = 0.001;
    });
  }
  for (const fr of friends) {
    onTap(fr.node, () => {
      fr.wiggle = 1;
      boop(1 + fr.kind * 0.25);
    });
    fr.node.on("pointerup", () => (checking = fr));
    fr.node.on("pointerupoutside", () => (checking = fr));
  }

  const join = (fr: Friend) => {
    const end = dir > 0 ? ends.right : ends.left;
    const gap = dir > 0 ? 130 : -130;
    const ok = move.edit(
      (s) =>
        Effect.gen(function* () {
          const at = (n: Container): Anchor => ({ node: n, scope: n, point: origin });
          yield* s.linkDistribution({ anchors: [at(end), at(fr.node)], axis: worldX, spacing: { kind: "fixed", gaps: gap }, references: [0] });
          yield* s.linkAlignment(at(fr.node), at(end), worldY);
        }),
      (done, reason) => {
        if (!done) {
          feel(fx, { x: fr.node.x, y: fr.node.y - 170 }, reason ?? "conflict", fr.puppet);
          return;
        }
        fr.joined = true;
        members.push(fr.node);
        if (dir > 0) ends.right = fr.node;
        else ends.left = fr.node;
        clunk();
        cheer();
        bits.push(...burst(fx, { x: fr.node.x, y: fr.node.y - 80 }, [0xffe14d, 0xff6fb5, 0x2f9bff], 22));
      },
    );
    return ok;
  };

  /**
   * Line up! A one-shot command (distributeOnce + alignOnce): the loose friends queue behind the
   * band once and keep no rule afterwards. If nobody is loose, the band is asked for a zig-zag
   * (uneven one-shot gaps) and refuses: its persistent equal-spacing link says no (conflict).
   */
  let lineUps = 0;
  const lineUp = () => {
    lineUps++;
    const loose = friends.filter((f) => !f.joined);
    const tail = dir > 0 ? ends.left : ends.right;
    const at = (n: Container): Anchor => ({ node: n, scope: n, point: origin });
    tone(midi(76), { dur: 0.08, type: "square", gain: 0.15 });
    tone(midi(81), { dur: 0.12, type: "square", gain: 0.15, delay: 0.1 });
    if (loose.length && lineUps % 2 === 1) {
      move.edit(
        (s) =>
          Effect.gen(function* () {
            yield* s.distributeOnce({ anchors: [at(tail), ...loose.map((f) => at(f.node))], axis: worldX, spacing: { kind: "fixed", gaps: dir > 0 ? -150 : 150 }, references: [0] });
            for (const f of loose) yield* s.alignOnce(at(f.node), at(tail), worldY);
          }),
        (ok, reason) => {
          if (!ok) {
            for (const f of loose) feel(fx, { x: f.node.x, y: f.node.y - 170 }, reason ?? "conflict", f.puppet);
            return;
          }
          for (const f of loose) {
            f.wiggle = 1;
            bits.push(...burst(fx, { x: f.node.x, y: f.node.y - 60 }, [0xffffff, 0xffe14d], 8, 160));
          }
          cheer();
        },
      );
    } else {
      const gaps = [60, 220, 60, 220, 60].map((g) => g * dir);
      move.edit(
        (s) => s.distributeOnce({ anchors: band.map((m) => at(m.node)), axis: worldX, spacing: { kind: "fixed", gaps }, references: [0] }),
        (ok, reason) => {
          if (ok) return;
          for (const m of band) feel(fx, { x: m.node.x, y: m.node.y - 270 }, reason ?? "conflict", m.puppet);
        },
      );
    }
  };
  // Double-tap on empty ground (never a navigation), or the clap button.
  let lastTap = { t: 0, x: 0, y: 0 };
  mount.addEventListener("pointerup", (e) => {
    const p = space.root.toLocal({ x: e.clientX, y: e.clientY });
    if ([...band.map((m) => m.node), ...friends.map((f) => f.node)].some((n) => Math.hypot(n.x - p.x, n.y - 90 - p.y) < 130)) return;
    const now = performance.now();
    if (now - lastTap.t < 380 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
      lineUp();
      lastTap.t = 0;
    } else lastTap = { t: now, x: e.clientX, y: e.clientY };
  });
  const clap = document.createElement("button");
  clap.className = "btn clap";
  clap.textContent = "👏";
  clap.setAttribute("aria-label", "line up");
  clap.onclick = lineUp;
  document.querySelector(".tools")?.prepend(clap);
  // Held by the instrument: swap the World's own grab feedback (REPLACE_FEEDBACK → grabFeedback)
  // and lift; on release, squash.
  for (const m of band) {
    m.kit.on("pointerdown", () => {
      m.held = 1;
      setTimeout(() => world.send({ type: "REPLACE_FEEDBACK" }), 40);
      tone(midi(67 + m.i), { dur: 0.1, type: "sine", gain: 0.2 });
    });
    m.node.on("pointerdown", () => (m.held = 1));
  }
  window.addEventListener("pointerup", () => {
    for (const m of band) if (m.held) {
      m.held = 0;
      m.squash = 1;
    }
  });

  expose("__troy", {
    team: "parade",
    lineUp,
    grip: (i: number) => band[i]!.kit.toGlobal(band[i]!.grip),
    feelings: () => ((window as unknown as { __feelings?: { reason: string }[] }).__feelings ?? []).map((f) => f.reason),
    camera: () => camera.snapshot(),
    screen: (name: string) => {
      const n = name.startsWith("m") ? band[Number(name.slice(1))]!.node : friends[Number(name.slice(1))]!.node;
      return space.root.toGlobal({ x: n.x, y: n.y - 90 });
    },
    slot: () => space.root.toGlobal(slot.position),
    state: () => ({ xs: xs().map(Math.round), ys: members.map((n) => Math.round(n.y)), spacing: Math.round(spacing()), joined: friends.filter((f) => f.joined).length, dir, beat, area: band.map((m) => areaOf(m.node)) }),
    focus: () => camera.focus(bandRect()),
    approach: (id: string) => camera.approach(areas.find((a) => a.id === id)!),
    ret: () => camera.ret(),
  });

  const g = ghost([
    () => {
      const lead = dir > 0 ? band[5]!.node : band[0]!.node;
      const p = space.root.toGlobal({ x: lead.x, y: lead.y - 90 });
      return [{ at: p, ms: 500 }, { at: p, down: true, ms: 300 }, { at: { x: p.x + dir * 140, y: p.y }, down: true, ms: 900 }, { at: { x: p.x + dir * 140, y: p.y }, ms: 300 }];
    },
    () => {
      const p = space.root.toGlobal({ x: band[2]!.node.x, y: band[2]!.node.y - 120 });
      return [{ at: p, ms: 400 }, { at: p, down: true, ms: 200 }, { at: p, ms: 400 }, { at: p, down: true, ms: 200 }, { at: p, ms: 400 }];
    },
    () => {
      const fr = friends.find((f) => !f.joined);
      if (!fr) return undefined;
      const a = space.root.toGlobal({ x: fr.node.x, y: fr.node.y - 60 });
      const b = space.root.toGlobal(slot.position);
      return [{ at: a, ms: 400 }, { at: a, down: true, ms: 300 }, { at: b, down: true, ms: 1200 }, { at: b, ms: 300 }];
    },
    () => {
      const p = { x: innerWidth / 2 - 40, y: innerHeight / 2 };
      return [{ at: p, ms: 400 }, { at: p, down: true, pinch: 30, ms: 300 }, { at: { x: p.x - 60, y: p.y - 20 }, down: true, pinch: 160, ms: 1000 }];
    },
  ]);
  intro("🥁🎺🎷", "#ff9f43", () => {
    camera.arrive(bandRect());
    g.start(2600);
  });

  frames((t, dt) => {
    clock += dt;
    stepBits(bits, dt, -60);
    const lead = dir > 0 ? band[5]!.node : band[0]!.node;
    const tail = dir > 0 ? band[0]!.node : band[5]!.node;
    const area = areaOf(lead);
    const rule = rules[area]!;
    const interval = Math.min(1.05, Math.max(0.32, (0.2 + spacing() / 300) * rule.tempo));

    // Beat: the music travels along the line, one musician per beat.
    if (clock >= nextBeat) {
      nextBeat = clock + interval;
      beat++;
      const order = dir > 0 ? band : [...band].reverse();
      const m = order[beat % order.length]!;
      sing(m, pentatonic[(m.i + Math.floor(beat / 6)) % 7]!, areaOf(m.node));
      if (beat % 2 === 0) noise(0.07, 0.18, 900);
      for (const fr of friends) if (fr.joined && beat % 3 === fr.kind) sing(fr, pentatonic[fr.kind * 2 + 4]!, areaOf(fr.node));
      // The town's windows, the meadow's flowers and the night's stars answer the beat.
      decor.windows.forEach((w, k) => (w.alpha = (k + beat) % 3 === 0 ? 1 : 0.45));
      decor.flowers.forEach((f, k) => (f.scale.y = (k + beat) % 2 ? 1.2 : 0.9));
      decor.stars.forEach((s, k) => (s.alpha = (k * 7 + beat) % 5 === 0 ? 1 : 0.4));
      stepFrom = clock;
      stepDur = interval * 0.9;
      stepped = 0;
      phase = 1 - phase;
      if (lead.x * dir > 1900) {
        dir = -dir;
        boop(0.7);
      }
    }

    // Inchworm march: the mover's planned delta for this frame, sent as a final-beast transform.
    const moves: Motion[] = [];
    const k = Math.min(1, (clock - stepFrom) / stepDur);
    const target = stepLen * (0.5 - Math.cos(Math.PI * k) / 2);
    const mover = phase === 0 ? lead : tail;
    if (!isPressed()) {
      owed += (target - stepped) * dir;
      stepped = target;
    } else {
      stepped = target;
      owed = 0;
    }
    if (Math.abs(owed) > 0.01) moves.push({ scope: mover, edit: { translate: { x: owed, y: 0 } } });
    // Hop: tapped musician jumps; the alignment link carries the whole line.
    let dy = 0;
    for (const m of band) {
      if (m.hop > 0) {
        const before = -Math.sin(Math.PI * Math.min(1, m.hop)) * 90;
        m.hop += dt / 0.5;
        const after = m.hop >= 1 ? 0 : -Math.sin(Math.PI * m.hop) * 90;
        dy += after - before;
        if (m.hop >= 1) m.hop = 0;
        moves.push({ scope: m.node, edit: { translate: { x: 0, y: after - before } } });
      }
    }
    // Spring back to the street when a grab left the line floating.
    const y0 = band[0]!.node.y;
    if (!dy && Math.abs(y0) > 0.5 && !band.some((m) => m.hop > 0)) moves.push({ scope: band[0]!.node, edit: { translate: { x: 0, y: -y0 * Math.min(1, dt * 8) } } });
    if (moves.length && move.send(moves, (n, refused) => {
      if (!n || performance.now() - lastRefusal < 1500) return;
      lastRefusal = performance.now();
      const who = band.find((m) => m.node === refused[0]!.scope);
      if (who) feel(fx, { x: who.node.x, y: who.node.y - 270 }, refused[0]!.reason, who.puppet);
    })) owed = 0;

    // Puppetry: plain Pixi decoration inside each scope (not constrained).
    for (const m of band) {
      const s = t * (6 / Math.max(0.4, interval)) + m.i;
      m.legs.clear().moveTo(-14, -42).lineTo(-14 + Math.sin(s) * 12, 0).moveTo(14, -42).lineTo(14 - Math.sin(s) * 12, 0).stroke({ color: ink, width: 9, cap: "round" });
      m.puppet.scale.x += ((dir > 0 ? 1 : -1) * Math.abs(m.puppet.scale.y) - m.puppet.scale.x) * Math.min(1, dt * 10);
      m.puppet.scale.y += (1 - m.puppet.scale.y) * Math.min(1, dt * 8);
      m.squash = Math.max(0, m.squash - dt * 3);
      m.puppet.y = -Math.abs(Math.sin(s)) * 6 - m.held * 34;
      if (m.held) m.puppet.scale.y = 1.12;
      else if (m.squash > 0) m.puppet.scale.y = 1 - Math.sin(m.squash * Math.PI) * 0.25;
      m.plume.rotation = Math.sin(s * 0.5) * 0.2;
      m.lantern.alpha += ((areaOf(m.node) === "night" ? 1 : 0) - m.lantern.alpha) * Math.min(1, dt * 3);
      m.face.set({ x: dir, y: 0 }, 0.4 + m.blush, m.hop > 0);
      m.face.cheeks.alpha = 0.4 + m.blush * 0.6;
      m.blush = Math.max(0, m.blush - dt);
    }
    // Touching is not belonging: a friend pressed against the band only makes cheeks glow.
    for (const fr of friends) {
      fr.wiggle = Math.max(0, fr.wiggle - dt * 2);
      fr.puppet.rotation = Math.sin(t * 20) * 0.2 * fr.wiggle;
      fr.puppet.y = fr.joined ? -Math.abs(Math.sin(t * 6 + fr.kind)) * 10 : 0;
      fr.face.set({ x: Math.sign(band[2]!.node.x - fr.node.x), y: -0.3 }, fr.joined ? 1 : 0.5, fr.wiggle > 0.3);
      if (!fr.joined) for (const m of band) if (Math.hypot(m.node.x - fr.node.x, m.node.y - 90 - fr.node.y) < 110) m.blush = 1;
    }
    // The front slot: the only door into the line.
    const end = dir > 0 ? ends.right : ends.left;
    const free = friends.some((f) => !f.joined);
    slot.visible = free;
    slot.position.set(end.x + dir * 130, end.y - 60);
    slot.clear();
    for (let a = 0; a < 12; a++) {
      const s = (a / 12) * Math.PI * 2 + t;
      slot.arc(0, 0, 58, s, s + 0.3).stroke({ color: 0xffffff, width: 6, alpha: 0.85 });
    }
    slot.circle(0, 0, 18 + Math.sin(t * 5) * 4).fill({ color: 0xffe14d, alpha: 0.8 });
    if (checking && !isPressed() && !move.busy) {
      const fr = checking;
      checking = undefined;
      if (!fr.joined && Math.hypot(fr.node.x - slot.x, fr.node.y - 60 - slot.y) < 90) {
        if (!join(fr)) checking = fr;
      }
    }
  });
}

boot(runParade);
