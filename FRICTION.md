# FRICTION — what final-beast could not do, and what Troy 2 did instead

Troy 2 runs on the real engine: `vendor/final-beast` is an unmodified snapshot of
`nalpr/final-beast@9023e16` (checked by `vendor/final-beast.sha256`). Its own `bun run verify` passes
(typecheck, 42 tests, oxlint, oxfmt, bundle), and `bun run verify:final-beast` re-runs it. Every
experience starts with `startWorld` and `pixiHost`, builds through `mountPrepared` and `SpatialWorld.mount`,
links things with `attach`, `linkDistribution` and `linkAlignment`, grabs through `bindGrab` and the
World's own gesture lease, pans and wheel-zooms with the World camera, and moves anything constrained
only through `SpatialWorld.transform` inside a World EDIT. The glue in `src/kit/` calls final-beast.
It does not replace any part of it.

Each gap below gives what was missing, what the glue does, and where to find it.

## Runtime and motion

1. **No ticker or frame hook.** The World has no per-frame callback, and the Pixi ticker is private to
   the session. *Glue:* one `requestAnimationFrame` loop per team (`kit/motor.ts › frames`).
2. **Programmatic motion has to be an EDIT, and EDITs and presses exclude each other.** A PRESS that
   arrives while an EDIT runs is dropped (`ready.editing` has no PRESS handler). An EDIT that arrives
   while a gesture is held is rejected as `busy`. *Glue:* `motor` sends at most one batched EDIT per
   frame and drops frames while a finger is down. A press that lands mid-edit is held at capture and
   replayed when the World is free (the pattern from the Toys experiments).
3. **Nothing else can move during a grab.** This follows from #2. While you carry one puff in Nest,
   the rest of the World freezes, so the family cannot run after it *during* the carry. It rallies
   on release instead. Parade and Caravan pause their march or drive the same way. A World option to
   allow "background edits on unrelated scopes during a lease" would fix this.
4. **No queue for deliberate edits.** A coupling or join request made while a motion EDIT is in
   flight is rejected as busy. *Glue:* `motor.edit` queues such jobs ahead of motion and re-queues
   them on `busy`.
5. **Live multi-step edits.** Caravan needs "turn these, then read the engine's solved pose, then
   translate it". *Glue:* `motor.run(fn)` runs a sequence of `space.transform` calls inside one EDIT,
   reading poses as the solver updates them.

## Constraints

6. **No detach and no list or remove of links.** `attach` and `link*` are permanent until the node is
   removed. *Glue (Caravan uncouple):* `space.remove(tail)`, then `space.mount` a fresh twin at the
   same World pose and `bindGrab` it again. That keeps the pose (ZDi dec-006). It only works for the
   tail, because removing a middle car would also drop the links of the cars behind it.
7. **Links cannot be extended.** You cannot add an anchor to an existing `linkDistribution`.
   *Design inside the limit (Parade joiners):* a new friend gets its own two-anchor fixed-gap
   `linkDistribution` plus a `linkAlignment` to the current end of the line, so the line grows by
   chaining. Joiners keep a fixed gap and do not share the band's equal spacing.
8. **No rigid "drag the middle" mode for a line.** In equal distribution, the solver's
   least-extra-translation spreads any drive across the line. Dragging an end stretches it, and
   dragging near the middle translates it almost rigidly, which is close to the ZDi rule but not
   exact. Parade's inchworm march uses this: step the leader (stretch), then step the tail (squeeze).
9. **Joints are pins, not hinges with limits.** A turn on one car swings its neighbours (no priority),
   so following a curved track needs per-car turn edits every frame, plus a final engine translate
   that re-anchors the chain to the rails. No damping or angle limits exist.
10. **No rope or spring constraint.** Everything is exact coincidence, so stretchy strings (Nest
    hand-holding) are drawn every frame and are not constrained.
