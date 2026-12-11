# Fix pass — tooling, generated content and i18n gates

Branch `fix/tooling`. Findings T2–T5 from `.scratch/REVIEW.md`; T1 dropped by the orchestrator
(the `check(true, …)` sits inside an `if` that already proved the condition — a redundant log line,
left untouched).

## T1 — dropped

Not changed. `scripts/smoke.mjs:904` is a redundant `check(true, …)` log line, not a coverage hole.

## T2 — `public/art/manifest.json` drifts and nothing catches it — changed

- `scripts/art-manifest.mjs` now takes a `--check` flag. It scans `public/art` in memory, renders
  the manifest, and compares it against the committed file. On a mismatch it exits 1 and prints a
  unified diff (prefix/suffix trim + LCS over the middle, three lines of context per hunk) so an
  artist sees exactly which `rev` hashes went stale. On success it prints `art:check OK (250 assets
  match)`.
- `package.json` gains `"art:check": "node scripts/art-manifest.mjs --check"`, next to `news:check`
  and `maps:check`.
- Regenerated and committed the manifest: the nine `chrome/xp/caption-*` entries now carry the
  correct post-2026-12-07 rev hashes (`git diff` shows 9 insertions, 9 deletions — 36 diff lines
  in unified form).

Gate output (fresh, post-regeneration):

```
$ npm run -s art:check
art:check OK (250 assets match)
```

Negative output (stale manifest, captured before regeneration):

```
art:check FAIL — public/art/manifest.json differs from a fresh scan:
@@ -696,4 +696,4 @@
-      "rev": "910ecd8562"
+      "rev": "17fc47ea85"
    ...
@@ -736,1 +736,1 @@
-      "rev": "4c43975e20"
+      "rev": "92d8e9f7eb"
```

### `ach-art.mjs` / `upgrade-art.mjs` — skipped

These do not generate derived content; they copy a placeholder into any missing id file and never
overwrite. There is no content hash to drift — the only thing a `--check` could assert is "every id
file exists", which `predev`/`prebuild` self-heal on every run. A check mode is ~15 lines each (a
separate missing-count pass around the copy loop), not the five-line change the task set as the bar,
and the value over the existing idempotent build wiring is marginal. Noted, not implemented.

## T3 — `i18n:check` does not check i18n — changed

Moved the §47c orphan/missing comparison out of `scripts/smoke.mjs` into a shared
`checkLocalisation()` in `scripts/i18n-check.mjs`, and extended it to every locale:

- **missing** — a key referenced via `t('…')` / ``t(`…`)`` that no catalogue defines → error.
- **orphans** — an English key referenced by no code. A key reached only through a dynamic
  ``t(`prefix.${…}`)`` template is *not* an orphan (the prefix proves reachability), so what remains
  is genuinely unreachable → error.
- **incomplete locales** — a key present in English but missing from a translation → error, one
  report line per locale with a sample of the missing keys.

`npm run i18n:check` now runs all three in addition to the existing bare-literal scan.
`scripts/smoke.mjs` §47c now calls the same `checkLocalisation()` (three checks: missing, orphans,
incomplete locales) instead of its own inline English-only copy, so the two cannot drift. The
`parseCatalogueKeys` import in `smoke.mjs` was dropped as now unused.

Proof (scratch copy, in-memory; no tracked files touched):

```
$ node .scratch/i18n-negative.mjs
--- baseline (expect ok) ---
  (ok)

--- orphan key ---
  orphan key "menu.orphan.unused" is defined in English but referenced by no code
  locale es is missing 1 key(s) ... "menu.orphan.unused"
  ... (same for fr, zh-Hans, ru, uk, he)
  (FAIL)

--- dangling t() reference ---
  code references t("menu.file.does.not.exist") but no catalogue defines it
  (FAIL)

--- missing translation (es) ---
  locale es is missing 1 key(s) ... "menu.newAndReferenced"
  ... (same for every non-English locale)
  (FAIL)
```

Gate output (current tree):

```
$ npm run -s i18n:check
...
i18n:check OK
```

## T4 — sim harness reports waves started as waves survived — changed

Chose the first option: record cleared waves and use them for the survival/histogram metrics.

- `src/sim/run.ts` — `RunRecord` gains `clearedWaves: number` (there is no record schema/version
  field to bump), populated from `s.clearedWaves` alongside the existing `waveReached = s.wave`.
  `waveReached` is now documented as "last wave started"; a run defeated during wave N records
  `waveReached = N`, `clearedWaves = N - 1`.
- `scripts/sim-report.mjs` — survival curve, histogram, box plot and the summary table now read
  `clearedWaves`; headings relabelled "Waves cleared" (previously "Wave reached"/"waveReached").
- `scripts/mono-compare.mjs` — `waves` and `wavesPerK` now read `clearedWaves`.
- Both consumers accept committed `runs.jsonl` records that predate the field via a
  `clearedWavesOf(r)` fallback: a defeat without `clearedWaves` derives it as `waveReached - 1`, and
  a victory/wave-cap keeps `waveReached`. Committed `runs.jsonl` was **not** regenerated.
- `docs/SIMULATION.md` — the run-record schema now shows `waveReached` ("last wave started") and the
  new `clearedWaves` ("waves survived"), and the aggregates paragraph cites `clearedWaves`.

Proof (harness directly):

```
$ node --input-type=module -e "import { runOne } from './src/sim/run.ts';
  for (const seed of [1,2,3]) { const r = runOne({ mapId: 'corridor', policyId: 'spread', seed });
  console.log(JSON.stringify({ ended: r.ended, waveReached: r.waveReached, clearedWaves: r.clearedWaves })); }"
{"ended":"defeat","waveReached":10,"clearedWaves":9}
{"ended":"defeat","waveReached":10,"clearedWaves":9}
{"ended":"defeat","waveReached":10,"clearedWaves":9}
```

The committed `runs.jsonl` (old records, no `clearedWaves`) still reports cleanly through the
fallback: `sim-report.mjs` prints `spread  17  10.4  9.0 ...` (mean now 10.4 cleared waves, not the
inflated ~11.4 last-wave-started).

## T5 — `i18n:missing` can never fail — changed

- `scripts/i18n-missing.mjs` now honours `--strict`: when any locale is below 100% it exits 1; the
  default stays advisory (exit 0), and the header documents both modes.
- `package.json` keeps `i18n:missing` and adds `i18n:missing:strict`.

Gate output (all seven locales complete today, so the gate is latent):

```
$ npm run -s i18n:missing:strict
all 7 locales complete against 1040 keys
```

## Noticed but not fixed

- `scripts/map-audit.mjs` (seal/air metrics) is still not wired into any gate — out of scope, noted
  in the review's "Untested surfaces".
- `src/core/levelCore.ts:validateLevel` still does not assert route walkability — out of scope.
- `scripts/smoke.mjs` now prints **5339** `ok` lines (one more than the 5338 baseline), because §47c
  grew from two checks to three with the added locale-completeness check.

## Gates

```
$ npx tsc --noEmit          # exit 0
$ npm run -s smoke          # 5339 ok lines, then PASS
$ npm run -s i18n:check     # i18n:check OK
$ npm run -s maps:check     # maps:check OK (18 files match)
$ npm run -s news:check     # news:check OK (src/content/news.ts matches)
$ npm run -s art:check      # art:check OK (250 assets match)
```
