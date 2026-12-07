/**
 * Simulation policies (PHASE 1): pure build/tick decision functions.
 *
 * A policy is a pure function from a read-only run state to an action. It never mutates the state,
 * never touches the DOM, the clock, I/O or `Math.random`. The only randomness it uses is a private
 * mulberry32 stream carried in the policy context and seeded from the run seed, so the same task
 * always produces the same actions.
 *
 * Only two policies exist in this slice:
 *   - `spread`  — a faithful port of the standard build plan in scripts/balance.mjs (default flags):
 *                the serpentine maze built from Guns, the specialist spread (AA/Frost/Beacon/Laser/
 *                Taser/Cannon) placed to cover the route, cheap-greedy upgrades capped at tier 5, and
 *                clicks at a fixed rate with weak-point accuracy. It never sells and never reboots.
 *   - `clicker` — no towers at all; every build phase spends all affordable salvage on the pointer
 *                ladder, and it clicks at the same fixed rate.
 */

import type { RunState } from '../core/state.ts';
import { currentPath, exitTile, overclockCap, spawnTile, towerAt } from '../core/state.ts';
import { TOWER_STATS, isTowerUnlocked, upgradeCost, type TowerKind } from '../core/towers.ts';
import { isPopupEnemy, radiusOf } from '../core/enemies.ts';
import { buildField, isSealed, pathTiles } from '../core/pathfield.ts';
import { COLS, ROWS, tileAt, type Tile } from '../core/grid.ts';
import { toggleCombinations, toggleOpenAt } from '../core/levels.ts';
import { TICK_HZ } from '../core/time.ts';
import { pointerUpgradeState } from '../core/pointer.ts';

// ---------------------------------------------------------------------------------------------
// Actions

export type BuildAction =
  | { type: 'place'; kind: TowerKind; col: number; row: number }
  | { type: 'upgrade'; col: number; row: number }
  | { type: 'sell'; col: number; row: number }
  | { type: 'upgradePointer' };

export type TickAction =
  | { type: 'click'; x: number; y: number }
  | { type: 'callWave' };

export type PolicyParams = Record<string, number>;

export interface PolicyContext {
  /** Private mulberry32 state for click/accuracy decisions (never touches the run's own rng). */
  rng: number;
  /** Sim ticks elapsed in the current wave's wave phase (the click cadence counter). */
  ticksIntoWave: number;
  /** Maze build progress: how many of the maze plan's towers have been placed. */
  wallIdx: number;
  /** Specialist tower counts (aa/frost/beacon/laser/taser/cannon), kept across waves. */
  counts: Record<string, number>;
  /** Build sub-phase within one wave's build phase. */
  stage: 'maze' | 'upgrade' | 'specialist' | 'coverage' | 'done';
  /** Specialist kinds that currently have no legal tile (only `aa` is gated by this, as in the harness). */
  skip: Set<string>;
  /** A Frost/Beacon just placed that the plan wants to upgrade once before continuing. */
  pendingUpgrade: { col: number; row: number } | null;
}

export interface Policy {
  readonly id: string;
  createContext(params: PolicyParams, seed: number): PolicyContext;
  /** Reset per-wave state before each build phase. */
  beginBuild(ctx: PolicyContext): void;
  /** The next build-phase action, or null when the build phase is finished. */
  build(s: RunState, ctx: PolicyContext, params: PolicyParams): BuildAction | null;
  /** The next per-tick action (click/call), or null; called once per wave-phase tick before `tick(s)`. */
  tick(s: RunState, ctx: PolicyContext, params: PolicyParams): TickAction | null;
}

// ---------------------------------------------------------------------------------------------
// Deterministic PRNG (mulberry32), the same stream shape the harness uses for its clicks.

