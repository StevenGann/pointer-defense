import { COLS, ROWS, inBounds, tileAt, type Grid, type Tile, type TileKind } from './grid.ts';
import { isSealed } from './pathfield.ts';
import { t } from '../i18n/index.ts';

/**
 * The level model and its validation, split from `levels.ts` so the codec can validate a level without
 * importing the `LEVELS` list (which depends on the codec to decode its share codes). `levels.ts`
 * re-exports everything here, so the public API of `levels.ts` is unchanged.
 */

/**
 * A map toggle ("shutter"): a buildable tile that flips between open floor and closed wall on its
 * own timer. Its state is a pure function of the run clock (§5.6): open while
 * `(clock + phaseTicks) % periodTicks < openTicks`, closed otherwise.
 */
export interface LevelToggle {
  readonly col: number;
  readonly row: number;
  /** Length of one full open/closed cycle, in ticks (e.g. 900 = 15 s at 60 Hz). */
  readonly periodTicks: number;
  /** Ticks of each cycle the toggle is open (0 = never open, period = never closed). */
  readonly openTicks: number;
  /** Offset added to the clock so two toggles on a map do not move in lockstep. */
  readonly phaseTicks: number;
}

/**
 * A route is a corridor of tiles from the spawn to the exit. When a level authors routes, every
 * spawned enemy is assigned one and paths only across that corridor's tiles, so a wall on one route
 * never re-routes the other. The order is only meaningful for drawing; pathing treats the route as
 * a set of walkable tiles.
 */
export type Route = readonly Tile[];

export interface Level {
  readonly id: string;
  /** Shown in the panel, e.g. 'The Corridor'. */
  readonly name: string;
  /** Wall tiles as [col, row]. */
  readonly walls: readonly (readonly [number, number])[];
  /** Walkable tiles that towers cannot be built on, as [col, row]. */
  readonly noBuild?: readonly (readonly [number, number])[];
  /** v0.10b: exactly one. */
  readonly starts: readonly Tile[];
  /** v0.10b: exactly one. */
  readonly exits: readonly Tile[];
  /** Optional map toggles (shutters); at most MAX_TOGGLES. */
  readonly toggles?: readonly LevelToggle[];
  /**
   * Optional authored corridors. Absent (or empty) means today's single implicit route over the whole
   * board, unchanged. When present, routes must be tile-disjoint except at the spawn and exit tiles.
   */
  readonly routes?: readonly Route[];
}

/** The most toggles a level may author: 2^4 = 16 combinations to check at load and on placement. */
export const MAX_TOGGLES = 4;

/**
 * A deterministic id for a level built from its geometry: walls, toggles, start and exit. The name
 * and the id itself are not part of the hash, so two levels that differ only by label still collide
 * — and that is fine, because the id is only used to key the board's static tile layer.
 */
export function levelFingerprint(level: Level): string {
  let h = 0x811c9dc5;
  const mix = (n: number): void => {
    for (let i = 0; i < 4; i++) {
      h ^= n & 0xff;
      h = Math.imul(h, 0x01000193);
      n >>>= 8;
    }
  };
  const walls = [...level.walls].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [c, r] of walls) {
    mix(c);
    mix(r);
  }
  const noBuild = [...(level.noBuild ?? [])].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [c, r] of noBuild) {
    mix(c);
    mix(r);
  }
  for (const t of [...(level.toggles ?? [])].sort((a, b) => a.col - b.col || a.row - b.row)) {
    mix(t.col);
    mix(t.row);
    mix(t.periodTicks);
    mix(t.openTicks);
    mix(t.phaseTicks);
  }
  mix(level.starts[0]?.col ?? -1);
  mix(level.starts[0]?.row ?? -1);
  mix(level.exits[0]?.col ?? -1);
  mix(level.exits[0]?.row ?? -1);
  return (h >>> 0).toString(16);
}

/** A plain-language description of a validateLevel reason, for the editor status line and the
 *  load-code dialog. Reused so the game and the editor never disagree about what is wrong. */
export function levelProblemMessage(reason: string): string {
  switch (reason) {
    case 'no-build out of bounds':
      return t('level.problem.noBuildBounds');
    case 'no-build on a wall tile':
      return t('level.problem.noBuildWall');
    case 'too many toggles':
      return t('level.problem.tooManyShutters');
    case 'toggle out of bounds':
      return t('level.problem.shutterOutOfBounds');
    case 'toggle on a wall tile':
      return t('level.problem.shutterOnWall');
    case 'toggle period must be positive':
      return t('level.problem.shutterPeriodPositive');
    case 'toggle open window out of range':
      return t('level.problem.shutterOpenWindowRange');
    case 'toggle combination seals the route':
      return t('level.problem.sealedRoute');
    case 'routes overlap':
      return t('level.problem.routesOverlap');
    default:
      return reason;
  }
}

/** The flat tile index of a toggle. */
export function toggleIndex(t: LevelToggle): number {
  return t.row * COLS + t.col;
}

