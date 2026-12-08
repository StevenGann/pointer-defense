import type { EnemyKind } from './enemies.ts';
import { rngNext } from './rng.ts';
import { typeBossUnlockWave, waveEnemyCount, WAVE_ENEMY_CAP } from './waves.ts';

/**
 * Themed waves ("surges") — the pure planner (docs/THEMED-WAVES.md).
 *
 * A surge is a wave built around one enemy kind: a large body of that creep closing with one or more
 * of its boss version. This module only decides *which* waves are surges and how they are composed;
 * it draws no UI, touches no run state, and never calls `Math.random`. Every draw comes from a
 * mulberry32 stream seeded by `hash(seed ^ wave)`, so a run (or a replay) reproduces the same plan.
 */

/** The seven surge themes, in unlock order. A theme is named by its creep kind. */
export type SurgeTheme = 'grunt' | 'runner' | 'shielded' | 'flyer' | 'armoured' | 'saboteur' | 'breacher';

/** One wave's surge plan. `labelledOnly` waves keep their authored spawns and only gain the label. */
export interface SurgePlan {
  readonly wave: number;
  readonly theme: SurgeTheme;
  readonly creep: EnemyKind;
  readonly boss: EnemyKind | null;
  readonly body: number;
  readonly tail: number;
  readonly forced: boolean;
  readonly labelledOnly: boolean;
}

/** A theme's boss kind and its roll weight. The boss's unlock wave comes from `typeBossUnlockWave`. */
interface ThemeDef {
  readonly theme: SurgeTheme;
  readonly boss: EnemyKind;
  readonly weight: number;
}

/** The theme table (docs/THEMED-WAVES.md "Which theme"). Weights are relative, renormalised per roll. */
const THEMES: readonly ThemeDef[] = [
  { theme: 'grunt', boss: 'grunt-boss', weight: 22 },
  { theme: 'runner', boss: 'runner-boss', weight: 16 },
  { theme: 'shielded', boss: 'shielded-boss', weight: 14 },
  { theme: 'flyer', boss: 'flyer-boss', weight: 14 },
  { theme: 'armoured', boss: 'armoured-boss', weight: 12 },
  { theme: 'saboteur', boss: 'saboteur-boss', weight: 10 },
  { theme: 'breacher', boss: 'breacher-boss', weight: 8 },
];

/** SplitMix32-style integer hash, the same shape as the wave generator's `hashInt` (deterministic). */
function hash(seed: number): number {
  let x = seed | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = x ^ (x >>> 16);
  return x >>> 0;
}

/**
 * A run's surge seed, derived deterministically from its own seed (docs/THEMED-WAVES.md "Seeding").
 * Because it is a pure function of the run seed, a replay and the harness reproduce the same surge
 * sequence without persisting anything extra.
 */
export function surgeSeedFor(runSeed: number): number {
  return hash(runSeed);
}

/**
 * A fresh draw stream for one wave, seeded from `hash(seed ^ wave)` (docs/THEMED-WAVES.md "Seeding").
 * Each call returns the next float in [0, 1); the stream is pure per wave and never shared across waves.
 */
function surgeRng(seed: number, wave: number): () => number {
  let state = hash((seed ^ wave) | 0);
  return () => {
    const r = rngNext(state);
    state = r.next;
    return r.value;
  };
}

/**
 * The chance that a wave `wavesSince` waves after the last surge is itself a surge:
 * 0 immediately after one, +5% per wave, capped at 50%.
 */
export function surgeChance(wavesSince: number): number {
  return Math.max(0, Math.min(0.5, 0.05 * wavesSince));
}

/** Weighted pick over an available theme set using one draw in [0, 1). */
function pickTheme(available: readonly ThemeDef[], draw: number): ThemeDef {
  const total = available.reduce((sum, t) => sum + t.weight, 0);
  let roll = draw * total;
  for (const t of available) {
    roll -= t.weight;
    if (roll < 0) return t;
  }
  return available[available.length - 1];
}

/**
 * The surge plan for one wave, or null when the wave is not a surge.
 *
 * Draw order inside a wave is fixed and must not change (it is the seed's contract):
 *   1. the surge check (is this wave a surge?),
 *   2. the theme roll,
 *   3. the tail roll.
 * Wave 10 is forced and consumes no draws.
 */
export function surgePlan(wave: number, seed: number, wavesSince: number): SurgePlan | null {
  if (wave < 10) return null;

  // Wave 10 is the tutorial milestone: announced as a Grunt surge, spawns left exactly as authored.
  if (wave === 10) {
    return { wave, theme: 'grunt', creep: 'grunt', boss: null, body: 0, tail: 0, forced: true, labelledOnly: true };
  }

  const rnd = surgeRng(seed, wave);

  // 1. Surge check.
  if (rnd() >= surgeChance(wavesSince)) return null;

  // 2. Theme: a weighted roll over the themes whose boss has unlocked by this wave, renormalised.
  const available = THEMES.filter((t) => typeBossUnlockWave(t.boss) <= wave);
  if (available.length === 0) return null;
  const theme = pickTheme(available, rnd());

  // 3. Tail: the theme's boss when it has unlocked, else none. The tail's `u` is this second draw.
  const bossUnlocked = typeBossUnlockWave(theme.boss) <= wave;
  const maxTail = Math.floor(Math.sqrt(wave / 5));
  const tail = bossUnlocked ? 1 + Math.floor(rnd() * maxTail) : 0;

  let body = Math.max(8, Math.round(0.6 * waveEnemyCount(wave)));
  if (body + tail > WAVE_ENEMY_CAP) body = WAVE_ENEMY_CAP - tail;

  return {
    wave,
    theme: theme.theme,
    creep: theme.theme,
    boss: bossUnlocked ? theme.boss : null,
    body,
    tail,
    forced: false,
    labelledOnly: false,
  };
}

/**
 * The surge plan for one wave, recomputed from wave 10 forward. Stateless: nothing but the seed is
 * persisted, and at most a hundred steps means it is cheap enough to call once per started wave.
 */
export function surgePlanAt(wave: number, seed: number): SurgePlan | null {
  if (wave < 10) return null;
  let wavesSince = 0;
  for (let w = 10; w <= wave; w++) {
    const plan = surgePlan(w, seed, wavesSince);
    if (w === wave) return plan;
    wavesSince = plan ? 0 : wavesSince + 1;
  }
  return null;
}

/**
 * The surge plans for waves `fromWave`..`toWave` (inclusive), carrying the "waves since the last
 * surge" counter forward so the spacing is exact rather than recomputed per wave in isolation.
 */
export function surgeSequence(seed: number, fromWave: number, toWave: number): readonly SurgePlan[] {
  const plans: SurgePlan[] = [];
  let wavesSince = 0;
  for (let wave = fromWave; wave <= toWave; wave++) {
    const plan = surgePlan(wave, seed, wavesSince);
    if (plan) {
      plans.push(plan);
      wavesSince = 0;
    } else {
      wavesSince++;
    }
  }
  return plans;
}
