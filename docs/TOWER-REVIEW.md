# Tower review — is every tower useful, and is every upgrade worth buying?

*Review date: 2026-12-09. Repo head `517a5cb`. All numbers below are computed from
`src/core/towers.ts` at that commit, not from memory.*

## Why this exists

Every tower should have a job no other tower does, and every tier should be worth its price. This
review checks both, tower by tower, with numbers rather than impressions. It also records the
measured tower mix from the simulator so a claim like "nobody builds cannon" can be checked against
what the bot actually does.

## Method

Four instruments, each answering a different question.

1. **Nominal DPS** — `damage × shots/s × beams × beamDamage` from `effectiveStats`.
2. **Effective DPS against armour** — armour is a flat per-hit reduction, and a hit is floored so
   armour never zeroes it: `max(min(1, dmg), dmg − armour)`. Evaluated against grunt (0), shielded
   (2), armoured (8) and the Dreadnought (8 + 6 plating).
3. **Cost to reach a tier** — cumulative build plus every upgrade step, using the real ladder.
4. **Measured mix** — `builder` policy, 17 authored maps, 1 seed, 587 towers placed.

The mix matters because the bot's damage ladder is `laser → taser → cannon → gun`
(`decideDamageKind`), so cannon and taser are attempted to a per-wave target before the remainder is
spent on gun. Gun's dominance below is not a bot that never tried anything else.

## The measured mix

| Kind | Built | Share |
|---|---:|---:|
| gun | 343 | 58.4% |
| aa | 135 | 23.0% |
| cannon | 32 | 5.5% |
| frost | 29 | 4.9% |
| laser | 19 | 3.2% |
| taser | 15 | 2.6% |
| beacon | 14 | 2.4% |

Walls are built by the maze plan and are counted in `towerMix` — the simulator tallies every placed
tower, walls included (`src/sim/run.ts`).

## Cross-cutting findings

These three affect every tower, so they are stated once.

### 1. Armour is a cliff, not a curve

The floor rule means any hit that does not beat armour deals exactly **1** damage. A tower's entire
upgrade ladder is therefore worth nothing against armour until its per-hit damage passes the armour
value. Measured:

| Gun tier | Damage/hit | DPS vs armour 8 |
|---:|---:|---:|
| 1 | 3.0 | **2.0** |
| 8 | 6.3 | **2.0** |
| 12 | 8.9 | **2.0** |
| 16 | 12.5 | 9.1 |
| 20 | 17.7 | 19.4 |

A tier-1 gun and a tier-12 gun deal identical damage to an armoured enemy. The same holds for gun B
against armour from tier 8 to 20 (flat 32.0). Players experience this as "armoured waves shrug off
my upgrades", and nothing in the UI explains that per-hit size — not rate — is the stat that matters.

**Proposal:** floor at a proportion of nominal instead of 1:
`max(dmg × 0.15, dmg − armour)`. Armour then never removes more than 85% of a hit, and upgrades
always move the needle. This is the single biggest change in the review — it invalidates every
existing balance number, so it needs a full sim re-baseline, not a spot check.

### 2. Upgrade ladders fall behind their own prices

Damage grows 9% per tier; the cost of each step from tier 5 grows 18%. DPS per 1,000 salvage
therefore collapses as a tower goes up:

| Tower | T1 | T5 | T10 | T20 |
|---|---:|---:|---:|---:|
| gun | 240 | 33.4 | 10.8 | 3.7 |
| cannon | 34.7 | 4.8 | 1.6 | 0.5 |
| taser | 107 | 15.0 | 4.8 | 1.6 |
| laser | 196 | 27.4 | 8.8 | 3.0 |
| aa | 118 | 16.5 | 5.3 | 1.8 |
| frost | 23.8 | 3.3 | 1.1 | 0.4 |

Deep upgrades are worse value than new towers at every price point. The bot only goes deep because
the 45-tower cap forces it to. That is a defensible sink, but it means a player who buys tier 20 has
bought a decoration. Either the damage ladder should rise (say 12%/tier) or the cost ladder should
ease (1.15/step). Worth deciding deliberately rather than leaving as an accident of two constants.

### 3. Support towers do not scale at all

- **Beacon:** aura is +60% at tier 1 and +60% at tier 20. Only radius grows, 3.5 → 3.93 tiles
  (+12%) for 34,674 salvage.
- **Repair:** heal is 2 HP/s at tiers 1 and 2, and 3 HP/s at tier 3. Tier 2 costs 140 for +0.5 tiles
  of radius and no healing change.

Both towers ask the player to spend on a stat the tower does not have. See the per-tower entries.

## Tower by tower

### Gun — 58.4% of everything built

Role: cheap, general-purpose single-target. Two genuinely different branches: Repeater (rate) and
Marksman (reach).

