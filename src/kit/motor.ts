import { Effect, Result } from "effect";
import type { Container } from "pixi.js";
import { editWorld, requestEdit, type DriverEdit, type WorldActor } from "../engine";
import { reasonOf } from "./reason";

export function value<A, E>(result: Result.Result<A, E>): A {
  if (Result.isFailure(result)) throw result.failure;
  return result.success;
}

const loops = new Set<() => void>();
/** Stop every frame loop that was not started with `keep` (a World that ended). */
export const stopFrames = () => {
  for (const stop of [...loops]) stop();
};
/** final-beast has no frame hook, so every team owns one rAF loop. */
export function frames(step: (t: number, dt: number) => void, keep = false) {
  let last = performance.now();
  let id = 0;
  let stopped = false;
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(now / 1000, dt);
    if (!stopped) id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(id);
    loops.delete(stop);
  };
  if (!keep) loops.add(stop);
  return stop;
}

let pressed = false;
let editing = () => false;
let deferred: PointerEvent | undefined;
let lastMove: PointerEvent | undefined;
/**
 * The World drops a PRESS that arrives while an EDIT runs. Teams animate with one EDIT per
 * frame, so a press that lands mid-edit is held at capture and replayed once the World is free.
 */
window.addEventListener(
  "pointerdown",
  (event) => {
    pressed = true;
    if (editing() && event.isTrusted && event.target instanceof HTMLCanvasElement) {
      event.stopImmediatePropagation();
      deferred = event;
    }
  },
  { capture: true },
);
window.addEventListener("pointermove", (event) => (lastMove = event), { capture: true });
window.addEventListener("pointerup", () => (pressed = false), { capture: true });
window.addEventListener("pointercancel", () => (pressed = false), { capture: true });
function settle() {
  const event = deferred;
  deferred = undefined;
  if (!event) return;
  event.target!.dispatchEvent(new PointerEvent("pointerdown", event));
  const moved = lastMove;
  if (moved && moved.pointerId === event.pointerId && moved.timeStamp > event.timeStamp) {
    event.target!.dispatchEvent(new PointerEvent("pointermove", moved));
  }
}
export const isPressed = () => pressed;

export type Motion = Readonly<{ scope: Container; edit: DriverEdit }>;

/**
 * Programmatic motion through the only sanctioned door: an EDIT on the World lease running
 * SpatialWorld.transform, so the solver keeps every attach / align / distribute link true.
 */
export function motor(world: WorldActor) {
  let pending = false;
  let sent = 0;
  let failed = 0;
  editing = () => pending || world.getSnapshot().matches({ session: { ready: "editing" } });
  world.subscribe((snapshot) => {
    if (deferred && !pending && snapshot.matches({ session: { ready: "free" } })) settle();
  });
  const free = () => world.getSnapshot().matches({ session: { ready: "free" } });
  type Job = { run: (space: import("../engine").SpatialWorld) => Effect.Effect<void, unknown>; onDone?: (ok: boolean, reason?: string) => void };
  const queue: Job[] = [];
  const pump = () => {
    if (pending || !free() || !queue.length) return queue.length > 0;
    const job = queue.shift()!;
    pending = true;
    let ok = false;
    let why: string | undefined;
    requestEdit(
      world,
      (space) =>
        job.run(space).pipe(
          Effect.tap(() => Effect.sync(() => (ok = true))),
          Effect.tapError((e) => Effect.sync(() => (why = reasonOf(e)))),
          Effect.ensuring(Effect.sync(() => { pending = false; job.onDone?.(ok, why); })),
        ),
      () => {
        if (pending) { pending = false; queue.unshift(job); }
      },
    );
    return true;
  };
  world.subscribe(() => void (queue.length && pump()));
  return {
    get busy() {
      return pending;
    },
    stats: () => ({ sent, failed }),
    /** One batched EDIT. Returns false (frame dropped) while a gesture holds the World. */
    send(moves: readonly Motion[], done?: (failures: number, refused: { scope: Container; reason: string }[]) => void) {
      if (pump() || pending || pressed || moves.length === 0 || !free()) return false;
      pending = true;
      sent++;
      let failures = 0;
      const refused: { scope: Container; reason: string }[] = [];
      requestEdit(
        world,
        (space) =>
          Effect.forEach(
            moves,
            (move) =>
              move.scope.destroyed
                ? Effect.void
                : Effect.catch(space.transform(move.scope, move.edit), (e) =>
                    Effect.sync(() => {
                      failures++;
                      refused.push({ scope: move.scope, reason: reasonOf(e) });
                    }),
                  ),
            { discard: true },
          ).pipe(
            Effect.ensuring(
              Effect.sync(() => {
                pending = false;
                failed += failures;
                done?.(failures, refused);
              }),
            ),
          ),
        () => {
          pending = false;
        },
      );
      return true;
    },
    /** Live motion: the edit reads poses as it runs (after earlier solves), still only via the World. */
    run(fn: (space: import("../engine").SpatialWorld) => Effect.Effect<void, unknown>) {
      if (pump() || pending || pressed || !free()) return false;
      pending = true;
      sent++;
      requestEdit(
        world,
        (space) => fn(space).pipe(Effect.ensuring(Effect.sync(() => (pending = false)))),
        () => {
          pending = false;
        },
      );
      return true;
    },
    /**
     * Any other World edit (attach, link, remove, mount). Queued ahead of motion so a frame of
     * animation never starves a deliberate act.
     */
    /**
     * Ask the World and wait for the answer (final-beast's editWorld). Unlike `edit` it is not
     * queued: if a hand is holding the World it is refused at once (WorldUnavailable "busy"), and
     * a stopped World answers "inactive". The reason comes back so a character can show it.
     */
    ask<A, E>(run: (space: import("../engine").SpatialWorld) => Effect.Effect<A, E>): Promise<{ ok: true; value: A } | { ok: false; reason: string }> {
      return Effect.runPromise(Effect.result(editWorld(world, run))).then((r) =>
        Result.isSuccess(r) ? { ok: true as const, value: r.success } : { ok: false as const, reason: reasonOf(r.failure) },
      );
    },
    edit<E>(run: (space: import("../engine").SpatialWorld) => Effect.Effect<void, E>, onDone?: (ok: boolean, reason?: string) => void) {
      queue.push({ run, onDone } as Job);
      pump();
      return true;
    },
  };
}
export type Motor = ReturnType<typeof motor>;
