import type { PointData } from "pixi.js";
import type { Lens } from "../engine";
import type { SpatialWorld } from "../engine";
import { live, liveNow } from "./live";

export type Rect = { x: number; y: number; w: number; h: number };
/** Lens-shaped view: `s` is zoom (kept for the existing snapshot/tests). */
export type View = { x: number; y: number; s: number };
export type Area = { id: string; rect: Rect; color: string; icon: string };

const inside = (r: Rect, p: PointData) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const asLens = (v: View): Lens => ({ x: v.x, y: v.y, zoom: v.s });
const asView = (l: Lens): View => ({ x: l.x, y: l.y, s: l.zoom });

/**
 * ZDi camera verbs on the engine's own CameraPort (LiveWorld.camera): a Lens is the World point
 * at screen centre plus zoom. Approach / Fit / Focus *settle* (ease) onto the destination.
 * Return writes the remembered Lens exactly — no settle, no tween.
 * A tap never calls any of these; zoom (wheel / pinch via onZoom) is navigation.
 */
export function makeCamera(
  _space: SpatialWorld,
  mount: HTMLElement,
  areas: readonly Area[],
  all: Rect,
  zoom: { min: number; max: number },
) {
  const port = () => live().camera;
  const listeners = new Set<() => void>();
  let back: { view: View; area: Area | undefined } | undefined;
  let current: Area | undefined;
  let tween: { from: View; to: View; t: number; d: number } | undefined;
  let prevZoom = port().read().zoom;
  let zooming: { start: View; last: number } | undefined;
  let clock = 0;

  const read = (): View => asView(port().read());
  const write = (v: View) => port().write(asLens({ ...v, s: clamp(v.s) }));
  const clamp = (s: number) => Math.min(zoom.max, Math.max(zoom.min, s));
  /** Fit a rect in the viewport below the HUD chrome. Portrait may crop sides so the team stays big. */
  const fit = (r: Rect, pad = 0.9, crop = true): View => {
    const { width: W, height: H0 } = port().viewport();
    const H = Math.max(200, H0 - 120); // pattern: fit below chrome, so a phone never crops the team
    const across = W / r.w;
    const down = H / r.h;
    const s = crop && W < H0 ? Math.min(down, across * 1.6) : Math.min(across, down);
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
  // A real grab/pan takes the camera back: stop settling so the World's pan starts from here.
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
    /** Exact Return: the remembered Lens, no settle. */
    ret() {
      if (!back) return;
      const b = back;
      back = undefined;
      current = b.area;
      tween = undefined;
      write(b.view);
      changed();
    },
    /** Intro: start far out and settle onto the overview (or the team's rect). ↩ goes to the whole world. */
    arrive(team?: Rect, exact = false) {
      const o = fit(all, 0.95, false);
      write({ ...o, s: clamp(o.s * 0.15) });
      if (team && exact) {
        back = { view: o, area: undefined };
        current = undefined;
        go(fit(team, 0.95), 1.8);
      } else if (team && mount.clientWidth < mount.clientHeight) {
        back = { view: o, area: undefined };
        current = api.areaAt({ x: team.x + team.w / 2, y: team.y + team.h / 2 });
        go(fit(current?.rect ?? team, 0.95), 1.8);
      } else go(o, 1.8);
      changed();
    },
    snapshot: () => ({ view: read(), area: current?.id, canReturn: back !== undefined }),
  };

  // Settle tweens and Approach-on-zoom run on the World's own frame clock, not a kit rAF.
  const stopFrame = live().onFrame((ms) => {
    clock += Math.min(0.25, ms / 1000);
    if (tween) {
      tween.t += Math.min(0.25, ms / 1000);
      const k = Math.min(1, tween.t / tween.d);
      const e = ease(k);
      const { from, to } = tween;
      const s = Math.exp(Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e);
      write(k >= 1 ? to : { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, s });
      if (k >= 1) tween = undefined;
    }
  });
  const stopZoom = live().onZoom((_at, _delta, before) => {
    if (!zooming) zooming = { start: asView(before), last: clock };
    zooming.last = clock;
    prevZoom = port().read().zoom;
  });
  const stopWatch = live().onFrame(() => {
    if (tween) return;
    const s = port().read().zoom;
    if (zooming && clock - zooming.last > 0.35) {
      const start = zooming.start;
      zooming = undefined;
      const centre = port().read();
      const area = api.areaAt({ x: centre.x, y: centre.y });
      const overview = fit(all, 0.95, false).s;
      if (area && area !== current && s > fit(area.rect).s * 0.7) api.approach(area, start);
      else if (s < overview * 0.92 && current !== undefined) api.overview(start);
      else if (s < overview * 0.6) go(fit(all, 0.95, false), 0.6);
    } else if (Math.abs(s - prevZoom) > 1e-6) {
      prevZoom = s;
    }
  });
  mount.addEventListener("pagehide", () => {
    stopFrame();
    stopZoom();
    stopWatch();
  });
  void liveNow; // adopted before makeCamera runs
  return api;
}
export type Camera = ReturnType<typeof makeCamera>;

/**
 * Two-finger pinch for phones. The second finger cancels the World's pan through its pointercancel
 * path; the pinch writes the engine Lens (the same CameraPort wheel zoom writes).
 */
export function pinch(_space: SpatialWorld, canvasOf: () => HTMLCanvasElement | null, zoom: { min: number; max: number }) {
  const touches = new Map<number, PointData>();
  let start: { d: number; mid: PointData; lens: Lens } | undefined;
  const local = (e: PointerEvent) => {
    const box = canvasOf()!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const begin = () => {
    const [a, b] = [...touches.values()];
    const cam = live().camera;
    start = {
      d: Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1,
      mid: { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 },
      lens: cam.read(),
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
      const z = Math.min(zoom.max, Math.max(zoom.min, (start.lens.zoom * d) / start.d));
      const cam = live().camera;
      const view = cam.viewport();
      // Keep the World point that was under the first midpoint under the current midpoint.
      const fixed = {
        x: start.lens.x + (start.mid.x - view.width / 2) / start.lens.zoom,
        y: start.lens.y + (start.mid.y - view.height / 2) / start.lens.zoom,
      };
      cam.write({
        x: fixed.x - (mid.x - view.width / 2) / z,
        y: fixed.y - (mid.y - view.height / 2) / z,
        zoom: z,
      });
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
