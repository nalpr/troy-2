import { Data } from "effect";
import { Container, Matrix, type PointData } from "pixi.js";
import {
  translationEquations,
  type TranslationBasisCache,
  type TranslationRow,
} from "./translation-equations";

export interface Anchor {
  readonly node: Container;
  readonly point: Readonly<PointData>;
  readonly scope: Container;
}

export interface DriverEdit {
  readonly translate?: Readonly<PointData>;
  readonly turn?: number;
  readonly scale?: number;
}

/** The named coordinate is equal; the other coordinate is free. */
export type AlignmentAxis = Readonly<
  { coordinate: "x" | "y" } & ({ kind: "world" } | { kind: "local"; frame: Container })
>;
export type DistributionSpacing =
  | Readonly<{ kind: "equal" }>
  | Readonly<{ kind: "fixed"; gaps: number | readonly number[] }>;
export type Distribution = Readonly<{
  anchors: readonly Anchor[];
  axis: AlignmentAxis;
  spacing: DistributionSpacing;
  /** Indexes in the authored order. These points are pinned only during creation. */
  references: readonly number[];
}>;
type Endpoints = Readonly<{ a: Anchor; b: Anchor }>;
type PairEdge = Endpoints & ({ kind: "attachment" } | { kind: "alignment"; axis: AlignmentAxis });
type DistributionEdge = Omit<Distribution, "references"> & { readonly kind: "distribution" };
type Edge = PairEdge | DistributionEdge;
type Creation = { readonly edge: Edge; readonly references: readonly Anchor[] };
type Pose = Readonly<{ x: number; y: number; angle: number; sx: number; sy: number }>;
type Delta = Readonly<PointData>;
type Variable = Container | null;
type Measurement = Readonly<{
  terms: readonly (readonly [anchor: Anchor, weight: number])[];
  axis: Delta;
  target: number;
}>;
type Rejection = "scope" | "number" | "conflict" | "distribution";

export class AttachmentRejected extends Data.TaggedError("AttachmentRejected")<{
  readonly reason: Rejection;
}> {}

// World units, independent of projection or surface width.
const tolerance = 1e-7;
const zero: Delta = { x: 0, y: 0 };
const add = (a: Delta, b: Delta): Delta => ({ x: a.x + b.x, y: a.y + b.y });
const subtract = (a: Delta, b: Delta): Delta => ({ x: a.x - b.x, y: a.y - b.y });
const finite = (a: Delta) => Number.isFinite(a.x) && Number.isFinite(a.y);
const equal = (a: Delta, b: Delta) =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= tolerance;
const dot = (a: Delta, b: Delta) => a.x * b.x + a.y * b.y;
const worldX = { x: 1, y: 0 };
const worldY = { x: 0, y: 1 };
const reject = (reason: Rejection) => new AttachmentRejected({ reason });

export function within(node: Container, ancestor: Container): boolean {
  for (let current: Container | null = node; current; current = current.parent) {
    if (current === ancestor) return true;
  }
  return false;
}

const pose = (node: Container): Pose => ({
  x: node.x,
  y: node.y,
  angle: node.rotation,
  sx: node.scale.x,
  sy: node.scale.y,
});

function applyPose(node: Container, next: Pose) {
  if (node.x !== next.x || node.y !== next.y) node.position.set(next.x, next.y);
  if (node.rotation !== next.angle) node.rotation = next.angle;
  if (node.scale.x !== next.sx || node.scale.y !== next.sy) node.scale.set(next.sx, next.sy);
}

function inverseDelta(matrix: Matrix, delta: Delta): Delta | undefined {
  const norm = Math.max(
    Math.abs(matrix.a),
    Math.abs(matrix.b),
    Math.abs(matrix.c),
    Math.abs(matrix.d),
  );
  if (!(norm > 0) || !Number.isFinite(norm)) return;
  const a = matrix.a / norm;
  const b = matrix.b / norm;
  const c = matrix.c / norm;
  const d = matrix.d / norm;
  const determinant = a * d - b * c;
  if (Math.abs(determinant) <= 1e-12) return;
  const value = {
    x: (d * (delta.x / norm) - c * (delta.y / norm)) / determinant,
    y: (a * (delta.y / norm) - b * (delta.x / norm)) / determinant,
  };
  return finite(value) ? value : undefined;
}