/** The toggle's position within its cycle, folded into [0, periodTicks). */
export function togglePhase(t: LevelToggle, clock: number): number {
  const period = t.periodTicks;
  return ((clock + t.phaseTicks) % period + period) % period;
}

/** Open while (clock + phaseTicks) % periodTicks < openTicks; pure in the clock. */
export function toggleOpenAt(t: LevelToggle, clock: number): boolean {
  return togglePhase(t, clock) < t.openTicks;
}

/** Fraction (0..1) of the current state elapsed toward the next change; 0 at a flip, 1 just before it. */
export function toggleProgress(t: LevelToggle, clock: number): number {
  const period = t.periodTicks;
  const phase = togglePhase(t, clock);
  if (phase < t.openTicks) return t.openTicks === 0 ? 0 : phase / t.openTicks;
  const closed = period - t.openTicks;
  return closed === 0 ? 0 : (phase - t.openTicks) / closed;
}

/** The authored toggles of a level (empty when it has none). */
export function levelToggles(level: Level): readonly LevelToggle[] {
  return level.toggles ?? [];
}

/** The authored routes of a level (empty means today's single implicit route). */
export function levelRoutes(level: Level): readonly Route[] {
  return level.routes ?? [];
}

/**
 * Every reachable combination of toggle states, as the set of closed-toggle tile indices. A toggle
 * whose window is the whole period is never closed, one whose window is empty is never open; only a
 * partial window contributes both states, so at most 2^MAX_TOGGLES combinations are produced.
 */
export function toggleCombinations(toggles: readonly LevelToggle[]): ReadonlyArray<ReadonlySet<number>> {
  const alwaysClosed: number[] = [];
  const toggling: LevelToggle[] = [];
  for (const t of toggles) {
    if (t.openTicks >= t.periodTicks) continue; // always open
    if (t.openTicks <= 0) alwaysClosed.push(toggleIndex(t)); // always closed
    else toggling.push(t);
  }
  const out: Set<number>[] = [];
  const n = toggling.length;
  for (let mask = 0; mask < (1 << n); mask++) {
    const closed = new Set(alwaysClosed);
    for (let i = 0; i < n; i++) if (mask & (1 << i)) closed.add(toggleIndex(toggling[i]));
    out.push(closed);
  }
  return out;
}

/**
 * Load-time validation. Returns null when the level is safe to run, otherwise a named reason.
 * A level whose toggles can seal the spawn-to-exit route in any combination of states is rejected.
 */
export function validateLevel(level: Level): string | null {
  const toggles = levelToggles(level);
  if (toggles.length > MAX_TOGGLES) return 'too many toggles';
  const grid = createGrid(level);
  const wallSet = new Set(level.walls.map(([c, r]) => r * COLS + c));
  for (const [c, r] of level.noBuild ?? []) {
    if (!inBounds(c, r)) return 'no-build out of bounds';
    if (wallSet.has(r * COLS + c)) return 'no-build on a wall tile';
  }
  for (const t of toggles) {
    if (!inBounds(t.col, t.row)) return 'toggle out of bounds';
    if (tileAt(grid, t.col, t.row) !== 'buildable') return 'toggle on a wall tile';
    if (!(t.periodTicks > 0)) return 'toggle period must be positive';
    if (!(t.openTicks >= 0 && t.openTicks <= t.periodTicks)) return 'toggle open window out of range';
  }
  const reason = routeProblem(level);
  if (reason !== null) return reason;
  const spawn = level.starts[0];
  const exit = level.exits[0];
  for (const closed of toggleCombinations(toggles)) {
    if (isSealed(grid, closed, spawn, exit)) return 'toggle combination seals the route';
  }
  return null;
}

/** A tile is shared between routes legitimately only if it is a spawn or an exit tile. */
function isStartOrExit(level: Level, idx: number): boolean {
  for (const t of level.starts) if (t.row * COLS + t.col === idx) return true;
  for (const t of level.exits) if (t.row * COLS + t.col === idx) return true;
  return false;
}

/**
 * Routes must be tile-disjoint except at the spawn and exit: a tile that appears in two routes (and is
 * not one of those shared endpoints) would let one route's walls re-route the other, breaking the
 * isolation the mechanic depends on.
 */
function routeProblem(level: Level): string | null {
  const routes = levelRoutes(level);
  for (let i = 0; i < routes.length; i++) {
    const a = new Set<number>();
    for (const t of routes[i]) a.add(t.row * COLS + t.col);
    for (let j = i + 1; j < routes.length; j++) {
      for (const t of routes[j]) {
        const idx = t.row * COLS + t.col;
        if (a.has(idx) && !isStartOrExit(level, idx)) return 'routes overlap';
      }
    }
  }
  return null;
}

export function createGrid(level: Level): Grid {
  const tiles: TileKind[] = new Array<TileKind>(COLS * ROWS).fill('buildable');
  for (const [c, r] of level.walls) {
    tiles[r * COLS + c] = 'blocked';
  }
  for (const [c, r] of level.noBuild ?? []) {
    tiles[r * COLS + c] = 'no-build';
  }
  return { cols: COLS, rows: ROWS, tiles };
}