11. **No physics.** There is no gravity, mass, collision or bounce. The design stays inside this:
    hops are scripted translate curves, Nest's bump-and-blush is a steering separation force, and
    Caravan's "back on the rails" is an eased pull toward the track.

## Groups (Family)

12. **No group or membership concept.** Families are plain data in Nest, and they move through
    per-member transforms. That is correct by ZDi (family is membership, not geometry), but the
    engine offers no multi-scope grab. One grab moves one scope plus whatever is attached to it.
13. **No lasso.** The World owns the empty-space drag (pan). *Glue:* hold still for 380 ms on empty
    ground, then the World's pan is cancelled through its own `pointercancel` path (so the camera is
    restored, uncommitted) and the stroke is drawn and point-in-polygon tested in team code.

## Camera and input

14. **No camera API.** Pan and wheel zoom exist, but there is no fit, focus, follow, animate or
    read-back, and no "camera changed" event. *Glue (`kit/camera.ts`):* eases the same native camera
    container (`space.root.parent`) that the World's pan and wheel write, and implements ZDi
    Approach, Fit, Focus and Return. Return restores the exact saved `{pivot, scale}`. Approach
    triggers when a zoom settles over an area (detected by watching the camera scale, since there
    are no events). It never triggers on a tap.
15. **No pinch or twist.** The World tracks one pointer lease. *Glue:* when a second touch lands,
    the first one's World gesture is cancelled through `pointercancel`, and the pinch writes the
    camera container around the finger midpoint. Twist is not implemented.
16. **No tap or long-press events.** A grab is a press, so taps are detected per node from Pixi
    `pointerdown`/`pointerup` (short and still) in `kit/tap.ts`.
17. **No areas.** Areas are team data (rects, colour, icon) plus rules evaluated against each thing's
    own position, so things change at the seam.
18. **Intro and empty World.** The World starts empty with no scene, framing or chrome. The HUD,
    wordless intro, ghost-hand hints and audio are DOM or Web Audio glue.

## Rendering and packaging

19. **No particle or effect layer.** Smoke, confetti, notes and snow are unconstrained Pixi nodes
    in a mounted `fx` container.
20. **No public package entry.** final-beast is consumed by path (`src/engine.ts` re-exports the
    modules used). Because `vendor/final-beast` has no `node_modules`, it resolves `pixi.js`,
    `effect` and `xstate` from troy-2's identical pins, so there is a single Pixi instance.
21. **Tooling detail.** oxfmt and oxlint respect parent ignore files, so the vendored engine is
    verified from a copy in the OS temp directory (`tools/verify-final-beast.ts`), not under the repo.
22. **Beta stack.** `xstate@6.0.0-beta.6` and `@xstate/effect@1.0.0-beta.3` are pinned exactly as
    final-beast pins them.

## Round 2 gaps

23. **Connected surfaces cannot span a joint.** `coverageSurface`/`seamedSurface` are static
    geometry inside one scope. A creature made of attached cars cannot share one surface across
    hooks that rotate. *Glue:* the engine is one connected surface and each wagon one seamed
    surface, and the "one long creature" spine under the hooks is redrawn every frame from
    `space.point`.
24. **Occupancy does not place anything.** `gridOccupancy` only validates claims. Snapping a wagon
    to its cell is team code (eased `transform` edits), and the map is rebuilt from scratch on
    every drop, because it is immutable and has no claim or release operations.
25. **No upright constraint.** A car heading left is upside down (its rotation is π). The art
    inside the scope flips, which is decoration and not the constrained scope.
26. **Rejections are values with no location.** `AttachmentRejected` and `OccupancyRejected` say
    *why* but not *who* or *where* (except the occupancy `cell`). The team decides which character
    shows the face.

27. **One-shot commands are all-or-nothing, with no "who blocked it".** A zig-zag `distributeOnce`
    over a linked band fails with one `conflict`. The team cannot tell which link refused, so every
    musician frowns.
