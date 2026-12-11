# Fix pass — docs brought back in line with the code

Run against `.scratch/REVIEW.md` (35 findings, D1–D35). Every finding was checked against the code
before the doc was edited; each is listed applied / rejected / deferred below.

## Verdict by finding

| # | Finding | Result |
|---|---|---|
| D1 | 38+ specs still read "spec, not built" | **Applied** — 41 status lines flipped (38 "spec/design, not built" + `HELP-REVIEW`, `SIMULATION`, `PROGRESSION`). `ERAS.md` and `MINIGAMES.md` left alone (genuinely unbuilt). |
| D2 | QUEUE "Doing" item 1 (XP theme) is done | **Applied** — moved to "Shipped recently"; "Doing" now empty. |
| D3 | Ten tower kinds, AA missing | **Applied** — README + `design.md` §6.10 now list AA at wave 5. |
| D4 | QUEUE "Next" item 0 (desktop furniture) mostly done | **Applied** — narrowed to the DOS duotone decision. |
| D5 | QUEUE Cannon shell 14 vs 8 | **Applied** — `43444e2` entry notes the retune to 8. |
| D6 | `design.md` "six maps ship" | **Applied** (the "What is not built" bullet → seventeen). **M13 note left as historical** — it records what v0.10 shipped, not the current count. |
| D7 | `DAILY.md` map-selection rule | **Applied** — map is the highest unlocked roster map; the date hash only seeds the run. |
| D8 | `RUN-SAVE.md` integrity bound 1..20 | **Applied** — rewritten as the derived ceiling `1..(20 + Disk + Spare Slot + Safe Mode)`, no hard-coded number. |
| D9 | `SYNERGIES.md` Flak numbers | **Applied** — splash 1.6, flyers only, 117→59 ticks. Also fixed two derived figures the review listed only indirectly: "3.5×"→"1.8×" (§3.2) and "28%"→"56%" (§8). |
| D10 | `TOWER-REVIEW.md` applied-status and numbers | **Applied** — items 4–8 marked Applied; pierce/split/splash/tier numbers and the towerMix claim corrected. |
| D11 | `GLOBAL-UPGRADES.md` 37.5%→40%, 20px→22px | **Applied**. |
| D12 | `ACHIEVEMENTS.md` hidden/visible split | **Applied** — 90 visible + 28 hidden. |
| D13 | `MAP-SELECT.md` pre-campaign gallery | **Applied** — roster-driven, gate-locked gallery; `no-build` added. |
| D14 | `PATHING-REVIEW.md` BFS + first-neighbour tie-break | **Applied** — header note (Dijkstra, momentum/parity) + re-baselined hashes. |
| D15 | `HELP-PROSE`/`HELP-REVIEW` page counts | **Applied** — 41 pages, nine `.2` keys, dynamic topic count. |
| D16 | `LOCALES`/`LOCALIZATION` pre-split i18n | **Applied** — directory layout, catalogue help keys, `textWidth()` menu, `locales.ts` draft flag. |
| D17 | `SIMULATION.md` harness layout | **Applied** — 17 maps, no `tune.mjs`, corpus generated not committed. |
| D18 | `THEMED-WAVES.md` surge seed / tail-less surge | **Applied** — seed derived, no tail-less surge. |
| D19 | `PRESTIGE.md` `unlockAllTowers` | **Applied** — snippet dropped, status flipped. |
| D20 | `ADS-TIPS.md` 220×92 | **Applied** — 220×98. |
| D21 | `TRACER-LAYER.md` layer order | **Applied** — `'shots'` after `'towerBases'`, before `'towerSprites'`. |
| D22 | `MORTAR-RECOIL.md` quality level | **Applied** — `full` and `no-shadows`. |
| D23 | `TIER-20.md` rate-branch cap | **Applied** — cap 2.5 (rate) vs 4 (other). |
| D24 | `REPEATER-T5.md` Flak multiplier | **Applied** — `(1.2)`. |
| D25 | `FLYER-TAPER.md` wave-75 row | **Applied** — 48 | 28. |
| D26 | `MAPS-BATCH-3.md` route counts | **Applied** — route column now counts tiles (71/74/31/29/31/31/31), matching `maps-check`/`docs/maps/README.md`. The generated `README.md` was not hand-edited. |
| D27 | `LINE-TRACERS`/`CANNON-NO-TRACER` tracer state | **Applied** — shipped state (gun + laser via `TRACER_COLOR`). |
| D28 | weak-point notch | **Applied** — README and `ENEMY-FACING-TICK` now say leading-edge arc / `WEAK_POINT_KILL_BONUS`. |
| D29 | QUEUE stale refs | **Applied** — `HEAD`→`6cb4423`, `index-D-IrjDir`→`3058876`, 910→1040 keys. |
| D30 | Stale source line references | **Applied** — re-anchored (`exitRun` 1321, `maybeSaveRun` 759, restore texts 385–402, `fireFlakShell`/`burstShell` 4227/4353, editor escape 2207, `SLOW-TINT` 2520/962, restore stepper 224). |
| D31 | `KONAMI-CHEATS.md` symbols | **Applied** — `cheatsUnlocked`/`menuItems()`. |
| D32 | `POINTER-UPGRADE-GATE.md` function | **Applied** — `upgradePointer`. |
| D33 | `RUN-RECORDS.md` missing field | **Applied** — `wrecks` + daily fields. |
| D34 | `GLOSSARY.md` Chinese Integrity | **Applied** — 完整度. |
| D35 | `architecture.md` stale tree | **Applied** — tree refreshed; `chrome.ts` no longer described as "Windows 95". |

