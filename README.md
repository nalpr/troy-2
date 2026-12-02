# Troy 2

Three teams, one engine. Troy 2 is a wordless, phone-first playground for children, built **only** on
[final-beast](https://github.com/nalpr/final-beast) (TypeScript, Bun, PixiJS 8, Effect 4, XState 6).
The engine is vendored unmodified in `vendor/final-beast` (from `nalpr/final-beast@9023e16`) and
bundled into every page. The World, the solver, the gestures and the camera are final-beast's own.

Each team is one of final-beast's three kinds of together:

| Team | Kind of together | Place rules (areas) |
| --- | --- | --- |
| 🥁 **Parade** (`/parade/`) | **Line**: `linkDistribution` | 🌼 Meadow · 🏠 Town · 🌙 Night |
| 🚂 **Caravan** (`/caravan/`) | **Joint**: `attach` chain | 🌵 Desert · ❄️ Snow · 🌴 Jungle |
| 🐣 **Nest** (`/nest/`) | **Family**: membership by lasso | 💧 Pond · 🌷 Meadow · 🍃 Breeze |

All three follow the same laws:

- **Touching is not belonging.** Contact makes things blush and glow, but it never joins them.
- **A tap never navigates.** A tap makes a thing play, hop, toot or sing.
- **Zoom is navigation.** Zoom into an area (pinch or wheel) and the camera *Approaches* and lands in
  it. Zoom out past the world (or ⤢) and it *Fits* everything. *Focus* frames the team without
  selecting it (a camera verb; its button went in round 4). ↩ *Returns* to the exact view from before.
- **Each area owns its rules**, and every thing obeys the area it is standing in, so behaviour
  changes right at the seam.

## The teams

### 🥁 Parade: the Line team
Six musicians share **one `linkDistribution`** (equal spacing on World X) and a **chain of
`linkAlignment`** on World Y.

- **Spacing is tempo.** Drag the leader and the line stretches and the beat slows down. Squeeze it
  and the beat quickens. The band marches like an inchworm: the leader steps, then the tail catches
  up, each step a `space.transform` inside a World EDIT.
- **Tap a musician** and it plays a solo and hops. The Y link makes the whole band hop with it.
- **Three friends** (🔔 🪇 📯) wait at the roadside. Push one against the band and the musicians only
  blush. Drop it into the **glowing ring at the front** and it joins through its own fixed-gap
  `linkDistribution` and `linkAlignment`.
- **Areas:** the Meadow is slow and triangle-voiced, with flowers that bounce on the beat. The Town
  is quick and square-voiced, with windows that blink. Night is slow and sine-voiced, with lanterns
  glowing and stars twinkling.
- **final-beast used:** `linkDistribution` (equal and fixed), `linkAlignment`, `bindGrab` plus the
  World grab, `transform`, `repeat` with `linear` and `grid` (hills, flowers, windows, stars),
  `rectangleCoverage` and `coverageSurface` (the town is one seamless connected surface), and
  `surface`.

### 🚂 Caravan: the Joint team
An engine and four wagons form an **`attach` chain**: each wagon's front hook coincides with the rear
hook of the car ahead (the measured gap is 0).

- **Grab any car** and the whole train comes with it. Let go and it eases back onto the rails.
- The train follows a looping track. Each wagon gets a `turn` toward its stretch of rail, the solver
  swings the neighbours around the pins, and the engine translate re-anchors the chain.
- **Tap the engine** to toot and speed up. **Tap a wagon** and its animal jumps.
- **Three loose wagons** (🐪 🐧 🐘) are parked inside the loop. Bring one to the tail and the train
  waits, but it does not couple. A **hitch knob glows**, and tapping the hitch couples it with
  `attach`. The small knob on the last coupling uncouples the tail. final-beast has no detach, so
  the glue removes the car and mounts a twin at the same pose.
- **Areas:** the Desert is fast and dusty. In the Snow the train is slow and the wagons collect snow
  caps, which melt again in the desert. In the Jungle the headlights come on.
- **final-beast used:** `attach`, `transform` (turn and translate), `point`, `remove` and `mount`,
  `bindGrab` plus the World grab, `repeat` over explicit placements (the sleepers along the track),
  `grid` (cacti, pines, palms) and `radial`, and `surface`.

### 🐣 Nest: the Family team
Twelve fluffy puffs wander, bump into each other and blush. Bumping is only contact.

- **Hold still on the ground, then draw a loop** around some puffs, and they become a **family**: the
  same party hat, strings holding hands, staying together, and **one chord** when you tap any member.
- **Carry one away** and, when you let go, the family comes running. Carry it very far and it leaves
  the family with a *pop*.
- **Areas:** the Pond is slow and floaty, with ripples. The Meadow is hoppy. In the Breeze the puffs
  drift and lean in the wind.
- **final-beast used:** `mount`, `bindGrab` plus the World grab and pan, `transform` for every
  steering step, the World's `pointercancel` path (it hands the stroke from pan to lasso), and
  `repeat` with `radial` (fluff, lily pads) and `grid` (tulips, clouds).
- A family is membership, not geometry (ZDi). It uses no constraint, on purpose.

## Round 2: the other half of the beast, and the law behind each feature

Each feature expresses one final-beast law: **Joint**, **Line**, **Family**, **Touching isn't
belonging**, or **Refusal has a reason**. Every refusal is a real tagged final-beast rejection
(`AttachmentRejected`, `OccupancyRejected`, `CompositionRejected`, ...), shown as a face by
`src/kit/feel.ts`: 😤 conflict · 🙅 occupied · 😳 mounted · 🥺 parent · 😵‍💫 distribution · 🤯 number · 🤔 scope · 🧭 coordinate.

### 🚂 Caravan
| Feature | final-beast API | Law |
| --- | --- | --- |
| The yard: parking cells inside the loop. A dropped wagon asks for a cell | `gridOccupancy` | Touching isn't belonging (a cell is claimed, not touched) |
| A taken cell is refused, and the wagon shakes its head 🙅 and rolls back | `OccupancyRejected{reason:"occupied"}` | Refusal has a reason |
| The engine is one seamless body: boiler, cab and chimney share one outline and one shadow | `rectangleCoverage` + `coverageSurface` + `sharedShadow` | Joint (one creature) |
| Each wagon is a seamed set of plates with a sharp shadow | `seamedSurface` + `SharpShadow` | Joint (segments of one creature) |
| Striped roofs, a gravel yard and a star badge | `makeTextureAssets` → `pattern` / `image` | (richer art, prepared outside the edit lease) |
| A failed coupling or a failed engine move shows its reason | `AttachmentRejected.reason` | Refusal has a reason |

### 🥁 Parade
| Feature | final-beast API | Law |
| --- | --- | --- |
| 👏 or double-tap empty ground: loose friends line up behind the band **once**, then keep no rule (they don't follow) | `distributeOnce` (fixed gaps) + `alignOnce` | Line (a one-shot command is not a law) · Touching isn't belonging |
| The next clap asks the band for a zig-zag; every musician frowns 😤 and spacing stays equal | `distributeOnce` → `AttachmentRejected{reason:"conflict"}` | Refusal has a reason (the line already has a rule) |
| Grab a musician by the instrument: a second handle whose anchor is on the instrument | `bindGrab({node: kit, scope: musician, point: grip})` | Joint (the handle is part of the body) |
| While held: the World's own grab feedback is swapped; the musician lifts, and squashes when dropped | world `REPLACE_FEEDBACK` → `grabFeedback` | (feel) |
| A failed join or march step shows its reason on that character | `AttachmentRejected.reason`, transform rejections | Refusal has a reason |
| Cobblestone street | `makeTextureAssets` → `pattern` | (richer art) |

### 🐣 Nest
| Feature | final-beast API | Law |
| --- | --- | --- |
| Every family gets a nest: a world node mounted through the World, and removed when the family ends | `SpatialWorld.mount` / `remove` | Family (membership is a thing, not a distance) |
| The nest's ground is a footprint: cells under each member and along the hands they hold. It is drawn as one connected heart-quilt with one shadow | `gridOccupancy` → `rectangleCoverage` → `coverageSurface` + `sharedShadow`, `makeTextureAssets` → `pattern` | Family (one body) |
| Carry one puff far away: the hand lets go, the ground splits in two, and the whole family looks 🥺 until it runs back | `gridOccupancy(...).components.length > 1` | Family · Refusal has a reason |
| Two families can touch, but never share ground: an overlapping claim is refused 🙅 and the newer family's quilt stops at the border | `OccupancyRejected{reason:"occupied"}` | Touching isn't belonging |
| Loop a family that already exists: its nest is already mounted, the World refuses, and they blush 😳 ("we already are one") | `CompositionRejected{reason:"mounted"}` | Refusal has a reason |

## 🔁 Divis: the Loop team (Nima's Divis)

Divis is Nima's collective of monsters: *"Divis is the collective; each individual is a div (دیو)"*
(Drive: *DIVIS — Design & Engineering Studio*). Seven divs plus **DiViS** the maker, *"Different
instincts. Same direction."* (Drive: *Seven Monsters: Design Language Sheet*). Their world is the
workshop loop **LOOK → WANT → ORGANIZE → PREPARE → PRINT → FAIL → GIVE OUT → REPEAT** (Drive:
*DIVIS — Mythology — Origins & Audio Fragments* and the board *DiViS: 3D Print My Way Up*). Since
round 4 each div is a neon glyph monster drawn from final-beast surfaces (`src/teams/divis/glyphs.ts`),
following the design-language sheet: geometric, no hands or legs, one colour, its play feature
animated. Nima's own art (cropped from the design-language and workshop-crew boards) stays in
`src/teams/divis/art/` as the source.

| Seat | Div | Instinct (source) | Play feature (source) |
| --- | --- | --- | --- |
| 👀 LOOK | DeDiVi | Evil Tutor, exposes opportunities | two-faced flip (dossier: rotating two-expression face) |
| ❤️ WANT | LODiVi | desire, "I want more" | chomp; picks the next idea (dossier: hinged mouth) |
| 🧺 ORGANIZE | ODiVi | gets what's needed | shell lifts (study: cargo hatch) |
| ✂️ PREPARE | cudivi | prepares things to go out | chomp (dossier: cam-driven jaw) |
| 🖨️ PRINT | DiViS | "3D print my way up" | the print grows |
| 💥 FAIL | De | "I try. I fail. I learn." | self-righting wobble (dossier) |
| 🎁 GIVE OUT | oDivi | makes it available | tray slides (study: sliding tray) |
| 🔭 REPEAT | TiDivi | "Look outside. Something's happening." | indexed rotating head (dossier) |

- **🌃 Street:** the divs wait as cards under the night city, sleepy and swaying.
- **🔁 Loop:** eight seats on a `radial` repeat. Drag a div to a seat. Its own seat takes it, a
  wrong seat refuses with a 🤨 and the card wobbles home, and a taken seat refuses with
  `OccupancyRejected: occupied` 🙅. The spark walks the loop and **waits at an empty or wrong
  seat**. LODiVi wants an idea, ODiVi organizes, cudivi prepares, DiViS prints, and the **first
  print of a new idea fails** at De and goes back to PRINT. The second time De has learned, oDivi
  gives it out and TiDivi starts the next lap.
- **📦 Shelf:** oDivi's shelf is a `gridOccupancy` of 6×5 cells (drawn with `repeat` + `grid`).
  Prints land in the next free cell. Drag them: a taken cell refuses (`occupied`), off the shelf
  refuses (`coordinate`), and neighbouring prints become **one set**, one seamless glowing plate
  (`gridOccupancy.components` → `rectangleCoverage` → `coverageSurface` + `sharedShadow`).
- **Tap** any div and it does its feature and sings its own voice (Divis brief Q1.4: "each with its
  own responsibility and sound"). A tap never navigates.
- **final-beast used:** `makeTextureAssets` + `image` (Nima's art), `seamedSurface` with a sharp
  shadow (cards), `gridOccupancy` (seats and shelf) with its rejection reasons, `rectangleCoverage`,
  `coverageSurface`, `sharedShadow`, `repeat` with `linear`, `grid` and `radial`, `surface`,
  `mount` and `bindGrab` with the World grab, `transform` EDITs, and the kit camera.
- **Open source conflicts (kept, not resolved):** the boards disagree on who organizes and who carries
  (sheet: oDivi organizes, ODiVi carries; "Print my way up": ODiVi acquires, oDivi gives out). Round 3
  follows the brief: ODiVi carries to oDivi, who gives out. They also disagree on where the loop
  starts (WANT or LOOK). The canon origin story (A: seeds and an oath, or B: STL letters awaken) is
  not picked either.
- All sources are listed in `/workspace/divis-sources/drive/INDEX.md` on the box. Gaps are under
  **Divis** in FRICTION.md.

### 🎪 Mix (the teams meet): `/mix/`
| Feature | final-beast API | Law |
| --- | --- | --- |
| The Caravan train goes round the loop and crawls past a platform where Parade musicians and Nest puffs wait | `attach` chain + live `transform` | Joint |
| Carry a rider onto a glowing seat: the seat map must agree first, then the rider is attached to the wagon and goes wherever the train goes | `gridOccupancy` (one cell per wagon) → `attach(rider foot, wagon seat)` | Touching isn't belonging (it takes an explicit drop) · Joint |
| A taken seat says no: the rider shakes its head 🙅 | `OccupancyRejected{reason:"occupied"}` | Refusal has a reason |
| Musicians aboard play on the beat and puffs sing. Grab a rider and the whole train comes along | the solver (the joint holds) | Joint |
| Tap a rider to hop off: it is removed (its joint goes with it) and a fresh twin is mounted beside the wagon | `remove` + `mount` + `bindGrab` | (there is no detach, so this is the honest way) |

## Round 3: unleash the beast

| Where | Feature | final-beast API | Law |
| --- | --- | --- | --- |
| everywhere | Every tap runs on final-beast's own pointer lifetime. A long or moving press ends as `GestureRejected "pointer"` (not a tap) | `gestureMachine` (kit `gesture.ts`, `tap.ts`) | (feel) |
| Caravan, Mix | Double-tap a car: white ghosts show exactly who would come along if you pulled it, and nothing really moves | `SpatialWorld.begin(scope)` → `preview` → `restore` | Joint (the coupled train ghosts; a loose wagon ghosts alone) · Touching isn't belonging |
| Caravan | The cell under a carried wagon lights up: yellow when free, red when taken | `paintSurface` on one Graphics + `rectContour` + `gridOccupancy` | Touching isn't belonging |
| Mix | A rider boards only the wagon it is dropped **on** (precise hit-test). Dropping on a seated rider means that seat (🙅 occupied) | Pixi hit-test → `SpatialWorld.hit` → `SpatialWorld.anchor` | Touching isn't belonging |
| Mix | The seat glows follow each wagon's pose | `paintSurface` + `rectContour` | |
| Mix | The camera opens on the platform, not the whole loop | kit camera | |
| Parade | The refused zig-zag now **names the link that said no**: only the two musicians on the refusing link frown, with a red zap between them | `translationEquations`: the band's equal-spacing rows first, then each zig-zag gap; the first gap it can't add is the culprit | Refusal has a reason (and a place) |
| Nest | The lasso's lifetime is a gesture. A loop around nobody is refused 🤷, and a scribble too short to be a loop 👆 | `gestureMachine` + `GestureRejected "target"/"pointer"` | Refusal has a reason |
| Nest | Tap the tulips and they double each way (48 → 192 → 768 → 3 072). Past 10 000 copies the field is refused 🔢 and starts over | `grid` → `repeat` → `RepetitionRejected "count"` | Refusal has a reason |
| Divis | At GIVE OUT, **ODiVi walks to the loop's centre, picks up the print and carries it on its back** to oDivi. The print is attached to ODiVi, so grabbing ODiVi brings the print too. At oDivi it is handed over: removed, with a twin mounted at the exact same pose, then it goes to the shelf. The loop waits for the carry | `mount` + `attach` (Joint), `remove` + `mount` (detach keeps pose, dec-006) | Joint |
| Divis | 🟰 lines the crew up in loop order across the world and keeps them holding hands: drag an end and the line stretches evenly. 🟰 again lets go, and every div keeps its pose | `distributeOnce` + `alignOnce`, then `linkDistribution` (equal, ends as references) + a `linkAlignment` chain; letting go is `remove` + `mount` twins | Line |
| Divis | "I try. I fail. I learn." The first print of a new idea tries to wear a picture that hasn't been drawn yet. The texture loader really fails and De shows 🖼️ | `makeTextureAssets().image` → `TextureUnavailable` | Refusal has a reason |
| Nest | One blanket is at most 256 patches. Gather everyone into one family and the quilt is refused 🫠 | `rectangleCoverage` → `CoverageRejected "limit"` | Family · Refusal has a reason |

### 🦁 BEAST: everyone in one World (`/beast/`, the big card on the hub)

All the teams and four divs share **one** final-beast World, with every law on screen at once:
- **Joint:** the train is an `attach` chain, and ODiVi rides the last wagon (attached). Double-tap any
  car and the ghosts show the train plus ODiVi: the joint group.
- **Line:** four musicians hold an equal `linkDistribution` and a `linkAlignment` chain. Drag an end
  and they stretch.
- **Family:** two puff families each own one quilt (`gridOccupancy` → `rectangleCoverage` →
  `coverageSurface` + `sharedShadow`). They never share ground: an overlap is refused 🙅.
- **Touching isn't belonging:** divs take a stage cell only when dropped there (`gridOccupancy`). The
  cell under a carried div glows (`paintSurface` + `rectContour`), and a taken cell refuses 🙅.
- **Refusal has a reason:** **🦁** asks the whole World at once through `editWorld`, awaited:
  - the band is asked for a zig-zag and refuses 😤, and the refusing link is named
    (`translationEquations`);
  - every waiting div asks for the middle cell, and all but one hear 🙅;
  - the train ghost-lifts with ODiVi (`begin` preview);
  - both families sing.

  🦁 while you are holding something is refused ⏳ (`busy`). **🌙** ends the World (`stopWorld`); the
  ended World answers the next request with its own error, shown as 😴. **🌅** starts a fresh World in
  place: no navigation, and no intro the second time.

## final-beast coverage: generated, never hand-counted

**[CATALOG.md](CATALOG.md)** and `catalog/catalog.json` are written by `bun run catalog`
(`tools/catalog.ts`) from vendor/final-beast's real `export`s and a scan of `src/`; the live
**[Map](https://nalpr.github.io/troy-2/map/)** draws the same JSON. `bun run verify` fails when they are stale.
(Round 3's hand count, "44 of 44", counted values only and every reason as used; the generator counts
types, methods, variants and only refusals that really happened in play, so it is stricter.)

## Shared glue (`src/kit/`), all of it calling final-beast

- `boot.ts`: `startWorld` + `pixiHost` + `constructionMachine`.
- `motor.ts`: the frame loop, and batched or live `space.transform` EDITs. It holds and replays a
  press that lands mid-edit, and queues deliberate edits.
- `camera.ts`: Approach, Fit, Focus and Return on final-beast's own camera container, plus a
  two-finger pinch.
- `gesture.ts`: final-beast's `gestureMachine` as a pointer lifetime for team gestures. `tap.ts` is
  built on it.
- `peek.ts`: "who comes with me", using `SpatialWorld.begin` → `preview` → `restore` inside one EDIT.
- `motor.ts` also has `ask()` (awaited `editWorld`) and `stopFrames()` (a World that ends).
- `tap.ts`, `hud.ts` (wordless icon buttons and intro), `ghost.ts` (ghost-hand hints),
  `sound.ts` (Web Audio), `draw.ts` (faces, particles).
- Round 4: `stage.ts` (`shell()`: camera + pinch + trail + HUD, the boilerplate every page copied),
  `page.ts` (this page's `site.ts` entry and its one accent), `neon.ts` (the look, all final-beast
  surfaces/patterns), `fx.ts` (breathe, glitch, trail).

The gaps are in [FRICTION.md](FRICTION.md).

## Build, verify, deploy

```sh
bun install
bun run catalog          # → CATALOG.md + catalog/catalog.json (what final-beast offers, what we use)
bun run build            # → docs/: every page in src/site.ts + the generated hub, relative paths
bun run verify           # typecheck + catalog --check + build + final-beast's own verify (vendored copy)
node tools/shots.mjs r4  # headless Chrome proofs + screenshots → /workspace/troy-2-shots
                         # (every refusal seen in play is recorded in catalog/evidence.json)
```

**GitHub Pages:** serve the **`docs/`** folder of the default branch (Settings → Pages → Deploy from a
branch → `main` / `/docs`). Everything uses relative paths, so it works under `/<repo>/`.

## Layout

```
src/site.ts          the ONE declarative list of pages (id, dir, kind, law, accent, glyphs)
src/engine.ts        the one import door into vendor/final-beast
src/kit/             shared glue, all calling final-beast (stage, neon, fx, camera, motor, feel, …)
src/style/           design tokens (tokens.ts) + troy.css (page chrome) + hub.css
src/teams/           parade/ caravan/ nest/ divis/  — main.ts (+ parts.ts, divis glyphs.ts)
src/worlds/          mix/ beast/  — the teams meeting in one World
src/map/             the live catalog map (reads catalog/catalog.json)
tools/               build.ts (generates page HTML + hub from site.ts), catalog.ts, shots*.mjs,
                     verify-final-beast.ts
catalog/             catalog.json (generated), evidence.json (refusals seen in play)
CATALOG.md           generated
vendor/final-beast/  unmodified engine snapshot (+ vendor/final-beast.sha256)
docs/                built site for GitHub Pages
```

## Round 4: structure from final-beast, and a cyber skin

- **One definition, generated pages.** `src/site.ts` lists every page; `tools/build.ts` writes each
  page's HTML (title, favicon, tokens, accent) and the hub from it. No per-page `index.html` exists.
  `kit/stage.ts` replaces the shell every `play()` copied.
- **The catalog** (above) lists every export, its members (methods, reasons, variants, keys), its uses
  by file:line and page, what is unused or partly used, kit wrappers, hand-rolled parallels (raw
  pointer handlers, hand-drawn `Graphics`) and same-name helpers.
- **The Map** (`/map/`): one angular tile per export, grouped by module (laid out with `repeat(grid)`
  and `linear`, column count chosen by the screen's shape), lit by status; member ticks lit when used;
  pips in each page's accent. Tap a page hexagon: wires find every export it uses. Tap a tile: wires
  find its pages. Taps never move the camera.
- **Design system** (`src/style/tokens.ts`): void base, neon acid / magenta / devil red / cyan /
  amber / violet, mono type, one accent per page (from `site.ts`). In the World every line is a
  final-beast `surface` (halo + core), floors are `pattern` textures from `makeTextureAssets`
  (grid with accent crosses, scanlines), frames are `rectContour`/chamfer contours, repaints use
  `paintSurface`. CSS only styles the HTML chrome (angular buttons, boot-screen intro, hub).
- **Active:** idle breath (faces, area frames), stepped RGB glitch on every refusal (the art, never
  the solver's node), a neon comet on grab (`space.hit` → `space.anchor` → `space.point`,
  repainted with `paintSurface`).
- **Less clutter:** HUD down to home / ↩ / ⤢ / sound (+ the page's one action), fading after 3 s of
  quiet; flowers, houses, clouds, cacti, palms and pines became sparse neon signs.
- **Divis** are neon glyph monsters (`teams/divis/glyphs.ts`) after the Drive "Seven Monsters" sheet:
  geometric, no hands or legs, one colour each (LODiVi red, TiDivi blue, DeDiVi purple, oDivi orange,
  ODiVi green, cudivi teal, De beige, DiViS magenta), each with its play feature as the animated part.
  Nima's art stays in `src/teams/divis/art/` as the source. Open source conflicts are unchanged.

## Round 5: the improved engine (`9023e16`)

Vendored unmodified `nalpr/final-beast@9023e16` (112-file checksum; Rapier is not vendored). Two API
breaks in our kit were fixed so every existing page still runs:

- `kit/gesture.ts` now sends `RELEASE` with `tapCandidate` (still press, same 16px threshold as `onTap`).
- `kit/peek.ts` treats `SpatialWorld.begin` as a preview *or* a `PathRejected` / `AttachmentRejected`.

The first catalog regen counted demo modules (`worlds.ts`, garden scenes) and reported 365 exports
(31 used · 10 partly · 324 unused). Those demos are now filtered out, same as proofs and tests.

### Round 5.2 — Troy 3 patterns, still four teams

Applied where they pay off, without turning the pages into a copy of Troy 3:

- **Lenses and exact Return.** `kit/camera.ts` reads and writes `LiveWorld.camera` (`Lens`). Approach,
  Fit and Focus still ease (settle on arrival). Return writes the remembered Lens exactly and does
  not settle. Tweens and post-zoom Approach run on `live.onFrame` / `live.onZoom`. Fit uses the
  CameraPort viewport minus 120px of chrome. `kit/live.ts` is adopted in `boot` once the session is
  `ready: "free"`, and dropped when the World stops (Beast wake starts a fresh boot).
- **Refusal → feeling → advice.** `kit/feel.ts` now also feels `PathRejected` and `WorldRejected`
  reasons, and shows a short auto-hiding advice toast from the reason head (`advise`).
- **`chooseSnap` guides** on the Caravan yard (enter 90, leave 140, guides at cell centres). Park
  latches the snapped cell.
- **Finger-sized hit areas.** `kit/hit.ts` `finger(node, r=46)` sets a Circle hitArea; Caravan's
  hitch and unhitch use it.
- **Catalog door.** `tools/catalog.ts` fails if `src/engine.ts` exports an unused name. AlignmentAxis,
  grabFeedback and Viewport were dropped from the door because nothing in `src/` imported them.
  Current totals: **284 exports · 35 used · 10 partly · 239 unused**.
- **A tap still never navigates.** Phone-first fit and exact Return are preserved.

### Round 5.3 — saves, facts, more snap and finger hits

- **Document-shaped mute.** The only ad-hoc save (`troy2-muted` in localStorage) now lives in a
  `prefs` World document. `kit/vault.ts` loads it with `prepareRestore` (corrupt or foreign text is
  refused whole; the default unmuted document stays) and migrates the legacy key.
- **Wins from occupancy facts.** Divis's ring cheer reads `gridOccupancy.ownerAt` (each instinct
  column owned by that instinct), not a UI flag.
- **`chooseSnap` on the Divis ring and shelf**, with the same latch as the Caravan yard.
- **Finger-sized hits** on Divis cards and prints, Nest puffs, Parade musicians and friends, and Mix
  riders. `finger()` keeps a tall rectangle and only grows it if the shorter span is under 2×r.
- Feelings and advice for the rest of `CompositionRejected` (`member`, `foreign`, `derived`, `cycle`,
  `domain`) and for Divis's `role` refusal.

Catalog after this increment: **284 exports · 38 used · 12 partly · 234 unused**.

Not applied, on purpose: a full headless `WorldExecution` rewrite of the four teams (they stay
Pixi-native; that would copy Troy 3). `SpatialWorld.group` / `extract` / `separate` do not replace
the remove-and-twin unhitch (there is still no detach, and reparenting a rider would inherit the
wagon's roll). `construction-operation` and `story-machine` need document-authored worlds or would
add a mini-game.
