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

## Hit flash

An enemy that is hit flashes in the colour of the hit type.

| Hit type | Colour | Dealt by |
|---|---|---|
| `plain` | white `0xffffff` | every tower but the Frost, the pointer, the Cursor tower, mines, the screensaver ad |
| `frost` | light blue `0x9fd8ff` | the Frost tower, including the pulse that only slows |

- **To add a type:** add it to `DamageType` and `TOWER_DAMAGE_TYPE` in `src/core/towers.ts`, and
  give it a colour in `HIT_FLASH_COLOR` in `src/view/effects.ts`. A type with no colour does not compile.
- **Shape.** The flash starts at 75 % alpha and falls to nothing in 6 ticks (0.1 s).
- **No strobe.** An enemy flashes again only 20 ticks after its last flash began: at most 3 flashes
  a second per enemy. Hits in between hold a steady 22 % glow, which fades 8 ticks after the last
  hit. A Laser on a target gives a glow with a soft pulse, not a flicker.
- **How it is drawn.** A sprite tint can only darken, so the body cannot be tinted white. The flash is
  the body's silhouette, filled white once per body texture on a canvas, tinted with the flash
  colour and laid over the body in the `enemyFlash` layer. No filter and no blend mode.
- **Caps.** At most 128 flashes are drawn in a frame at `full`, 64 at `no-shadows`, none at `lean`.
  Enemies are served in draw order; past the cap an enemy does not flash. At most 3 silhouettes are
  built in a frame, and a body whose silhouette is not built yet skips its flash for that frame.
- **Cost.** Each flash is one more sprite with its own texture. Uncapped, 800 enemies under fire
  took the frame from 6.4 ms to 14 ms. Capped, measured in one session at 800 enemies and 43
  towers: 10.1 and 11.1 ms with the flash, 8.2 and 9.9 ms with the cap set to 0. At 300 enemies the
  cost is inside the noise (4.4 and 4.7 ms with, 5.1 ms on the build before).
- **Not drawn for:** pop-up windows and procedural fallback bodies.
- **Open question.** A Frost pulse hits every enemy in its radius on the same tick, so a crowd
  flashes light blue together every 0.6 s. If that is too strong, lower `FLASH_PEAK`.
- **Not typed yet.** The Chill synergy (an AA beside a Frost slows flyers) flashes white, because the
  type comes from the tower that dealt the hit.

## The sim changes

`damage` events carry `damageType`, and a Frost pulse that only slows pushes
`{ type: 'hit', id, damageType }` for each enemy it reaches. Nothing in the sim reads either. A
state hash over 300 ticks is the same as before these fields existed.

## The burst event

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
7. Section 37i.0c: colours per type; the flash only fades after one hit; continuous fire holds the
   glow and peaks 20 ticks apart; a slowing Frost pulse emits frost hits; every damage event is typed.

## Undo

`git revert` the commit, or `git apply -R` the patch. No save data, profile field or art file changes.