**Rejected:** none outright. **Partially applied:** D6 — the "What is not built" bullet now says
seventeen maps, but the M13 milestone note ("six maps", `design.md` ~1888) was left as-is because it
records what v0.10 delivered at that milestone, not the current count. Changing it to "seventeen"
would misstate history.

## D1 — status flips, with the evidence found for each

All 41 flipped to `Status: shipped.` (or `audit complete, fixes shipped.` for `HELP-REVIEW`), and the
"written against `main` at `<sha>`" provenance dropped. Evidence per file (the implementing symbol or
module):

1. `AA-HALO-AND-BASE-CLEANUP` — `SYNERGY_HALO_AA_CELLS` / `synergyHaloCells` (`src/core/synergy.ts:122-132`); `this.towerBases.removeChildren()` (`src/view/board.ts:1062`).
2. `ADS-PROGRESS` — `AD_W=220`/`AD_H=98` (`src/core/ads.ts:73-74`).
3. `ADS-TIPS` — `src/content/adTips.ts`, `ads.tip.*` keys.
4. `CANNON-NO-TRACER` — `TRACER_COLOR` (`src/view/board.ts:100`).
5. `CANNON-SHELLS` — `CANNON_SHELL_SPEED = 8` (`src/core/projectiles.ts:38`); `fireFlakShell`/`burstShell`.
6. `CURSOR-WAVE-RESET` — `cursorHome` and the reset in `startWave` (`src/core/state.ts:1626-1628`).
7. `DEFEAT-RP` — `defeatCredited` (`src/core/runsave.ts:123`); `creditDefeatPayout` (`src/core/state.ts:1720`).
8. `DETAIL-BRANCH-ROW` — `hud.towerBranch: '{branch}'` (`src/view/hud.ts:733`, `src/i18n/en/hud.ts:49`).
9. `EDITOR-EXIT` — `exitEditor()` (`src/main.ts:1306`), screen-aware `exitRun` (`src/main.ts:1321`).
10. `ENEMY-FACING-TICK` — `WEAK_ARC_HALF_ANGLE` (`src/core/enemies.ts:396`).
11. `FROST-PULSE` — Frost branch `slowFactor: 0.2`, `slowTicks` 4.0 s (`src/core/towers.ts:946`).
12. `HELP-REVIEW` — `HELP_PAGES` builds 41 pages (`src/content/help.ts:625`).
13. `KONAMI-CHEATS` — `cheatsUnlocked` / `setCheatsUnlocked` (`src/core/cheats.ts:12-21`).
14. `LINE-TRACERS` — `TRACER_COLOR` (gun + laser only, `src/view/board.ts:100`).
15. `LOSS-TO-MENU` — `exitRun` (`src/main.ts:1321`); `hud.mainMenu`.
16. `MAP-SELECT` — `openMaps()` (`src/main.ts:1148`), gallery over `ROSTER`.
17. `MAPS-BATCH-2` — Moat/Hourglass/Trident/Switchyard in `OFFICIAL_MAPS`.
18. `MAPS-BATCH-3` — Comb/Shelves/Pinwheel/Twin Halls/Ziggurat/Gauntlet/Quarry in `OFFICIAL_MAPS`.
19. `MENU-SUBMENUS` — `menuItems()` and the Spawn flyout (`src/view/chrome.ts`).
20. `MORTAR-RECOIL` — recoil drawn for every level except `lean` (`src/view/board.ts:1560`).
21. `NO-BUILD-TILE` — `'no-build'` thumbnail cell (`src/core/thumb.ts:16`).
22. `PATHING-TIEBREAK` — momentum-then-parity in `stepToward` (`src/core/pathfield.ts`).
23. `PRESTIGE` — `unlockedTowers.includes(kind)` (`src/core/state.ts:291`); early-access migration (`src/core/save.ts:459`).
24. `PROGRESSION` — `ROSTER` (`src/core/roster.ts:26`).
25. `RESTORE-TAB-LEAK` — `clearRestoreTabTexts()` (`src/view/restore.ts:518`).
26. `RUN-VISUAL-RESET` — `resetRunVisuals()` (`src/main.ts:440`), five call sites.
27. `SIMULATION` — `scripts/sim.mjs` + `src/sim/` (`generateCorpus`, `run.ts`).
28. `SLOW-TINT` — `SLOW_TINT = 0xbfdfff` (`src/view/board.ts:299`).
29. `SYNERGIES-BATCH-2` — `SYNERGIES` rows (`src/core/synergy.ts`).
30. `SYNERGIES` — `SYNERGIES` / `synergyLayout` (`src/core/synergy.ts`).
31. `THEMED-WAVES` — `surgeSeedFor` / `surgePlan` (`src/core/surges.ts`).
32. `TOWER-BASE-SPLIT` — `'towerBases'` layer and `towerBaseSprite`/`wallOverlaySprite` (`src/view/board.ts:289,601,640`).
33. `TOWER-SYNERGY-TOOLTIP` — `Synergy: {name}` line (`src/view/tooltipText.ts:201`).
34. `TRACER-LAYER` — `'shots'` layer (`src/view/board.ts:289`).
35. `TREE-TEXT-ANCHORS` — per-field anchor table (`src/view/restore.ts:113`).
36. `TREE-TOOLTIPS` — `treeNodeTooltipLines` (`src/view/restore.ts:131`).
37. `UI-SCALE` — `UI_SCALES` / `profile.uiScale` (`src/core/save.ts:69`).
38. `UI-SCALE-FLOOR` — `MIN_LOGICAL_W/H`, `effectiveUiScale` (`src/core/save.ts:73-81`).
39. `UPGRADES-OK-BUY` — visible-window row loop + `ok`/`cancel` controls (`src/view/upgrades.ts:251`).
40. `UPGRADES-SCROLL` — `(i - list.firstRow) * UPGRADE_ROW_H` (`src/view/upgrades.ts:172`).
41. `WEIGHTED-PATHING` — `dijkstra` (`src/core/pathfield.ts:107`).

