# Frame budget: the wave-stacking cliff

Stacked waves stress both simulation and drawing. Measure with towers in place. The early
measurements below used few towers and missed the targeting cost later measured in §6.

## What the numbers say

- Simulation with few towers measured 0.18 ms/tick at 800 enemies and 0.45 ms/tick at 984.
- Game JS per frame at 800 enemies: board 0.38 ms, effects 0.02 ms, HUD 0.94 ms. Not the problem.
- Frame time collapses when the viewport shrinks (1280×720 → 480×270 took a 6× slower software
  renderer from 175 ms to 30 ms). The cost is **pixels and draw submissions**, not logic.

So the work is: submit fewer pixels and fewer draw calls, and stop redrawing what has not changed.

## 1. A frame-time governor (adaptive quality)

A pure state machine, `src/core/quality.ts`:

```ts
export type QualityLevel = 'full' | 'no-shadows' | 'lean';
export function nextQuality(current: QualityLevel, frameMs: number, samples: number): QualityLevel
```

- Frame time is sampled as an exponential moving average over 30 frames (one frame is noise).
- Above **22 ms** for that window, step down one level: `full → no-shadows → lean`.
- Below **17.5 ms** for 120 frames, step back up one level. The asymmetry (fast down, slow up) stops
  it oscillating at the boundary.
- `no-shadows` skips the shadow sprite for every enemy except bosses and the Carrier.
- `lean` additionally skips tower auras, wrenches and the frame-motion of the tip marquee.
- The governor never changes the simulation, only what is drawn. A run's outcome cannot depend on it.
- `?quality=full` pins the level for comparison; the HUD status bar shows `Q: lean` when the level is
  below full, in the same slot as the speed indicator.

## 2. Stop redrawing static layers

- The board, HUD and main menu share `viewRoutes(state)`. Each field rebuild replaces the
  distance fields and invalidates the paths. The board also redraws when its geometry or grid changes.
- The build palette retains its button graphics until prices, affordability, selection, layout,
  language, theme, hover or the onboarding pulse changes.
- High-density canvases use quarter steps above 1x when native resolution would exceed 2560 × 1440
  pixels in total. Native 1x displays retain their full resolution. This limits multisampling cost.
- **Health bars**: a bar is drawn only for an enemy that has taken damage (`hp < maxHp`), for a shield
  or a boss. Full-health enemies get nothing, which is most of the board in the first seconds of a
  wave.
- **Tower range overlays** already redraw only while hovered; leave them.

## 3. Submit fewer sprites

- **Shadows**: drawn for every enemy in `full`, bosses/Carrier only in `no-shadows`, none in `lean`.
- **Damage numbers** (`numbers.ts`): cap the number of live floaters at 40, oldest dropped first.
  Under a stacked wave the cap is what keeps the text layer from becoming the largest thing on
  screen.

## 4. Renderer settings

- `antialias: false` on the Pixi application. This is a pixel-art UI with vector art that is already
  rendered at device resolution; MSAA buys nothing visible here and costs fill rate on every pixel
  the game draws. Keep `resolution: devicePixelRatio` (crisp text matters more than MSAA).
- Nothing else about the renderer changes.

## 5. Dev instrumentation (kept, off by default)

- `?prof=1` accumulates per-stage draw timings into `window.__perf` (`board`, `effects`, `numbers`,
  `hud`, …), each `{sum, max, n}`.
- `?hide=route,shadows,enemies,fx` skips those layers, for bisecting a regression.
- `?fps=1` draws a frame-time readout in the HUD status bar (`16.7 ms · 60/s · Q: full`).
- None of these cost anything when the parameters are absent: the checks run once at boot.

## 5a. The Debug HUD (Cheats → Debug HUD)

A player-facing readout for reports that arrive without a debugger attached, which is every report
from a packaged build. It is persisted in the profile because the restarts it is used to compare are
exactly what would otherwise clear it, and it is off unless asked for — hidden, it costs one call
per frame that returns immediately.

```
fps 59.4  frame 16.8ms  p95 17.2  max 24.1
js 1.9ms  sim 0.4  draw 1.5
renderer webgl  ANGLE (NVIDIA, GeForce RTX 4080 …)
screen 1600x900  dpr 1.00  ui 1  cell 74
quality full  sprites 412  textures 186  heap 84 MB
```

Reading it:

- **`fps` and `frame`** — smoothed rate and the mean rAF interval over the last 120 frames. When
  this is bad but `js` is small, the game is not the problem: the renderer or the compositor is.
- **`js`** — wall time inside the ticker, everything the game computes and submits. **`sim`** is the
  tick alone, and **`draw`** is `js - sim`.
- **`renderer`** — `webgl` and a real GPU string is the healthy case. `canvas`, `webgpu`, or a
  **SwiftShader** / `llvmpipe` / `Microsoft Basic Render Driver` string means the GPU is not being
  used, which is the single most common cause of "the packaged build is laggy while the browser is
  fine" — Electron and Android WebView both fall back when hardware acceleration is blocked.
- **`quality`** — the governor's current level (`full`, `reduced`, `minimal`). If it reads `minimal`
  on capable hardware, the governor is reacting to a slow compositor, not to heavy scenes.
- **`sprites` / `textures` / `heap`** — sprite count in the stage, live GPU textures (a number that
  climbs without bound is a texture leak, e.g. a `cacheAsTexture` that is never released), and the
  JS heap where the engine exposes it (Chromium does; Firefox does not).

## Tests

1. The governor steps down above 22 ms after 30 samples, steps up below 17.5 ms after 120, and never
   oscillates on an alternating 21/15 ms sequence.
2. A pinned level (`?quality=full`) never changes.
3. The route key changes on a tower placement and does not change across ticks with no building.
4. Health bars are drawn for damaged enemies and bosses, not for full-health grunts.
5. The damage-number cap keeps the newest 40.
6. A 900-tick determinism hash with the governor pinned to `lean` equals the one at `full`.

## 6. Correction, 2026-12-07: the simulation was the cliff once towers were on the board

The numbers at the top of this file were taken with few towers. Measured again with 43 towers
(Intel Arc 140T, Edge 158, 1250 x 625 CSS px, frame rate uncapped, `?quality=full`):

| Scene | Before | After |
|---|---|---|
| Sim, 800 enemies, no pop-ups | 39.1 ms/tick | 0.68 ms/tick |
| Sim, 800 enemies, 100 of them pop-ups | 20.5 ms/tick | 3.3 ms/tick |
| Sim, 300 enemies | 2.38 ms/tick | 0.69 ms/tick |
| Frame, 800 enemies | 263 to 269 ms | 8.6 to 8.8 ms |
| Frame, 300 enemies | 11 to 81 ms | 3.9 to 4.4 ms |
| `renderer.render`, 800 enemies | 10.7 ms | 4.5 ms |

- **Cause.** `shieldedByPopup` scanned the whole enemy list, and it runs once per enemy per tower per
  tick. Targeting was O(towers x enemies^2). The fix keeps a list of the pop-ups and rebuilds it only
  when the enemy array grows or is replaced. A state hash over 300 ticks is identical before and after.
- **Why 300 enemies gave 11 ms or 81 ms.** `step` runs up to 15 ticks to catch up after a slow frame.
  Once a frame ran long, every later frame had more ticks to run. The frame time had two stable
  values and a hitch moved it from the low one to the high one.
- **Health arcs.** With the sim fixed, about 30 % of the CPU time at 800 enemies was Pixi building
  arc strokes again each frame. An arc is now one sprite from a 32-step atlas (one atlas per enemy
  size, same 2 px stroke), tinted with the health colour. Bosses keep their bar.
- **Fill rate.** A 2x backing store cost nothing measurable on this GPU (16.8 ms against 17.6 ms),
  so the frame was CPU-bound, not pixel-bound. A weaker GPU can differ; that is not measured.
- **§4 is out of date.** The renderer runs with `antialias: true` (docs/THEMES-3.md, 'Caption
  buttons, measured'). The cost of MSAA has not been measured since.

## Reproducing the targeting workload

Run `node scripts/bench-targeting.mjs` on both revisions with the same Node version and hardware.
The script calls 60 waves early, advances 300 ticks, then times 180 ticks per sample. It reports the
median of nine samples and hashes the final save and accumulated events from the last sample.
Compare the counts and hash first. A changed workload or combat outcome can change timing.

Testing range before pop-up coverage in `towerCandidates` reduced the median from 1.55 to
1.07 ms/tick on Node 24.22.3 with 35 guns and 886 enemies at the end. Both runs produced the
same digest. These figures cover the entire simulation tick and exclude browser rendering.