function nextRng(ctx: PolicyContext): number {
  const a = (ctx.rng + 0x6d2b79f5) | 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  ctx.rng = a;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------------------------------------------------------------------------------------------
// Click policy (shared by both policies in this slice)

function frontMostEnemy(s: RunState) {
  let best = null;
  for (const e of s.enemies) {
    if (e.dead || isPopupEnemy(e)) continue;
    if (!best || e.dist > best.dist) best = e;
  }
  return best;
}

/** Resolve a click at the front-most enemy's weak point (or perpendicular) at the given accuracy. */
function clickAction(s: RunState, ctx: PolicyContext, accuracy: number): TickAction | null {
  const target = frontMostEnemy(s);
  if (!target) return null;
  const r = radiusOf(target);
  const h = target.heading;
  const weak = nextRng(ctx) < accuracy;
  const ang = weak ? h : h + Math.PI / 2;
  return { type: 'click', x: target.x + 0.5 * r * Math.cos(ang), y: target.y + 0.5 * r * Math.sin(ang) };
}

function tickClick(s: RunState, ctx: PolicyContext, params: PolicyParams): TickAction | null {
  const cps = params.cps ?? 3;
  const accuracy = params.accuracy ?? 0.35;
  const interval = Math.max(1, Math.round(TICK_HZ / cps));
  let action: TickAction | null = null;
  if (s.enemies.length > 0 && ctx.ticksIntoWave % interval === 0) {
    action = clickAction(s, ctx, accuracy);
  }
  ctx.ticksIntoWave++;
  return action;
}

// ---------------------------------------------------------------------------------------------
// The maze (a faithful copy of scripts/balance.mjs's WALL_PLANS + wallOutward)

function wallOutward(col: number, rows: number[]): { col: number; row: number }[] {
  const sorted = [...rows].sort((a, b) => Math.abs(a - 6) - Math.abs(b - 6) || a - b);
  return sorted.map((row) => ({ col, row }));
}

const WALL_PLANS: Record<string, { col: number; row: number }[]> = {
  corridor: [
    ...wallOutward(6, [0, 1, 2, 3, 4, 5, 6, 7, 8]),
    ...wallOutward(10, [3, 4, 5, 6, 7, 8, 9, 10, 11]),
    ...wallOutward(14, [0, 1, 2, 3, 4, 5, 6, 7, 8]),
  ],
  dumbbell: [
    ...wallOutward(1, [3, 4, 5, 6, 7, 8, 9, 10, 11]),
    ...wallOutward(7, [3, 4, 5, 6, 7, 8, 9, 10, 11]),
    ...wallOutward(10, [0, 1, 2, 3, 4, 5, 6, 7, 8]),
    ...wallOutward(18, [3, 4, 5, 6, 7, 8, 9, 10, 11]),
  ],
  'open-field': [
    ...wallOutward(6, [0, 1, 2, 3, 4, 5, 6, 7, 8]),
    ...wallOutward(10, [3, 4, 5, 6, 7, 8, 9, 10, 11]),
    ...wallOutward(14, [0, 1, 2, 3, 4, 5, 6, 7, 8]),
  ],
  turnstile: [
    ...wallOutward(2, [1, 2, 3]),
    ...wallOutward(6, [0, 1, 2]),
    ...wallOutward(10, [1, 2, 3]),
    ...wallOutward(13, [0, 1, 2]),
    ...wallOutward(1, [5]),
    ...wallOutward(2, [6]),
    ...wallOutward(3, [5]),
    ...wallOutward(4, [6]),
    ...wallOutward(5, [5]),
    ...wallOutward(6, [6]),
    ...wallOutward(7, [5]),
    ...wallOutward(8, [6]),
    ...wallOutward(9, [5]),
    ...wallOutward(11, [6]),
    ...wallOutward(12, [5]),
    ...wallOutward(13, [6]),
    ...wallOutward(14, [5]),
    ...wallOutward(15, [6]),
    ...wallOutward(16, [5]),
    ...wallOutward(17, [6]),
    ...wallOutward(18, [5]),
    ...wallOutward(10, [6]),
  ],
};

// ---------------------------------------------------------------------------------------------
// Placement scoring (faithful copy of the harness's build-policy helpers)

const idx = (c: number, r: number) => r * COLS + c;

function neighbours(c: number, r: number): [number, number][] {
  const out: [number, number][] = [];
  if (c > 0) out.push([c - 1, r]);
  if (c < COLS - 1) out.push([c + 1, r]);
  if (r > 0) out.push([c, r - 1]);
  if (r < ROWS - 1) out.push([c, r + 1]);
  return out;
}

function adjacentToPath(path: Tile[], c: number, r: number): boolean {
  return neighbours(c, r).some(([nc, nr]) => path.some((t) => t.col === nc && t.row === nr));
}

function coverCount(path: Tile[], c: number, r: number, range: number): number {
  let n = 0;
  for (const t of path) {
    const dx = t.col + 0.5 - (c + 0.5);
    const dy = t.row + 0.5 - (r + 0.5);
    if (dx * dx + dy * dy <= range * range) n++;
  }
  return n;
}

const tileDist2 = (a: Tile, b: Tile) => (a.col - b.col) ** 2 + (a.row - b.row) ** 2;

function pathCorners(path: Tile[]): Set<number> {
  const set = new Set<number>();
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1];
    const b = path[i];
    const c = path[i + 1];
    if (b.col - a.col !== c.col - b.col || b.row - a.row !== c.row - b.row) {
      set.add(idx(b.col, b.row));
    }
  }
  return set;
}