Left as "not built": `ERAS.md`, `MINIGAMES.md` (no implementing code exists).

## What the review missed (or under-specified)

- **D9** flagged `SYNERGIES.md` line 91 ("3.5×") and line 262 ("28%") only via the "117 ticks" figure;
  both are derived from the same stale interval and were updated too (→ "1.8×", "56%").
- **D5**'s "Where" is QUEUE-only, but the same 14-vs-8 contradiction also lived in `CANNON-SHELLS.md:16`
  (and its derived 0.21 s / 13 tick flight time). Both corrected, since `CANNON_SHELL_SPEED = 8` makes
  the flight 0.38 s / 23 ticks at the Cannon's 3.0-tile range.
- **README key range.** The review said to change "nine tower kinds" to "ten tower kinds"; the actual
  control row reads "`1`–`9` Select the nine tower kinds". Keys `1`–`9` do select only nine of the ten
  kinds (`src/input/mouse.ts:790-798` — `Number(key)` is 0–9 and 0 is rejected, so the Cursor has no
  digit key). Wording changed to "Select a tower kind" rather than asserting a count, and the ten-kind
  count lives in the unlock paragraph instead.

## Gates

```
npx tsc --noEmit            -> exit 0
npm run -s i18n:check       -> "i18n:check OK"
npm run -s maps:check       -> "maps:check OK (18 files match)"
```

`docs/maps/README.md` was not regenerated by hand (it is the `maps-check.mjs` output and already
carried the correct tile counts); `MAPS-BATCH-3.md` was edited to match it, and `maps:check` still
reports the files match.
