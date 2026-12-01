import type { Container, PointData } from "pixi.js";
import type { SpatialWorld } from "../engine";
import { frames } from "./motor";

export type Rect = { x: number; y: number; w: number; h: number };
export type View = { x: number; y: number; s: number };
export type Area = { id: string; rect: Rect; color: string; icon: string };

const inside = (r: Rect, p: PointData) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

/**
 * ZDi camera verbs on final-beast's own camera. The World keeps pan (drag empty space) and
 * wheel zoom; it exposes no camera API, so we ease the same native camera container
 * (space.root.parent) that its pan and wheel already write.
 *  - Approach: zoom in (wheel / pinch) over an area and the camera lands, fitted, in it.
 *  - Fit: zoom out past the overview, or ⤢, and the whole world fits.
 *  - Focus: frames the team without selecting anything.
 *  - Return: restores the exact view from before the last navigation.
 * A tap never calls any of these.
 */
export function makeCamera(
  space: SpatialWorld,
  mount: HTMLElement,
  areas: readonly Area[],
  all: Rect,
  zoom: { min: number; max: number },
) {
  const cam = space.root.parent as Container;
  const listeners = new Set<() => void>();
  let back: { view: View; area: Area | undefined } | undefined;
  let current: Area | undefined;
  let tween: { from: View; to: View; t: number; d: number } | undefined;
  let prevScale = cam.scale.x;
  let zooming: { start: View; last: number } | undefined;
  let clock = 0;

  const read = (): View => ({ x: cam.pivot.x, y: cam.pivot.y, s: cam.scale.x });
  const write = (v: View) => {
    cam.pivot.set(v.x, v.y);
    cam.scale.set(v.s);
    prevScale = v.s;
  };
  const clamp = (s: number) => Math.min(zoom.max, Math.max(zoom.min, s));
  /** Contain the rect; on a portrait phone, places may crop their sides (up to half) to stay big. */
  const fit = (r: Rect, pad = 0.9, crop = true): View => {
    const W = mount.clientWidth;
    const H = mount.clientHeight;
    const across = W / r.w;
    const down = H / r.h;
    const s = crop && W < H ? Math.min(down, across * 1.6) : Math.min(across, down);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2, s: clamp(s * pad) };
  };
  const changed = () => {
    document.body.dataset.area = current?.id ?? "all";
    for (const l of listeners) l();
  };
  const go = (to: View, d = 0.9) => {
    tween = { from: read(), to, t: 0, d };
  };
  const remember = (view = read()) => {
    back = { view, area: current };
  };
  // Any touch takes the camera back: the World's pan starts from wherever we are.
  mount.addEventListener("pointerdown", () => (tween = undefined), { capture: true });

  const api = {
    areas,
    get current() {
      return current;
    },
    get canReturn() {
      return back !== undefined;
    },
    read,
    fit,
    onChange(f: () => void) {
      listeners.add(f);
    },
    areaAt: (p: PointData) => areas.find((a) => inside(a.rect, p)),
    approach(area: Area, from = read()) {
      remember(from);
      current = area;
      go(fit(area.rect));
      changed();
    },
    overview(from = read()) {
      remember(from);
      current = undefined;
      go(fit(all, 0.95, false));
      changed();
    },
    focus(r: Rect) {
      remember();
      go(fit(r, 0.75), 0.7);
      changed();
    },
    ret() {
      if (!back) return;
      const b = back;
      back = undefined;
      current = b.area;
      go(b.view);
      changed();
    },
    /** Intro: start far out and Approach the overview. */
    arrive(team?: Rect, exact = false) {
      const o = fit(all, 0.95, false);
      write({ ...o, s: clamp(o.s * 0.15) });
      // `exact`: every screen lands on the team's own rect (↩ goes to the whole world).
      if (team && exact) {
        back = { view: o, area: undefined };
        current = undefined;
        go(fit(team, 0.95), 1.8);
      } else if (team && mount.clientWidth < mount.clientHeight) {
        // Phones land on the team itself; ⤢ still shows the whole world.
        back = { view: o, area: undefined };
        current = api.areaAt({ x: team.x + team.w / 2, y: team.y + team.h / 2 });
        go(fit(current?.rect ?? team, 0.95), 1.8);
      } else go(o, 1.8);
      changed();
    },
    /** For headless proofs and screenshots. */
    snapshot: () => ({ view: read(), area: current?.id, canReturn: back !== undefined }),
  };

  let wall = performance.now();
  frames(() => {
    // Camera time is wall-clock time, so a slow device still lands on schedule.
    const now = performance.now();
    const dt = Math.min(0.25, (now - wall) / 1000);
    wall = now;
    clock += dt;
    if (tween) {
      tween.t += dt;
      const k = Math.min(1, tween.t / tween.d);
      const e = ease(k);
      const { from, to } = tween;
      // Interpolate zoom in log space so it feels like flying, not sliding.
      const s = Math.exp(Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e);
      write(k >= 1 ? to : { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, s });
      if (k >= 1) tween = undefined;
      return;
    }
    const s = cam.scale.x;
    if (Math.abs(s - prevScale) > 1e-6) {
      if (!zooming) zooming = { start: { x: cam.pivot.x, y: cam.pivot.y, s: prevScale }, last: clock };
      zooming.last = clock;
      prevScale = s;
    } else if (zooming && clock - zooming.last > 0.35) {
      const start = zooming.start;
      zooming = undefined;
      const centre = { x: cam.pivot.x, y: cam.pivot.y };
      const area = api.areaAt(centre);
      const overview = fit(all, 0.95, false).s;
      if (area && area !== current && s > fit(area.rect).s * 0.7) api.approach(area, start);
      else if (s < overview * 0.92 && current !== undefined) api.overview(start);
      else if (s < overview * 0.6) go(fit(all, 0.95, false), 0.6);
    }
  });
  return api;
}
export type Camera = ReturnType<typeof makeCamera>;