function projection(
  axis: AlignmentAxis,
  matrix: (node: Container) => Matrix,
): { normal: Delta; worldPerUnit: number } | undefined {
  if (axis.kind === "world") {
    return { normal: axis.coordinate === "x" ? worldX : worldY, worldPerUnit: 1 };
  }
  const frame = matrix(axis.frame);
  const scale = Math.max(
    Math.abs(frame.a),
    Math.abs(frame.b),
    Math.abs(frame.c),
    Math.abs(frame.d),
  );
  if (!(scale > 0) || !Number.isFinite(scale)) return;
  const a = frame.a / scale;
  const b = frame.b / scale;
  const c = frame.c / scale;
  const d = frame.d / scale;
  const determinant = a * d - b * c;
  if (Math.abs(determinant) <= 1e-12) return;
  // Unit-length inverse row keeps residuals in World distance. The signed
  // determinant matters for fixed local gaps, even when the frame is reflected.
  const [x, y] = axis.coordinate === "x" ? [d, -c] : [-b, a];
  const length = Math.hypot(x, y);
  const sign = Math.sign(determinant);
  return {
    normal: { x: (sign * x) / length, y: (sign * y) / length },
    worldPerUnit: scale * (Math.abs(determinant) / length),
  };
}

const anchorsOf = (edge: Edge) => (edge.kind === "distribution" ? edge.anchors : [edge.a, edge.b]);
const localFrame = (edge: Edge) =>
  edge.kind !== "attachment" && edge.axis.kind === "local" ? edge.axis.frame : undefined;
const copyAnchor = (anchor: Anchor): Anchor => ({ ...anchor, point: { ...anchor.point } });

function measurements(edge: Edge, matrix: (node: Container) => Matrix): Measurement[] | undefined {
  if (edge.kind === "attachment") {
    const terms = [
      [edge.a, -1],
      [edge.b, 1],
    ] as const;
    return [
      { terms, axis: worldX, target: 0 },
      { terms, axis: worldY, target: 0 },
    ];
  }
  const projected = projection(edge.axis, matrix);
  if (!projected || !finite(projected.normal)) return;
  const axis = projected.normal;
  if (edge.kind === "alignment")
    return [
      {
        terms: [
          [edge.a, -1],
          [edge.b, 1],
        ],
        axis,
        target: 0,
      },
    ];
  const { anchors, spacing } = edge;
  if (spacing.kind === "equal") {
    // No interval variable or sorting: the signed second difference is zero.
    return anchors.slice(2).map((next, i) => ({
      terms: [
        [anchors[i + 1]!, -2],
        [anchors[i]!, 1],
        [next, 1],
      ],
      axis,
      target: 0,
    }));
  }
  if (!(projected.worldPerUnit > 0) || !Number.isFinite(projected.worldPerUnit)) return;
  return anchors.slice(1).map((next, i) => ({
    terms: [
      [anchors[i]!, -1],
      [next, 1],
    ],
    axis,
    target:
      (typeof spacing.gaps === "number" ? spacing.gaps : spacing.gaps[i]!) * projected.worldPerUnit,
  }));
}

/** World-scoped positional relationships. Pixi remains the only live pose store. */
export class Attachments {
  private readonly edges: Edge[] = [];

  constructor(readonly root: Container) {}

  get count() {
    return this.edges.length;
  }

  point(anchor: Anchor): PointData {
    return this.root.toLocal(anchor.point, anchor.node);
  }

  attach(moving: Anchor, reference: Anchor): AttachmentRejected | undefined {
    const a = copyAnchor(moving);
    const b = copyAnchor(reference);
    return this.establish({ kind: "attachment", a, b }, [b], true);
  }

  alignOnce(moving: Anchor, reference: Anchor, axis: AlignmentAxis) {
    const b = copyAnchor(reference);
    return this.establish(
      { kind: "alignment", a: copyAnchor(moving), b, axis: { ...axis } },
      [b],
      false,
    );
  }

