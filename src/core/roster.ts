import { levelById, type Level } from './levels.ts';
import type { RunRecord } from './save.ts';

/**
 * The campaign roster (docs/PROGRESSION.md): the eight-map core, in curriculum order, each with the
 * gate wave that opens it. Unlock state is never stored — it is derived from the run records alone,
 * which already carry the highest wave survived per map (`RunRecord.clearedWaves`).
 *
 * The roster is expressed as data, one `{ id, gate }` entry per map, so a later era collection is the
 * same shape and not a special case: an era is another `readonly RosterMap[]` whose first entry carries
 * the gate that opens it. The first campaign map's gate is 0 — it is always available.
 */

export interface RosterMap {
  /** The authored map id, a key in the level list (`levels.ts`). */
  readonly id: string;
  /**
   * The wave the player must have survived — on any owned map — for this map to unlock. A gate is
   * reached only by surviving that wave, so a defeat on the gate wave does not count. 0 means the map
   * is always available.
   */
  readonly gate: number;
}

/** The core campaign set, easiest first (docs/PROGRESSION.md §The eight-map core). */
export const ROSTER: readonly RosterMap[] = [
  { id: 'turnstile', gate: 0 },
  { id: 'open-field', gate: 12 },
  { id: 'shelves', gate: 15 },
  { id: 'switchyard', gate: 18 },
  { id: 'corridor', gate: 21 },
  { id: 'dumbbell', gate: 24 },
  { id: 'ladder', gate: 27 },
  { id: 'trident', gate: 30 },
];

/** The highest wave the player has survived on any map, from the run records alone. */
export function highestSurvivedWave(runs: readonly RunRecord[]): number {
  let best = 0;
  for (const r of runs) if (r.clearedWaves > best) best = r.clearedWaves;
  return best;
}

/**
 * How many campaign maps are unlocked. Map 1 is always available; each later map opens once the
 * highest survived wave reaches its gate. Unlocks are monotonic, so the unlocked set is a prefix.
 */
export function unlockedCount(runs: readonly RunRecord[]): number {
  const best = highestSurvivedWave(runs);
  let n = 0;
  for (const entry of ROSTER) {
    if (entry.gate === 0 || best >= entry.gate) n++;
  }
  return n;
}

/** Whether the roster map at `index` is unlocked. */
export function isRosterUnlocked(index: number, runs: readonly RunRecord[]): boolean {
  return index >= 0 && index < unlockedCount(runs);
}

/** The gate that unlocks the roster map at `index` (0 for the first map). */
export function rosterGateAt(index: number): number {
  return ROSTER[index]?.gate ?? 0;
}

/** The roster index for a map id, or -1 when the id is not in the campaign set. */
export function rosterIndexForId(id: string): number {
  return ROSTER.findIndex((e) => e.id === id);
}

/** The authored level for a roster index, falling back to the first map on a stale index. */
export function rosterLevelAt(index: number): Level {
  const id = ROSTER[index]?.id ?? ROSTER[0].id;
  return levelById(id);
}

/** The highest unlocked map's level — the map the daily runs on (docs/PROGRESSION.md §Open questions). */
export function highestUnlockedLevel(runs: readonly RunRecord[]): Level {
  return rosterLevelAt(unlockedCount(runs) - 1);
}
