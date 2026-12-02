import { createEffectActor } from "@xstate/effect";
import { Deferred, Effect, Scope } from "effect";
import type { PointData } from "pixi.js";
import { gestureMachine, GestureRejected, type Ending, type Press } from "../engine";

/** All kit pointer lifetimes live as long as the page. */
const scope = Scope.makeUnsafe();
let tokens = 0;

export type Active = Readonly<{ finish: (end: Ending) => Effect.Effect<void, GestureRejected> }>;

/**
 * A pointer lifetime run by final-beast's own gestureMachine (the same machine the World uses for
 * pan and grab): BEGIN opens a gesture, RELEASE or CANCEL ends it, and a GestureRejected reason
 * ("pointer" | "target" | "conflict") comes back to `rejected` so a character can show it.
 */
export function lifetime(open: (press: Press) => Effect.Effect<Active, GestureRejected>, rejected?: (reason: GestureRejected["reason"]) => void) {
  const tell = (e: GestureRejected) => Effect.sync(() => rejected?.(e.reason));
  const actor = Effect.runSync(
    Scope.provide(scope)(
      createEffectActor(gestureMachine, {
        input: {
          open: (press: Press) =>
            open(press).pipe(
              Effect.map((g): Active => ({ finish: (end) => g.finish(end).pipe(Effect.tapError(tell)) })),
              Effect.tapError(tell),
            ),
          released: () => {},
        },
      }),
    ),
  );
  let origin: { x: number; y: number } | undefined;
  return {
    begin(pointer: number, at: PointData) {
      origin = { x: at.x, y: at.y };
      const end = Deferred.makeUnsafe<Ending>();
      actor.send({ type: "BEGIN", request: { press: { token: ++tokens, pointer, at: { x: at.x, y: at.y }, anchor: undefined }, end } });
    },
    // The World names a still release a tapCandidate (!dragged). We use the same 16px threshold as onTap.
    release: (at: PointData) => {
      const tapCandidate = origin !== undefined && Math.hypot(at.x - origin.x, at.y - origin.y) < 16;
      origin = undefined;
      actor.send({ type: "RELEASE", at: { x: at.x, y: at.y }, tapCandidate });
    },
    cancel: () => {
      origin = undefined;
      actor.send({ type: "CANCEL" });
    },
    active: () => actor.getSnapshot().matches("active"),
  };
}
export { GestureRejected };
