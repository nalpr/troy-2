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
  member: { face: "👤", pitch: 1.0, meaning: "that is not in this group" },
  foreign: { face: "🚪", pitch: 0.9, meaning: "that belongs to another world" },
  derived: { face: "🌿", pitch: 1.0, meaning: "that pose is grown, not held" },
  cycle: { face: "🔄", pitch: 0.8, meaning: "that would loop the family" },
  domain: { face: "🛑", pitch: 0.9, meaning: "that group still owns a border" },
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
  // PathRejected
  geometry: { face: "〰", pitch: 0.8, meaning: "that path cannot bend that way" },
  range: { face: "📏", pitch: 1.1, meaning: "that is off the path" },
  policy: { face: "🚧", pitch: 0.9, meaning: "the path will not wrap or clamp that" },
  transform: { face: "📐", pitch: 1, meaning: "that frame cannot measure the path" },
  // WorldRejected
  stale: { face: "⌛", pitch: 0.7, meaning: "the world moved on, try again" },
  proposal: { face: "∅", pitch: 0.8, meaning: "that change was not prepared" },
  relationship: { face: "⛓", pitch: 0.8, meaning: "that would break a link" },
  document: { face: "☠", pitch: 0.6, meaning: "that document cannot come back" },
};

/** Advice shown after a refusal: reason → what to try. Almost wordless, auto-hides. */
export const adviceOf: Record<string, string> = {
  conflict: "⛓  keep the line",
  distribution: "⛓  need more friends",
  number: "🔢  a kinder number",
  scope: "🤔  not mine to move",
  mounted: "😳  already somewhere",
  parent: "🥺  home is gone",
  member: "👤  stay in the group",
  foreign: "🚪  not this world",
  derived: "🌿  let the path keep it",
  cycle: "🔄  no loops",
  domain: "🛑  clear the border first",
  role: "🤨  sit in your own seat",
  occupied: "⊘  another seat",
  coordinate: "🧭  not on the map",
  limit: "🫠  fewer pieces",
  count: "🔢  fewer, please",
  apart: "🥺  come back together",
  face: "🫥  give it size",
  placement: "🌀  stand elsewhere",
  instance: "👯  already used",
  TextureUnavailable: "🖼  the picture later",
  pointer: "👆  a still tap",
  target: "🤷  nobody there",
  busy: "⏳  wait a beat",
  inactive: "😴  wake the world",
  ActorStoppedError: "😴  wake the world",
  geometry: "〰  a kinder bend",
  range: "📏  stay on the path",
  policy: "🚧  the path says no",
  transform: "📐  straighten the frame",
  stale: "⌛  try again",
  proposal: "∅  start the drag again",
  relationship: "⛓  keep the link",
  document: "☠  that save is refused",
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
  toast?.classList.remove("on");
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
  advise(reason);
  for (const l of listeners) l(reason);
}

const listeners = new Set<(reason: string) => void>();
/** The coach (or a test) hears every refusal reason. */
export const listen = (l: (reason: string) => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

let toast: HTMLOutputElement | undefined;
let hide = 0;
function advise(reason: string) {
  const text = adviceOf[reason];
  if (!text) return;
  if (!toast) {
    toast = document.createElement("output");
    toast.className = "advice";
    toast.setAttribute("aria-live", "polite");
    document.body.append(toast);
  }
  toast.textContent = text;
  toast.classList.add("on");
  clearTimeout(hide);
  hide = window.setTimeout(() => toast?.classList.remove("on"), 1600);
}

