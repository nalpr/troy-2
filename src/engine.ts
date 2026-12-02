/**
 * The one door into the real final-beast engine (vendored, unmodified, from
 * nalpr/final-beast@9023e16 under ../vendor/final-beast). Every Troy 2 team runs on these.
 */
export { startWorld, requestEdit, editWorld, stopWorld, WorldUnavailable, type WorldActor, type LiveWorld } from "../vendor/final-beast/src/world";
export { pixiHost } from "../vendor/final-beast/src/pixi-world";
export { SpatialWorld } from "../vendor/final-beast/src/spatial-world";
export { mountPrepared, constructionMachine } from "../vendor/final-beast/src/prepared-composition";
export type { Anchor, DriverEdit } from "../vendor/final-beast/src/attachment";
export { surface, paintSurface } from "../vendor/final-beast/src/surface";
export { linear, grid, radial, repeat } from "../vendor/final-beast/src/repetition";
export { rectangleCoverage, type Face } from "../vendor/final-beast/src/rect-coverage";
export { coverageSurface, sharedShadow, seamedSurface, rectContour } from "../vendor/final-beast/src/connected-surface";
export { gridOccupancy, OccupancyRejected, type Cell } from "../vendor/final-beast/src/grid-occupancy";
export { makeTextureAssets, image, pattern } from "../vendor/final-beast/src/texture-assets";
export { gestureMachine, GestureRejected, type Ending, type Press } from "../vendor/final-beast/src/gesture";
export { translationEquations } from "../vendor/final-beast/src/translation-equations";
export { CoverageRejected } from "../vendor/final-beast/src/rect-coverage";
export { RepetitionRejected } from "../vendor/final-beast/src/repetition";
export { TextureUnavailable } from "../vendor/final-beast/src/texture-assets";
export { AttachmentRejected } from "../vendor/final-beast/src/attachment";
export { CompositionRejected } from "../vendor/final-beast/src/spatial-world";

export const worldX = { kind: "world", coordinate: "x" } as const;
export const worldY = { kind: "world", coordinate: "y" } as const;
export const origin = { x: 0, y: 0 } as const;

export type { Lens } from "../vendor/final-beast/src/lens";
export { chooseSnap, defineSnapRules } from "../vendor/final-beast/src/spatial-tool";

export { emptyWorld, WorldRejected, type WorldDocument } from "../vendor/final-beast/src/world-document";
export { WorldExecution } from "../vendor/final-beast/src/world-execution";
export { transformAt } from "../vendor/final-beast/src/spatial-affine";
