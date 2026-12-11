/**
 * Run executor (PHASE 1): a run is a pure function of (map, policy, params, seed).
 *
 * It drives a fresh `RunState` through repeated build/wave cycles until the run reaches a terminal
 * state: defeat (integrity 0), victory (wave 100 cleared), or the hundred-wave cap. Each build-phase
 * action and per-tick action is decided by the policy and applied here, so the policy never mutates
 * the state itself.
 *
 * `wallClockMs` is the only non-deterministic field; everything else is a pure function of the inputs
 * and is byte-identical across runs of the same task.
 */

import {
  anyTowerRepairing,
  chooseBranch,
  createRunState,
  placeTower,
  pointerDown,
  pointerUp,
  sellTower,
  startRepair,
  startWave,
  tick,
  upgradePointer,
  upgradeTower,
  type RunState,
} from '../core/state.ts';
import { levelById, type Level } from '../core/levels.ts';
import { WAVE_COUNT } from '../core/waves.ts';
import { surgePlanAt } from '../core/surges.ts';
import { TICK_HZ } from '../core/time.ts';
import { defaultProfile } from '../core/save.ts';
import { getPolicy, resolveParams, type BuildAction, type Policy, type PolicyContext, type PolicyParams, type TickAction } from './policies.ts';
import type { Enemy } from '../core/enemies.ts';

export interface RunRecord {
  map: string;
  policy: string;
  params: PolicyParams;
  seed: number;
  ended: 'defeat' | 'victory' | 'wave-cap';
  /** The last wave started (0 before the first); a run defeated during wave N records N here. */
  waveReached: number;
  /** Waves actually cleared: a run defeated during wave N records N - 1 here. */
  clearedWaves: number;
  integrityLeft: number;
  integrityAtWave: number[];
  leaksByWave: number[];
  leaksByKind: Record<string, number>;
  salvageEarned: number;
  salvageSpent: number;
  clickShare: number;
  repairSpend: number;
  peakBoardValue: number;
  wavesCalledEarly: number;
  wallClockMs: number;
  wrecks: number;
  surges: { wave: number; theme: string; body: number; tail: number }[];
  /** Count of towers of each kind still standing when the run ended. */
  towerMix: Record<string, number>;
}

export interface RunTask {
  mapId: string;
  policyId: string;
  params?: PolicyParams;
  seed: number;
  /** An explicit level for generated/loaded maps; authored maps fall back to `levelById`. */
  level?: Level;
}

/** Total salvage currently invested in the board (the "board value"). */
function boardValue(s: RunState): number {
  let sum = 0;
  for (const t of s.towers) sum += t.spent;
  return sum;
}

function applyBuildAction(s: RunState, action: BuildAction): void {
  switch (action.type) {
    case 'place':
      placeTower(s, action.kind, action.col, action.row);
      break;
    case 'upgrade':
      upgradeTower(s, action.col, action.row);
      break;
    case 'branch':
      chooseBranch(s, action.col, action.row, action.branch);
      break;
    case 'repair':
      startRepair(s, action.col, action.row);
      break;
    case 'sell':
      sellTower(s, action.col, action.row);
      break;
    case 'upgradePointer':
      upgradePointer(s);
      break;
  }
}

function applyTickAction(s: RunState, action: TickAction): void {
  if (action.type === 'click') {
    pointerDown(s, action.x, action.y);
    pointerUp(s);
  } else if (action.type === 'callWave') {
    startWave(s);
  }
}

/** Apply build actions until the policy reports it is done (or a guard trips). */
function runBuildPhase(s: RunState, policy: Policy, ctx: PolicyContext, params: PolicyParams): void {
  for (let guard = 0; guard < 20000; guard++) {
    const action = policy.build(s, ctx, params);
    if (!action) break;
    applyBuildAction(s, action);
  }
}

function countKinds(enemies: readonly Enemy[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of enemies) {
    if (e.dead) continue;
    out.set(e.kind, (out.get(e.kind) ?? 0) + 1);
  }
  return out;
}

/**
 * Recover leaks by kind from the per-tick conservation identity:
 *   leaked[k] = aliveBefore[k] + spawnedThisTick[k] - stillAlive[k] - killedThisTick[k]
 * A leak is the only way an enemy leaves the board without a `kill` event (pop-ups escape separately
 * and are excluded), so the residual is exact and deterministic.
 */