function straightRuns(path: Tile[]): Tile[][] {
  const runs: Tile[][] = [];
  if (path.length < 2) return runs;
  let run = [path[0]];
  let dir: string | null = null;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const d = `${b.col - a.col},${b.row - a.row}`;
    if (dir === d) {
      run.push(b);
    } else {
      if (run.length >= 2) runs.push(run);
      run = [a, b];
      dir = d;
    }
  }
  if (run.length >= 2) runs.push(run);
  return runs;
}

function legalPlacement(s: RunState, path: Tile[], c: number, r: number): boolean {
  if (tileAt(s.grid, c, r) !== 'buildable') return false;
  const i = idx(c, r);
  if (s.blocked.has(i)) return false;
  const base = new Set(s.blocked);
  for (const closed of toggleCombinations(s.toggles)) {
    const blocked = new Set(base);
    blocked.add(i);
    for (const t of closed) blocked.add(t);
    if (isSealed(s.grid, blocked, spawnTile(s), exitTile(s))) return false;
  }
  const blocked = new Set(s.blocked);
  for (const t of s.toggles) if (!toggleOpenAt(t, s.clock)) blocked.add(t.row * COLS + t.col);
  blocked.add(i);
  return pathTiles(buildField(s.grid, blocked, exitTile(s)), spawnTile(s)).length === path.length;
}

function adjacentCandidates(s: RunState, path: Tile[]): Tile[] {
  const out: Tile[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!adjacentToPath(path, c, r)) continue;
      if (legalPlacement(s, path, c, r)) out.push({ col: c, row: r });
    }
  }
  return out;
}

function allCandidates(s: RunState, path: Tile[]): Tile[] {
  const out: Tile[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (legalPlacement(s, path, c, r)) out.push({ col: c, row: r });
    }
  }
  return out;
}

function bestTile(candidates: Tile[], score: (c: number, r: number) => number): Tile | null {
  let best: Tile | null = null;
  let bestScore = -Infinity;
  for (const tile of candidates) {
    const v = score(tile.col, tile.row);
    if (v > bestScore) {
      bestScore = v;
      best = tile;
    }
  }
  return best;
}

function frostScore(path: Tile[], c: number, r: number, range: number): number {
  let best = 0;
  for (const run of straightRuns(path)) {
    let n = 0;
    for (const t of run) if (tileDist2(t, { col: c, row: r }) <= range * range) n++;
    best = Math.max(best, n);
  }
  return best;
}

