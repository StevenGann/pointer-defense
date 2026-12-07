/**
 * Random map generator and the corpus (PHASE 4).
 *
 * `generateMap(seed, style)` is a pure, deterministic function: the same seed and style always
 * produce the same `Level` (or the same `null`). It never touches `Math.random`, `Date.now`, the
 * clock, the DOM or any I/O — the only randomness is a private splitmix32 stream seeded from the
 * argument.
 *
 * Three styles carve the same left-edge spawn / right-edge exit board to different wall densities,
 * so a tuning change can be judged on open ground as well as in a maze:
 *   - `maze`: the current perfect-maze carve, roughly 37% walls;
 *   - `medium`: the maze, then extra walls knocked out until roughly 30% are wall;
 *   - `open`: mostly-open floor with scattered blocks and short runs of wall, roughly 15% walls.
 *
 * Validation uses the game's own pathing, exactly as `createRunState` builds the initial state: the
 * grid comes from `createGrid`, the ground field from `buildField` with an empty blocked set, and the
 * route length from `pathTiles(field, start).length`. A candidate is rejected (returns `null`) when
 * any validity rule fails; `generateCorpus` re-rolls with the next derived seed.
 */

import { COLS, ROWS, inBounds, type Tile } from '../core/grid.ts';
import { buildField, isSealed, pathTiles } from '../core/pathfield.ts';
import { createGrid, type Level } from '../core/levels.ts';

/** The three map styles; the corpus splits across them so density has variety. */
export type MapStyle = 'maze' | 'medium' | 'open';

/** Orthogonal steps, in a fixed order the shuffler reorders per step. */
const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** How much of the board the maze carve opens to buildable floor (the rest stays wall). */
const OPEN_FRACTION = 0.6;

/** How greedy the corridor carve is: this share of steps head toward the exit, the rest wander. */
const GREED = 0.65;

/** Target wall fraction per style; validation hard-requires at least 45% buildable (≤ 55% walls). */
const WALL_TARGET: Record<MapStyle, number> = {
  maze: 0.37,
  medium: 0.3,
  open: 0.15,
};

/** The fewest tiles the game's spawn->exit route may span. */
const MIN_ROUTE = 16;

/** The most tiles the game's spawn->exit route may span. */
const MAX_ROUTE = 95;

/** Minimum buildable fraction, exactly as the spec demands. */
const MIN_BUILDABLE = 0.45;

const idx = (c: number, r: number): number => r * COLS + c;

/**
 * splitmix32: a small, pure 32-bit PRNG. Each call returns the next float in [0, 1). Kept local so
 * the generator never depends on the run's own rng stream and can be reasoned about in isolation.
 */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x9e3779b9) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 16), 0x21f0aaad);
    t = Math.imul(t ^ (t >>> 15), 0x735a2d97);
    t = t ^ (t >>> 15);
    return (t >>> 0) / 0x100000000;
  };
}

function randInt(rand: () => number, n: number): number {
  return Math.floor(rand() * n);
}

function distTo(c: number, r: number, exit: Tile): number {
  return Math.abs(c - exit.col) + Math.abs(r - exit.row);
}

/** Pick the next corridor step: mostly downhill toward the exit, sometimes a random wander. */
function pickStep(candidates: readonly Tile[], exit: Tile, rand: () => number): Tile {
  if (rand() < GREED) {
    let best = Infinity;
    for (const t of candidates) best = Math.min(best, distTo(t.col, t.row, exit));
    const downhill = candidates.filter((t) => distTo(t.col, t.row, exit) === best);
    return downhill[randInt(rand, downhill.length)];
  }
  return candidates[randInt(rand, candidates.length)];
}

/** The count of buildable (open) tiles in a grid. */
function openCount(wall: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < wall.length; i++) if (wall[i] === 0) n++;
  return n;
}

/** The count of wall (blocked) tiles in a grid. */
function wallCount(wall: Uint8Array): number {
  return wall.length - openCount(wall);
}

function openFrontier(wall: Uint8Array): Set<number> {
  const frontier = new Set<number>();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (wall[idx(c, r)] !== 0) continue;
      for (const [dc, dr] of DIRS) {
        const cc = c + dc;
        const rr = r + dr;
        if (inBounds(cc, rr) && wall[idx(cc, rr)] === 1) frontier.add(idx(cc, rr));
      }
    }
  }
  return frontier;
}

