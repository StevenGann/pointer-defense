import { officialLevels } from './officialMaps.ts';
import type { Level } from './levelCore.ts';

/**
 * Authored maps (docs/design.md §5).
 *
 * Each level is a 20 x 12 board of buildable tiles, a handful of wall tiles (`#`) and exactly one
 * start and one exit. Walls are part of the terrain — never buildable, never walkable — so a level
 * forces the route to wind before the player lays a single tower. The player's towers are still
 * walls, so mazing happens on top of the authored geometry.
 *
 * The official maps live as `PD2.` share codes in `src/core/officialMaps.ts`; the code is the
 * canonical form and `LEVELS` below is decoded from it at load. The level model and its validation
 * live in `src/core/levelCore.ts`, re-exported here so `levels.ts` keeps its public API.
 */

export type { Level, LevelToggle, Route } from './levelCore.ts';
export {
  MAX_TOGGLES,
  createGrid,
  levelFingerprint,
  levelProblemMessage,
  levelRoutes,
  levelToggles,
  toggleCombinations,
  toggleIndex,
  toggleOpenAt,
  togglePhase,
  toggleProgress,
  validateLevel,
} from './levelCore.ts';

/** The official maps, decoded from their share codes; the id and display name come from the entry. */
export const LEVELS: readonly Level[] = officialLevels();

/** The level a fresh run begins on; cycling before wave 1 visits the others. */
export const DEFAULT_LEVEL: Level = LEVELS[0];

/** The level for an id, falling back to the default so a stale id cannot crash the run. */
export function levelById(id: string): Level {
  return LEVELS.find((l) => l.id === id) ?? DEFAULT_LEVEL;
}
