import { createEffectActor, waitFor } from "@xstate/effect";
import { Cause, Effect } from "effect";
import { runAlignmentProof } from "./alignment-proof";
import { runAttachmentProof } from "./attachment-proof";
import { runConnectedProof } from "./connected-proof";
import { runDistributionProof } from "./distribution-proof";
import { pixiHost } from "./pixi-world";
import { constructionMachine } from "./prepared-composition";
import { makeTextureAssets } from "./texture-assets";
import { runRepetitionProof, runSurfaceProof } from "./vocabulary-proof";
import { startWorld } from "./world";

const mount = document.getElementById("world");
if (!mount) throw new Error("Missing World mount");
const lifetime = new AbortController();

const hide = (event: PageTransitionEvent) => {
  if (!event.persisted) lifetime.abort();
};

const run = Effect.scoped(
  Effect.gen(function* () {
    yield* Effect.acquireRelease(
      Effect.sync(() => window.addEventListener("pagehide", hide)),
      () => Effect.sync(() => window.removeEventListener("pagehide", hide)),
    );
    const proof = new URL(location.href).searchParams.get("proof");
    // The texture registry closes after the World releases its mounted textures.
    const assets =
      proof === "repetition" || proof === "connected" ? yield* makeTextureAssets() : undefined;
    const world = yield* startWorld({ zoom: 1, minZoom: 0.1, maxZoom: 8 });
    const retry = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "r" && world.getSnapshot().matches("failed"))
        world.send({ type: "RETRY" });
    };
    const diagnostic = world.subscribe({
      next: (snapshot) => {
        if (snapshot.matches("failed")) console.error(snapshot.context.failure);
      },
      error: (error) => console.error(error),
    });
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        window.removeEventListener("keydown", retry);
        diagnostic.unsubscribe();
      }),
    );
    window.addEventListener("keydown", retry);
    if (
      proof === "chain" ||
      proof === "loop" ||
      proof === "surfaces" ||
      proof === "alignment" ||
      proof === "distribution"
    ) {
      yield* waitFor(world, (snapshot) => snapshot.matches({ session: { ready: "free" } }));
      if (proof === "surfaces") yield* runSurfaceProof(world);
      else if (proof === "alignment") yield* runAlignmentProof(world);
      else if (proof === "distribution") yield* runDistributionProof(world);
      else yield* runAttachmentProof(world, proof);
    } else if (assets) {
      const construction = yield* createEffectActor(constructionMachine, {
        input: {
          prepare: (proof === "connected"
            ? runConnectedProof(world, assets)
            : runRepetitionProof(world, assets)
          ).pipe(Effect.asVoid),
        },
      });
      const observe = construction.subscribe({
        next: (snapshot) => {
          if (snapshot.matches("failed")) console.error(snapshot.context.failure);
        },
        error: (error) => console.error(error),
      });
      const loadKeys = (event: KeyboardEvent) => {
        if (event.key === "Escape") construction.send({ type: "CANCEL" });
        if (event.key.toLowerCase() === "r" && construction.getSnapshot().matches("failed")) {
          construction.send({ type: "RETRY" });
        }
      };
      yield* Effect.acquireRelease(
        Effect.sync(() => window.addEventListener("keydown", loadKeys)),
        () =>
          Effect.sync(() => {
            window.removeEventListener("keydown", loadKeys);
            observe.unsubscribe();
          }),
      );
    }
    yield* waitFor(world, (snapshot) => snapshot.matches("stopped"));
  }),
).pipe(Effect.provide(pixiHost(mount)));

void Effect.runPromise(
  Effect.catchCause(run, (cause) =>
    Cause.hasInterruptsOnly(cause) ? Effect.void : Effect.failCause(cause),
  ),
  {
    signal: lifetime.signal,
  },
).catch(console.error);