/**
 * Grow the open region (buildable floor) from the carved corridor until the board is at least
 * `OPEN_FRACTION` open, drawing from the wall frontier so every opened tile stays connected to the
 * corridor and can never be a lone buildable tile sealed on all four sides.
 */
function growOpen(wall: Uint8Array, rand: () => number, openTarget: number): void {
  const frontier = openFrontier(wall);
  let open = openCount(wall);
  while (open < openTarget && frontier.size > 0) {
    const arr = Array.from(frontier);
    const pick = arr[randInt(rand, arr.length)];
    const c = pick % COLS;
    const r = (pick - c) / COLS;
    wall[pick] = 0;
    open++;
    frontier.delete(pick);
    for (const [dc, dr] of DIRS) {
      const cc = c + dc;
      const rr = r + dr;
      if (inBounds(cc, rr) && wall[idx(cc, rr)] === 1) frontier.add(idx(cc, rr));
    }
  }
}

/**
 * Remove a few walls that sit between two open tiles, turning the tree-like carve into a map with
 * loops. Removing such a wall only ever adds floor, so it can never disconnect the route, seal a
 * tile, or lengthen the shortest path.
 */
function openLoops(wall: Uint8Array, rand: () => number, count: number): void {
  for (let guard = 0; guard < count * 8; guard++) {
    if (count <= 0) break;
    const between: number[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = idx(c, r);
        if (wall[i] !== 1) continue;
        let openN = 0;
        for (const [dc, dr] of DIRS) {
          const cc = c + dc;
          const rr = r + dr;
          if (inBounds(cc, rr) && wall[idx(cc, rr)] === 0) openN++;
        }
        if (openN >= 2) between.push(i);
      }
    }
    if (between.length === 0) return;
    const pick = between[randInt(rand, between.length)];
    wall[pick] = 0;
    count--;
  }
}

/**
 * Remove walls with at least one open neighbour until the wall fraction is at most `fraction`. A
 * removed wall becomes a buildable tile that is immediately adjacent to open floor, so it can never
 * be enclosed, and removing floor never disconnects the route or lengthens it — only the wall count
 * drops. Used by the `medium` style to knock a maze down to a sparser density.
 */
function knockToFraction(wall: Uint8Array, rand: () => number, fraction: number): void {
  const target = Math.floor(wall.length * fraction);
  while (wallCount(wall) > target) {
    const exposed: number[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = idx(c, r);
        if (wall[i] !== 1) continue;
        let openN = 0;
        for (const [dc, dr] of DIRS) {
          const cc = c + dc;
          const rr = r + dr;
          if (inBounds(cc, rr) && wall[idx(cc, rr)] === 0) openN++;
        }
        if (openN >= 1) exposed.push(i);
      }
    }
    if (exposed.length === 0) break;
    wall[exposed[randInt(rand, exposed.length)]] = 0;
  }
}

/**
 * Scatter blocks and short runs of wall across an otherwise-open board until roughly the `open`
 * target. The spawn and exit — and every tile orthogonally beside them — stay clear, so the route
 * always has room to leave and arrive; the final validity pass re-rolls the rare candidate whose
 * scattered walls happen to seal or enclose a tile.
 */
