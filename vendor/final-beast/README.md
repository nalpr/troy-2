# Final Beast

A programmable, full-viewport Pixi World. XState coordinates the World and its input lease; Effect owns startup, invoked edits, and resource lifetimes. Native Pixi nodes own the live spatial transforms.

## Run

With Bun 1.4.5, run `bun install --frozen-lockfile`, then `bun run dev`. Open <http://127.0.0.1:3500/>. `bun run verify` checks types, tests, lint, formatting, and the production bundle.

The World starts empty. These browser proofs run the same construction operations available to TypeScript callers:

- [`?proof=chain`](http://127.0.0.1:3500/?proof=chain) attaches three independent contours, one inside a rotated and non-uniformly scaled container, then attaches the existing assembly to a fourth contour to form a branch.
- [`?proof=loop`](http://127.0.0.1:3500/?proof=loop) attaches three contours into a closed cycle.
- [`?proof=surfaces`](http://127.0.0.1:3500/?proof=surfaces) attaches a native fill, outline, and text across different transformed parents. It changes the stroke after establishing the attachment.
- [`?proof=repetition`](http://127.0.0.1:3500/?proof=repetition) repeats filled circles linearly and grids of patterned contours, sprites, and text radially. Drag the hollow circle on the right-hand grid: that grid and its attached line follow; the other grids stay put.
- [`?proof=connected`](http://127.0.0.1:3500/?proof=connected) uses matching footprints for seamed and seamless panels, with independent and shared shadows. Drag the right panel or a gold handle on the strip: the two move together while the left panel stays put. Drag the lilac handle to move one visible piece without moving its occupied cell.
- [`?proof=alignment`](http://127.0.0.1:3500/?proof=alignment) combines a live local X link with an attachment. On the left, drag mint or gold to drive the link, or Shift+wheel over the blue frame handle to rotate the alignment space. On the upper right, Shift+wheel over mint attempts an incompatible turn; the poses stay unchanged. On the lower right, the two anchors start World-Y aligned but move independently after the one-time edit.
- [`?proof=distribution`](http://127.0.0.1:3500/?proof=distribution) links a circle, text, and a nested composition along a rotated local axis. Drag any of the three handles on the left; the lilac endpoint can cross the others. On the upper right, fixed gaps of `-35` and `+110` stay fixed when you drag; Shift+wheel over the mint bar attempts an incompatible turn. The lower-right arrangement was distributed once and moves independently.

Drag the background to pan, or wheel to zoom around the pointer. Drag an endpoint to move the attached scopes; Esc cancels. Over an endpoint, Shift+wheel turns the chosen scope and Alt+wheel scales it. Those edits propagate in the open chain; in the closed loop an incompatible edit shows a ring and leaves every pose unchanged.

While holding an endpoint, `F` switches the grab marker without restarting the grab.

[`src/spatial-world.ts`](src/spatial-world.ts) defines scoped construction operations. [`src/attachment.ts`](src/attachment.ts) solves World-space coincidence before writing any native poses. Its absolute tolerance is `1e-7` World units; unusable inverses are rejected. Direct pose edits or reparenting of attached nodes are outside the operation contract.

`alignOnce(moving, reference, axis)` holds the reference anchor stationary for the edit. `linkAlignment` also stores the relation, with no permanent reference priority. `axis.coordinate` names the coordinate that must match (`x` or `y`); choose a World axis or give a live local Pixi frame. Attachment and alignment are satisfied in the same translation solve. Prefer inherited motion; where mixed constraints still leave freedom, minimize the extra translation relative to that inheritance. A linked local frame can move or rotate through the same World operations; removing it removes its links.

`distributeOnce({ anchors, axis, spacing, references })` and `linkDistribution(...)` use explicit anchor order and pin the listed anchor indexes only during creation. `spacing: { kind: "equal" }` allows zero and reversal; it needs at least three anchors. `spacing: { kind: "fixed", gaps }` accepts a signed number for every gap or an array with one entry per gap; it works with two or more anchors. Local gaps use the frame's units and sign, including under non-uniform scale or reflection. Distribution constrains only the named coordinate, not the contour bounds or visual gaps.

Run `bun src/distribution.bench.ts` to compare warmed drag-preview solve times and the first cold solve on native Pixi transforms in 25-, 100-, and 250-anchor assemblies. This excludes fixture setup and rendering. Drag previews reuse their equation basis only while the coefficients match; frame changes can trigger a rebuild.

[`src/surface.ts`](src/surface.ts) paints native contours without replacing their nodes. [`src/repetition.ts`](src/repetition.ts) produces explicit local placements and builds fresh instances from any native Pixi factory; radial arcs are half-open. [`src/prepared-composition.ts`](src/prepared-composition.ts) acquires dependencies outside the World edit, then transfers the resource scope to the mounted composition.

[`src/grid-occupancy.ts`](src/grid-occupancy.ts) tracks explicit cell claims and four-neighbour connectivity; it does not place or size visible pieces. [`src/rect-coverage.ts`](src/rect-coverage.ts) computes exposed boundaries and holes for up to 256 axis-aligned rectangular faces in a common local space. [`src/connected-surface.ts`](src/connected-surface.ts) draws those boundaries with native Pixi fills and strokes, or retains individual contours and shadows. A merged surface is a single authored scope: moving it does not re-solve occupancy or join nearby pieces.
