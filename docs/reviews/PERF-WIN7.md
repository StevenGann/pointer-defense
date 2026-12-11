# Performance pass — Windows 7 (Aero) theme

Branch `perf/win7`. The measured defect: the Aero theme costs ~416 ms of CPU task time per frame at
640×360 versus ~70 ms for Windows 95, i.e. ~7× per frame. Script time is negligible in both, so the
cost is geometry and fill-rate in the view layer, not JavaScript logic.

## Cause

Two independent causes, both in the Aero drawing path.

1. **The window chrome is redrawn every frame.** `ChromeView.draw` (`src/view/chrome.ts:887`) runs
   from the render loop, begins with `g.clear()` and repaints the whole window. The Aero desktop is
   already cached on a size key (`src/view/chrome.ts:855`), but the chrome is not. For Aero the redraw
   is `drawAeroMainWindow` (`src/view/skins/aero7.ts:273`), whose `glassSheet` (`:162`) fills the
   window as up to 96 vertical translucent bands, each spanning the window's full height, plus
   `glassStreaks`, `glassBorders`, `glassShadow` — tens of millions of blended pixels per second at a
   large window.

2. **Every gradient face is drawn one pixel row at a time.** `fillRows` (`src/view/skins/aero7.ts:117`)
   loops `for (let y = 0; y < h; y++)` and emits a 1 px `rect().fill()` per row. Every Aero button,
   field, caption button and HUD surface goes through it (`aeroFace` → `fillRows`), and the HUD
   redraws with `g.clear()` every frame (`src/view/hud.ts:864`). A 24 px button costs 24 filled rects
   every frame for what is a linear ramp between four stops.

## Changes

### A. Skip the chrome redraw when nothing changed

`ChromeView` now stores `private chromeKey` (`src/view/chrome.ts:797`) and computes a key over every
input `draw` reads (`chromeCacheKey`, `src/view/chrome.ts:849`). `draw` returns before `clear()` when
the key matches the previous frame's (`src/view/chrome.ts:887-889`).

The exact key, joined with `|` in this order:

1. `CHROME` — the chrome style (the dispatch `draw` branches on).
2. `SKIN.id` — the theme id (today bijective with `CHROME`, kept so a future theme sharing a chrome
   style still invalidates; also covers `PAL`, `CAPTION_FONT`, `CAPTION_SHADOW` and the metrics, which
   only change with the theme).
3. `isRtl() ? '1' : '0'` — RTL.
4. `gallery ? '1' : '0'` — the gallery flag.
5. `hoverMenu` — the hovered menu word index.
6. `hoverTitle ?? ''` — the hovered caption button (`help`/`min`/`max`/`close` or empty).
7. `this.titleText.text` — the title string.
8. `menuItems().map((m) => m.name).join(',')` — the menu words, so the Konami gate adding the
   "Cheats" word at runtime invalidates the cache (it changes the count and the layout).
9. The caption icon state — `f:<uid>` for the favicon, `a:<uid>` for the arrow glyph, else `none` —
   so the icon updates when the favicon or the art loader finishes (or a DPR change re-rasterises it)
   without another input changing.
10–19. The rects `draw` reads, each as `x,y,w,h`: `window`, `title`, `menu`, `client`, `leftPanel`,
   `boardCol`, `rightPanel`, `status`, `statusPanes.left`, `statusPanes.middle`, `statusPanes.speed`.

### B. Quantise `fillRows`

`fillRows` (`src/view/skins/aero7.ts:117`) now draws the ramp as a few tall bands instead of one rect
per row: `step = max(1, round(h / 8))`, each band `step` px tall sampled at its midpoint, with the
first and last row drawn exactly so the top and bottom edges keep their colour (`:130-136`). The
colour stops and the corner-inset maths are unchanged; only the number of primitives drops. A face
becomes ~10 rects regardless of height (a 24 px button: 24 → 10), and faces ≤ 8 px tall are still
drawn exactly (step 1). This is Aero-only by construction — `fillRows` lives in `aero7.ts`.

### C. Reduce the glass band count