- **Repeater (B)** is the best damage branch in the game by nominal DPS: 357 at tier 20 against
  Marksman's 34, for the same 9,591 salvage. Its rate saturates at tier 6 (the four-step plateau,
  interval 0.031 s) and everything after that is damage-only.
- **Marksman (A)** pays 60% more interval for 60% more range. Its DPS is below the unbranched gun at
  every tier, and it never wins on damage — including against armour (29.0 vs Repeater's 32.0 at
  tier 20). Its identity is coverage: 9.92 tiles vs 2.92, which is nearly the whole map.

**Verdict:** both branches are real, but Marksman loses on the axis it competes on and only wins on
an axis the stat sheet does not show. Proposal: **Marksman ignores armour.** At tier 20 that makes
it 33.7 DPS against armour versus Repeater's 32.0 — equal damage, ten times the reach, slower. The
tower becomes "the answer to armoured enemies at range" instead of "the worse gun".

### Cannon — 5.5%, and the worst value in the game

Role: splash. Base splash 1 tile, 3.1 DPS at tier 1 for 90 salvage (34.7 per 1,000). At tier 20:
18.4 DPS for 34,674 salvage — **0.5 per 1,000**, one seventh of gun's already-poor late value.

- **Mortar (A):** splash 1 → 5 tiles, same DPS as unbranched (the 1.5× damage exactly pays for the
  1.33× interval). Identity is real — it is the only ground-clear answer — but the price is absurd.
- **Minesweeper (B):** a different mechanism entirely (18 damage mines, 6 live, 2.5 s drop). Its
  damage does not appear in these numbers because the mine lives in `state.ts`.

**Verdict:** useful, far too expensive. Proposal: **cannon damage ladder ×1.12/tier instead of
×1.09** and leave the cost ladder alone. That lifts tier-20 damage from 18.4 to roughly 24 DPS and
makes the mortar a late-game crowd answer rather than a curiosity. Test the effect on the mix before
committing.

### Taser — 2.6%