  linkAlignment(moving: Anchor, reference: Anchor, axis: AlignmentAxis) {
    const b = copyAnchor(reference);
    return this.establish(
      { kind: "alignment", a: copyAnchor(moving), b, axis: { ...axis } },
      [b],
      true,
    );
  }

  distributeOnce(spec: Distribution) {
    return this.establishDistribution(spec, false);
  }

  linkDistribution(spec: Distribution) {
    return this.establishDistribution(spec, true);
  }

  private establishDistribution(spec: Distribution, persistent: boolean) {
    const { axis, spacing } = spec;
    const anchors = spec.anchors.map(copyAnchor);
    // Two anchors have no equal-interval equation; fixed spacing works for a pair.
    if (anchors.length < (spacing.kind === "equal" ? 3 : 2) || !spec.references.length) {
      return reject("distribution");
    }
    const references: Anchor[] = [];
    for (const index of new Set(spec.references)) {
      const anchor = anchors[index];
      if (!Number.isInteger(index) || !anchor) return reject("distribution");
      references.push(anchor);
    }
    let copiedSpacing: DistributionSpacing = { kind: "equal" };
    if (spacing.kind === "fixed") {
      const gaps = typeof spacing.gaps === "number" ? spacing.gaps : [...spacing.gaps];
      if (typeof gaps !== "number" && gaps.length !== anchors.length - 1)
        return reject("distribution");
      if (!(typeof gaps === "number" ? Number.isFinite(gaps) : gaps.every(Number.isFinite))) {
        return reject("number");
      }
      copiedSpacing = { kind: "fixed", gaps };
    }
    return this.establish(
      { kind: "distribution", anchors, axis: { ...axis }, spacing: copiedSpacing },
      references,
      persistent,
    );
  }

  private establish(
    edge: Edge,
    references: readonly Anchor[],
    persistent: boolean,
  ): AttachmentRejected | undefined {
    if (!this.validEdge(edge)) return reject("scope");
    const anchors = anchorsOf(edge);
    if (anchors.some(({ point }) => !finite(point))) return reject("number");
    const affected = this.affected(
      anchors.map(({ scope }) => scope),
      [...this.edges, edge],
    );
    const staged = this.plan(affected, new Map(), undefined, { edge, references });
    if (staged instanceof AttachmentRejected) return staged;
    this.commit(staged);
    if (persistent) this.edges.push(edge);
  }

  transform(scope: Container, edit: DriverEdit): AttachmentRejected | undefined {
    if (!this.validScope(scope)) return reject("scope");
    const staged = this.plan(this.affected([scope], this.edges), new Map(), { scope, edit });
    if (staged instanceof AttachmentRejected) return staged;
    this.commit(staged);
  }

  begin(scope: Container) {
    if (!this.validScope(scope)) return reject("scope");
    const affected = this.affected([scope], this.edges);
    const base = new Map(affected.scopes.map((node) => [node, pose(node)]));
    const cache: TranslationBasisCache = {};
    return {
      preview: (edit: DriverEdit): AttachmentRejected | undefined => {
        const staged = this.plan(affected, base, { scope, edit }, undefined, cache);
        if (staged instanceof AttachmentRejected) return staged;
        this.commit(staged);
      },
      restore: () => this.commit(base),
    };
  }

  forget(subtree: Container) {
    for (let index = this.edges.length - 1; index >= 0; index--) {
      const edge = this.edges[index];
      if (!edge) continue;
      const frame = localFrame(edge);
      if (
        anchorsOf(edge).some(
          ({ node, scope }) => within(node, subtree) || within(scope, subtree),
        ) ||
        (frame && within(frame, subtree))
      ) {
        this.edges.splice(index, 1);
      }
    }
  }

  private validScope(scope: Container) {
    return scope !== this.root && !scope.destroyed && within(scope, this.root);
  }

  private valid(anchor: Anchor) {
    return (
      !anchor.node.destroyed && this.validScope(anchor.scope) && within(anchor.node, anchor.scope)
    );
  }

