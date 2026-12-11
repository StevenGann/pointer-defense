# Simulation — a tuning instrument

Status: spec, not built. Owner: Guppy. Written 2026-12-07.

Pointer Defense already has a headless harness: `scripts/balance.mjs`, 1,556 lines, importing
`src/core` directly and playing a whole run with no rendering. It is a *regression floor* — one
scripted, competent-not-expert player on three authored maps, printing numbers so a change can be
compared against the last one.

This document describes a different instrument: a batch simulator that runs thousands of seeded runs
across generated maps and a family of policies, emits machine-readable records, and produces the
statistical spread that tuning decisions need. The harness asks "did this change break the standard
run?" The simulator asks "what does the distribution of outcomes look like, and which constants move
it?"

## Why a distribution

A single scripted player cannot answer a tuning question. If the standard bot dies at wave 62 and a
change moves it to 66, that is one sample moving, not a game getting easier. What matters is the
shape: where the median run dies, how wide the interquartile band is, which policies sit at the top
and the bottom, and whether a constant changes the shape or just slides it.

The target shape is a design statement, not a discovery. Proposed default: a competent policy dies
around wave 80 (median), a weak policy around 55 (p10), and a strong one reaches 100 (p90). Everything
below is in service of measuring how far the game is from that, and which constant moves it.

## Architecture

Three pieces, each runnable alone:

1. **`src/sim/` — pure simulation library.** Map generator, policy interface, run executor. Imports
   `src/core` only; no DOM, no I/O, no clock. A run is a pure function of `(mapSeed, policyId,
   policyParams, runSeed)` and returns one record object.
2. **`scripts/sim.mjs` — batch runner.** Fans a task list across `worker_threads` (one per core),
   collects records, writes `runs.jsonl` plus a summary. Deterministic output regardless of worker
   scheduling: results are keyed by task, not by completion order.
3. **`scripts/sim-report.mjs` — analysis and plots.** Reads `runs.jsonl`, writes a standalone HTML
   report with inline SVG: survival curve, death-wave histogram, leak timing by enemy kind, and a
   per-policy box plot of waves reached.

A fourth script, `scripts/tune.mjs`, drives the optimizer over the same runner (see Tuning).

## Maps

The three authored levels (`LEVELS`) stay the reference set, and every comparison runs them first so
the simulator and the harness never disagree about the default case. Beyond them, maps are generated
from a seed:

- Grid is the existing `COLS × ROWS`. Spawn and exit are placed on different edges, at least four
  tiles apart along the perimeter.
- A base path is carved with a random walk that is not allowed to touch itself, then a random
  fraction of the remaining tiles is marked unbuildable (scenery), bounded so the shortest path never
  drops below a floor.
- A generated map is rejected and re-rolled if any of these fail:
  - `buildField` + `isSealed` says the path cannot be sealed at spawn time (a map where a single
    wall traps the maze is not a map);
  - the initial shortest path is shorter than 60% of the grid's diagonal (too little mazing room);
  - fewer than 55% of tiles are buildable (no room to place a board);
  - the spawn tile or the exit tile has exactly one walkable neighbour (a chokepoint nobody can
    build around).

The corpus is **fixed and named**: 256 maps, seeds 1–256, generated once and committed as a seed
list (`src/sim/maps.json`). Balance comparisons run the same 256 maps before and after a change. A
random map per run would confound the measurement: you could never tell whether a shift came from the
change or from the maps.

## Policies

A policy is a pure function from run state to actions (place, upgrade, sell, call wave, click). The
point of several policies is that the *spread across policies* is itself a design metric — the game
wants the difference between playing well and playing badly to be visible.

| Policy | Builds | Sells | Clicks |
|---|---|---|---|
| `clicker` | no towers; spends on the pointer ladder | no | yes, 3/s |
| `greedy` | highest-damage tower affordable at the best tile by coverage | no | 3/s |
| `spread` | the standard mix (Gun/Wall/Frost/Beacon/AA), placed to cover the route | no | 3/s |
| `maze` | wall maze first, guns at the corners | no | 3/s |
| `random` | uniform random choice among affordable towers and buildable tiles | yes, at random | 3/s |

Each policy carries a parameter vector (upgrade priority, spend threshold, maze aggressiveness,
placement jitter). The optimizer tunes the *game constants*, not these; the parameters exist so a
policy is a family rather than a single line of code, which is what makes the p10–p90 band meaningful.

`random` is not a serious strategy; it is the tail control. If a change does not move `random` at all,
the change probably does not affect board-building decisions, which is worth knowing.

## A run record

One JSON object per run, written to `runs.jsonl`:

```
{
  "map": "gen-017",
  "policy": "spread",
  "params": {...},
  "seed": 9173,
  "ended": "defeat" | "victory" | "wave-cap",
  "waveReached": 63,                          // last wave started
  "clearedWaves": 62,                         // waves survived (defeat during wave 63 clears 62)
  "integrityLeft": 0,
  "integrityAtWave": [20, 20, 19, ...],     // one per wave
  "leaksByWave": [0, 0, 1, ...],
  "leaksByKind": {"flyer": 3, "saboteur": 1},
  "salvageEarned": 41230,
  "salvageSpent": 40800,
  "clickShare": 0.11,                        // share of kills by source
  "repairSpend": 2100,
  "peakBoardValue": 18600,
  "wavesCalledEarly": 12,
  "wallClockMs": 812
}
```

Aggregates are computed from the records, never stored alongside them: percentiles of `clearedWaves`
per policy (a run defeated during wave N cleared N − 1, so `waveReached` is not a survival metric),
the survival curve (`P(alive at wave w)`), the leak histogram by kind and wave band, and the
click-share distribution. Anything plotted must be derivable from `runs.jsonl` alone.

