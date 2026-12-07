/**
 * Random map generator and the corpus (PHASE 3).
 *
 * `generateMap(seed)` is a pure, deterministic function: the same seed always produces the same
 * `Level` (or the same `null`). It never touches `Math.random`, `Date.now`, the clock, the DOM or
 * any I/O — the only randomness is a private splitmix32 stream seeded from the argument.
 *
 * The map is carved the way the reference set is: a winding one-tile-wide corridor is dug from a
 * left-edge spawn to a right-edge exit with a randomized depth-first search, the surrounding wall
 * pocket is opened out into buildable floor (the "cells" the corridor joins), and then a handful of
 * walls between two open tiles are removed so the result is a maze with loops rather than a perfect
 * one. A candidate is rejected (returns `null`) when any validity rule fails; `generateCorpus`
 * re-rolls with the next derived seed until it has `count` distinct maps.
 */

import { COLS, ROWS, inBounds, type Tile } from '../core/grid.ts';
import { buildPlainField } from '../core/pathfield.ts';
import { createGrid, type Level } from '../core/levels.ts';

/** Orthogonal steps, in a fixed order the shuffler reorders per step. */
const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** How much of the board is opened to buildable floor; validation hard-requires >= 55%. */
const OPEN_FRACTION = 0.6;

/** How greedy the corridor carve is: this share of steps head toward the exit, the rest wander. */
const GREED = 0.65;

/** The most tiles the shortest spawn->exit path may span before the candidate is rejected. */
const MAX_PATH_TILES = 90;

/** The fewest tiles the shortest spawn->exit path must span (relaxed here; placement already
 *  guarantees at least 20 + the row gap, so this only ever catches a degenerate carve). */
const MIN_PATH_TILES = 14;

/** Minimum buildable fraction, exactly as the spec demands. */
const MIN_BUILDABLE = 0.55;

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

/** The count of buildable tiles in a grid. */
function buildableCount(wall: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < wall.length; i++) if (wall[i] === 0) n++;
  return n;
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
  let open = buildableCount(wall);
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
 * All four validity rules from the spec. Each must hold for the level to be accepted:
 *   - a path exists from spawn to exit;
 *   - the shortest path spans at least MIN_PATH_TILES and at most MAX_PATH_TILES tiles;
 *   - at least MIN_BUILDABLE of the tiles are buildable (not wall);
 *   - no buildable tile is enclosed by walls on all four sides.
 */
function isValid(level: Level): boolean {
  const grid = createGrid(level);
  const exit = level.exits[0];
  const start = level.starts[0];
  const field = buildPlainField(grid, new Set(), exit);
  const dist = field[idx(start.col, start.row)];
  if (dist < 0) return false; // no path
  const pathTiles = dist + 1;
  if (pathTiles < MIN_PATH_TILES || pathTiles > MAX_PATH_TILES) return false;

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
 * Generate one map from a seed, or `null` when the result fails validation (the caller re-rolls with
 * a derived seed). Deterministic and pure.
 */
export function generateMap(seed: number): Level | null {
  const rand = makeRng(seed);

  // Spawn on the left edge, exit on the right edge, at least four rows apart.
  let rs = randInt(rand, ROWS);
  let re = randInt(rand, ROWS);
  for (let guard = 0; Math.abs(rs - re) < 4 && guard < 32; guard++) re = randInt(rand, ROWS);
  if (Math.abs(rs - re) < 4) re = (rs + 6) % ROWS;

  const start: Tile = { col: 0, row: rs };
  const exit: Tile = { col: COLS - 1, row: re };

  // All wall, then carve. 1 = wall (blocked), 0 = open (buildable).
  const wall = new Uint8Array(COLS * ROWS);
  wall.fill(1);

  // Randomized depth-first search for a self-avoiding corridor, start -> exit. The search only
  // records the path it took; dead-end branches are discarded (re-walled) so the corridor stays a
  // single one-tile-wide winding channel rather than a whole explored region.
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
  if (!reached) return null;
  for (const t of stack) wall[idx(t.col, t.row)] = 0;

  // Open the wall pocket into joined buildable cells, then poke a few loops into the maze.
  growOpen(wall, rand, Math.floor(COLS * ROWS * OPEN_FRACTION));
  openLoops(wall, rand, 6);

  const walls: [number, number][] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (wall[idx(c, r)] === 1) walls.push([c, r]);

  const level: Level = {
    id: `gen-${seed}`,
    name: `gen-${seed}`,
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
 * Generate `count` valid, distinct maps, retrying with successive derived seeds. Each map slot gets
 * at most MAX_ATTEMPTS_PER_MAP rejected attempts before this throws a clear error. The returned ids
 * are `gen-<seed>` where `<seed>` is the seed that actually produced the map.
 */
export function generateCorpus(count: number, seed: number): Level[] {
  const out: Level[] = [];
  const seen = new Set<string>();
  let s = seed;
  while (out.length < count) {
    let rejected = 0;
    let accepted = false;
    while (!accepted) {
      if (rejected >= MAX_ATTEMPTS_PER_MAP) {
        throw new Error(
          `generateCorpus: ${MAX_ATTEMPTS_PER_MAP} rejected attempts while generating map ${out.length + 1} of ${count} (seed ${seed})`,
        );
      }
      const level = generateMap(s);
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
