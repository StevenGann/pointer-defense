# Gotchas

Problems that took real effort to find. Read this before you start work. Each entry: symptom, cause, fix.

## Frame time collapses with many towers and a stacked wave (2026-12-07)

- **Symptom:** 260 ms frames at 800 enemies and 43 towers. At 300 enemies the frame time was either
  11 ms or 81 ms, and a single hitch moved it from one to the other. `?prof=1` showed the draw
  stages at under 4 ms in total, so the profile pointed nowhere.
- **Cause:** `shieldedByPopup` in `src/core/state.ts` scanned every enemy, once per enemy per tower
  per tick: O(towers x enemies^2). `step` then ran up to 15 catch-up ticks per frame, which made a
  slow frame cause the next slow frame. `?prof=1` times the draw stages only, not `step`.
- **Fix:** keep the list of pop-ups and rebuild it only when the enemy array grows or is replaced.
  See docs/PERFORMANCE.md §6.
- **Lesson:** measure the sim with towers on the board. A benchmark with few towers hides every
  per-tower loop.

## One smoke check fails on a Windows checkout only (2026-12-07)

- **Symptom:** `editor: a dialog closes on Escape before the editor is left` fails locally and passes in CI.
- **Cause:** the check searches `src/main.ts` for a string with `\n` in it. With `core.autocrlf=true`
  the working tree has CRLF line ends.
- **Fix:** the check now normalises CRLF to LF before it searches.
