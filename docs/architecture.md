# Architecture

## Stack

| Piece | Choice | Why |
|---|---|---|
| Language | TypeScript, strict | the game is state and numbers |
| Bundler | Vite | fast dev server, static output for Pages |
| Renderer | PixiJS v8 | WebGL/WebGPU, SVG art rasterised to sprites + vector Graphics API |
| Hosting | GitHub Pages | static, free, one workflow |

There is no server. The game is a single page that runs entirely in the browser, and any persistence
is `localStorage`.

## Layout

```
src/
  main.ts          boot: create the app, mount the scenes
  style.css        body and canvas only; the chrome is drawn in Pixi
  core/            pure game logic, no rendering
    grid.ts        tiles and buildability
    pathfield.ts   the distance fields (weighted Dijkstra) and stepToward
    levels.ts      the official levels, decoded from share codes
    levelCore.ts   the level model and its validation
    officialMaps.ts the PD2. share codes for the seventeen authored maps
    roster.ts      the eight-map campaign roster and its unlock gates
    codec.ts       the PD2. share-code format
    waves.ts       wave definitions and spawn scheduling
    surges.ts      themed-wave (surge) planning
    enemies.ts     enemy and boss types and stats
    towers.ts      tower types, branches and stats
    projectiles.ts shells and missiles
    economy.ts     salvage, costs, kill attribution
    pointer.ts     the cursor's damage profile, overclock ladder, crits and the mark
    synergy.ts     the synergy rules and cluster layout
    tree.ts        the Restore (spec) tree
    upgrades.ts    the per-run Global Upgrades
    achievements.ts the achievement catalog
    daily.ts       the daily challenge
    ads.ts         the desktop ads
    cheats.ts      the cheats gate
    runs.ts        the run records
    runsave.ts     the in-progress run save
    save.ts        the profile, specs and settings
    state.ts       the run state and its reducers
    editor.ts, editorstore.ts, mapSave.ts the map editor
  view/
    board.ts       draws the grid, towers, enemies
    chrome.ts      the window chrome; dispatches the five themes (win95, winxp, win7, dos, macos7)
    hud.ts         money, wave, pointer stage
    help.ts, menu.ts, records.ts, restore.ts, upgrades.ts, editor.ts, tooltip.ts, ad.ts,
    effects.ts, skins/ the other view modules
  input/
    mouse.ts       clicks, placement, targeting
    escape.ts      the Escape handler
```

`core/` never imports from `view/`. The simulation is driven by a fixed timestep so the game behaves
the same at any frame rate, which matters because a clicker's numbers are sensitive to time.

## Rules for the code

- **Fixed art is SVG.** Enemies, towers, branch marks and the board are SVG files rasterised to
  sprites (see `public/art/README.md`); runtime effects are Pixi `Graphics` calls or a `Text`.
- **No HTML UI.** The page is a canvas host. Windows, buttons and panels are drawn in Pixi so that
  the whole game is one coordinate space and one render loop.
- **Fixed timestep, 60 Hz.** Rendering interpolates. Never advance the simulation with `deltaTime`.
- **Data, not code, for content.** Tower and enemy stats live in tables so balance is editing, not
  refactoring.

## Deployment

`.github/workflows/deploy.yml` builds on push to `main` and publishes `dist/` to GitHub Pages using
the official Pages actions. No secrets are required; the workflow uses the repository's own token.

Project site URL: `https://stevengann.github.io/pointer-defense/`, so Vite's `base` must stay
`/pointer-defense/`.