28. **Grab feedback is not a public API.** `grabFeedback` is internal to the pixi world. The only
    lever is the `REPLACE_FEEDBACK` event, which works only while a grab is held, and it toggles
    rather than sets. Lift and squash are team puppetry on art inside the scope.
29. **Two handles on one scope have no identity.** `bindGrab` doesn't report which handle took the
    grab. To know "held by the instrument", the team listens to pixi `pointerdown` on the handle.

30. **Coverage is rebuilt, not updated.** A moving family's quilt re-runs `gridOccupancy` →
    `rectangleCoverage` → `coverageSurface` → `sharedShadow` about 8 times a second and replaces the
    Graphics. There is no incremental or animated coverage.
31. **Occupancy components are 4-connected only.** A diagonal hand needs a plus-shaped brush, or
    the family's ground splits into islands that aren't really apart.
32. **"Already a family" piggybacks on `mounted`.** There is no membership rejection, so the Nest
    asks the World to mount the family's existing nest again and shows the `mounted` reason.

## Round 3 gaps

35. **Refusals don't name the link.** `AttachmentRejected` carries only a `reason`. Parade replays the
    request through final-beast's own `translationEquations` (same order: the band's law first, then the
    new gaps) to find the first row that can't be added. That is our model of the solver's order, not
    the solver's answer.
36. **`gestureMachine` needs a hand-built `Press` and a Deferred.** Using it outside the World means
    making `token`, `pointer` and `anchor` yourself and keeping a Scope alive for the page.
37. **`begin()` preview is synchronous and only inside an EDIT.** "Who comes with me" can't run while a
    hand holds the World (the EDIT is busy), so it is a double-tap, not a long-press.
38. **`SpatialWorld.hit` needs a Pixi node.** final-beast has no point query. The team runs a Pixi
    `EventBoundary.hitTest` on the stage and hides the carried rider first.
39. **CoverageRejected "face" and RepetitionRejected "placement"/"instance" are unreachable by play.**
    Every face and placement the teams build is finite and fresh, so only `limit` and `count` show
    up. The faces 🫥 🌀 👯 are mapped but are never seen.

40. **TextureUnavailable needs a texture that fails.** Every real asset loads, so Divis's "first print
    fails" asks the loader for a picture that isn't drawn yet (an empty PNG data URL). The failure and
    its reason are real; the missing picture is part of the story.
41. **Carrying is a transform chase.** There is no path or "move to" in final-beast. ODiVi's walk is
    capped team transforms, and the attached print follows through the solver.

42. **A stopped World doesn't say "inactive".** After `stopWorld`, the world actor has finished, so
    `editWorld` fails with XState's `ActorStoppedError`, not `WorldUnavailable "inactive"` ("inactive"
    only happens while the World is starting). Beast shows that error as 😴. Restarting means a new
    `startWorld` + `pixiHost` on the same mount, and the team has to stop its own frame loops and
    feelings first.
43. **`editWorld` is refused at once while a hand holds the World** (`busy`). Beast's 🦁 while
    something is grabbed shows ⏳ on the band, which is honest, but there's no "when free" variant.

## Round 4 (structure + restyle)

