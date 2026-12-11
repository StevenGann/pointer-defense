# Themed waves — surges

Status: shipped. Owner: Guppy. Written 2026-12-07.

A themed wave ("surge") is a wave built around one enemy kind: a large body of that creep, closing
with one or more of its boss version. It exists to punish a board that answers one threat and
ignores the rest, and to make the wave preview worth reading.

## Timing

Surges start at **wave 10**. The probability that the next wave is a surge is a function of how long
it has been since the last one:

| Waves since the last surge | Chance this wave is a surge |
|---|---|
| 0 (the wave immediately after a surge) | 0% |
| 1 | 5% |
| 2 | 10% |
| … | +5 per wave |
| 10 or more | 50% (cap) |

`surgeChance(n) = n === 0 ? 0 : min(0.5, 0.05 * n)`.

Expected gap between surges: **6.3 waves**, so a hundred-wave run carries roughly 15 of them. Half
of all gaps land between 4 and 7 waves; the chance of waiting the full ten is 6.5%.

**Wave 10 is forced.** It is already the milestone wave that spawns the Sergeant, and its authored
body is grunt-dominant (`grunt 21, runner 10, shielded 4, flyer 8`, then the boss). The surge
mechanic does not rebuild it: it *labels* it. Wave 10 is announced as a Grunt surge, its theme is
fixed rather than rolled, and its spawns stay exactly as authored. That keeps the tutorial's written
ending and still introduces the mechanic before wave 11.

## Which theme

A weighted roll over the themes available at that wave. A theme is available once its boss version
exists (`typeBossUnlockWave`). Wave 10 is forced and labelled-only, so it carries no tail. Before any
boss has unlocked there is no tail-less surge: a wave with no legal boss gets no surge at all.

| Theme | Creep | Boss | Boss unlocks | Weight |
|---|---|---|---|---|
| Grunt | `grunt` | `grunt-boss` | 12 | 22 |
| Runner | `runner` | `runner-boss` | 18 | 16 |
| Shielded | `shielded` | `shielded-boss` | 24 | 14 |
| Flyer | `flyer` | `flyer-boss` | 30 | 14 |
| Armoured | `armoured` | `armoured-boss` | 36 | 12 |
| Saboteur | `saboteur` | `saboteur-boss` | 42 | 10 |
| Breacher | `breacher` | `breacher-boss` (Ram) | 48 | 8 |

Weights are relative, not percentages: the pool is renormalised over the available themes. The two
themes that take the board away from the player — saboteur (EMP, towers offline) and breacher (Ram,
walls chewed, towers wrecked) — are deliberately the rarest, and together they are 18% of the pool
once both are unlocked.

## Composition

Two groups, in this order:

1. **The body.** One kind only, `round(0.6 × the wave's normal spawn total)` of them, never fewer
   than 8, spawned at that kind's usual interval — a mass of one creep rather than a mixed wave.
   Typical sizes, from the current `totalCount` bands (30/42/52/60/66): 18 at wave 20,
   31 at wave 60, 40 at wave 100.
2. **The tail.** `1 + floor(rand * floor(sqrt(wave / 5)))` boss versions of the same kind, spawned
   together after the body, with a `2 s` lead so the player sees them arrive.

The maximum steps up at fixed waves and stays flat between them:

| Wave | `floor(sqrt(wave/5))` | Tail | Mean tail |
|---|---|---|---|
| 10–19 | 1 | 1 | 1.0 |
| 20–44 | 2 | 1–2 | 1.5 |
| 45–79 | 3 | 1–3 | 2.0 |
| 80–124 | 4 | 1–4 | 2.5 |
| 125–179 | 5 | 1–5 | 3.0 |
| 180+ | 6 | 1–6 | 3.5 |

Flooring the root gives a stable stretch at each size rather than a new number every wave, and the
stretches get longer as the run goes on (ten waves at size 1, twenty-five at size 2, thirty-five at
size 3, forty-five at size 4). A hundred-wave run therefore ends with a tail of at most four, and
the body is what carries the late-game threat.

There is no per-theme cap. Boss *damage* is bounded by the two-wreck budget below; boss *count* is
bounded by this curve.

### Why the divisor is 5 and not 2

A boss is worth 5 to 12 times the creep it fronts: Ram 440 HP against Breacher 55, Carrier 96 against
Flyer 8, Dreadnought 405 against Armoured 45. The tail therefore carries a large share of the wave's
hit points even when it is short, and the divisor decides whether the wave is a flood or a boss
parade. At wave 100, with the body at 60% of the wave's normal count:

| Theme | Tail HP share at `wave/5` | at `wave/2` |
|---|---|---|
| Grunt (Sergeant) | 32% | 46% |
| Saboteur (Wirecutter) | 33% | 47% |
| Breacher (Ram) | 44% | 58% |
| Armoured (Dreadnought) | 47% | 61% |
| Flyer (Carrier) | 55% | 68% |

