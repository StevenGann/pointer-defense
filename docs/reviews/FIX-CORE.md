# Fix pass — core simulation and state

Branch `fix/core`, worktree `/opt/data/.gitwork/pd-fix-core`.

## C2 — run-save integrity ceiling rejected a legitimate save

**Confirmed.** `startIntegrity = STARTING_INTEGRITY + specs.disk + treeEffects.integrity`
(`src/core/state.ts:714`). `SPEC_CAPS.disk` is 10 (`src/core/save.ts:150`), and the Restore tree's
integrity nodes are Spare Slot `+2` (`src/core/tree.ts:80`) and Safe Mode `+5`
(`src/core/tree.ts:98`). The old ceiling `MAX_INTEGRITY = 20 + 10 + 5 = 35` was therefore two short of
the reachable 37, so a max-Disk + Spare Slot + Safe Mode profile produced a save that `restoreRun`
rejected and deleted.

**Fix** (`src/core/runsave.ts:37`): `MAX_INTEGRITY` is now derived from the same three sources that
produce `startIntegrity`:

```ts
const MAX_TREE_INTEGRITY = TREE_NODES.reduce((sum, node) => sum + Math.max(0, node.effect.integrity ?? 0), 0);
const MAX_INTEGRITY = STARTING_INTEGRITY + SPEC_CAPS.disk + MAX_TREE_INTEGRITY;
```

`MAX_TREE_INTEGRITY` sums the positive integrity contributions of the authored tree nodes (Spare Slot
`+2`, Safe Mode `+5` = 7); Blue Screen's `-5` is ignored because it can only lower integrity and is
mutually exclusive with Safe Mode, so the sum is the exact reachable maximum. A future node or spec-cap
change can no longer desynchronise the ceiling, which is why this is preferred over hard-coding 37.

**Smoke** (`scripts/smoke.mjs`, "1b. Maximum legitimate integrity round-trips"): builds a max-Disk +
Spare Slot + Safe Mode profile, asserts it starts at 37, then round-trips it through
`captureRun`/`restoreRun` and asserts the integrity survives unchanged.

## C5 — non-AA splash, beams and chains still damaged flyers

**Confirmed.** `perEnemyDamage` applied `FLYER_OFF_KIND_DAMAGE` (0.1) to *any* tower kind except AA
(`src/core/state.ts:3225`), and the splash/beam/chain loops (`fireSplashAt`, `fireLine`, `fireChain`,
`fireBeam`) iterated every enemy in radius/line with no flyer filter. A Cannon shell, Laser beam or
Taser chain landing beside a flyer therefore chipped it at 0.1x, contradicting the rule that only the
Gun and the AA can hurt air.

**Fix** (`src/core/state.ts`):

- Scoped the 0.1x share to the Gun explicitly: `if (towerKind === 'gun')` (was `!== 'aa'`).
- Added a flyer filter mirroring acquisition (`AIR_TARGETABLE`) to the non-AA splash/beam/chain loops
  (`fireSplashAt`, `fireLine`, `fireBeam`, `fireChain`) and to `resolveShatterBursts` (a Cannon splash):

```ts
if (!AIR_TARGETABLE.has(t.kind) && baseEnemyKind(e.kind) === 'flyer') continue;
```

Resulting behaviour: Gun 0.1x on flyers, AA 2x (its own `flyerDamageMult`), every other tower zero. The
AA's Flak/missile paths are unchanged and already flyer-only; `fireShot` (the Gun) is intentionally not
filtered.

**Smoke** (`scripts/smoke.mjs`): the existing "refuse to acquire a flyer" check only proved non-AA
towers never *fire* at a lone flyer (no ground target), so it did not exercise the splash path. Added
three checks that park a flyer beside a ground target so the tower actually fires its splash/beam/chain
and assert the flyer stays untouched (Cannon splash, Laser beam, Taser chain). The Flak check at
`scripts/smoke.mjs:1370` was left alone: it probes the AA airburst (flyer takes full damage, ground is
untouched), which is unaffected by these changes.

## Also fixed — stale comment in `src/core/towers.ts`

`TOWER_UNLOCK_WAVE`'s `aa` comment claimed "every other tower now chips them at 0.25x". The constant
`FLYER_OFF_KIND_DAMAGE` is 0.1, and after the C5 fix only the Gun chips flyers. Corrected to "only the
Gun chips them (0.1x)". No balance number changed.

## Out of scope / skipped

- **C1** (RNG divisor) and **C3** (wave-0 saves): not touched, per instructions (orchestrator ruled C1
  and C3 false findings). Not re-investigated beyond confirming the C2 test had to set `wave = 1` to
  pass the existing `wave < 1` gate — the same thing the neighbouring run-save tests already do.
- **C4** (wave-clear economy) and **C6** (Bulk Discount II): doc-vs-code disagreements owned by the
  docs pass. Not touched.

## Noticed but not fixed

- `src/core/towers.ts:966` (AA Flak branch comment) says "full damage to flyers and half to ground",
  but the burst code is flyer-only; likewise the smoke comment at `scripts/smoke.mjs:1370` says "a
  ground unit inside the radius takes half" while the assertion checks the ground is untouched. Both are
  stale prose about Flak's retune (documented in `TOWER-REVIEW.md`/`FLYER-SWARMS.md`); left for the docs
  pass since no number is wrong.

## Gates

```
npx tsc --noEmit        clean (no output)
npm run -s smoke        5347 ok, 0 FAIL, PASS   (baseline before edits: 5338 ok, PASS)
npm run -s i18n:check   OK
npm run -s maps:check   OK (18 files match)
```

5347 = 5338 baseline + 9 new checks (3 in the max-integrity block, 6 across the three flyer
splash/beam/chain blocks).
