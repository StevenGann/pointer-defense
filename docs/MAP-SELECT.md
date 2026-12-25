# Map selection

Status: shipped. Owner: Guppy. Written 2026-11-20. Queue position 3.

Pressing **Play** opens the map gallery today (`main.ts`, `openMaps`): one card per campaign roster
map — eight of the seventeen authored maps in `src/core/levels.ts` — gated by the player's highest
survived wave. The pre-spec path (`doPlay` → `startRun(DEFAULT_LEVEL)`) is gone, so the editor or a
seed is no longer the only way to reach the other maps.

## What ships

A new `maps` screen between the main menu and a run.

- **Play** opens the gallery instead of starting a run. **Continue** still resumes a saved run and does
  not go near the gallery. **Daily** and **Editor** keep their own entry points.
- The gallery is a grid of cards, one per entry in `ROSTER` (the eight campaign maps), in `ROSTER`
  order.
- Each card: a thumbnail, the map's name through `t('level.<id>.name')`, and one line of history from
  the profile — best wave reached on this map, or `Not played` when there is none.
- Click or `Enter` starts the chosen map with `startRun(level, 'play')`. Use Main Menu or `Esc` to return to the menu.
- Arrow keys move focus by grid position; `Home`/`End` jump to the first and last card.

## Thumbnails are generated from the map data

No art files. A thumbnail is drawn from the same `Level` the run will use, so it cannot drift from
the map it advertises.

- `levelThumbnail(level)` in `src/core/thumb.ts` returns a small description: for each of the 20×12
  tiles, whether it is wall, route, spawn, exit, open or no-build. Pure, deterministic, no Pixi.
- Route tiles come from the existing pathfield over the level's own walls, not from a second
  pathfinder. A level with authored `routes` uses those tiles.
- The view rasterises that description once per level into a cached `Texture` at 6 px a cell (120×72),
  keyed by level id. It is created on first use and reused; the gallery draw path allocates nothing
  per frame.
- Wall cells are `PAL` dark, route cells a mid tone, open floor the panel background, spawn and exit
  two small markers in their existing board colours. The thumbnail is read-only: it does not spawn
  entities or mutate the level.

## Layout

Cards inside the existing menu client area — no new window size, so the gallery inherits the chrome,
the title bar and the RTL mirroring that already work.

- Card 196×146, gap 12, thumbnail 120×72 at the top, name at 13 px below it, history at 11 px beneath
  that. Focused card draws the same 2 px focus ring the menu buttons use.
- **Three columns, always.** The column count does not follow the window width or the number of maps,
  so a map keeps the same grid position as more maps ship. Growth is answered by scrolling, not by
  shrinking cards or widening the grid.
- **The gallery scrolls vertically.** Visible rows are `floor((viewH + MAP_CARD_GAP) / (MAP_CARD_H +
  MAP_CARD_GAP))`; when the shipped maps exceed that, a proportional scrollbar appears on the right
  edge (the left edge in RTL), reusing the list-scrollbar geometry already in `chrome.ts`. The bar is
  present only while it is needed: six maps fit in two rows, ten need four.
- Scroll input: the wheel moves one row per notch, the thumb drags, a click on the track pages, and
  `PageUp`/`PageDown` page. Moving focus with the arrow keys scrolls the grid just enough to keep the
  focused card fully visible. `Home`/`End` still jump focus to the first and last card.
- Cards are clipped to the view: a partly visible row shows its top edge only, and no name or history
  line draws outside the view.
- Scroll position is view state. It is not persisted, is not part of a run, and never changes which map
  `Enter` starts.
- The grid is built from `direction.ts`: in RTL the cards run right to left, and arrow keys follow the
  visual order rather than the array order. Nothing else mirrors — the scrollbar moves to the left edge
  and the wheel direction is unchanged.
- Names come from the existing catalogue; the two new labels are `shell.maps.title` and
  `shell.maps.best` (`Best: wave {n}` / `Not played`). All seven locales get draft strings.
- If the profile has no runs, every card says `Not played`; the gallery never hides a map.

## Selection is remembered, not enforced

`pd.map.v1` stores the last map started from the gallery, and the gallery opens with focus on it. A
map is selected *and* unlocked: the first campaign map is always open, and each later one opens once
the player's highest survived wave reaches its `ROSTER` gate (`unlockedCount(profile.runs)`). A locked
card stays visible but is not selectable, so the gallery carries a lock state the original spec
explicitly avoided — progression, not difficulty, is the gate.

## Tests

- Every level produces a thumbnail; two different levels never produce the same cell description.
- The description is stable across calls and across a reload (it is derived, not drawn).
- The gallery fits the client area with six cards at 1280×720 in all seven locales: no card overlaps
  its neighbour, no name or history line overflows its card.
- Scroll geometry is pure and testable at any count: six maps produce no scrollbar and no overflow;
  ten maps at three columns produce four rows, a scrollbar, and a `scrollMax` of one row at 1280×720.
  `Home`/`End` and arrow-key focus reach every card at both ends of the scroll.
- A card that is scrolled out of view is not hit-testable, and the card at the top of the view is
  reported at the right index after a scroll.
- Keyboard focus order matches visual order in both directions, and `Enter` on a focused card starts
  that level's run (asserted on the `startRun` argument, not on a screenshot).
- `Esc` from the gallery returns to the menu; `Play` from the menu reaches the gallery and does not
  start a run.

## Not in scope

- Previews that animate, minimaps during a run, or a map editor entry in the gallery.
- Unlocks, stars, difficulty tiers, or a second page of cards.