At `wave/2` a late Flyer surge is two-thirds Carrier, and the forty-flyer body is decoration. The
divisor is the knob that keeps the creep mass primary; `wave/3` (tail 1–5 at wave 100) is the
heavier option if the late game turns out too soft.

Total spawns in a surge — body plus tail — must respect `WAVE_ENEMY_CAP` (110). If the body would
cross it, the body is reduced, never the tail.

A surge **replaces** the wave's normal composition rather than stacking on it. The tail is that
wave's boss, so a milestone boss or type boss that would otherwise spawn is not spawned, and the
pop-up waves that begin at wave 15 are suppressed for that wave. Stacking both would put two boss
events in one wave and make the tail read as noise.

## The announcement

A surge is announced **one wave ahead and again at the start of the wave**.

- Preview: the existing next-wave readout (`CONTEXT-HELP.md`) gains the theme's icon and name, so a
  player who reads the preview has a wave's notice.
- Notice: a banner front and centre for **3 seconds**, dismissing itself, naming the theme and the
  number of bosses ("BREACHER SURGE — 2 Ram"). It does not take input, does not pause the clock, and
  does not block a pointer press underneath it.
- Under `prefers-reduced-motion` the banner fades rather than slides or flashes.
- Every string is an i18n key in all seven catalogues.

The banner exists because a surge the player cannot see coming is a punishment, and the whole point
is that they can see it and answer it.

## Seeding and determinism

Today every wave is a pure function of its number, so every run is identical. Surges need variety,
so they are seeded **per run**:

- The surge seed is derived from the run seed — `surgeSeedFor(runSeed) = hash(runSeed)` — a pure
  function of the already-persisted seed, so nothing extra is written to the run save or record.
- `surgeChance` and the theme roll consume a stream seeded from `hash(surgeSeed ^ wave)`.
- Dailies seed from the date instead of the run, so every player's daily has the same surges.
- Because the seed is derived from the run seed, a run replay and the harness reproduce the sequence
  exactly.

The `0% / +5% / 50%` ladder and the weights are the design; the seed only picks which branch is
taken.

## The Ram and permanent destruction

The Ram (`breacher-boss`) gains a new outcome for towers it reaches: **wrecked**.

- Wrecked is not offline. An offline tower stays on the board, stops firing and can be repaired
  (`isOffline`, `damageTower`). A wrecked tower leaves the board, returns **no salvage**, and cannot
  be repaired.
- It applies to every tower, walls included. A wall the Ram reaches is wrecked like any other tower —
  removed, no salvage, no repair — and a Ram that has not committed to a wreck still chews a wall
  through `wallDps` as it does today. A wall line is still an answer to a Ram: it is now a cheaper
  loss, not an immune one.
- The Ram commits to a target a few seconds before it lands: the target is marked on the board, and
  the marker is what makes the wreck a decision rather than an ambush. Selling the tower before the
  Ram reaches it returns the usual 70%.
- **At most two towers are wrecked per wave, across all Rams.** This is the budget that bounds a
  large Ram tail: eleven Rams can wreck two towers, not eleven.
- Wrecking is refused outright on waves 1–9.

Rationale, from `docs/DESIGN-RESEARCH.md` §7.4: permanent loss is the most quit-inducing thing the
game can do, and it stays a good mechanic only while the player can see it, price it and act on it.

## Tests

- `surgeChance(0) === 0`, `surgeChance(1) === 0.05`, `surgeChance(10) === 0.5`, `surgeChance(30) === 0.5`.
- Simulating a hundred waves from a fixed seed produces the same surge sequence twice.
- Two different seeds produce different sequences (over a hundred waves, not by luck).
- No surge before wave 10; wave 10 is always a surge.
- A surge spawns exactly one creep kind in its body.
- The tail equals `1 + floor(rand * floor(sqrt(wave / 5)))` and never crosses `WAVE_ENEMY_CAP`.
- The tail maximum steps at waves 20, 45, 80, 125 and 180 and is flat between them.
- A theme whose boss has not unlocked spawns no tail.
- Total spawns in a surge — body plus tail — fit the wave's cap.
- A Ram wrecks at most one tower per appearance and at most two towers per wave.
- A wrecked tower is removed, returns no salvage, and is absent from the repair flow.
- A wall is wrecked on the same two-per-wave budget as a tower, and a wrecked wall is removed, returns
  no salvage, and cannot be repaired.
- A Ram on waves 1–9 chews a wall rather than wrecking it.
- Selling a marked tower before the Ram lands returns `floor(spent * 0.7)`.
- The banner disappears after three seconds without input and does not consume a pointer press.

## Out of scope

Adware, the pass-3 boss, is not in the theme table. Wave modifiers (`waveModifiers`, from wave 51)
stack with surges unchanged. The early-call bonus, the milestone HP multipliers and the authored
tutorial waves 1–9 are untouched.