## Running the batch

```
node scripts/sim.mjs --maps 256 --policies all --seeds 3 --jobs 20 --out runs.jsonl
```

A full sweep at those defaults is 256 × 5 × 3 = 3,840 runs. Cost is measured, not guessed. Timing
`scripts/balance.mjs` on the build machine: process start and module load are about **0.55 s**, and
each simulated wave costs about **0.09 s**, so a run that reaches the hundred-wave cap is roughly
**10 s of CPU**. That makes a 256-map × 5-policy sweep (1,280 runs) about 3.5 CPU-hours — around
eleven minutes on twenty workers — and the 3,840-run sweep about 10.5 CPU-hours, roughly half an hour
at that width. The runner prints runs per minute so the estimate stays honest as the game grows.

`--maps authored` runs only the three real levels; `--maps 1-16` runs a subset.

## Tuning

Two loops, one tool:

- **Monte Carlo** — sweep one constant over a range (`--sweep waveHpScale.bands=0.9..1.1:0.02`) and
  report how the median and the p10–p90 band move. This is the workhorse; most questions are
  one-dimensional.
- **PSO** — a particle swarm over a small parameter vector (wave HP growth, income per kill, upgrade
  cost curve, leak penalty, wave-10 difficulty). PSO is a reasonable pick here because the objective
  is cheap per evaluation, noisy, and non-differentiable, and because the swarm tolerates a few bad
  points per iteration.

The fitness function is where the design lives. Proposed:

```
loss = Σ_w (observed_alive(w) − target_alive(w))²          // shape of the survival curve
     + 0.5 × max(0, band_target − band_observed)           // skill expression: p90 − p10
     + 2.0 × degenerate_penalty                            // see below
```

with `degenerate_penalty` triggered by: every policy dying within two waves of each other; no policy
ever reaching wave 50; the median run reaching the hundred-wave cap (the game has no ending); or any
policy surviving 100 on every map.

The target curve is a design input, not a fitted one. It changes when the design changes, and the
spec records it so a later reader can see what "balanced" meant on the day the numbers were tuned.

## Determinism

The core is already deterministic: waves are a pure function of the wave number, and the harness
proves it can be driven headlessly. The simulator keeps that property and adds its own rules:

- No `Math.random` and no `Date.now` anywhere under `src/sim/`. Seeds are explicit integers.
- `runSeed = hash(mapSeed, policyId, paramsHash, replicate)`.
- Worker count changes throughput, never results. A test asserts that `--jobs 1` and `--jobs 20`
  produce byte-identical `runs.jsonl` after sorting by key.
- Timing fields (`wallClockMs`) are excluded from the determinism check.

## Tests

- A generated map passes every validity rule, and a deliberately invalid seed is rejected.
- `--jobs 1` and `--jobs 8` produce identical records.
- The same task run twice produces the same record.
- A record's `waveReached` matches the harness run for the `spread` policy on the authored maps.
  This test cannot pass today: the harness's standard bot never builds the maze it documents
  (`route 31` from wave 1 to wave 8 on `quarry`, three towers placed, death at wave 8), so the
  harness must be repaired before it can serve as the cross-check. See "Open problem" below.
- An aggregate over `runs.jsonl` reproduces a hand-computed median for a ten-run fixture.
- Every plotted series in the report is derivable from `runs.jsonl` alone.

## Open problem: the harness bot is not executing its own plan

Measured on `quarry`, 2026-12-07: the standard run places **one** tower by wave 5 and **three** by
wave 7, never lengthens the route (`route 31` every wave), and dies on wave 8. The click-only control
dies on wave 8 as well. Its own documentation describes a serpentine wall maze with a spread of
towers, which would show a route far above 31 and a tower count in the teens.

That is either a balance collapse in the early waves or a stale build plan in `scripts/balance.mjs`,
and the two are distinguishable in one afternoon. Until it is resolved, the harness cannot serve as
the simulator's cross-check: the simulator would be validated against a bot that is not playing the
game it claims to play. This is the first job, before any parallel runner is written.

## What this is for

The first three questions it should answer are already written down in `docs/DESIGN-RESEARCH.md` §9:
whether every tier is worth buying at every rung, whether the click's income share lands near 15% at
wave 100, and whether salvage really quadruples across the prestige band. Each is a one-dimensional
sweep today and a fitness term later.

## Out of scope

No rendering, no audio, no UI timing. No attempt to model human reaction time beyond the existing
`--accuracy` and `--cps` knobs. No machine learning agent: the policies are hand-written on purpose,
because a policy that learns the game would optimise the numbers rather than describe the player.

## Measured baseline, 2026-12-08

The builder policy after the income-conversion pass (spends what it earns, upgrades past tier 5,
repairs between waves, calls waves early). All 17 authored maps, seed 1, two workers.

| | Value |
|---|---|
| mean wave reached | **62.2** |
| median | 75 |
| runs reaching the wave-100 cap | 8 of 17 |
| runs reaching wave 50 or beyond | 11 of 17 |
| salvage spent / earned | 96.7% |
| mean repair spend | 10,940 |
| mean early calls | 9.3 |
| campaign eight only | mean 90.6, six clear to 100 |

The six maps that still end early — fork 22, moat 8, comb 23, ziggurat 10, gauntlet 10, quarry 10 —
all fall back to the `open-field` wall plan, which does not fit their geometry. That is a policy gap,
not a game difficulty finding.

The earlier baseline of ~18 waves was the same policy leaving 77% of its income unspent; it measured
the model, not the game. Any balance conclusion drawn from a policy that banks three quarters of its
salvage should be re-run before it is believed.