44. **No index, no public surface.** final-beast has no `index.ts`/package `exports`; "public" has to
    be inferred as every `export` outside tests/benches/proofs/demo. `tools/catalog.ts` does that
    with a line parser (TypeScript 7's compiler has no JS API to lean on).
45. **The grab feedback is not pluggable.** `grabFeedback` is built inside `pixiHost`; a team can
    only swap its two built-in rings (`REPLACE_FEEDBACK`). The neon grab trail is team code that
    finds the grabbed anchor with `space.hit` and follows it with `space.anchor` + `space.point`.
46. **No grab start/end event.** The World knows who is held but tells no one; teams still listen to
    raw Pixi `pointerdown` on their nodes (the catalog's "raw pointer handler" parallels).
47. **Surfaces have no glow, alpha per part or blend.** A neon line is two `surface`s (wide faint
    halo + crisp core); `Treatment` is only `fill` and `outline`.
48. **Reasons are ambiguous across errors.** `conflict` is both an `AttachmentRejected` and a
    `GestureRejected` reason; evidence by reason string cannot tell which one happened.
49. **No frame or effect layer** (still): breathing, glitch and trail are rAF loops in `kit/fx.ts`
    acting only on `eventMode: "none"` art, so the solver's poses stay exact.

## Divis (the Loop team)

D1. **gridOccupancy has no admission rule.** It refuses `occupied` and `coordinate`, but cannot say
    "only DeDiVi may sit in LOOK". The instinct check is team code and shows its own `role` face (🤨).
D2. **No bounds on the map.** A shelf cell outside the 6×5 shelf is a perfectly valid integer cell to
    `gridOccupancy`. Off-shelf drops are mapped to the `coordinate` feeling by the team.
D3. **The map is rebuilt on every seat or shelf drop** (immutable, no claim/release), same as #24.
D4. **Texture assets need a scope at prepare time.** `makeTextureAssets` lives in `mountPrepared`'s
    prepare scope, so the art lives exactly as long as the composition (good), but nothing can load
    a new picture later without a new composition.
D5. **`seamedSurface` returns anonymous children.** Pieces have no names or transforms, so every
    contour is authored in card coordinates, and decoration (corner stars) is added to the group after.
D6. **Pixi `GraphicsPath.star` draws nothing** inside `surface()` (it is a Graphics-only shortcut);
    stars and gears are explicit polygons.
D7. **Snapping is eased team transforms.** Seats and shelf cells are not constraints, so a seated card
    is held by "no one moves it" rather than by a link; dragging it away simply leaves the seat.
D8. **No timeline.** The loop (spark walks 8 seats, waits at an empty or wrong one, FAIL sends the work
    back to PRINT once per new idea) is a frame-loop state machine in team code.

33. **`remove` destroys the node.** Hopping off a wagon (no detach) means building a fresh twin of
    the rider and re-wiring every handler, as with Caravan's uncouple.
34. **A pin joint has no "seat".** A rider pinned to a wagon turns freely, so it stays upright,
    which is good. There is no way to say "sit on top": the seat point is on the hook line, and a
    point above it would swing under the wagon when the wagon heads left (gap 25).


## Round 5 (9023e16 + Troy 3 patterns)

50. **`onFrame` / `onZoom` live on `LiveWorld`, not `CameraPort`.** The port only has `read` / `write` /
    `viewport` / `zoomRange`. Kit camera tweens subscribe on the LiveWorld.
51. **`RELEASE` requires `tapCandidate`.** A kit gesture that ends a press must say whether the
    pointer stayed still; we use the same 16px threshold as `onTap`.
52. **`SpatialWorld.begin` may return `PathRejected`.** Peek used to assume every begin is a preview
    with `.preview`; a type predicate now narrows, and a rejected begin is a failed peek.
53. **The catalog door must not leak unused names.** Exporting `Viewport` (or `AlignmentAxis`,
    `grabFeedback`) through `src/engine.ts` without a use in `src/` fails `verify:catalog`.


54. **Still no detach.** `SpatialWorld.group` / `reparent` / `extract` / `separate` preserve World
    pose when changing parentage, but a pin joint can only be dropped by `remove`. Caravan unhitch,
    Mix hop-off and the Divis handover still remount a twin. Reparenting a rider onto a wagon would
    also inherit the wagon's rotation; the pin is what keeps them upright.
55. **`construction-operation` and `story-machine` stay unused.** Operations compile into document
    edits; the story machine is a Moth/Fox demo. Using either would mean a new authored world or a
    new mini-game, which this increment does not add.

## Not verified

- Not tried on a real phone. The headless Chrome runs (desktop 1440×900, phone 412×860 with touch)
  cover the intro, overview, focus, Approach and Return, stretch, hop, join, couple and uncouple,
  lasso, rally, chord and a CDP two-finger pinch. Audio was not heard (it is headless).