`glassSheet` (`src/view/skins/aero7.ts:174`) now uses a fixed `n = 10` bands instead of
`clamp(ceil(inner / 14), 2, 96)`. The corner-band and edge handling below are untouched; the
`white`/`black` interpolation over `t` is unchanged, so the three stops (white 0.4 at the left, black
0.1 at the centre, white 0.2 at the right, each × 0.6) still land where `docs/THEMES-5.md` specifies.

## Could not verify

I cannot run a browser in this pass, so the frame-time measurement (CDP `Performance.getMetrics`,
`TaskDuration` ÷ frames) is not reproduced here. The orchestrator should re-measure Aero vs Win95.
What I could verify:

- `npx tsc --noEmit` — clean.
- `npm run -s smoke` — PASS, 5360 `ok` lines, no FAIL.
- `npm run -s i18n:check` — OK.
- `npm run -s maps:check` — OK (18 files match).

Visual parity was not pixel-checked; the gradient stops and geometry are unchanged, but the smaller
band counts in B and C are approximations and should be eyeballed once in a real browser.

## Risk in the cache key going stale

The key is exhaustive for the inputs `draw` reads today. The risk is a future edit that reads a new
input inside `draw` without adding it to `chromeCacheKey` — the symptom is a stale hover state, a
title that never updates, or a control that stays lit. The three easiest to miss are:

- The icon state (item 9). The favicon and the `arrow-left` art load asynchronously and re-rasterise
  on a DPR change; if a future change drops the `uid` from the key, the caption icon freezes until
  another input happens to change.
- The menu words (item 8). `syncMenuTexts` only rebuilds when the count changes, so a change to the
  menu *structure* (not just a string) must invalidate the key or the menu bar draws stale.
- `textWidth` is not in the key. It only varies with the font stack or a title/menu string, both of
  which are covered by items 7–8 and by the full-view rebuild on a theme font load
  (`rebuildChromeAndView` in `src/main.ts`), but a future locale or font change that does not rebuild
  the view and does not change the title string would not redraw.

The HUD is deliberately not restructured: if change A alone leaves the in-run case slow, that is a
report-to-orchestrator item, not a code change here. B addresses the HUD's per-frame face cost
(`aeroFace` → `fillRows`) without touching its draw order.

---

## Orchestrator addendum — the measured cause was rasterisation, not draw calls

A + B + C were measured in a real browser against the pre-fix build: Aero went from **418.8 ms to
389.9 ms** a frame, 7 %, not the win the analysis predicted. Script time fell from 0.13 s to 0.03 s
over eight seconds — the JS work was gone and the cost had not moved. The scene was being
**rasterised**, not rebuilt.

Deleting the desktop backdrop from the draw path took the same frame to **124.5 ms**, so ~275 ms of
the 400 was the backdrop alone: `drawAeroBackdrop` paints 24 concentric translucent discs, each
covering most of the viewport, plus a full-height banded ramp. Its geometry was cached on a size key,
but Pixi still re-blended every one of those pixels each frame.

Two more changes, both in `src/view/chrome.ts`:

- **The backdrop is baked into a texture.** After drawing it, `backdrop.cacheAsTexture()` renders it
  once; the cache is dropped with `cacheAsTexture(false)` before a re-bake, which happens only when
  the size or theme key changes.
- **The window chrome is baked the same way.** The chrome cache key already exists, so the frame is
  re-baked only when something it draws changed; otherwise every frame blits one textured quad. Text
  lives in `glyphs`, outside the cache, so it stays live.

Same harness (`?quality=full`, 640×360, CDP `TaskDuration`, 8 s window):

| case | before | after |
|---|---|---|
| menu, Windows 95 | 69.7 ms | 55.8 ms |
| menu, Windows 7 | 418.8 ms | **69.2 ms** |
| in-run, Windows 95 | 60.1 ms | 42.4 ms |
| in-run, Windows 7 | 425.3 ms | **81.1 ms** |

Visual parity at 1280×720 on the menu, win7 before vs after: mean absolute channel difference
**0.07/255**, with 0.15 % of pixels differing by more than 8, confined to the title-bar band. The
remaining in-run gap (~39 ms) is the HUD redrawing its Aero faces every frame — the next lever if it
ever matters.
