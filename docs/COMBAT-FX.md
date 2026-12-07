# Combat effects: debris, bursts and brighter shots

The art is detailed and the combat feedback was not: a shot was a flat 2 px line, a kill was one
ring, and a Cannon shell landed with nothing but damage numbers. This pass adds four effects. All
are view-only, pooled, capped and scaled by the frame-time governor (docs/PERFORMANCE.md §1).

## What is drawn

| Event | Effect | Count at `full` | Life |
|---|---|---|---|
| `kill` | Debris squares in the enemy's colour, thrown along its heading | 7 (22 for a boss) | 13 to 23 ticks (boss 18 to 34) |
| `burst` (a shell lands) | White flash, orange ring out to the splash radius, hot debris | 10 | ring 12 ticks |
| `mineDetonated` | The same burst at `MINE_BLAST_RADIUS` | 10 | ring 12 ticks |
| `leak` | Red ring of 1.1 cells and red debris at the exit point | 8 | ring 12 ticks |
| `shot` (Gun) | The streak gets a 5 px halo at 22 % alpha, and its tail closes on the target | | 6 ticks |
| `shot` (Laser) | 3 px beam, 7 px halo, 1 px white core | | 6 ticks |

- Debris is `Texture.WHITE` sprites, tinted, snapped to whole pixels: square pixels suit the chrome.
- Units: debris position and speed are in board cells and cells per tick, so a resize keeps them in
  place. Sizes are a fraction of a cell, with a 2 px floor.
- Caps: 480 debris sprites, 48 rings. The oldest is dropped first.
- Quality: `full` draws all of it, `no-shadows` spawns half the debris, `lean` spawns no debris and
  draws the plain 2 px tracer with no halo.
- Scatter uses a private xorshift in `EffectsView`. It never calls `Math.random` and never reads or
  advances the sim RNG, so effects cannot change a run or a daily seed.

## Readability in a crowd

Three changes for the case where enemies overlap. Measured cost at 800 enemies and 43 towers: the
frame is 6.4 ms with all three, against 7.1 ms without them in the same session.

- **Damage numbers merge.** A plain hit on an enemy joins that enemy's number when the number is
  less than `MERGE_TICKS` (12 ticks, 0.2 s) old. The number keeps its place and shows the sum. Weak-
  point hits and crits never merge. A merged label redraws at most every `REFRESH_TICKS` (6 ticks):
  each new string is a canvas raster and a texture upload, and a sum that changed every frame cost
  25 ms a frame at 800 enemies.
- **Damage numbers have a 2 px light outline**, so black text reads over a dark enemy.
- **Shadows no longer multiply.** Shadow sprites are opaque and the layer is faded once with an
  `AlphaFilter` at `SHADOW_ALPHA`. A crowd casts one flat shape instead of a black bar. The pass
  costs about 0.7 ms at 800 enemies. The layer is hidden, and the pass skipped, when no shadow is
  drawn. Without a DOM (the smoke run) the filter cannot compile, so sprites keep their own alpha.
- **Health arcs show damage, not presence.** Arc alpha is `0.35 + 0.65 * sqrt(1 - hp / maxHp)`:
  0.35 at full health, 0.81 at half, 1 at zero. A shielded enemy's cyan shield ring is now visible
  under its arc; before, the solid green arc covered it.

## The one sim change

`burstShell` in `src/core/state.ts` pushes `{ type: 'burst', x, y, radius }`. Nothing in the sim
reads it. Before this there was no event for a shell landing, only for it being fired.

## Not done, on purpose

- No hit flash on the enemy body. Under a Laser it would flicker every tick across the board.
- No blend modes, and one filter only (the shadow layer). Each is an extra pass or a batch break.

## Tests (scripts/smoke.mjs, section 37i.0)

1. A grunt death throws 7 squares at `full`; a boss throws 22.
2. `no-shadows` halves a burst; `lean` spawns nothing.
3. The debris pool never exceeds 480 and `reset()` hides all of it.
4. Two views given the same events scatter identically, and the sim RNG does not move.
5. `particleTravel` starts at 0, never runs backward and stops at `life / 2`.
6. Section 37i.0b: plain hits on one enemy merge inside the window; crits, weak hits and hits with
   no id do not; the label trails the sum by at most 6 ticks; arc strength rises with damage.

## Undo

`git revert` the commit, or `git apply -R` the patch. No save data, profile field or art file changes.