Role: the anti-armour specialist. Ignores armour entirely, which makes it the only tower whose DPS
does not collapse against armoured waves (50.5 at tier 20, against the gun's 19.4). Range 1.6 tiles
is the price. Cheapest opening tower per salvage (107 per 1,000 at tier 1).

- **Chain (A):** 3 targets at 60%, nothing to single-target DPS. Fine as a clump answer.
- **Shielded (B):** ×2.5 at tier 3 rising to ×7 at tier 9 (branch depth caps at strength 4), plus
  **+25% against everything else**. It stays the shielded counter but is never a dead pick.

**Verdict:** strong identity, one bad branch. Proposal: **Taser B gets +25% against all targets on
top of its shielded multiplier.** It stays the shielded counter but is never a dead pick.

### Frost — 4.9%, and it contains a bug

Role: slow. Base is slow to 30% speed for 3.0 s.

- **Deep Freeze (A) sets slowFactor 0.4 and slowTicks 2.5 s.** Base is 0.3 for 3.0 s. Both numbers
  move the wrong way: the branch makes the slow **weaker and shorter** than taking no branch at all.
  This is the clearest defect in the set.
- **Shard (B)** removes the slow and multiplies damage ×4 (98.7 DPS at tier 20, 3.7 per 1,000). It
  is a different tower, not an upgrade, and the branch label should say so.

**Verdict:** B is fine as an identity swap; A is inverted. Proposal: **Deep Freeze → slowFactor 0.2,
slowTicks 4.0 s** (deeper and longer). That reads as the name promises and gives frost a real choice
between "stop them" and "kill them".

### Laser — 3.2%, and the best late tower

Role: piercing line damage. Nominal 196 per 1,000 at tier 1, and still 7.0 at tier 20 with Focus —
the only tower whose late-game value beats gun per salvage. The beam is an uncapped line, so one shot
can cross a whole lane.

- **Focus (A):** ×1.5 damage on the same uncapped beam line. 187.8 DPS at tier 20, 170.3 against the
  Dreadnought.
- **Split (B):** 3 beams at ×⅓ each (`beamDamage: 1/3`). Better nominal early (30.9 vs 25.8 at tier 3)
  but armour destroys it: at tier 5 it deals 3.8 DPS to armour 8 against Focus's 24.4. Small hits,
  flat reduction — the armour-pierce fix (proposal 5) addresses exactly this.

**Verdict:** Focus is the correct late pick and Split is a trap past tier 5. Proposal: **leave Split
as the early-game option but give its beams armour pierce of 4**, so it degrades gracefully instead
of falling off a cliff.

### AA — 23.0%

Role: the flyer answer. Cheap (40), ×2 against flyers, useless against ground.

- **Flak (A):** splash 1.6 tiles, but damage drops (4.4 at tier 3 against base 6.4) — the interval
  penalty is larger than the damage add.
- **Missile (B):** four homing missiles, no stat change, slightly lower single-target DPS.

**Verdict:** the tower is essential and its branches are fine as mechanisms, but Flak reads as a
downgrade on the stat sheet. Proposal: **Flak interval multiplier 1.64 → 1.2**, keeping the splash.
It should trade range-of-effect for rate, not lose raw damage.

### Beacon — 2.4%, upgrades are worthless

Role: aura, +60% damage to towers in radius.

The aura is **constant at every tier**. Tier 20 costs 34,674 for +0.43 tiles of radius. Branch A adds
+30% aura, branch B adds a pointer aura.

**Verdict:** the tower is good, its ladder is a trap. Proposal: **aura +3% per tier** (60% at tier 1
to 117% at tier 20), branch A +30% flat as now. A beacon becomes an investment you keep feeding
rather than a one-off.

### Repair — not in the mix, and its middle tier does nothing

Role: heals towers in radius. Tiers 1–2 heal 2 HP/s, tier 3 heals 3 HP/s. Radius 4.5 → 5.0 at tier 2,
flat after. Costs 220, then 140, then 260.

**Verdict:** tier 2 buys half a tile of radius for 140. Proposal: **tier 2 → 3 HP/s and radius 5.0;
tier 3 → 4 HP/s and radius 5.5.** Three tiers should be three decisions.

### Wall — the best-designed tower in the set

Role: maze geometry with hit points. Three branches that are genuinely different mechanics: **Mesh**
blocks flyers, **Bulwark** shares damage across a connected Buttress group, **Toggle** opens and
closes the route.

**Verdict:** no changes. Worth noting that at 2 salvage the wall is the default strategy for every
map, and the six maps that collapse still inherit `open-field`'s wall plan — that is a map problem,
not a tower problem.

### Cursor — not reviewed here

Its damage derives from the pointer ladder and its tiers re-apply the branch at 1.5× and 2×, so it
needs its own review against click income. Out of scope for this pass.

## Proposal summary

Ordered by confidence. Each is a single constant or term.

| # | Change | Confidence |
|---|---|---|
| 1 | Frost A: slowFactor 0.4 → 0.2, slowTicks 2.5 s → 4.0 s | **Applied** |
| 2 | Beacon: aura +3%/tier (0.6 → 1.17 at T20) | **Applied** |
| 3 | Repair: T2 3 HP/s, T3 4 HP/s, radius 5.0 / 5.5 | **Applied** |
| 4 | Taser B: +25% vs all, ×7 vs shielded retained | **Applied** — `alwaysDamageMul: 1.25` |
| 5 | Laser B: beams get armour pierce 4 | **Applied** — `armourPierce: 4` |
| 6 | AA Flak: interval multiplier 1.64 → 1.2 | **Applied** — `intervalMul: 1.2` |
| 7 | Gun A (Marksman): ignores armour | **Applied** — `ignoresArmour: true` |
| 8 | Cannon: damage ladder ×1.12/tier | **Applied** — `DAMAGE_LADDER_BY_KIND.cannon = 1.12` |
| 9 | Global: armour floor `max(dmg × 0.15, dmg − armour)` | High impact — full re-baseline |
| 10 | Global: damage ladder 1.09 → 1.12, or cost ladder 1.18 → 1.15 | Structural, decide later |

Items 1–3 are mistakes by any reading and should be fixed first. Items 4–6 are small and can ride
along. Items 7–8 need a sim re-run to show they do what is claimed. Item 9 changes the game's whole
feel and should be tried on a branch with a full 17-map re-baseline before it goes near `main`.

## Batch 1 applied — what the simulator says

The three defect fixes are in: Frost's Deep Freeze now slows to 20% for 4.0 s, a Beacon's aura grows
+3 percentage points per tier, and the Repair tower's three tiers read 2 / 3 / 4 HP/s with radius
4.5 / 5.0 / 5.5.

Measuring them exposed a hole in the instrument first.

**The builder could not buy any of it.** `combatValue` — the function that ranks upgrade steps —
reads damage, splash, pierce, beams, chain, interval and range. It has no slow term and no aura
term, so every Frost branch and every Beacon step scores a gain of zero and is never chosen. Frost
and Beacon sat at the tier their placement forces, and Repair was never upgraded at all. A plain
re-run produced **identical waves on all 17 maps** before and after the fixes, which says nothing
about the fixes themselves: nothing in that run ever bought the thing that changed.

To make the changes measurable, the builder gained a `supportTier` param (default 0 = off) that
pushes Frost, Beacon and Repair to a given tier ahead of the damage pass. It changes no existing
baseline unless asked for.

With `supportTier=3`, 17 authored maps, 1 seed:

| Configuration | Mean | Median | Clear 100 | Spend |
|---|---:|---:|---:|---:|
| Old balance, support bought | 61.0 | 75 | 8/17 | 96.6% |
| New balance, support bought | 62.2 | 75 | 8/17 | 96.5% |
| New balance, support not bought | 62.2 | 75 | 8/17 | 96.6% |

The comparison that matters is the first two. Under the old numbers, spending on support towers cost
1.2 waves against not spending at all; under the new numbers it costs nothing and one map improves.

Only `hourglass` moved: 30 → 50 at seed 1. Across four seeds the mean rises 76.2 → 81.2 with the
median unchanged (one seed improved, three identical), so read it as a threshold effect on one seed
rather than a systematic gain.

**Verdict:** these are corrections a player will feel — a deep freeze that is actually deep, a
beacon whose tiers do something, a repair tower with three real decisions — and buying them no longer
taxes the player who does. The game does not get easier, which is the right outcome for a defect fix.

**Instrument gap, now on record:** support-tower changes cannot be evaluated by the builder unless
`supportTier` is set. Any future balance work on Frost, Beacon or Repair must set it or the result
will be a false negative.

## Weapon mechanics, not weapon stats

The review above fixed numbers. It did not fix a sameness: the Laser, the Cannon and the Flak were
all "a Gun with a modifier". These entries rebuild the mechanics themselves.

### Laser — line, charge, prism (2026-12-09)

The Laser is now three things a Gun is not.

- **It charges.** It must hold its aim on a target for 0.4 s before the beam releases. The cycle is
  interval + charge (1.2 s at tier 1), so its single-target DPS is a third lower than a Gun's — the
  charge is what buys the line.
- **The beam is a line, not a shot.** It runs from the tower, through the aimed enemy, out to the
  tower's full range, and every enemy within 0.35 tiles of that segment takes the damage. It does
  not stop at the target and it is not capped by a pierce count. A Laser down a corridor is a
  corridor-wide weapon.
- **Prism fans it.** Branch B refracts the beam into three lines at ±10°, each dealing a third of
  the damage. It trades depth for breadth: Focus cuts one lane harder, Prism covers an arc.
- **Focus stays a line.** Branch A is +50% damage on the same charged line — the answer to a
  single-file lane, not a second flavour of Gun.

Implementation: `beamMode` (`'none' | 'line' | 'fan'`), `beamSpread` and `chargeTicks` on
`EffectiveStats`; `fireLine` in `state.ts` replaces the segment-to-target beam; the Prism path
pushes one shot event per line. The tower gains a `charge` field, restored with a default of 0 so
older saves load.

### Minesweeper — a minefield, not a slow gun (2026-12-09)

- **Mines hit for 60**, up from 18. A grunt has 20 HP; a mine is now a real event.
- **They are unreliable.** A normal enemy that steps on a mine sets it off 60% of the time. It rolls
  once per visit, and walking out of the trigger radius clears the roll so the next pass rolls
  again. **A boss always sets it off.**
- **The field grows with the tower.** Live cap is 6 + 2 per tier above 3; drop range is 3 + 0.75
  tiles per tier above 3. A deep Minesweeper covers a lane, not a tile.
- **A live mine owns its tile.** Nothing can be built on a mined square until it detonates: that is
  the trade for covering ground with damage that costs 2 salvage a wall but denies placement.

### Mortar — a lobbed shell (2026-12-09)

Cannon shells fly at 8 tiles/s instead of 14, and the view draws them on a faked 2.5D arc: the
sprite swells to its apex at the midpoint of the flight and settles back to its landing size. The
shell is still aimed at the target's predicted position, and its splash lands on impact.

### Aim is not perfect (2026-12-09)

Every non-homing weapon now has an aim error, in radians: Gun 0.06, Cannon 0.05, AA 0.035. A shot
is thrown off by up to that much either way; it can miss entirely. **The Marksman's spread is 0** —
it is the one exactly-accurate tower, which is what "Marksman" should mean. Beams are unaffected:
light does not drift.

A missed hitscan shot draws its roll from `missileSeed(tick, tower, shotCount)`, not from the run
RNG: accuracy must not reshuffle spawn lanes or build order. The projectile paths use the same
derivation. (The first cut drew from `s.rng` and did exactly that — the flyer fixture hash moved, and
half the map deltas turned out to be reshuffled lanes rather than balance.)

### Flak — an airburst (2026-12-09)

Flak splash is 1.6 tiles and damages **flyers only**. It is an anti-air burst: a ground unit
standing inside the radius takes nothing. That is what makes it the flyer-swarm answer rather than a
slow AA gun.

## What this review does not cover

- Whether the *enemy* side needs changes to make towers matter (armoured density, shielded cadence).
- Boss behaviour against each branch.
- The six maps that still inherit `open-field`'s wall plan — separate and already tracked.
- The cursor tower, and click income generally.
