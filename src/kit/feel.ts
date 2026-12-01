import { Container, Text, type PointData } from "pixi.js";
import { frames } from "./motor";
import { tone } from "./sound";
import { glitch } from "./fx";
export { reasonOf } from "./reason";

/**
 * Law: refusal has a reason. Every final-beast rejection carries a tagged reason; here each
 * reason becomes a face. The thing that was refused shakes its head and shows why.
 */
export const feelings: Record<string, { face: string; pitch: number; meaning: string }> = {
  // AttachmentRejected
  conflict: { face: "😤", pitch: 0.8, meaning: "that would break a rule I already keep" },
  distribution: { face: "😵‍💫", pitch: 0.7, meaning: "a line needs enough friends to share the space" },
  number: { face: "🤯", pitch: 1.3, meaning: "that number makes no sense" },
  scope: { face: "🤔", pitch: 1, meaning: "that is not mine to move" },
  // CompositionRejected
  mounted: { face: "😳", pitch: 1.2, meaning: "I am already somewhere" },
  parent: { face: "🥺", pitch: 0.9, meaning: "my home is gone" },
  // OccupancyRejected
  occupied: { face: "🙅", pitch: 0.75, meaning: "someone is already sitting here" },
  coordinate: { face: "🧭", pitch: 1.1, meaning: "that place is not on the map" },
  // CoverageRejected / RepetitionRejected
  limit: { face: "🫠", pitch: 0.6, meaning: "too many pieces" },
  count: { face: "🔢", pitch: 1, meaning: "I cannot make that many" },
  // gridOccupancy components > 1 (a family's ground split in two)
  apart: { face: "🥺", pitch: 0.85, meaning: "I miss you, come back" },
  // CoverageRejected
  face: { face: "🫥", pitch: 1.1, meaning: "that piece has no size" },
  // RepetitionRejected
  placement: { face: "🌀", pitch: 1.2, meaning: "I cannot stand there" },
  instance: { face: "👯", pitch: 1.1, meaning: "that one is already used" },
  // TextureUnavailable
  TextureUnavailable: { face: "🖼️", pitch: 0.7, meaning: "the picture is not there yet" },
  // GestureRejected
  pointer: { face: "👆", pitch: 1.3, meaning: "that was not a tap" },
  target: { face: "🤷", pitch: 1, meaning: "there is nobody there" },
  // WorldUnavailable
  busy: { face: "⏳", pitch: 1, meaning: "wait, I am busy" },
  inactive: { face: "😴", pitch: 0.6, meaning: "the world is asleep" },
  // An EDIT sent to a World that has ended (stopWorld) fails as XState's ActorStoppedError.
  ActorStoppedError: { face: "😴", pitch: 0.5, meaning: "this world has ended" },
};


type Shake = { node: Container; t: number; base: number };
const shakes: Shake[] = [];
const bubbles: { node: Text; t: number; y: number }[] = [];
const log: { reason: string; at: number }[] = [];
(window as unknown as { __feelings?: typeof log }).__feelings = log;

frames((_, dt) => {
  for (let i = shakes.length - 1; i >= 0; i--) {
    const s = shakes[i]!;
    if (s.node.destroyed) {
      shakes.splice(i, 1);
      continue;
    }
    s.t += dt;
    s.node.rotation = s.base + Math.sin(s.t * 40) * 0.18 * Math.max(0, 1 - s.t / 0.7);
    if (s.t > 0.7) {
      s.node.rotation = s.base;
      shakes.splice(i, 1);
    }
  }
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i]!;
    if (b.node.destroyed) {
      bubbles.splice(i, 1);
      continue;
    }
    b.t += dt;
    b.node.y = b.y - b.t * 50;
    b.node.scale.set(Math.min(1, b.t * 6) * (1 + Math.sin(b.t * 12) * 0.05));
    b.node.alpha = Math.max(0, 1 - Math.max(0, b.t - 1.2) / 0.5);
    if (b.t > 1.7) {
      b.node.destroy();
      bubbles.splice(i, 1);
    }
  }
}, true);
/** A World ended: forget its bubbles and shakes. */
export const feelReset = () => {
  shakes.length = 0;
  for (const b of bubbles.splice(0)) if (!b.node.destroyed) b.node.destroy();
};

/** Show a refusal: a face above the thing, a head-shake, and a little "nuh-uh". */
export function feel(layer: Container, at: PointData, reason: string, who?: Container) {
  const f = feelings[reason] ?? feelings.conflict!;
  log.push({ reason, at: performance.now() });
  // headless evidence for tools/catalog.ts: which engine refusals really happened in play
  (window as unknown as { __evidence?: (r: string) => void }).__evidence?.(reason);
  const bubble = new Text({ text: f.face, style: { fontSize: 64 } });
  bubble.anchor.set(0.5);
  bubble.eventMode = "none";
  bubble.position.set(at.x, at.y);
  layer.addChild(bubble);
  bubbles.push({ node: bubble, t: 0, y: at.y });
  if (who && !shakes.some((s) => s.node === who)) shakes.push({ node: who, t: 0, base: who.rotation });
  // and its art glitches (the art, never the solver-owned node itself)
  if (who) glitch(who.children.find((c) => c.eventMode === "none") as Container | undefined);
  tone(520 * f.pitch, { dur: 0.12, type: "triangle", gain: 0.25 });
  tone(390 * f.pitch, { dur: 0.18, type: "triangle", gain: 0.25, delay: 0.13 });
}