function trackLeaks(before: Map<string, number>, s: RunState, eventStart: number, leaksByKind: Record<string, number>): void {
  const spawned = new Map<string, number>();
  const killed = new Map<string, number>();
  for (let i = eventStart; i < s.events.length; i++) {
    const ev = s.events[i];
    if (ev.type === 'enemySpawned') spawned.set(ev.kind, (spawned.get(ev.kind) ?? 0) + 1);
    else if (ev.type === 'kill') killed.set(ev.kind, (killed.get(ev.kind) ?? 0) + 1);
  }
  const stillAlive = countKinds(s.enemies);
  const kinds = new Set<string>([...before.keys(), ...spawned.keys(), ...stillAlive.keys(), ...killed.keys()]);
  for (const kind of kinds) {
    if (kind === 'popup') continue; // a pop-up escapes without costing integrity, never a leak
    const leaked = (before.get(kind) ?? 0) + (spawned.get(kind) ?? 0) - (stillAlive.get(kind) ?? 0) - (killed.get(kind) ?? 0);
    if (leaked > 0) leaksByKind[kind] = (leaksByKind[kind] ?? 0) + leaked;
  }
}

/** Play one wave phase: click per the policy, tick the sim, and account for leaks each tick. */
function runWavePhase(s: RunState, policy: Policy, ctx: PolicyContext, params: PolicyParams, leaksByKind: Record<string, number>): void {
  let guard = 0;
  while (s.phase === 'wave') {
    const action = policy.tick(s, ctx, params);
    if (action) applyTickAction(s, action);

    const before = countKinds(s.enemies);
    const eventStart = s.events.length;
    tick(s);
    trackLeaks(before, s, eventStart, leaksByKind);

    if (++guard > TICK_HZ * 300) break; // a wave never lasts 5 minutes
  }
}

export function runOne(task: RunTask): RunRecord {
  const policy = getPolicy(task.policyId);
  const params = resolveParams(task.policyId, task.params);
  const level = task.level ?? levelById(task.mapId);
  const s = createRunState(defaultProfile(), level, { seed: task.seed });
  const ctx = policy.createContext(params, task.seed);

  const integrityAtWave: number[] = [];
  const leaksByKind: Record<string, number> = {};
  const surges: RunRecord['surges'] = [];
  let peakBoardValue = boardValue(s);
  const t0 = performance.now();
  let ended: RunRecord['ended'] = 'wave-cap';

  for (let wave = 1; ; wave++) {
    policy.beginBuild(ctx);
    runBuildPhase(s, policy, ctx, params);
    // Let any repairs the policy started finish before the wave begins, so the repaired towers are
    // back on the field and the route is re-sealed (mirrors Auto's "waiting for repairs").
    for (let guard = 0; guard < TICK_HZ * 30 && anyTowerRepairing(s); guard++) tick(s);
    peakBoardValue = Math.max(peakBoardValue, boardValue(s));

    integrityAtWave.push(s.integrity);

    if (!startWave(s)) break;

    const plan = surgePlanAt(s.wave, s.surgeSeed);
    if (plan) surges.push({ wave: plan.wave, theme: plan.theme, body: plan.body, tail: plan.tail });

    runWavePhase(s, policy, ctx, params, leaksByKind);
    peakBoardValue = Math.max(peakBoardValue, boardValue(s));

    if (s.phase === 'halted') {
      ended = 'defeat';
      break;
    }
    if (s.phase === 'victory') {
      ended = 'victory';
      break;
    }
    if (wave >= WAVE_COUNT) {
      ended = 'wave-cap';
      break;
    }
  }

  const wallClockMs = Math.round(performance.now() - t0);
  const waveReached = s.wave;
  const totalKills = s.economy.kills.tower + s.economy.kills.pointer;

  const towerMix: Record<string, number> = {};
  for (const t of s.towers) towerMix[t.kind] = (towerMix[t.kind] ?? 0) + 1;

  return {
    map: task.mapId,
    policy: policy.id,
    params,
    seed: task.seed,
    ended,
    waveReached,
    clearedWaves: s.clearedWaves,
    integrityLeft: s.integrity,
    integrityAtWave,
    leaksByWave: Array.from({ length: waveReached }, (_, i) => s.leaksByWave.get(i + 1) ?? 0),
    leaksByKind,
    salvageEarned: s.economy.earned,
    salvageSpent: s.salvageSpent,
    clickShare: totalKills > 0 ? s.economy.kills.pointer / totalKills : 0,
    repairSpend: s.salvageSpentOnRepairs,
    peakBoardValue,
    wavesCalledEarly: s.earlyCalls,
    wallClockMs,
    wrecks: s.wrecks,
    surges,
    towerMix,
  };
}