  private validEdge(edge: Edge) {
    const frame = localFrame(edge);
    return (
      anchorsOf(edge).every((anchor) => this.valid(anchor)) &&
      (!frame || (!frame.destroyed && within(frame, this.root)))
    );
  }

  private affected(seeds: readonly Container[], edges: readonly Edge[]) {
    const scopes = new Set(seeds);
    const active = new Set<Edge>();
    for (const scope of scopes) {
      for (const edge of edges) {
        if (active.has(edge)) continue;
        const anchors = anchorsOf(edge);
        const frame = localFrame(edge);
        if (anchors.some(({ node }) => within(node, scope)) || (frame && within(frame, scope))) {
          active.add(edge);
          for (const anchor of anchors) scopes.add(anchor.scope);
        }
      }
    }
    const depth = (node: Container): number => {
      let level = 0;
      for (let next = node.parent; next && next !== this.root; next = next.parent) level++;
      return level;
    };
    return {
      scopes: [...scopes].sort((a, b) => depth(a) - depth(b) || a.uid - b.uid),
      edges: [...active],
    };
  }

  private plan(
    affected: ReturnType<Attachments["affected"]>,
    base: ReadonlyMap<Container, Pose>,
    driver?: { readonly scope: Container; readonly edit: DriverEdit },
    creation?: Creation,
    cache?: TranslationBasisCache,
  ): Map<Container, Pose> | AttachmentRejected {
    const { root } = this;
    if (affected.edges.some((edge) => !this.validEdge(edge))) return reject("scope");
    const eligible = new Set(affected.scopes);
    const staged = new Map(affected.scopes.map((node) => [node, base.get(node) ?? pose(node)]));
    const scratch = new Container();
    const matrices = new Map<Container, Matrix>([[root, new Matrix()]]);

    const matrix = (node: Container): Matrix => {
      const known = matrices.get(node);
      if (known) return known;
      const parent = node.parent;
      if (!parent) throw new Error("Attachment scope escaped the World");
      const current = staged.get(node);
      if (current) {
        scratch.pivot.copyFrom(node.pivot);
        scratch.origin.copyFrom(node.origin);
        scratch.skew.copyFrom(node.skew);
        applyPose(scratch, current);
        scratch.updateLocalTransform();
      } else {
        node.updateLocalTransform();
      }
      const local = (current ? scratch.localTransform : node.localTransform).clone();
      const result = matrix(parent).clone().append(local);
      matrices.set(node, result);
      return result;
    };
    const effective = (node: Container | null): Variable => {
      for (let next = node; next && next !== root; next = next.parent) {
        if (eligible.has(next)) return next;
      }
      return null;
    };

    try {
      if (driver) {
        const { scope, edit } = driver;
        const current = staged.get(scope)!;
        const factor = edit.scale ?? 1;
        const local = edit.translate ? inverseDelta(matrix(scope.parent!), edit.translate) : zero;
        const angle = current.angle + (edit.turn ?? 0);
        const sx = current.sx * factor;
        const sy = current.sy * factor;
        if (
          !local ||
          !(factor > 0) ||
          ![angle, sx, sy].every(Number.isFinite) ||
          sx === 0 ||
          sy === 0
        ) {
          return reject("number");
        }
        const position = add(current, local);
        if (!finite(position)) return reject("number");
        staged.set(scope, { ...position, angle, sx, sy });
      }

      const scopes = affected.scopes;
      const indices = new Map(scopes.map((scope, i) => [scope, i * 2]));
      const inherited = new Map(scopes.map((scope) => [scope, effective(scope.parent)]));
      const size = scopes.length * 2;
      const row = (
        terms: readonly (readonly [scope: Variable, weight: number])[],
        axis: Delta,
        target: number,
      ): TranslationRow => {
        const values = new Float64Array(size);
        // Each unknown is extra World displacement relative to its parent.
        // Subtract common ancestors so that inherited movement is counted once.
        for (const [scope, weight] of terms) {
          for (let next = scope; next; next = inherited.get(next) ?? null) {
            const i = indices.get(next)!;
            values[i] = values[i]! + weight * axis.x;
            values[i + 1] = values[i + 1]! + weight * axis.y;
          }
        }
        return { values, target };
      };
      const pair = (to: Variable, from: Variable, delta: Delta) => [
        row(
          [
            [to, 1],
            [from, -1],
          ],
          worldX,
          delta.x,
        ),
        row(
          [
            [to, 1],
            [from, -1],
          ],
          worldY,
          delta.y,
        ),
      ];
      const equations: TranslationRow[] = [];
      const pin = (scope: Variable, delta: Delta) => equations.push(...pair(scope, null, delta));
      const point = (anchor: Anchor): PointData => matrix(anchor.node).apply(anchor.point);
      const measure = ({ terms, axis }: Measurement) => {
        const origin = point(terms[0]![0]);
        return terms.reduce(
          (value, [anchor, weight]) => value + weight * dot(axis, subtract(point(anchor), origin)),
          0,
        );
      };
      if (driver) pin(driver.scope, zero);
      if (creation) {
        for (const anchor of creation.references) pin(effective(anchor.node), zero);
        if (creation.edge.kind === "attachment") {
          const { a, b } = creation.edge;
          pin(a.scope, subtract(point(b), point(a)));
        }
      }
      const constraints: Measurement[] = [];
      for (const edge of affected.edges) {
        const specs = measurements(edge, matrix);
        if (!specs) return reject("number");
        for (const spec of specs) {
          constraints.push(spec);
          equations.push(
            row(
              spec.terms.map(([anchor, weight]) => [effective(anchor.node), weight]),
              spec.axis,
              spec.target - measure(spec),
            ),
          );
        }
      }
      if (equations.some(({ target }) => !Number.isFinite(target))) return reject("number");
      const system = translationEquations(size, tolerance);
      if (!system.add(equations, cache)) return reject("conflict");

      // Prefer unchanged child-local positions wherever feasible. For an
      // attachment-only edit retain its stable rule for otherwise free roots.
      const mixed = affected.edges.some(({ kind }) => kind !== "attachment");
      const unchanged = new Set<Container>();
      for (const scope of scopes) {
        const ancestor = inherited.get(scope) ?? null;
        if (ancestor && system.add(pair(scope, ancestor, zero))) unchanged.add(scope);
      }
      if (!mixed) {
        for (const scope of scopes) {
          if (!inherited.get(scope) && system.add(pair(scope, null, zero))) unchanged.add(scope);
        }
      }
      const solution = system.minimum();
      const planned = new Map<Container, Pose>();
      for (const [scope, current] of staged) {
        const index = indices.get(scope)!;
        const correction = unchanged.has(scope)
          ? zero
          : { x: solution[index]!, y: solution[index + 1]! };
        const local =
          correction.x === 0 && correction.y === 0
            ? zero
            : inverseDelta(matrix(scope.parent!), correction);
        if (!local) return reject("number");
        const position = add(current, local);
        if (!finite(position)) return reject("number");
        planned.set(scope, { ...current, ...position });
      }
      // Recompute with the actual parent-local writes, not only solved potentials.
      const preserved = driver && matrix(driver.scope).clone();
      const stationary = creation?.references.map((anchor) => ({
        anchor,
        expected: point(anchor),
      }));
      staged.clear();
      for (const [node, value] of planned) staged.set(node, value);
      matrices.clear();
      matrices.set(root, new Matrix());
      if (stationary?.some(({ anchor, expected }) => !equal(expected, point(anchor))))
        return reject("number");
      if (driver && preserved) {
        const actual = matrix(driver.scope);
        if (!equal({ x: preserved.tx, y: preserved.ty }, { x: actual.tx, y: actual.ty })) {
          return reject("number");
        }
      }
      // Post-solve writes only translate nodes, so the staged linear basis of
      // every frame is still the basis used by these measurements.
      if (constraints.some((spec) => !(Math.abs(measure(spec) - spec.target) <= tolerance))) {
        return reject("number");
      }
      return planned;
    } finally {
      scratch.destroy();
    }
  }

  private commit(planned: ReadonlyMap<Container, Pose>) {
    for (const [node, value] of planned) applyPose(node, value);
  }
}
