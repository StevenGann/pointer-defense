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
import { currentPath, exitTile, overclockCap, spawnTile, STARTING_INTEGRITY, towerAt } from '../core/state.ts';
import { TOWER_STATS, effectiveStats, isDown, isOffline, isRepairing, isTowerUnlocked, isTowerKind, MAX_TIER, repairCost, repairHpToRestore, upgradeCost, type Branch, type Tier, type Tower, type TowerKind } from '../core/towers.ts';
import { isBossKind, isPopupEnemy, radiusOf } from '../core/enemies.ts';
import { EARLY_CALL_FLOOR, earlyCallBonus } from '../core/waves.ts';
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
  | { type: 'branch'; col: number; row: number; branch: Branch }
  | { type: 'repair'; col: number; row: number }
  | { type: 'sell'; col: number; row: number }
  | { type: 'upgradePointer' };

export type TickAction =
  | { type: 'click'; x: number; y: number }
  | { type: 'callWave' };

export type PolicyParams = Record<string, number | string>;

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
  /** Wall maze only: maze walls placed since the last interleaved damage tower (two walls per damage). */
  interleave: number;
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

/** Read a numeric policy parameter, falling back to `dflt` when absent or not a number. */
function numParam(v: number | string | undefined, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : dflt;
}

/**
 * The damage tower kinds. A `builder` `onlyKind` run remaps every damage tower the policy builds to
 * this one kind; the maze (the gun walls of `WALL_PLANS`), the AA battery and every support tower
 * (frost, beacon, repair) are left exactly as the builder places them today. `gun`, `cannon`, `taser`
 * and `laser` are the damage kinds; `frost` is support (slow) and `aa` is air defence, so neither is
 * a legal `onlyKind`.
 */
const DAMAGE_KINDS: ReadonlySet<TowerKind> = new Set(['gun', 'cannon', 'taser', 'laser']);

function isDamageKind(kind: TowerKind): boolean {
  return DAMAGE_KINDS.has(kind);
}

