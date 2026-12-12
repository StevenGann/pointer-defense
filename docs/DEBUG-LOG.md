# The gameplay log

Status: shipped 2026-12-11. Owner: Guppy.

A run leaves a structured record of what the player did and what happened to them, downloadable from
**Cheats → Export game log** as JSON, or as CSV for a spreadsheet.

In the desktop build the export opens a save dialog and the notice reports the path it wrote; in the
browser build it is a normal download into the browser's download directory.

The reason it exists is that the balance bot is one scripted policy, and a scripted policy cannot tell
you what a person did with a tower. The log cannot reproduce a run — it carries no RNG — but it can be
laid beside a simulation: what a Mortar cost by wave 9, how often a wall died before the wave cleared,
where the salvage went.

## What it records

| type | written when | carries |
|---|---|---|
| `run-start` | a run is created (play, continue, daily, editor, reboot) | level, wave limit, daily seed, version, origin |
| `build` | `placeTower` succeeds | kind, tile, tier, cost, salvage after |
| `upgrade` | `upgradeTower` succeeds | kind, tile, new tier, cost, stats after |
| `branch` | `chooseBranch` succeeds | branch, new tier, cost, stats after |
| `sell` | `sellTower` succeeds | refund (negative cost), everything the tower was |
| `destroyed` | a wall is destroyed or a tower is wrecked | kind, tile, tier, branch |
| `offline` | a tower is driven to 0 HP | damage taken |
| `wave-start` | a wave is called | active modifiers |
| `wave-clear` | a wave's queue empties with no enemies left | clear bonus |
| `leak` | an enemy reaches the exit | enemy kind, integrity cost |

Every entry also carries `run`, `t` (wall-clock ms), `rt` (ms since that run started), `tick`,
`clock`, `wave`, `phase`, `salvage`, `integrity`, `enemies` and `towers`. The context is the point:
a build at wave 3 with 40 salvage is a different decision from the same build at wave 20 with 4000.

`stats` is the tower's `effectiveStats` at the moment of the entry — range, damage, interval and
splash — so a real DPS or DPS-per-cost curve can be read straight from the log instead of recomputed
from a model that might have drifted from the code.

## Why it is written from the core

The recorder calls sit inside `placeTower`, `upgradeTower`, `chooseBranch`, `sellTower` and the
destruction sites in `src/core/state.ts`, not in the input handlers. Two reasons:

- **No second implementation.** The `cost` in the log is the number the sim charged, and the `tier`
  is the tier it set. A logger in the click handler would have to recompute both and would drift.
- **Every path is covered.** Keyboard upgrades, the Ctrl+click sweep, and any future automation go
  through the same functions. A logged build cannot exist that the sim did not perform.

The log lives outside `RunState` on purpose: it is not simulation state, it touches no RNG, and it is
not in the run save. A missing or attached recorder changes nothing about a run.

## Storage and size

- Entries cap at **3000** (`GAMELOG_LIMIT`); the oldest are dropped, which keeps the end of a session.
- The log persists to `localStorage` under `pd-gamelog-v1`, written at most every 3 s and again on
  `pagehide`, so a reload or a crash does not lose the session.
- A full quota is caught and ignored: the in-memory log still exports.

## Reading a log

```python
import json
log = json.load(open('pointer-defense-log-20261211-2210.json'))
entries = log['entries']
spent = sum(e['cost'] for e in entries if e['type'] in ('build', 'upgrade', 'branch'))
# What the player bought per wave:
from collections import Counter
print(Counter((e['wave'], e.get('kind')) for e in entries if e['type'] == 'build'))
```

The CSV is flattened: `stats.range`, `stats.damage`, `stats.interval` and `stats.splash` are their
own columns, and `cost` is negative on a `sell` row.

## Tests

`scripts/smoke.mjs` covers the recorder (run numbering, the cap, run-relative time), the serializers
(the CSV header matches the declared columns, one row per entry) and the loader (bad input and an
unknown version return null rather than throwing).