/**
 * Two-finger pinch for phones. final-beast tracks one pointer lease and has no pinch, so the
 * second finger cancels the World's pan through its own pointercancel path, and the pinch
 * writes the same camera container its wheel zoom writes.
 */
export function pinch(space: SpatialWorld, canvasOf: () => HTMLCanvasElement | null, zoom: { min: number; max: number }) {
  const cam = space.root.parent as Container;
  const touches = new Map<number, PointData>();
  let start: { d: number; mid: PointData; s: number; pivot: PointData } | undefined;
  const local = (e: PointerEvent) => {
    const box = canvasOf()!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const begin = () => {
    const [a, b] = [...touches.values()];
    start = {
      d: Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1,
      mid: { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 },
      s: cam.scale.x,
      pivot: { x: cam.pivot.x, y: cam.pivot.y },
    };
  };
  window.addEventListener(
    "pointerdown",
    (e) => {
      const canvas = canvasOf();
      if (e.pointerType !== "touch" || !canvas || e.target !== canvas) return;
      touches.set(e.pointerId, local(e));
      if (touches.size === 2) {
        e.stopImmediatePropagation();
        for (const id of touches.keys())
          if (id !== e.pointerId) canvas.dispatchEvent(new PointerEvent("pointercancel", { pointerId: id, bubbles: true }));
        begin();
      } else if (touches.size > 2) e.stopImmediatePropagation();
    },
    { capture: true },
  );
  window.addEventListener(
    "pointermove",
    (e) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, local(e));
      if (!start || touches.size < 2) return;
      const [a, b] = [...touches.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1;
      const mid = { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
      const s = Math.min(zoom.max, Math.max(zoom.min, (start.s * d) / start.d));
      // Keep the World point that was under the first midpoint under the current midpoint.
      const fixed = {
        x: start.pivot.x + (start.mid.x - cam.x) / start.s,
        y: start.pivot.y + (start.mid.y - cam.y) / start.s,
      };
      cam.scale.set(s);
      cam.pivot.set(fixed.x - (mid.x - cam.x) / s, fixed.y - (mid.y - cam.y) / s);
    },
    { capture: true },
  );
  const end = (e: PointerEvent) => {
    if (!touches.delete(e.pointerId)) return;
    if (touches.size < 2) start = undefined;
  };
  window.addEventListener("pointerup", end, { capture: true });
  window.addEventListener("pointercancel", (e) => e.isTrusted && end(e), { capture: true });
  return { get active() { return start !== undefined; } };
}