function buildOpen(wall: Uint8Array, start: Tile, exit: Tile, rand: () => number): void {
  wall.fill(0);
  const target = Math.floor(wall.length * WALL_TARGET.open);
  const reserved = new Set<number>([idx(start.col, start.row), idx(exit.col, exit.row)]);
  for (const [dc, dr] of DIRS) {
    for (const t of [start, exit]) {
      const c = t.col + dc;
      const r = t.row + dr;
      if (inBounds(c, r)) reserved.add(idx(c, r));
    }
  }

  let placed = 0;
  for (let guard = 0; guard < 4000 && placed < target; guard++) {
    const c = randInt(rand, COLS);
    const r = randInt(rand, ROWS);
    const roll = rand();
    let cells: [number, number][];
    if (roll < 0.5) {
      if (c + 1 >= COLS || r + 1 >= ROWS) continue;
      cells = [
        [c, r],
        [c + 1, r],
        [c, r + 1],
        [c + 1, r + 1],
      ];
    } else if (roll < 0.78) {
      if (c + 2 >= COLS) continue;
      cells = [
        [c, r],
        [c + 1, r],
        [c + 2, r],
      ];
    } else {
      const len = rand() < 0.5 ? 2 : 3;
      if (r + len - 1 >= ROWS) continue;
      cells = [];
      for (let i = 0; i < len; i++) cells.push([c, r + i]);
    }
    if (placed + cells.length > target) continue;
    let ok = true;
    for (const [cc, rr] of cells) {
      const i = idx(cc, rr);
      if (wall[i] === 1 || reserved.has(i)) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    for (const [cc, rr] of cells) wall[idx(cc, rr)] = 1;
    placed += cells.length;
  }
}

/**
 * The game's own measure of the spawn->exit route length: build the grid exactly as `createRunState`
 * does, build the ground field with an empty blocked set, and walk downhill with `pathTiles`.
 */
function gameRouteLength(level: Level): number {
  const grid = createGrid(level);
  const start = level.starts[0];
  const exit = level.exits[0];
  const field = buildField(grid, new Set(), exit);
  return pathTiles(field, start).length;
}

/**
 * All four validity rules from the spec, measured through the game's pathing. Each must hold for the
 * level to be accepted:
 *   - the spawn->exit route is not sealed at spawn time (`isSealed` with an empty blocked set);
 *   - the game's own route length is between MIN_ROUTE and MAX_ROUTE tiles;
 *   - at least MIN_BUILDABLE of the tiles are buildable (not wall);
 *   - no buildable tile is enclosed by walls on all four sides.
 */
function isValid(level: Level): boolean {
  const grid = createGrid(level);
  const start = level.starts[0];
  const exit = level.exits[0];

  if (isSealed(grid, new Set(), start, exit)) return false;

  const route = gameRouteLength(level);
  if (route < MIN_ROUTE || route > MAX_ROUTE) return false;

  let buildable = 0;
  for (const k of grid.tiles) if (k === 'buildable') buildable++;
  if (buildable / grid.tiles.length < MIN_BUILDABLE) return false;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (grid.tiles[idx(c, r)] !== 'buildable') continue;
      let enclosed = true;
      for (const [dc, dr] of DIRS) {
        const cc = c + dc;
        const rr = r + dr;
        if (!inBounds(cc, rr) || grid.tiles[idx(cc, rr)] !== 'blocked') {
          enclosed = false;
          break;
        }
      }
      if (enclosed) return false;
    }
  }
  return true;
}

/**
 * Carve the maze base both `maze` and `medium` start from: a winding one-tile-wide corridor dug from
 * the spawn to the exit with a randomized depth-first search, then the surrounding wall pocket opened
 * out into buildable floor. The board is all wall to begin with; this leaves roughly 40% walls.
 */
function carveMaze(wall: Uint8Array, start: Tile, exit: Tile, rand: () => number): boolean {
  wall.fill(1);

  const visited = new Uint8Array(COLS * ROWS);
  visited[idx(start.col, start.row)] = 1;
  const stack: Tile[] = [start];
  let reached = false;
  for (let guard = 0; guard < COLS * ROWS * 8 && stack.length > 0 && !reached; guard++) {
    const cur = stack[stack.length - 1];
    if (cur.col === exit.col && cur.row === exit.row) {
      reached = true;
      break;
    }
    const candidates: Tile[] = [];
    for (const [dc, dr] of DIRS) {
      const c = cur.col + dc;
      const r = cur.row + dr;
      if (!inBounds(c, r)) continue;
      if (visited[idx(c, r)]) continue;
      candidates.push({ col: c, row: r });
    }
    if (candidates.length === 0) {
      stack.pop();
      continue;
    }
    const next = pickStep(candidates, exit, rand);
    visited[idx(next.col, next.row)] = 1;
    stack.push(next);
  }
  if (!reached) return false;
  for (const t of stack) wall[idx(t.col, t.row)] = 0;

  growOpen(wall, rand, Math.floor(COLS * ROWS * OPEN_FRACTION));
  return true;
}