function laserScore(path: Tile[], c: number, r: number, range: number): number {
  let best = 0;
  for (const run of straightRuns(path)) {
    const sameRow = run.every((t) => t.row === run[0].row);
    const sameCol = run.every((t) => t.col === run[0].col);
    if ((sameRow && r === run[0].row) || (sameCol && c === run[0].col)) {
      let n = 0;
      for (const t of run) if (tileDist2(t, { col: c, row: r }) <= range * range) n++;
      best = Math.max(best, n);
    }
  }
  return best;
}

function taserScore(path: Tile[], c: number, r: number, range: number, cornerSet: Set<number>): number {
  let n = 0;
  for (const key of cornerSet) {
    const col = key % COLS;
    const row = (key - col) / COLS;
    if (tileDist2({ col, row }, { col: c, row: r }) <= range * range) n++;
  }
  return n;
}

function beaconScore(s: RunState, c: number, r: number, range: number): number {
  let n = 0;
  for (const t of s.towers) {
    if (tileDist2({ col: t.col, row: t.row }, { col: c, row: r }) <= range * range) n++;
  }
  return n;
}

function chooseFrostTile(s: RunState, path: Tile[]): Tile | null {
  return bestTile(adjacentCandidates(s, path), (c, r) => frostScore(path, c, r, TOWER_STATS.frost.range));
}

function chooseLaserTile(s: RunState, path: Tile[]): Tile | null {
  return bestTile(adjacentCandidates(s, path), (c, r) => laserScore(path, c, r, TOWER_STATS.laser.range));
}

function chooseTaserTile(s: RunState, path: Tile[]): Tile | null {
  const corners = pathCorners(path);
  return bestTile(adjacentCandidates(s, path), (c, r) => taserScore(path, c, r, TOWER_STATS.taser.range, corners));
}

function chooseBeaconTile(s: RunState, path: Tile[]): Tile | null {
  return bestTile(allCandidates(s, path), (c, r) => beaconScore(s, c, r, TOWER_STATS.beacon.range));
}

function chooseCoverageTile(s: RunState, path: Tile[]): Tile | null {
  const corners = pathCorners(path);
  return bestTile(adjacentCandidates(s, path), (c, r) => {
    const cover = coverCount(path, c, r, TOWER_STATS.gun.range);
    const corner = neighbours(c, r).some(([nc, nr]) => corners.has(idx(nc, nr)));
    return cover * 10 + (corner ? 1 : 0);
  });
}

function chooseAirTile(s: RunState): Tile | null {
  const a = spawnTile(s);
  const b = exitTile(s);
  const lane: Tile[] = [];
  const steps = 120;
  for (let i = 0; i <= steps; i++) {
    lane.push({
      col: Math.round(a.col + ((b.col - a.col) * i) / steps),
      row: Math.round(a.row + ((b.row - a.row) * i) / steps),
    });
  }
  const path = currentPath(s);
  const range = TOWER_STATS.aa.range;
  return bestTile(allCandidates(s, path), (c, r) => coverCount(lane, c, r, range) * 10 - Math.hypot(c + 0.5 - (a.col + b.col + 1) / 2, r + 0.5 - (a.row + b.row + 1) / 2));
}

function tileForKind(s: RunState, path: Tile[], kind: TowerKind): Tile | null {
  switch (kind) {
    case 'frost':
      return chooseFrostTile(s, path);
    case 'beacon':
      return chooseBeaconTile(s, path);
    case 'laser':
      return chooseLaserTile(s, path);
    case 'taser':
      return chooseTaserTile(s, path);
    case 'cannon':
      return chooseCoverageTile(s, path);
    case 'aa':
      return chooseAirTile(s);
    default:
      return chooseCoverageTile(s, path);
  }
}

// ---------------------------------------------------------------------------------------------
// Roster targets (the wave the specialist should appear, matching the harness's targets)