/** The `onlyKind` builder param as a TowerKind, or null when unset, empty or not a damage kind. */
function onlyKindParam(params: PolicyParams): TowerKind | null {
  const v = params.onlyKind;
  if (typeof v !== 'string' || v === '') return null;
  if (!isTowerKind(v)) return null;
  return DAMAGE_KINDS.has(v) ? v : null;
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
  const cps = numParam(params.cps, 3);
  const accuracy = numParam(params.accuracy, 0.35);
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

function taserScore(c: number, r: number, range: number, cornerSet: Set<number>): number {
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
  return bestTile(adjacentCandidates(s, path), (c, r) => taserScore(c, r, TOWER_STATS.taser.range, corners));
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

/**
 * The damage kind for a wall maze's interleaved damage tower: the damage portion of the specialist
 * ladder (`decideKind` with AA and support skipped), so the arm ramps gun → cannon → taser → laser the
 * same way a specialist spread does. `onlyKind` overrides it at the call site.
 */
function decideDamageKind(s: RunState, counts: Record<string, number>, wave: number): TowerKind {
  if (counts.laser < laserTarget(wave) && isTowerUnlocked('laser', s.wave)) return 'laser';
  if (counts.taser < taserTarget(wave) && isTowerUnlocked('taser', s.wave)) return 'taser';
  if (counts.cannon < cannonTarget(wave) && isTowerUnlocked('cannon', s.wave)) return 'cannon';
  return 'gun';
}

// ---------------------------------------------------------------------------------------------
// AA planning (PHASE 7): how many AA towers a wave needs and where to put them. `spread` keeps the
// wave-5..20 schedule with the air-lane picker; `builder` reads aaFrom/aaEvery for the schedule and
// aaBattery/aaPairs/aaShare/meshWalls for the battery + scattered-pair flyer defence.

interface AaPlan {
  /** Number of AA towers required before `wave` starts. */
  required(wave: number): number;
  /** Candidate AA tiles, best first (an empty list means "no legal tile"). */
  tiles(s: RunState, path: Tile[]): Tile[];
  /** Whether the AA share budget still permits spending `cost` on another air-defence purchase. */
  allowed(s: RunState, cost: number): boolean;
  /** Builder only: ordered Mesh-wall tiles, best first (absent/empty = no Mesh walls). */
  meshTiles?(s: RunState, path: Tile[]): Tile[];
  /** Builder only: how many Mesh walls to build in total. */
  meshCount?: number;
  /** Builder only: how many AA towers must be standing before Mesh walls are bought. */
  meshAfter?: number;
}

const SPREAD_AA: AaPlan = {
  required: aaTarget,
  tiles(s) {
    const t = chooseAirTile(s);
    return t ? [t] : [];
  },
  allowed: () => true,
};

function decideKind(s: RunState, counts: Record<string, number>, wave: number, skip: Set<string>, aa: AaPlan): TowerKind {
  if (!skip.has('aa') && counts.aa < aa.required(wave) && isTowerUnlocked('aa', s.wave) && aa.allowed(s, TOWER_STATS.aa.cost)) return 'aa';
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
// Cheap-greedy upgrade pass: one upgrade per call, in the harness's restart-from-top order. This is
// the `spread` policy's faithful port; `builder` uses `nextUpgradeDeep` below instead.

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
// Competent upgrade pass (builder): value-per-salvage over every affordable step, and a branch
// choice at tier 2 so a damage tower can keep climbing past the branch tier. The value of a tower
// is its rough DPS (splash/pierce/beams folded in) with a small reach bonus, so the cheapest step
// that buys the most damage wins, and deep towers stay worth pushing.

/** A rough "how much damage does this tower contribute" figure, used only to rank upgrade steps. */
function combatValue(kind: TowerKind, tier: number, branch: Branch | null): number {
  const probe = { kind, tier: tier as Tier, branch } as unknown as Tower;
  const st = effectiveStats(probe);
  if (st.damage <= 0 || st.fireInterval <= 0) return 0;
  let targets = 1;
  if (st.splash > 0) targets = Math.max(targets, 1 + st.splash * 2);
  if (st.pierce > 0) targets = Math.max(targets, 1 + st.pierce * 0.5);
  if (st.beams > 1) targets = Math.max(targets, st.beams * st.beamDamage);
  if (st.chainCount > 0) targets = Math.max(targets, 1 + st.chainCount * st.chainDamage);
  // A beam line is worth roughly two and a half enemies (a lane is rarely a single file), and a fan
  // spreads that across its angles. The cycle includes the charge, or a charged weapon would look
  // faster than it fires.
  if (st.beamMode === 'line') targets = Math.max(targets, 2.5);
  if (st.beamMode === 'fan') targets = Math.max(targets, st.beams * st.beamDamage * 3);
  const cycle = st.fireInterval + st.chargeTicks;
  return ((st.damage * targets) / cycle) * (1 + st.range / 8);
}

/** The branch choices worth considering for a kind; C exists only for walls/cursors (never here). */
function branchOptions(kind: TowerKind): Branch[] {
  switch (kind) {
    case 'cannon':
      return ['A']; // B is a Minesweeper and never fires; A keeps the splash
    case 'frost':
      return ['A']; // keep the slow role (B trades the slow for pulse damage)
    case 'beacon':
      return ['A']; // B is a pointer relay and the policy's pointer is weak
    case 'repair':
      return []; // the repair tower never branches
    default:
      return ['A', 'B'];
  }
}

/** The next damaged tower worth repairing: offline towers first, then the most expensive board. */
function nextRepair(s: RunState): BuildAction | null {
  let best: { col: number; row: number } | null = null;
  let bestScore = -Infinity;
  for (const t of s.towers) {
    if (t.maxHp <= 0) continue;
    if (isRepairing(t, s.clock)) continue;
    const missing = repairHpToRestore(t);
    if (missing <= 0) continue;
    const offline = isOffline(t);
    // Only bother once the damage is worth fixing: an offline tower always is, otherwise wait until
    // it is below half health so repairs are not sprayed on scratches.
    if (!offline && missing / t.maxHp < 0.5) continue;
    const cost = repairCost(t);
    if (cost <= 0 || s.economy.salvage < cost) continue;
    const score = (offline ? 1_000_000 : 0) + t.spent;
    if (score > bestScore) {
      bestScore = score;
      best = { col: t.col, row: t.row };
    }
  }
  return best ? { type: 'repair', col: best.col, row: best.row } : null;
}

/**
 * The next support-tower step: Frost, Beacon and Repair buy no damage, so `combatValue` scores every
 * step on them at zero and they stay at the tier they were placed at forever. `supportTier` (a
 * `builder` param, default 0 = off) pushes them to the given tier ahead of the damage pass, which is
 * how a player who values a slow or an aura would spend. It exists so support changes can be
 * measured at all — see docs/TOWER-REVIEW.md.
 */
function nextSupportUpgrade(s: RunState, supportTier: number): BuildAction | null {
  if (supportTier <= 0) return null;
  const cap = Math.min(supportTier, MAX_TIER);
  for (const t of s.towers) {
    if (t.kind !== 'frost' && t.kind !== 'beacon' && t.kind !== 'repair') continue;
    if (isDown(t, s.clock)) continue;
    if (t.tier >= cap) continue;
    const cost = upgradeCost(t);
    if (cost === null || s.economy.salvage < cost) continue;
    if (t.tier === 2 && t.kind !== 'repair') {
      const b = branchOptions(t.kind)[0];
      if (b) return { type: 'branch', col: t.col, row: t.row, branch: b };
    }
    return { type: 'upgrade', col: t.col, row: t.row };
  }
  return null;
}

/** The next upgrade or branch action, choosing the best value per salvage across the whole board. */
function nextUpgradeDeep(s: RunState, maxTier: number): BuildAction | null {
  let best: BuildAction | null = null;
  let bestScore = 0;
  for (const t of s.towers) {
    if (isDown(t, s.clock)) continue; // a down tower is repaired, never upgraded
    if (t.kind === 'wall' || t.kind === 'cursor') continue; // handled elsewhere, never here
    if (t.tier >= maxTier) continue;
    const cost = upgradeCost(t);
    if (cost === null) continue;
    if (s.economy.salvage < cost) continue;

    const before = combatValue(t.kind, t.tier, t.branch);
    if (t.tier === 2 && t.kind !== 'repair') {
      // Tier 2 -> 3 is a branch choice; the value of the step is the best branch's gain.
      for (const b of branchOptions(t.kind)) {
        const gain = combatValue(t.kind, 3, b) - before;
        const score = gain / cost;
        if (score > bestScore) {
          bestScore = score;
          best = { type: 'branch', col: t.col, row: t.row, branch: b };
        }
      }
    } else {
      const gain = Math.max(0, combatValue(t.kind, t.tier + 1, t.branch) - before);
      const score = gain / cost;
      if (score > bestScore) {
        bestScore = score;
        best = { type: 'upgrade', col: t.col, row: t.row };
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------------------------------------
// Mesh walls (builder only)

/**
 * One Mesh-wall step for the builder: reinforce a placed wall toward its Mesh tier, then place the
 * next one. A Mesh wall needs the tier-3 branch, which the policy action set cannot choose, so the
 * builder takes a wall to tier 2 (the furthest `upgrade` reaches) and leaves the branch to the player.
 */
function meshBuildAction(s: RunState, ctx: PolicyContext, aa: AaPlan): BuildAction | null {
  const count = aa.meshCount ?? 0;
  if (count <= 0 || !aa.meshTiles) return null;
  // Reinforce any wall already on the board before buying another, even when the last one is placed.
  let tier1 = false;
  for (const t of s.towers) {
    if (t.kind !== 'wall' || t.tier !== 1) continue;
    tier1 = true;
    const cost = upgradeCost(t);
    if (cost !== null && s.economy.salvage >= cost && aa.allowed(s, cost)) {
      return { type: 'upgrade', col: t.col, row: t.row };
    }
  }
  if (tier1) return null;
  const built = ctx.counts.mesh ?? 0;
  if (built >= count) return null;
  if (s.economy.salvage < TOWER_STATS.wall.cost) return null;
  if (!aa.allowed(s, TOWER_STATS.wall.cost)) return null;
  for (const tile of aa.meshTiles(s, currentPath(s))) {
    if (towerAt(s, tile.col, tile.row)) continue;
    ctx.counts.mesh = built + 1;
    return { type: 'place', kind: 'wall', col: tile.col, row: tile.row };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// The ground build plan shared by `spread` and `builder`, re-entered once per action (run.ts
// applies each action, then re-asks). `spread` is the faithful port (competent=false); `builder`
// turns on the competent pass: repairs, value-per-salvage deep upgrades with branch choices, and
// continued coverage building once the maze plan is exhausted.

function buildPlan(s: RunState, ctx: PolicyContext, params: PolicyParams, aa: AaPlan, competent = false): BuildAction | null {
  const maxTier = numParam(params.maxTier, competent ? MAX_TIER : 5);
  const maxTowers = numParam(params.maxTowers, 45);
  const coverage = numParam(params.coverage, 0) > 0;
  const onlyKind = onlyKindParam(params);
  const mazeWallMode = typeof params.mazeBlocks === 'string' && params.mazeBlocks === 'wall';
  const plan = WALL_PLANS[s.levelId] ?? WALL_PLANS['open-field'];
  const wave = s.wave + 1; // the wave about to start, exactly as the harness passes into buildPhase

  if (competent) {
    const repair = nextRepair(s);
    if (repair) return repair;
  }

  const stageMaze = (): BuildAction | null => {
    if (mazeWallMode) {
      // A wall maze has no damage in its walls, so the build interleaves a damage tower into the maze
      // as it goes — roughly one for every two walls, starting from the first affordable action —
      // instead of finishing the walls first and starving the early waves. The damage kind is the
      // policy's own (`onlyKind`, else the specialist damage ladder) and sits where the specialist
      // tile selection would put it, inside the maze.
      if (ctx.interleave >= 2) {
        const dmg = onlyKind ?? decideDamageKind(s, ctx.counts, wave);
        if (s.towers.length < maxTowers && isTowerUnlocked(dmg, s.wave) && s.economy.salvage >= TOWER_STATS[dmg].cost) {
          const tile = tileForKind(s, currentPath(s), dmg);
          if (tile) {
            ctx.interleave -= 2;
            ctx.counts[dmg] = (ctx.counts[dmg] ?? 0) + 1;
            return { type: 'place', kind: dmg, col: tile.col, row: tile.row };
          }
        }
      }
      if (
        ctx.wallIdx < plan.length &&
        s.towers.length < maxTowers &&
        isTowerUnlocked('wall', s.wave) &&
        s.economy.salvage >= TOWER_STATS.wall.cost
      ) {
        const t = plan[ctx.wallIdx];
        ctx.wallIdx++;
        ctx.interleave++;
        return { type: 'place', kind: 'wall', col: t.col, row: t.row };
      }
      if (ctx.wallIdx < plan.length && s.towers.length < maxTowers) {
        return null; // maze towers still wanted but locked or unaffordable — wait for the next wave
      }
      ctx.stage = competent ? 'specialist' : 'upgrade';
      return null;
    }
    // The maze towers are the policy's damage in a gun-maze: with an `onlyKind` target they are
    // built from that kind instead of guns, at the same tiles in the same order. The unlock wave
    // and cost are both part of what is being measured, so a maze tower the policy cannot yet place
    // is waited for and never silently downgraded.
    const placeKind = onlyKind ?? 'gun';
    if (
      ctx.wallIdx < plan.length &&
      s.towers.length < maxTowers &&
      isTowerUnlocked(placeKind, s.wave) &&
      s.economy.salvage >= TOWER_STATS[placeKind].cost
    ) {
      const t = plan[ctx.wallIdx];
      ctx.wallIdx++;
      return { type: 'place', kind: placeKind, col: t.col, row: t.row };
    }
    if (onlyKind && ctx.wallIdx < plan.length && s.towers.length < maxTowers) {
      return null; // maze towers still wanted but locked or unaffordable — wait for the next wave
    }
    ctx.stage = competent ? 'specialist' : 'upgrade';
    return null;
  };

  const stageUpgrade = (): BuildAction | null => {
    if (competent) {
      const sup = nextSupportUpgrade(s, numParam(params.supportTier, 0));
      if (sup) return sup;
    }
    const up = (competent ? nextUpgradeDeep : nextUpgrade)(s, maxTier);
    if (up) return up;
    ctx.stage = competent ? 'coverage' : 'specialist';
    return null;
  };

  const stageSpecialist = (): BuildAction | null => {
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
      // Mesh walls (builder only) once the AA count reaches the plan's mesh threshold.
      if ((aa.meshCount ?? 0) > 0 && (ctx.counts.aa ?? 0) >= (aa.meshAfter ?? 0)) {
        const mesh = meshBuildAction(s, ctx, aa);
        if (mesh) return mesh;
      }
      const kind = decideKind(s, ctx.counts, wave, ctx.skip, aa);
      if (kind === 'gun') break;
      if (kind === 'aa') {
        for (const tile of aa.tiles(s, currentPath(s))) {
          if (s.economy.salvage < TOWER_STATS.aa.cost) break;
          if (towerAt(s, tile.col, tile.row)) continue; // fall back to the next-best tile
          ctx.counts.aa = (ctx.counts.aa ?? 0) + 1;
          return { type: 'place', kind: 'aa', col: tile.col, row: tile.row };
        }
        ctx.skip.add('aa');
        continue;
      }
      // A damage specialist (laser/taser/cannon) becomes `onlyKind` when one is set; the roster slot
      // it fills is still counted under its own kind so the wave targets stay identical. Support
      // (frost/beacon) and AA are never remapped.
      const placeKind = onlyKind && isDamageKind(kind) ? onlyKind : kind;
      const tile = tileForKind(s, currentPath(s), placeKind);
      if (!tile) {
        ctx.skip.add(kind);
        continue;
      }
      if (s.economy.salvage < TOWER_STATS[placeKind].cost) break;
      ctx.counts[kind] = (ctx.counts[kind] ?? 0) + 1;
      if (placeKind === 'frost' || placeKind === 'beacon') ctx.pendingUpgrade = { col: tile.col, row: tile.row };
      return { type: 'place', kind: placeKind, col: tile.col, row: tile.row };
    }
    ctx.stage = competent ? 'upgrade' : 'coverage';
    return null;
  };

  const stageCoverage = (): BuildAction | null => {
    if (ctx.wallIdx >= plan.length) {
      const path = currentPath(s);
      if (competent || coverage || path.length < 30) {
        const reserve = futureSpecialistSlots(ctx.counts);
        // Once the maze plan is exhausted and there are legal tiles left under the cap, keep buying
        // damage towers in existing coverage instead of banking the salvage. Damage kinds follow
        // `onlyKind` when set; `builder` prefers the strongest unlocked damage kind that has a tile,
        // while `spread` keeps its faithful gun-only coverage.
        const kinds = (onlyKind ? [onlyKind] : competent ? ['laser', 'cannon', 'taser', 'gun'] : ['gun']) as readonly TowerKind[];
        for (const kind of kinds) {
          if (!isTowerUnlocked(kind, s.wave)) continue;
          if (s.towers.length + reserve >= maxTowers) break;
          if (s.economy.salvage < TOWER_STATS[kind].cost) break;
          const tile = tileForKind(s, path, kind);
          if (!tile) continue;
          ctx.counts[kind] = (ctx.counts[kind] ?? 0) + 1;
          return { type: 'place', kind, col: tile.col, row: tile.row };
        }
      }
    }
    ctx.stage = 'done';
    return null;
  };

  // A build phase walks the stages in policy order; each stage either returns an action or advances
  // `ctx.stage`. `builder` puts the specialist/AA spread ahead of deep upgrades so flyer defence is
  // never starved by a greedy upgrade pass.
  const order: readonly PolicyContext['stage'][] = competent
    ? ['maze', 'specialist', 'upgrade', 'coverage']
    : ['maze', 'upgrade', 'specialist', 'coverage'];
  const dispatch: Record<PolicyContext['stage'], () => BuildAction | null> = {
    maze: stageMaze,
    upgrade: stageUpgrade,
    specialist: stageSpecialist,
    coverage: stageCoverage,
    done: () => null,
  };

  for (const stage of order) {
    if (ctx.stage !== stage) continue;
    const before = ctx.stage;
    const action = dispatch[stage]();
    if (action) return action;
    if (ctx.stage === before) return null; // the stage made no progress: build phase done this wave
  }
  return null;
}

function clickerBuild(s: RunState, _ctx: PolicyContext, _params: PolicyParams): BuildAction | null {
  const st = pointerUpgradeState(s.wave, overclockCap(s), s.pointer);
  if (st.cost === null || st.block === 'wave' || s.economy.salvage < st.cost) return null;
  return { type: 'upgradePointer' };
}

// ---------------------------------------------------------------------------------------------
// Builder AA policy (PHASE 7)

/** Total salvage invested in the flyer defence: AA towers plus the Mesh walls built for them. */
function airDefenceSpend(s: RunState): number {
  let sum = 0;
  for (const t of s.towers) if (t.kind === 'aa' || t.kind === 'wall') sum += t.spent;
  return sum;
}

/** The flyers' base path: the route through the air field, where only a Mesh wall blocks. */
function airRoute(s: RunState): Tile[] {
  return pathTiles(s.flyerField, spawnTile(s));
}

/**
 * Number of AA towers required before `wave` starts. The battery is the core of the defence, so it is
 * wanted in full from `aaFrom`; scattered pairs then arrive two at a time, one pair every `aaEvery`
 * waves, as flyers become more numerous.
 */
function builderAaRequired(wave: number, aaFrom: number, aaEvery: number, aaBattery: number, aaPairs: number): number {
  if (wave < aaFrom) return 0;
  let want = aaBattery;
  for (let i = 0; i < aaPairs; i++) {
    if (wave >= aaFrom + (i + 1) * aaEvery) want += 2;
  }
  return want;
}

/** Sort candidate tiles by score, best first; ties keep the row-major order candidates arrive in. */
function rankTiles(candidates: Tile[], score: (c: number, r: number) => number): Tile[] {
  const scored = candidates.map((t) => ({ t, s: score(t.col, t.row) }));
  scored.sort((a, b) => b.s - a.s);
  return scored.map((x) => x.t);
}

/** The ground-route tiles that form the final approach into the exit (within `range` of it). */
function exitApproachTiles(path: Tile[], range: number): Tile[] {
  const exit = path[path.length - 1];
  const r2 = range * range;
  return path.filter((p) => tileDist2(p, exit) <= r2);
}

/**
 * The battery: buildable tiles ranked by how much of the air route they cover, preferring tiles
 * that also cover the ground exit approach. The convergence point is where the air route is densest,
 * which is the region around the exit; ranking by air-route coverage finds it without hard-coding.
 */
function batteryTiles(s: RunState, path: Tile[]): Tile[] {
  const range = TOWER_STATS.aa.range;
  const air = airRoute(s);
  const approach = exitApproachTiles(path, range);
  return rankTiles(allCandidates(s, path), (c, r) => {
    const airCover = coverCount(air, c, r, range);
    let approachCover = 0;
    for (const p of approach) if (tileDist2({ col: c, row: r }, p) <= range * range) approachCover++;
    return airCover * 1000 + approachCover;
  });
}

/**
 * Scattered pairs: two AA towers per pair, placed at points spaced along the air route rather than
 * bunched at either end. Each pair's anchor is the route tile at a fraction of the way along, and its
 * two towers are the nearest legal buildable tiles to that anchor (coverage breaks the tie).
 */
function pairTiles(s: RunState, path: Tile[], pairs: number): Tile[] {
  const range = TOWER_STATS.aa.range;
  const air = airRoute(s);
  const candidates = allCandidates(s, path);
  const out: Tile[] = [];
  const used = new Set<number>();
  for (let p = 0; p < pairs; p++) {
    const frac = (p + 0.5) / pairs;
    const anchor = air[Math.round(frac * (air.length - 1))];
    const ranked = rankTiles(candidates, (c, r) => {
      const d2 = tileDist2({ col: c, row: r }, anchor);
      return coverCount(air, c, r, range) - d2;
    });
    let placed = 0;
    for (const t of ranked) {
      if (placed >= 2) break;
      const i = idx(t.col, t.row);
      if (used.has(i)) continue;
      used.add(i);
      out.push(t);
      placed++;
    }
  }
  return out;
}

/**
 * Mesh walls: legal buildable tiles on the air route, exit-ward first, so a Mesh there funnels the
 * final approach into the battery. `allCandidates` already rejects any tile that seals the ground
 * route, which is exactly the "rather than seal the ground route" guard.
 */
function meshWallTiles(s: RunState, path: Tile[]): Tile[] {
  const air = airRoute(s);
  const order = new Map<number, number>();
  air.forEach((t, i) => order.set(idx(t.col, t.row), i));
  const onRoute = allCandidates(s, path).filter((t) => order.has(idx(t.col, t.row)));
  return rankTiles(onRoute, (c, r) => order.get(idx(c, r))!);
}

/** Assemble the full ordered air-defence placement: battery first, then pairs, then Mesh walls. */
function builderAirTiles(
  s: RunState,
  path: Tile[],
  aaBattery: number,
  aaPairs: number,
  meshWalls: number,
): { aa: Tile[]; mesh: Tile[] } {
  const used = new Set<number>();
  const take = (list: Tile[], n: number): Tile[] => {
    const out: Tile[] = [];
    for (const t of list) {
      if (out.length >= n) break;
      const i = idx(t.col, t.row);
      if (used.has(i)) continue;
      used.add(i);
      out.push(t);
    }
    return out;
  };
  const battery = take(batteryTiles(s, path), aaBattery);
  const pairs = take(pairTiles(s, path, aaPairs), 2 * aaPairs);
  const mesh = take(meshWallTiles(s, path), meshWalls);
  return { aa: [...battery, ...pairs], mesh };
}

/** Build the AA plan for `builder`, reading its air-defence parameters. */
function builderAaPlan(params: PolicyParams): AaPlan {
  const aaFrom = numParam(params.aaFrom, 4);
  const aaEvery = Math.max(1, numParam(params.aaEvery, 3));
  const aaBattery = Math.max(0, Math.floor(numParam(params.aaBattery, 5)));
  const aaPairs = Math.max(0, Math.floor(numParam(params.aaPairs, 3)));
  const share = numParam(params.aaShare, 0.8);
  const meshWalls = Math.max(0, Math.floor(numParam(params.meshWalls, 0)));
  return {
    required: (wave) => builderAaRequired(wave, aaFrom, aaEvery, aaBattery, aaPairs),
    tiles: (s, path) => builderAirTiles(s, path, aaBattery, aaPairs, meshWalls).aa,
    allowed: (s, cost) => {
      const next = airDefenceSpend(s) + cost;
      const nextTotal = s.salvageSpent + cost;
      return nextTotal <= 0 || next / nextTotal <= share;
    },
    meshTiles: (s, path) => builderAirTiles(s, path, aaBattery, aaPairs, meshWalls).mesh,
    meshCount: meshWalls,
    meshAfter: aaBattery,
  };
}

// ---------------------------------------------------------------------------------------------
// Early wave calls (builder only)

/**
 * Whether the builder should start the next wave early: only while the board is healthy (no leaks
 * and no offline tower), the current wave is nearly spent (a couple of enemies, none a boss, no big
 * remaining spawn queue), and the call still pays more than the floor bonus. The overlap is the cost
 * being weighed against the salvage the bonus pays.
 */
function shouldCallEarly(s: RunState): boolean {
  if (s.phase !== 'wave') return false;
  if (s.wave + 1 > s.waveLimit) return false;
  if (s.integrity < STARTING_INTEGRITY) return false;
  for (const t of s.towers) if (isOffline(t)) return false;

  let remaining = 0;
  for (const e of s.enemies) {
    if (e.dead || e.wave !== s.wave) continue;
    if (isBossKind(e.kind)) return false;
    remaining++;
  }
  for (const r of s.runs) if (r.wave === s.wave) remaining += r.spawns.length;
  if (remaining > 2) return false;

  return earlyCallBonus(s.waveTick, s.wave + 1) > EARLY_CALL_FLOOR;
}

/** The builder's per-tick action: an early wave call when it is worth it, otherwise a pointer click. */
function builderTick(s: RunState, ctx: PolicyContext, params: PolicyParams): TickAction | null {
  if (shouldCallEarly(s)) return { type: 'callWave' };
  return tickClick(s, ctx, params);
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
      interleave: 0,
    };
  },
  beginBuild(ctx) {
    ctx.stage = 'maze';
    ctx.skip = new Set();
    ctx.pendingUpgrade = null;
    ctx.ticksIntoWave = 0;
  },
  build: (s, ctx, params) => buildPlan(s, ctx, params, SPREAD_AA),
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
      interleave: 0,
    };
  },
  beginBuild(ctx) {
    ctx.ticksIntoWave = 0;
  },
  build: clickerBuild,
  tick: tickClick,
};

const BUILDER_POLICY: Policy = {
  id: 'builder',
  createContext(_params, seed) {
    return {
      rng: seed | 0,
      ticksIntoWave: 0,
      wallIdx: 0,
      counts: { gun: 0, cannon: 0, taser: 0, frost: 0, laser: 0, aa: 0, beacon: 0 },
      stage: 'maze',
      skip: new Set(),
      pendingUpgrade: null,
      interleave: 0,
    };
  },
  beginBuild(ctx) {
    ctx.stage = 'maze';
    ctx.skip = new Set();
    ctx.pendingUpgrade = null;
    ctx.ticksIntoWave = 0;
  },
  build: (s, ctx, params) => buildPlan(s, ctx, params, builderAaPlan(params), true),
  tick: builderTick,
};

const POLICIES: Record<string, Policy> = {
  spread: SPREAD_POLICY,
  clicker: CLICKER_POLICY,
  builder: BUILDER_POLICY,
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
  builder: { cps: 3, accuracy: 0.35, maxTier: MAX_TIER, maxTowers: 45, coverage: 0, aaFrom: 4, aaEvery: 3, aaBattery: 5, aaPairs: 3, aaShare: 0.8, meshWalls: 0 },
};

/** Merge the caller's params over the policy defaults, so a record is self-describing. */
export function resolveParams(policyId: string, params?: PolicyParams): PolicyParams {
  return { ...(DEFAULT_PARAMS[policyId] ?? {}), ...(params ?? {}) };
}