/**
 * Generate one map from a seed and style, or `null` when the result fails validation (the caller
 * re-rolls with a derived seed). Deterministic and pure.
 */
export function generateMap(seed: number, style: MapStyle = 'maze'): Level | null {
  const rand = makeRng(seed);

  // Spawn on the left edge, exit on the right edge, at least four rows apart.
  let rs = randInt(rand, ROWS);
  let re = randInt(rand, ROWS);
  for (let guard = 0; Math.abs(rs - re) < 4 && guard < 32; guard++) re = randInt(rand, ROWS);
  if (Math.abs(rs - re) < 4) re = (rs + 6) % ROWS;

  const start: Tile = { col: 0, row: rs };
  const exit: Tile = { col: COLS - 1, row: re };

  // 1 = wall (blocked), 0 = open (buildable).
  const wall = new Uint8Array(COLS * ROWS);

  if (style === 'open') {
    buildOpen(wall, start, exit, rand);
  } else {
    if (!carveMaze(wall, start, exit, rand)) return null;
    if (style === 'medium') {
      knockToFraction(wall, rand, WALL_TARGET.medium);
    } else {
      openLoops(wall, rand, 6);
    }
  }

  const walls: [number, number][] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (wall[idx(c, r)] === 1) walls.push([c, r]);

  const level: Level = {
    id: `gen-${seed}`,
    name: style,
    walls,
    starts: [start],
    exits: [exit],
  };

  return isValid(level) ? level : null;
}

/** A geometry signature for de-duplicating the corpus: walls, spawn and exit, but never the id. */
function signature(level: Level): string {
  const walls = level.walls.map(([c, r]) => `${c},${r}`).join(';');
  return `${level.starts[0].col},${level.starts[0].row}|${level.exits[0].col},${level.exits[0].row}|${walls}`;
}

/** How many failed attempts one map slot may burn before the corpus raises. */
const MAX_ATTEMPTS_PER_MAP = 200;

/**
 * Generate `count` valid, distinct maps of one style, retrying with successive derived seeds. Each
 * map slot gets at most MAX_ATTEMPTS_PER_MAP rejected attempts before this throws a clear error. The
 * returned ids are `gen-<seed>` where `<seed>` is the seed that actually produced the map.
 */
export function generateCorpus(count: number, seed: number, style: MapStyle = 'maze'): Level[] {
  const out: Level[] = [];
  const seen = new Set<string>();
  let s = seed;
  while (out.length < count) {
    let rejected = 0;
    let accepted = false;
    while (!accepted) {
      if (rejected >= MAX_ATTEMPTS_PER_MAP) {
        throw new Error(
          `generateCorpus: ${MAX_ATTEMPTS_PER_MAP} rejected attempts while generating map ${out.length + 1} of ${count} (seed ${seed}, style ${style})`,
        );
      }
      const level = generateMap(s, style);
      s++;
      if (level === null) {
        rejected++;
        continue;
      }
      const key = signature(level);
      if (seen.has(key)) {
        rejected++;
        continue;
      }
      seen.add(key);
      out.push(level);
      accepted = true;
    }
  }
  return out;
}

/**
 * Generate `count` maps split as evenly as possible across the three styles, then shuffle the result
 * with a deterministic PRNG so the corpus reads as a mix rather than three style blocks. Each style
 * draws from its own seed window so a style's maps never collide with another's.
 */
export function generateMixedCorpus(count: number, seed: number): Level[] {
  const styles: MapStyle[] = ['maze', 'medium', 'open'];
  const per = Math.floor(count / styles.length);
  const rem = count - per * styles.length;
  const pooled: Level[] = [];
  let s = seed;
  for (let i = 0; i < styles.length; i++) {
    const n = per + (i < rem ? 1 : 0);
    pooled.push(...generateCorpus(n, s, styles[i]));
    s += 0x10000;
  }
  const rand = makeRng(seed ^ 0x9e3779b9);
  for (let i = pooled.length - 1; i > 0; i--) {
    const j = randInt(rand, i + 1);
    const tmp = pooled[i];
    pooled[i] = pooled[j];
    pooled[j] = tmp;
  }
  return pooled;
}
