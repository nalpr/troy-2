import { Data, Effect, Exit, Scope } from "effect";
import { Container, type PointData } from "pixi.js";
import {
  Attachments,
  within,
  type AlignmentAxis,
  type Anchor,
  type AttachmentRejected,
  type Distribution,
  type DriverEdit,
} from "./attachment";

export class CompositionRejected extends Data.TaggedError("CompositionRejected")<{
  readonly reason: "parent" | "mounted";
}> {}

/** Only the World session owns these nodes; the public geometry is still native Pixi. */
export class SpatialWorld {
  private readonly attachments: Attachments;
  private readonly owned = new Map<Container, Scope.Closeable>();
  private readonly anchors = new Map<number, { anchor: Anchor; hit: Container }>();
  private nextAnchor = 0;

  constructor(
    readonly root: Container,
    private readonly visuals: Scope.Scope,
  ) {
    this.attachments = new Attachments(root);
  }

  mount<T extends Container>(
    make: () => T,
    parent: Container = this.root,
    release: Effect.Effect<void> = Effect.void,
  ) {
    return Effect.gen({ self: this }, function* () {
      if (parent.destroyed || !within(parent, this.root)) {
        return yield* new CompositionRejected({ reason: "parent" });
      }
      const node = make();
      if (node.parent || node.destroyed || node === parent) {
        return yield* new CompositionRejected({ reason: "mounted" });
      }
      let owner = parent;
      while (owner !== this.root && !this.owned.has(owner) && owner.parent) owner = owner.parent;
      const scope = yield* Scope.fork(this.owned.get(owner) ?? this.visuals);
      yield* Scope.addFinalizer(
        scope,
        Effect.sync(() => this.destroy(node)).pipe(Effect.ensuring(release)),
      );
      this.owned.set(node, scope);
      parent.addChild(node);
      return node;
    }).pipe(Effect.uninterruptible);
  }

  remove(node: Container) {
    const scope = this.owned.get(node);
    if (scope) return Scope.close(scope, Exit.void);
    return Effect.gen({ self: this }, function* () {
      if (node.destroyed || node === this.root || !within(node, this.root)) return;
      // An authored subtree can contain extra child mounts with their own lifetimes.
      for (const [child, scope] of this.owned) {
        if (within(child, node)) yield* Scope.close(scope, Exit.void);
      }
      this.destroy(node);
    }).pipe(Effect.uninterruptible);
  }

  private destroy(node: Container) {
    this.attachments.forget(node);
    for (const [id, binding] of this.anchors) {
      if (
        [binding.anchor.node, binding.anchor.scope, binding.hit].some((target) =>
          within(target, node),
        )
      ) {
        this.anchors.delete(id);
      }
    }
    this.owned.delete(node);
    node.destroy({ children: true });
  }

  attach(moving: Anchor, reference: Anchor): Effect.Effect<void, AttachmentRejected> {
    return Effect.suspend(() => this.attachments.attach(moving, reference) ?? Effect.void);
  }

  alignOnce(
    moving: Anchor,
    reference: Anchor,
    axis: AlignmentAxis,
  ): Effect.Effect<void, AttachmentRejected> {
    return Effect.suspend(() => this.attachments.alignOnce(moving, reference, axis) ?? Effect.void);
  }

  linkAlignment(
    moving: Anchor,
    reference: Anchor,
    axis: AlignmentAxis,
  ): Effect.Effect<void, AttachmentRejected> {
    return Effect.suspend(
      () => this.attachments.linkAlignment(moving, reference, axis) ?? Effect.void,
    );
  }

  distributeOnce(spec: Distribution): Effect.Effect<void, AttachmentRejected> {
    return Effect.suspend(() => this.attachments.distributeOnce(spec) ?? Effect.void);
  }

  linkDistribution(spec: Distribution): Effect.Effect<void, AttachmentRejected> {
    return Effect.suspend(() => this.attachments.linkDistribution(spec) ?? Effect.void);
  }

  transform(scope: Container, edit: DriverEdit): Effect.Effect<void, AttachmentRejected> {
    return Effect.suspend(() => this.attachments.transform(scope, edit) ?? Effect.void);
  }

  point(anchor: Anchor): PointData {
    return this.attachments.point(anchor);
  }

  begin(scope: Container) {
    return this.attachments.begin(scope);
  }

  bindGrab(anchor: Anchor, hit: Container = anchor.node): number {
    const id = ++this.nextAnchor;
    this.anchors.set(id, { anchor, hit });
    hit.eventMode = "static";
    hit.cursor = "grab";
    return id;
  }

  hit(node: Container | null): number | undefined {
    for (let current = node; current && current !== this.root; current = current.parent) {
      for (const [id, binding] of this.anchors) {
        if (binding.hit === current) return id;
      }
    }
  }

  anchor(id: number): Anchor | undefined {
    return this.anchors.get(id)?.anchor;
  }
}
