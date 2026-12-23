# Saving a run in progress

The main menu’s **Continue** button resumes a saved run, including overlapping waves, towers,
salvage and pointer upgrades. The player profile has its own storage key.

## What is saved, and what is rebuilt

Save only what the simulation treats as authoritative. Everything derived comes back from the code
that already derives it, so there is never a second answer to "what does this board look like".

**Saved** (per `RunState`): `levelId`, `level` (the whole `Level`, including custom maps from the
codec and editor), `toggles`, `routes`, `routeCursor`, `phase`, `wave`, `clearedWaves`, `integrity`,
`economy`, `pointer`, `towers[]`, `enemies[]`, `projectiles[]`, `mines[]`, `runs[]`, `waveTick`,
`clock`, `tick`, `nextId`, `modifiers`, `endless`, `rng`, `towerDisabled` (as `[id, ticks]` pairs),
`towerDamageBuffTicks`, `enemySlowTicks`, `ad`, `nextAdAttemptTick`, and the run counters the
achievements read (`salvageSpent`, `upgradesBought`, `idleTicks`, `kills` and friends).

**Rebuilt on load**: `grid`, `blocked`, and the four distance fields plus `routeFields`, by calling
the existing `rebuildField(s)` after the towers are in place; auras via `recomputeAuras`. These are
never written to disk — a save that carries them is a save that can disagree with itself.

**Deliberately not saved**: `events` (drained each frame and meaningless across a reload),
`selected` / `selectedTowerId` (a UI choice; the run resumes with nothing armed and nothing
inspected), and `accumulator` (starts at zero, so a reload cannot fast-forward).

## Format and storage

A plain JSON object with `v: 1` and the fields above, in `localStorage` under `pd.run.v1`. Overlapping
waves can push a save into the hundreds of kilobytes. If the browser refuses a write, the run
keeps playing and Continue may still point to an earlier snapshot.

Writes are throttled to at most one every two seconds of run time, plus an immediate write on: wave
start, wave clear, any build action (place, upgrade, branch, sell), pause, Esc to the menu, and
`pagehide` / `visibilitychange` to hidden. Pausing writes once and then stops; an idle menu writes
nothing.

## Boot, menu, and the end of a run

- With a valid save, the main menu's primary button is **Continue** — `Wave 34 — The Corridor` — bound
  to `Enter`, ahead of Play.
- **Play** starts a fresh run. If a save exists it asks once: *"Start over? The saved run at wave 34
  will be lost."* with No as the default button.
- The save is **kept** while a run is in progress and updated as it goes; it is **deleted** on
  victory, on integrity reaching zero, and on Restart Windows.
- The editor's Test run is not saved: it is a preview, not a run.
- `?nosave` leaves the run slot untouched, including on defeat, victory and Restart Windows.
  Profile settings and run history still use their own persistence paths.

## Refusing a bad save

`loadRunSave()` returns `null` and deletes the key when the JSON does not parse, the version is not
`1`, the level fails `validateLevel`, `phase` is not one of build/wave/halted/victory, integrity is
outside 1..(20 + Disk + Spare Slot + Safe Mode) — the ceiling is the starting integrity plus what the
specs and integrity tree effects can add, not a fixed 20 — the wave is outside 1..100 (endless may
exceed 100), a tower sits out of bounds or on
another tower, an enemy kind is unknown, or `nextId` is not above every id in use.

The loader bounds towers by the grid area and mines by that area times the maximum mine capacity
per tower. Early calls let enemies from many waves coexist, so the defensive limit is 16,384 enemies.
Projectiles retain a separate limit of 400. A failed storage read hides Continue for that load and
leaves the key intact for a retry.

## Determinism

The run is seeded and must stay byte-identical across a save. `rng` is restored verbatim, and the
resumed run continues on the same tick boundary it was saved at.

## Tests

1. **Round trip**: a rich run (mid-wave, towers on branches, a disabled tower, mines, projectiles,
   an active ad, modifiers, several waves of history) captures, serialises, restores, and the
   restored state deep-equals the original on every saved field, with identical distance fields.
2. **Determinism**: run 900 ticks, save, then continue the original for 600 more ticks and hash the
   event stream (A); restore from the save, run 600 ticks, hash (B). A === B, and the same for the
   RNG value at the end.
3. **Rebuild, not restore**: after loading, `blocked` and all five fields equal what `rebuildField`
   computes for the restored towers — a hand-edited save that lies about `blocked` is simply ignored.
4. **Refusals**: truncated JSON, `v: 2`, a level with no route, integrity 0, an unknown enemy kind,
   and a tower on another tower each return `null` and delete the key, and the game still boots.
5. **No double counting**: loading mid-wave grants no salvage, fires no wave-start effects and
   re-grants no achievements.
6. **Lifecycle**: victory, integrity zero and Restart Windows each clear the key; a Test run never
   writes one; `?nosave` writes nothing.
7. **Menu**: with a save, Continue is primary and Enter resumes at the saved wave on the saved map;
   Play asks once and only then discards.
