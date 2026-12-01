import { createEffectActor, waitFor } from "@xstate/effect";
import { Cause, Effect } from "effect";
import { constructionMachine, pixiHost, startWorld, type WorldActor } from "../engine";

export const zoomRange = { min: 0.08, max: 3 };

/** Starts the real final-beast World (XState + Effect + Pixi) and runs one team in it. */
export function boot(team: (world: WorldActor) => Effect.Effect<unknown, unknown>) {
  const mount = document.getElementById("world")!;
  const lifetime = new AbortController();
  window.addEventListener("pagehide", (e) => !e.persisted && lifetime.abort());
  const run = Effect.scoped(
    Effect.gen(function* () {
      const world = yield* startWorld({ zoom: 0.4, minZoom: zoomRange.min, maxZoom: zoomRange.max });
      const watch = world.subscribe({
        next: (s) => s.matches("failed") && console.error(s.context.failure),
        error: (e) => console.error(e),
      });
      const construction = yield* createEffectActor(constructionMachine, {
        input: { prepare: team(world).pipe(Effect.asVoid) },
      });
      const observe = construction.subscribe({
        next: (s) => s.matches("failed") && console.error("team failed", s.context.failure),
        error: (e) => console.error(e),
      });
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          watch.unsubscribe();
          observe.unsubscribe();
        }),
      );
      yield* waitFor(world, (s) => s.matches("stopped"));
    }),
  ).pipe(Effect.provide(pixiHost(mount)));
  void Effect.runPromise(
    Effect.catchCause(run, (cause) => (Cause.hasInterruptsOnly(cause) ? Effect.void : Effect.failCause(cause))),
    { signal: lifetime.signal },
  ).catch((e) => lifetime.signal.aborted || console.error(e)); // closing the page interrupts on purpose
  return mount;
}

/** Headless test hook: screen points of named things, plus team state. */
export function expose(name: string, api: Record<string, unknown>) {
  (window as unknown as Record<string, unknown>)[name] = api;
}
