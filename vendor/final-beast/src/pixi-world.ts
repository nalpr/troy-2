import { createEffectActor } from "@xstate/effect";
import { Deferred, Effect, Layer, Scope, Stream } from "effect";
import {
  Application,
  Container,
  Graphics,
  UPDATE_PRIORITY,
  type FederatedPointerEvent,
  type FederatedWheelEvent,
  type PointData,
} from "pixi.js";
import { AttachmentRejected } from "./attachment";
import { gestureMachine, GestureRejected, type Ending, type Mode, type Press } from "./gesture";
import { grabFeedback } from "./grab-feedback";
import { SpatialWorld } from "./spatial-world";
import {
  requestEdit,
  WorldHost,
  WorldUnavailable,
  type LiveWorld,
  type ViewInput,
  type WorldPort,
} from "./world";

type Point = Readonly<PointData>;

function acquireRenderer(mount: HTMLElement) {
  return Effect.gen(function* () {
    const app = new Application();
    const canvas = document.createElement("canvas");
    // Register before init. A rejected init can leave a stage but no app.renderer.
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        canvas.remove();
        if (app.renderer) app.destroy({ removeView: true }, { children: true });
        else app.stage.destroy({ children: true });
      }),
    );
    yield* Effect.tryPromise({
      try: () =>
        app.init({
          canvas,
          autoStart: false,
          sharedTicker: false,
          autoDensity: true,
          antialias: true,
          width: Math.max(1, mount.clientWidth),
          height: Math.max(1, mount.clientHeight),
          resolution: window.devicePixelRatio,
          background: 0x121819,
          eventFeatures: { globalMove: true },
        }),
      catch: (cause) => new WorldUnavailable({ reason: "start", cause }),
    }).pipe(Effect.uninterruptible);
    return app;
  });
}

