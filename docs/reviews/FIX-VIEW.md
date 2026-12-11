# Fix pass — view, input and rendering

Branch `fix/view`. The seven findings from `.scratch/REVIEW.md` were each re-checked against the
code before any change; every one held. Findings are reported individually below.

I could not visually verify the render — no browser is available in this run. Geometry changes are
verified by computation and by the smoke suite's assertions; the V1 scaling is verified by computing
the CSS values at each scale step.

## Per finding

### V1 — HTML text-input overlays ignore `uiScale` — changed

Held. `root.scale.set(effectiveScale())` scales the whole stage, but the three invisible `<input>`
overlays were positioned at raw logical coordinates (`searchInput`, `loadInput`, `nameInput`).

Fixed at the root with one helper in `src/main.ts`:

- `applyOverlayRect(input, rect, fontSize, padX)` converts a logical rect to CSS pixels by multiplying
  `x`, `y`, `w`, `h`, `font-size` and the horizontal padding all by `effectiveScale()`.
- All three call sites now go through it, so a fourth overlay cannot reintroduce the bug.

Computed values (a field at logical `{x:200, y:100, w:300, h:24}`, body font 13 px, 4 px pad):

| scale | left | top | width | height | font | pad |
|-------|------|-----|-------|--------|------|-----|
| 100%  | 200  | 100 | 300   | 24     | 13px | 4px |
| 125%  | 250  | 125 | 375   | 30     | 16.25px | 5px |
| 150%  | 300  | 150 | 450   | 36     | 19.5px | 6px |
| 200%  | 400  | 200 | 600   | 48     | 26px | 8px |

### V2 — Help nav-tab hit rects disagree with the drawn tabs — changed

Held. In the non-overflow (default) case `computeHelpNavTabs` returned equal thirds while the draw
path used `computeTabStrip`'s measured widths.

Fixed by deleting the duplicate layout:

- `computeHelpNavTabs` now delegates the non-overflow case to `computeTabStrip` (the same measured
  `textWidth(label, body) + 22` layout, 2 px apart).
- The draw path no longer branches between `drawTabStrip` and the fitted rects; the tab chrome and the
  label text both read `hl.navTabs[i].rect`, so hit, label and chrome derive from one layout.
- The overflow ("wide typeface") path is unchanged.

### V3 + V4 — scrollbars draw but do not respond; geometry hand-copied — changed (V4 first)

Both held.

**V4** — one thumb-layout function, `computeScrollThumb(track, arrow, visible, total, scroll,
maxScroll)` in `src/view/chrome.ts`, with a single `SCROLL_THUMB_MIN` (14 px). It routes the thumb
rect for every caller that used to hand-copy it:

- `computeListView` (chrome.ts), `mapGridMetrics` (mapSelect.ts), `computeRecordsLayout`
  (records.ts), `computeHelpScroll` (help.ts), `computeAchievementGrid` (dialog.ts),
  `computeMapLibrary` (mapLibrary.ts), `computeMenuNews` (menuScreen.ts).

The skin's scrollbar draw was also routed through it, in `src/view/skins/bevel95.ts` only:
`drawBevelScrollbar` and `drawBoxScrollbar` now call `computeScrollThumb` and read the shared arrow
length from `scrollArrowLen`. No other skin file was touched.

Two deliberate consequences, both already implied by the documented skin contract
(docs/THEMES-3.md §"Wells, scroll arrows and dialog hover"):

- The minimum thumb height is now one value (14 px) instead of 14/18/10.
- `drawBevelScrollbar` no longer draws arrow caps: the bevel era's `scrollArrowLen` is 0, so the
  Win95 list-view scrollbar (Global Upgrades / Restore specs) now matches every other bevel scrollbar.
  Luna, Aero and System 7 keep their arrow caps through their own skins.

**V3** — a shared hit-test + drag pair in `src/view/chrome.ts`
(`scrollbarHitAt`, `scrollFromThumbY`), plus a small wiring helper in `src/main.ts`
(`scrollbarDown`, `applyScrollStep`, `scrollbarDragMove`). The map gallery's existing behaviour is the
reference: thumb drag, arrow click steps one unit, track click pages toward the click. Wired into:

- Records — both the run screen (`recordsPointerDown`) and the menu screen pointer handler.
- Help (`helpPointerDown`).
- Achievements (`achievementPointerDown`).
- Global Upgrades (`upgradesPointerDown`).
- Map Library — editor pointer handler.
- News — menu pointer handler (its thin 3 px bar has no arrows, so its arrow length is 0).

Thumb dragging is driven by the run screen's `MouseController` (`scrollThumbMove` / `scrollThumbUp`
callbacks) and by `main.ts`'s own pointer handlers for the menu/editor screens. The map gallery's
`mapsScrollForThumbY` now delegates to the shared `scrollFromThumbY`.

Smoke checks were added for the thumb geometry (content taller than the track, content that fits,
arrow-cap insets, hit-testing and drag mapping) — the "ok" count rose from 5338 to 5350.

Note (not a bug, a consequence of sharing one geometry): the News panel's thumb is now inset 1 px
within its 3 px track, as every other scrollbar's thumb is; its full track remains clickable for
paging.

### V5 — dialog width estimated from string length — changed

Held. `computeDialog` used `title.length * 8` and `row.text.length * 7`, which under-sizes wide-script
(CJK) text. It now measures with `textWidth` (the same helper the menu uses): the title at body size
bold, each row at body size.

### V6 — thumbnail textures not destroyed on theme switch — changed

Held. `clearThumbCache()` cleared the map without destroying the `Texture` objects. It now destroys
each texture before clearing.

### V7 — dead export — changed

Held. `menuBarWordAt` (menuScreen.ts) was exported, imported nowhere, and used a hard-coded 36 px per
word. Deleted; not wired up, per the task (the menu bar already hit-tests with measured rects).

## Gate output

```
npx tsc --noEmit        → clean (exit 0)
npm run -s smoke        → PASS; 5350 "ok" lines, 0 "FAIL" (baseline was 5338)
npm run -s i18n:check   → i18n:check OK
npm run -s maps:check   → maps:check OK (18 files match)
```

## Noticed but not fixed

- **System 7 arrow/documentation mismatch.** `docs/THEMES-2.md` describes the `rule` style as "no
  arrows anywhere", but `system7.ts`'s skin reports `scrollArrowLen = track.w` and its standalone
  scrollbar draws arrow boxes. That is inside `src/view/skins/system7.ts`, which the task places out
  of scope, and its draw and hit length are self-consistent.
- **Luna/Aero/System 7 standalone scrollbar draw still recomputes its own thumb.** `drawLunaScrollbar`,
  `drawAeroScrollbar` and `drawSystem7Scrollbar` live in their own skin files and were not touched;
  their thumb formula already matches `computeScrollThumb` (arrow = `scrollArrowLen`) for the tall
  list views that use them. Only the bevel/box functions in `bevel95.ts` carried the drift.