function frostTarget(wave: number): number {
  return wave >= 12 ? Math.min(4, 1 + Math.floor((wave - 12) / 12)) : 0;
}
function beaconTarget(wave: number): number {
  return wave >= 16 ? Math.min(3, 1 + Math.floor((wave - 16) / 25)) : 0;
}
function laserTarget(wave: number): number {
  return wave >= 20 ? Math.min(3, 1 + Math.floor((wave - 20) / 25)) : 0;
}
function taserTarget(wave: number): number {
  return wave >= 18 ? Math.min(3, 1 + Math.floor((wave - 18) / 20)) : 0;
}
function cannonTarget(wave: number): number {
  return wave >= 4 ? Math.min(5, 1 + Math.floor((wave - 4) / 15)) : 0;
}
function aaTarget(wave: number): number {
  return wave >= 5 ? Math.min(4, 1 + Math.floor((wave - 5) / 20)) : 0;
}

function decideKind(s: RunState, counts: Record<string, number>, wave: number, skip: Set<string>): TowerKind {
  if (!skip.has('aa') && counts.aa < aaTarget(wave) && isTowerUnlocked('aa', s.wave)) return 'aa';
  if (counts.frost < frostTarget(wave) && isTowerUnlocked('frost', s.wave)) return 'frost';
  if (counts.beacon < beaconTarget(wave) && isTowerUnlocked('beacon', s.wave)) return 'beacon';
  if (counts.laser < laserTarget(wave) && isTowerUnlocked('laser', s.wave)) return 'laser';
  if (counts.taser < taserTarget(wave) && isTowerUnlocked('taser', s.wave)) return 'taser';
  if (counts.cannon < cannonTarget(wave) && isTowerUnlocked('cannon', s.wave)) return 'cannon';
  return 'gun';
}

function futureSpecialistSlots(counts: Record<string, number>): number {
  return (
    Math.max(0, frostTarget(100) - (counts.frost ?? 0)) +
    Math.max(0, beaconTarget(100) - (counts.beacon ?? 0)) +
    Math.max(0, laserTarget(100) - (counts.laser ?? 0)) +
    Math.max(0, taserTarget(100) - (counts.taser ?? 0)) +
    Math.max(0, cannonTarget(100) - (counts.cannon ?? 0)) +
    Math.max(0, aaTarget(100) - (counts.aa ?? 0))
  );
}

// ---------------------------------------------------------------------------------------------
// Cheap-greedy upgrade pass: one upgrade per call, in the harness's restart-from-top order.

