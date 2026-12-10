# Progression: the map roster

Status: design, not built. Owner: Guppy. Written 2026-12-08.

Maps are the progression. A new player has exactly one map; clearing it to the agreed wave opens the
next, and clearing the eighth opens the XP era (`docs/ERAS.md`). The sixteen other maps that ship
today are not the curriculum — they are content for later eras.

## The measured ladder

The simulator ranks maps by how deep the `builder` policy gets before losing, all seventeen maps,
seed 1, 2026-12-08. Same builder, same rules, so the differences are the terrain.

| Map | Wave reached | Note |
|---|---|---|
| turnstile | 34 | easiest |
| open-field | 30 | |
| shelves | 25 | ground route 74 vs air 14 — the widest air shortcut in the game |
| switchyard | 24 | |
| twin-halls | 24 | |
| corridor | 23 | |
| dumbbell | 23 | |
| ladder | 22 | |
| trident | 17 | |
| hourglass | 16 | flagged: no room to maze, route 1 tile from the exit |
| fork | 10 | |
| comb | 10 | |
| pinwheel | 10 | |
| gauntlet | 10 | |
| quarry | 10 | flagged: 53% buildable |
| ziggurat | 9 | |
| moat | 8 | hardest |

This is the first time the roster has had a measured order. The campaign order now follows the
curriculum in §The eight-map core rather than this table: the ladder measures how long a scripted
builder survives the terrain, and the core is ordered by what each board teaches. The two agree at
the ends (turnstile and open-field are the most forgiving boards; ladder is a late exam) and diverge
in the middle, where the difference between wave 23 and wave 24 says nothing a player can feel.

**Caveat:** the ladder is measured against a policy that dies around wave 18. The eight maps below
wave 16 are separated by only a few waves each, and the ranking above the middle could move once the
simulated builder learns to reach wave 50. Re-measure before locking the gates.

## The eight-map core

Easiest first, each with a job:

1. **corridor** — chokes and parallel lanes. First board: one route that bends, so placement matters
   before anything else does.
2. **shelves** — long ground route, short air route. Teaches that flyers ignore the maze, and that
   anti-air belongs where the paths converge.
3. **dumbbell** — two chambers joined; teaches splitting fire.
4. **switchyard** — shutters and state. Teaches that a solved map can change again.
5. **turnstile** — two routes, one board. Teaches that shape is a lever you can pull mid-run.
6. **open-field** — open ground. Teaches free-form mazing with nothing to hide behind.
7. **trident** — three approaches. Splitting fire across three lanes while the maze is still yours.
8. **ladder** — switchbacks; teaches upgrade timing over placement. The exam: everything at once.

## Gates

Map *n+1* opens when map *n* reaches its gate wave: **12, 15, 18, 21, 24, 27, 30** — seven gates
above the starting map. Unlock on *any* owned map, not only the previous one, so a player with a
favourite is not dragged off it. The gate is the map's own wave count, not a lifetime total.

Wave 12 is where type bosses begin, so the first gate lands exactly when the tutorial ends and the
player has met the first boss.

## What happens to the other nine

- The seven maps in the 8–10 band (fork, comb, pinwheel, gauntlet, quarry, ziggurat, moat) are the
  hardest terrain in the set and become later-era content, not core.
- **hourglass** and **quarry** are flagged by `scripts/map-audit.mjs` for structural reasons —
  hourglass offers one tile of mazing room, quarry is 53% buildable. They are candidates for
  revision rather than retirement, because a map that cannot be mazed is a different game.
- Nothing is deleted. A map that is bad today is a map that a better authoring pass can fix.

## Map authoring

Maps are stored as `PD2.` codes in `src/core/officialMaps.ts` and rendered to ASCII by
`npm run maps:render`. A new map clears `npm run maps:check` before it ships, and
`scripts/map-audit.mjs` scores it on route length, air share, seal cost, dead ends and buildable
percentage. The air-share figure is a description of the map's character, never a rejection: a map
where flyers cut across is a flyer map, and flyers are supposed to be a threat.

## Open questions and the default answer

- **Is a gate reached or passed?** Reaching it, and losing on that wave, does not count. The wave has
  to be survived.
- **Do gates carry across runs?** Yes — progression is a profile flag, not a run state.
- **Does an unlocked map unlock in a new run?** Yes. The roster does not reset.
- **What if a player starts on the daily instead of the campaign?** The daily runs on the highest
  unlocked map; the campaign is untouched by it.