function session(mount: HTMLElement, view: ViewInput, world: WorldPort) {
  return Stream.unwrap(
    Effect.gen(function* () {
      const app = yield* acquireRenderer(mount);
      const owner = yield* Effect.scope;
      const visuals = yield* Scope.fork(owner);
      const camera = new Container();
      const root = new Container();
      camera.scale.set(view.zoom);
      camera.addChild(root);
      app.stage.addChild(camera);
      app.stage.eventMode = "static";
      app.stage.hitArea = app.screen;
      const space = new SpatialWorld(root, visuals);
      const latest = new Map<number, Point>();
      let token = 0;
      let accepting = true;
      const rejection = new Graphics({ eventMode: "none", visible: false });
      rejection.circle(0, 0, 9).stroke({ color: 0xfa976f, width: 2 });
      app.stage.addChild(rejection);

      const open = (mode: Mode, press: Press) =>
        Effect.gen(function* () {
          if (!accepting || !latest.has(press.pointer)) {
            return yield* new GestureRejected({ reason: "pointer" });
          }
          const anchor = press.anchor === undefined ? undefined : space.anchor(press.anchor);
          const transaction = anchor && space.begin(anchor.scope);
          if (mode === "grab" && (!transaction || transaction instanceof AttachmentRejected)) {
            return yield* new GestureRejected({ reason: "target" });
          }
          const initialFocus = { x: camera.pivot.x, y: camera.pivot.y };
          const start = root.toLocal(press.at);
          const zoom = camera.scale.x;
          let committed = false;
          let consumed: Point | undefined;

          const preview = (at: Point) => {
            if (!transaction || transaction instanceof AttachmentRejected) {
              camera.pivot.set(
                initialFocus.x - (at.x - press.at.x) / zoom,
                initialFocus.y - (at.y - press.at.y) / zoom,
              );
              return true;
            }
            const point = root.toLocal(at);
            const failed = transaction.preview({
              translate: { x: point.x - start.x, y: point.y - start.y },
            });
            rejection.position.copyFrom(at);
            rejection.visible = Boolean(failed);
            return !failed;
          };
          const update = () => {
            const sample = latest.get(press.pointer);
            if (sample && sample !== consumed) {
              consumed = sample;
              preview(sample);
            }
          };

          yield* Effect.acquireRelease(
            Effect.try({
              try: () => app.canvas.setPointerCapture(press.pointer),
              catch: () => new GestureRejected({ reason: "pointer" }),
            }),
            () =>
              Effect.sync(() => {
                if (app.canvas.hasPointerCapture(press.pointer))
                  app.canvas.releasePointerCapture(press.pointer);
              }),
          );
          yield* Effect.acquireRelease(
            Effect.sync(() => app.ticker.add(update, undefined, UPDATE_PRIORITY.HIGH)),
            () =>
              Effect.sync(() => {
                app.ticker.remove(update);
                rejection.visible = false;
                if (!committed) {
                  if (transaction && !(transaction instanceof AttachmentRejected))
                    transaction.restore();
                  else camera.pivot.copyFrom(initialFocus);
                }
              }),
          );
          return {
            finish: (end: Ending) =>
              Effect.suspend(() => {
                if (end.type === "CANCEL") return Effect.void;
                committed = preview(end.at);
                return committed ? Effect.void : new GestureRejected({ reason: "conflict" });
              }),
          };
        });

      const behavior = (mode: Mode) =>
        createEffectActor(gestureMachine, {
          input: {
            open: (press) => open(mode, press),
            released: (token) => world.send({ type: "LEASE_END", token }),
          },
        });
      const pan = yield* behavior("pan");
      const grab = yield* behavior("grab");
      const feedback = grabFeedback(yield* Scope.fork(owner), app.stage, app.ticker, grab, (id) =>
        latest.get(id),
      );
      yield* feedback.replace();

      function resize() {
        app.renderer.resize(
          Math.max(1, mount.clientWidth),
          Math.max(1, mount.clientHeight),
          window.devicePixelRatio,
        );
        app.stage.hitArea = app.screen;
        camera.position.set(app.screen.width / 2, app.screen.height / 2);
      }

      const point = (event: FederatedPointerEvent | FederatedWheelEvent): Point => ({
        x: event.global.x,
        y: event.global.y,
      });
      const press = (event: FederatedPointerEvent) => {
        if (event.button !== 0 || world.getSnapshot().context.live !== live) return;
        rejection.visible = false;
        const at = point(event);
        latest.set(event.pointerId, at);
        world.send({
          type: "PRESS",
          press: { token: ++token, pointer: event.pointerId, at, anchor: space.hit(event.target) },
          end: Deferred.makeUnsafe<Ending>(),
        });
      };
      const move = (event: FederatedPointerEvent) => {
        if (latest.has(event.pointerId)) latest.set(event.pointerId, point(event));
      };
      const release = (event: FederatedPointerEvent) => {
        if (!latest.delete(event.pointerId)) return;
        world.send({ type: "RELEASE", pointer: event.pointerId, at: point(event) });
      };
      const cancelPointer = (event: PointerEvent) => {
        if (!latest.delete(event.pointerId)) return;
        world.send({ type: "CANCEL", pointer: event.pointerId });
      };
      const cancel = () => {
        latest.clear();
        world.send({ type: "CANCEL" });
      };
      const key = (event: KeyboardEvent) => {
        if (event.key === "Escape") cancel();
        if (event.key.toLowerCase() === "f" && !event.repeat)
          world.send({ type: "REPLACE_FEEDBACK" });
      };
      const wheel = (event: FederatedWheelEvent) => {
        const at = point(event);
        rejection.visible = false;
        if (event.shiftKey || event.altKey) {
          const delta = event.deltaY || event.deltaX;
          if (delta === 0) return;
          const id = space.hit(event.target);
          const anchor = id === undefined ? undefined : space.anchor(id);
          if (!anchor) return;
          const direction = -Math.sign(delta);
          const edit = event.shiftKey
            ? { turn: (direction * Math.PI) / 12 }
            : { scale: 1.2 ** direction };
          requestEdit(
            world,
            (current) => current.transform(anchor.scope, edit),
            () => {
              rejection.position.copyFrom(at);
              rejection.visible = true;
            },
          );
          return;
        }
        if (event.deltaY === 0) return;
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? app.screen.height : 1;
        world.send({ type: "WHEEL", at, delta: event.deltaY * unit });
      };

      const live: LiveWorld = {
        space,
        pan,
        grab,
        replaceFeedback: () => (accepting ? feedback.replace().pipe(Effect.asVoid) : Effect.void),
        activate: () => {
          if (
            !accepting ||
            world.getSnapshot().context.live !== live ||
            app.canvas.parentElement === mount
          )
            return;
          mount.append(app.canvas);
          resize();
          app.render();
          app.start();
        },
        zoom: (at, delta) => {
          if (!accepting || world.getSnapshot().context.live !== live || !Number.isFinite(delta))
            return;
          const fixed = root.toLocal(at);
          const next = Math.min(
            view.maxZoom,
            Math.max(view.minZoom, camera.scale.x * Math.exp(-delta / 600)),
          );
          camera.scale.set(next);
          camera.pivot.set(fixed.x - (at.x - camera.x) / next, fixed.y - (at.y - camera.y) / next);
        },
      };

      yield* Effect.acquireRelease(
        Effect.sync(() => {
          const visibility = world.subscribe(live.activate);
          live.activate();
          const observer = new ResizeObserver(resize);
          observer.observe(mount);
          app.stage
            .on("pointerdown", press)
            .on("globalpointermove", move)
            .on("pointerup", release)
            .on("pointerupoutside", release)
            .on("wheel", wheel);
          app.canvas.addEventListener("pointercancel", cancelPointer);
          app.canvas.addEventListener("lostpointercapture", cancelPointer);
          window.addEventListener("blur", cancel);
          window.addEventListener("keydown", key);
          return { observer, visibility };
        }),
        ({ observer, visibility }) =>
          Effect.sync(() => {
            accepting = false;
            latest.clear();
            app.stop();
            observer.disconnect();
            visibility.unsubscribe();
            app.stage
              .off("pointerdown", press)
              .off("globalpointermove", move)
              .off("pointerup", release)
              .off("pointerupoutside", release)
              .off("wheel", wheel);
            app.canvas.removeEventListener("pointercancel", cancelPointer);
            app.canvas.removeEventListener("lostpointercapture", cancelPointer);
            window.removeEventListener("blur", cancel);
            window.removeEventListener("keydown", key);
          }),
      );
      return Stream.concat(Stream.make(live), Stream.never);
    }),
  );
}

export const pixiHost = (mount: HTMLElement) =>
  Layer.succeed(WorldHost, { session: (view, world) => session(mount, view, world) });