function nextUpgrade(s: RunState, maxTier: number): BuildAction | null {
  for (const t of s.towers) {
    if (t.tier >= maxTier) continue;
    const cost = upgradeCost(t);
    if (cost === null || cost >= TOWER_STATS[t.kind].cost) continue;
    if (s.economy.salvage < cost) continue;
    return { type: 'upgrade', col: t.col, row: t.row };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// The spread build plan, re-entered once per action (run.ts applies each action, then re-asks).

function spreadBuild(s: RunState, ctx: PolicyContext, params: PolicyParams): BuildAction | null {
  const maxTier = params.maxTier ?? 5;
  const maxTowers = params.maxTowers ?? 45;
  const coverage = (params.coverage ?? 0) > 0;
  const plan = WALL_PLANS[s.levelId] ?? WALL_PLANS['open-field'];
  const gunCost = TOWER_STATS.gun.cost;
  const wave = s.wave + 1; // the wave about to start, exactly as the harness passes into buildPhase

  if (ctx.stage === 'maze') {
    if (ctx.wallIdx < plan.length && s.towers.length < maxTowers && s.economy.salvage >= gunCost) {
      const t = plan[ctx.wallIdx];
      ctx.wallIdx++;
      return { type: 'place', kind: 'gun', col: t.col, row: t.row };
    }
    ctx.stage = 'upgrade';
  }

  if (ctx.stage === 'upgrade') {
    const up = nextUpgrade(s, maxTier);
    if (up) return up;
    ctx.stage = 'specialist';
  }

  if (ctx.stage === 'specialist') {
    if (ctx.pendingUpgrade) {
      const t = towerAt(s, ctx.pendingUpgrade.col, ctx.pendingUpgrade.row);
      const pu = ctx.pendingUpgrade;
      ctx.pendingUpgrade = null;
      if (t && t.tier === 1) {
        const cost = upgradeCost(t);
        if (cost !== null && s.economy.salvage >= cost) {
          return { type: 'upgrade', col: pu.col, row: pu.row };
        }
      }
    }
    for (let guard = 0; guard < 400; guard++) {
      if (s.towers.length >= maxTowers) break;
      const kind = decideKind(s, ctx.counts, wave, ctx.skip);
      if (kind === 'gun') break;
      const tile = tileForKind(s, currentPath(s), kind);
      if (!tile) {
        ctx.skip.add(kind);
        continue;
      }
      if (s.economy.salvage < TOWER_STATS[kind].cost) break;
      ctx.counts[kind] = (ctx.counts[kind] ?? 0) + 1;
      if (kind === 'frost' || kind === 'beacon') ctx.pendingUpgrade = { col: tile.col, row: tile.row };
      return { type: 'place', kind, col: tile.col, row: tile.row };
    }
    ctx.stage = 'coverage';
  }

  if (ctx.stage === 'coverage') {
    if (ctx.wallIdx >= plan.length) {
      const path = currentPath(s);
      if (coverage || path.length < 30) {
        const reserve = futureSpecialistSlots(ctx.counts);
        if (s.towers.length + reserve < maxTowers && s.economy.salvage >= gunCost) {
          const tile = chooseCoverageTile(s, path);
          if (tile) return { type: 'place', kind: 'gun', col: tile.col, row: tile.row };
        }
      }
    }
    ctx.stage = 'done';
  }

  return null;
}

function clickerBuild(s: RunState, _ctx: PolicyContext, _params: PolicyParams): BuildAction | null {
  const st = pointerUpgradeState(s.wave, overclockCap(s), s.pointer);
  if (st.cost === null || st.block === 'wave' || s.economy.salvage < st.cost) return null;
  return { type: 'upgradePointer' };
}

// ---------------------------------------------------------------------------------------------
// Policy registry

const SPREAD_POLICY: Policy = {
  id: 'spread',
  createContext(_params, seed) {
    return {
      rng: seed | 0,
      ticksIntoWave: 0,
      wallIdx: 0,
      counts: { gun: 0, cannon: 0, taser: 0, frost: 0, laser: 0, aa: 0, beacon: 0 },
      stage: 'maze',
      skip: new Set(),
      pendingUpgrade: null,
    };
  },
  beginBuild(ctx) {
    ctx.stage = 'maze';
    ctx.skip = new Set();
    ctx.pendingUpgrade = null;
    ctx.ticksIntoWave = 0;
  },
  build: spreadBuild,
  tick: tickClick,
};

const CLICKER_POLICY: Policy = {
  id: 'clicker',
  createContext(_params, seed) {
    return {
      rng: seed | 0,
      ticksIntoWave: 0,
      wallIdx: 0,
      counts: {},
      stage: 'done',
      skip: new Set(),
      pendingUpgrade: null,
    };
  },
  beginBuild(ctx) {
    ctx.ticksIntoWave = 0;
  },
  build: clickerBuild,
  tick: tickClick,
};

const POLICIES: Record<string, Policy> = {
  spread: SPREAD_POLICY,
  clicker: CLICKER_POLICY,
};

export const POLICY_IDS: readonly string[] = Object.keys(POLICIES);

export function getPolicy(id: string): Policy {
  const policy = POLICIES[id];
  if (!policy) throw new Error(`Unknown policy: ${id}`);
  return policy;
}

const DEFAULT_PARAMS: Record<string, PolicyParams> = {
  spread: { cps: 3, accuracy: 0.35, maxTier: 5, maxTowers: 45, coverage: 0 },
  clicker: { cps: 3, accuracy: 0.35 },
};

/** Merge the caller's params over the policy defaults, so a record is self-describing. */
export function resolveParams(policyId: string, params?: PolicyParams): PolicyParams {
  return { ...(DEFAULT_PARAMS[policyId] ?? {}), ...(params ?? {}) };
}
