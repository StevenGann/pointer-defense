import { secondsToTicks, TICK_HZ } from './time.ts';

export type TowerKind = 'gun' | 'cannon' | 'taser' | 'frost' | 'laser' | 'aa' | 'beacon' | 'repair' | 'wall' | 'cursor';

export type Branch = 'A' | 'B' | 'C';

/**
 * What kind of hit a tower lands. The sim does not branch on it: it rides on the `damage` and `hit`
 * events so the view can colour the hit flash (docs/COMBAT-FX.md, 'Hit flash'). To add a type, add
 * it here, give the towers that deal it an entry in `TOWER_DAMAGE_TYPE`, and give it a colour in
 * `HIT_FLASH_COLOR` in src/view/effects.ts. The compiler rejects a type with no colour.
 */
export type DamageType = 'plain' | 'frost';

/** Data, not code: the hit type each tower kind deals. The pointer and the ads deal `plain`. */
export const TOWER_DAMAGE_TYPE: Readonly<Record<TowerKind, DamageType>> = {
  gun: 'plain',
  cannon: 'plain',
  taser: 'plain',
  frost: 'frost',
  laser: 'plain',
  aa: 'plain',
  beacon: 'plain',
  repair: 'plain',
  wall: 'plain',
  cursor: 'plain',
};

/** Every branch identifier in order, for the HUD's branch buttons and any branch sweep. */
export const BRANCHES: readonly Branch[] = ['A', 'B', 'C'];

/**
 * The combat ladder's ceiling. Every combat kind (gun, cannon, taser, frost, laser, aa, beacon) runs
 * from tier 1 to MAX_TIER; the wall, repair and cursor towers keep their own shorter caps and are not
 * on this ladder (see docs/design.md §6.10).
 */
export const MAX_TIER = 20;

/** Builds the union 0..N-1; used once below to derive the tier union from MAX_TIER. */
type Enumerate<N extends number, Acc extends number[] = []> = Acc['length'] extends N
  ? Acc[number]
  : Enumerate<N, [...Acc, Acc['length']]>;

/** A tower tier: 1..MAX_TIER, derived from the single ceiling constant. */
export type Tier = Exclude<Enumerate<typeof MAX_TIER>, 0> | typeof MAX_TIER;

/** Every legal tier in order, used by the run-save validator and any tier sweep. */
export const TIERS: readonly Tier[] = Array.from({ length: MAX_TIER }, (_, i) => (i + 1) as Tier);

/** The combat kinds on the standard twenty-tier ladder. */
export const COMBAT_KINDS: readonly TowerKind[] = ['gun', 'cannon', 'taser', 'frost', 'laser', 'aa', 'beacon'];

/** The highest tier a kind can reach. Combat kinds go to MAX_TIER; wall and repair stop at 3 (a wall
 *  branches once at tier 3 and is finished, repair is a three-tier support tower), and the cursor is
 *  hand-priced up to tier 5. */
export function kindMaxTier(kind: TowerKind): number {
  if (kind === 'wall' || kind === 'repair') return 3;
  if (kind === 'cursor') return 5;
  return MAX_TIER;
}

export type TargetMode = 'first' | 'strong' | 'close';

export interface TowerStats {
  readonly name: string;
  readonly blurb: string;
  readonly cost: number;
  /** Range in tiles, measured from the tower's centre to the enemy's hitbox edge. */
  readonly range: number;
  readonly damage: number;
  /** Ticks between shots (0 for towers that never fire). */
  readonly fireInterval: number;
  /** Degrees per second the barrel can traverse toward a target; 0 = instant (no turning time). */
  readonly turnRate: number;
  /** Splash radius in tiles around the primary target (0 = single target). */
  readonly splash: number;
  /** If true, enemy armour is not subtracted from this tower's hits. */
  readonly ignoresArmour: boolean;
  /** Movement multiplier applied to a hit enemy while slowed (1 = no slow). */
  readonly slowFactor: number;
  /** How long a hit slows, in ticks (0 = no slow). */
  readonly slowTicks: number;
  /** Enemies a single beam pierces (0 = single target, no piercing). */
  readonly pierce: number;
  /** Aura: multiplicative damage bonus granted to towers in range (0 = none). */
  readonly auraDamage: number;
  /** Aura: additive range bonus (tiles) granted to towers in range. */
  readonly auraRange: number;
  /** Fixed targeting priority this kind is locked to, overriding the player's choice (null = player's). */
  readonly targetLock: TargetMode | null;
  /** Base: only flyers are ever acquired (ground units are never shot at). */
  readonly targetsFlyersOnly?: boolean;
  /** Base: damage multiplier against flyers (1 = normal). */
  readonly flyerDamageMult?: number;
}

export const TOWER_KINDS: readonly TowerKind[] = ['gun', 'cannon', 'taser', 'frost', 'laser', 'aa', 'beacon', 'repair', 'wall', 'cursor'];

/** True when an arbitrary value is a tower kind. Used where a hud action may be a tower or a control. */
export function isTowerKind(v: unknown): v is TowerKind {
  return typeof v === 'string' && (TOWER_KINDS as readonly string[]).includes(v);
}

/**
 * The run wave at which each tower kind becomes available. Gun and Wall are the starting pair,
 * available from the initial build phase (wave 0); every other kind unlocks at the listed wave and
 * never re-locks for the rest of the run (endless included). See docs/design.md §6.10.
 */
export const TOWER_UNLOCK_WAVE: Readonly<Record<TowerKind, number>> = {
  gun: 0,
  cannon: 4,
  taser: 14,
  frost: 6,
  laser: 11,
  // Flyers arrive on wave 6 and only the Gun chips them (0.1x), so the answer has to be available
  // before the threat, not ten waves after it.
  aa: 5,
  beacon: 8,
  repair: 18,
  wall: 0,
  cursor: 24,
};

/** The wave a tower kind unlocks at (0 for the starting pair). */
export function towerUnlockWave(kind: TowerKind): number {
  return TOWER_UNLOCK_WAVE[kind];
}

/** True when a tower kind is unlocked at the given run wave. Unlocks are permanent: wave only grows. */
export function isTowerUnlocked(kind: TowerKind, wave: number): boolean {
  return wave >= TOWER_UNLOCK_WAVE[kind];
}

/** Data, not code: balance lives here. */
export const TOWER_STATS: Readonly<Record<TowerKind, TowerStats>> = {
  gun: {
    name: 'Gun',
    blurb: 'Cheap, single target',
    cost: 25,
    range: 2.6,
    damage: 3,
    fireInterval: secondsToTicks(0.5),
    turnRate: 720,
    splash: 0,
    ignoresArmour: false,
    slowFactor: 1,
    slowTicks: 0,
    pierce: 0,
    auraDamage: 0,
    auraRange: 0,
    targetLock: null,
  },
  cannon: {
    name: 'Cannon',
    blurb: 'Slow, splash',
    cost: 90,
    range: 3.0,
    damage: 5,
    fireInterval: secondsToTicks(1.6),
    turnRate: 90,
    splash: 1.0,
    ignoresArmour: false,
    slowFactor: 1,
    slowTicks: 0,
    pierce: 0,
    auraDamage: 0,
    auraRange: 0,
    targetLock: 'strong',
  },
  taser: {
    name: 'Taser',
    blurb: 'Short range, fast, ignores armour',
    cost: 80,
    range: 1.6,
    damage: 1,
    fireInterval: secondsToTicks(0.12),
    turnRate: 0,
    splash: 0,
    ignoresArmour: true,
    slowFactor: 1,
    slowTicks: 0,
    pierce: 0,
    auraDamage: 0,
    auraRange: 0,
    targetLock: 'close',
  },
  frost: {
    name: 'Frost',
    blurb: 'Slows enemies',
    cost: 70,
    range: 2.2,
    damage: 1,
    fireInterval: secondsToTicks(0.6),
    turnRate: 0,
    splash: 0,
    ignoresArmour: false,
    slowFactor: 0.3,
    slowTicks: secondsToTicks(3.0),
    pierce: 0,
    auraDamage: 0,
    auraRange: 0,
    targetLock: 'close',
  },
  laser: {
    name: 'Laser',
    blurb: 'A charged beam that cuts through everything in a line',
    cost: 70,
    range: 3.4,
    damage: 11,
    fireInterval: secondsToTicks(0.8),
    turnRate: 150,
    splash: 0,
    ignoresArmour: false,
    slowFactor: 1,
    slowTicks: 0,
    pierce: 0, // the beam is a line: it is not capped by a pierce count (see beamMode)
    auraDamage: 0,
    auraRange: 0,
    targetLock: 'first',
  },
  aa: {
    name: 'AA',
    blurb: 'Flyers only, double damage',
    cost: 40,
    range: 3.4,
    damage: 2.6,
    fireInterval: secondsToTicks(0.55),
    turnRate: 540,
    splash: 0,
    ignoresArmour: false,
    slowFactor: 1,
    slowTicks: 0,
    pierce: 0,
    auraDamage: 0,
    auraRange: 0,
    targetLock: null,
    targetsFlyersOnly: true,
    flyerDamageMult: 2,
  },
  beacon: {
    name: 'Beacon',
    blurb: 'Aura: +damage to towers in radius',
    cost: 90,
    range: 3.5,
    damage: 0,
    fireInterval: 0,
    turnRate: 0,
    splash: 0,
    ignoresArmour: false,
    slowFactor: 1,
    slowTicks: 0,
    pierce: 0,
    auraDamage: 0.6,
    auraRange: 0,
    targetLock: null,
  },
  repair: {
    name: 'Repair',
    blurb: 'Heals damaged towers in radius',
    cost: 220,
    range: 4.5,
    damage: 0,
    fireInterval: 0,
    turnRate: 0,
    splash: 0,
    ignoresArmour: false,
    slowFactor: 1,
    slowTicks: 0,
    pierce: 0,
    auraDamage: 0,
    auraRange: 0,
    targetLock: null,
  },
  wall: {
    name: 'Wall',
    blurb: 'Blocks the route, has hit points',
    cost: 2,
    range: 0,
    damage: 0,
    fireInterval: 0,
    turnRate: 0,
    splash: 0,
    ignoresArmour: false,
    slowFactor: 1,
    slowTicks: 0,
    pierce: 0,
    auraDamage: 0,
    auraRange: 0,
    targetLock: null,
  },
  cursor: {
    name: 'Cursor',
    blurb: 'Clicks enemies for a share of your click damage',
    cost: 200,
    range: 3.0,
    damage: 0,
    fireInterval: secondsToTicks(1.5),
    turnRate: 0,
    splash: 0,
    ignoresArmour: true,
    slowFactor: 1,
    slowTicks: 0,
    pierce: 0,
    auraDamage: 0,
    auraRange: 0,
    targetLock: null,
  },
};

// ---------------------------------------------------------------------------------------------
// Cursor tower: the one tower whose damage is derived from the pointer ladder. It never fires
// through the normal damage path — the sim moves a flying cursor and applies pointer-sourced click
// damage itself (state.ts). These accessors give the view and tooltips the same numbers the sim
// uses, so a displayed number always matches what happens on the board.

/** Fraction of the player's current click damage a cursor click deals (before its branch). */
export const CURSOR_CLICK_DAMAGE_FACTOR = 0.5;
/** Cursor flight speed toward a target, in tiles per second. */
export const CURSOR_TRAVEL_SPEED = 6;
/** Idle wander speed, in tiles per second. */
export const CURSOR_WANDER_SPEED = 2;
/** Distance in tiles at which the cursor is close enough to click its target. */
export const CURSOR_CLICK_RANGE = 0.6;
/** A Maintenance cursor only repairs towers below this fraction of their maximum hit points. */
export const CURSOR_REPAIR_THRESHOLD = 0.8;

/** Radius (tiles) at each tier, before the Wide Search branch multiplier. Only tiers 1..5 are
 *  reachable — the cursor is hand-priced and capped at 5, so the table is keyed by that ladder. */
const CURSOR_RADIUS_BY_TIER: Readonly<Record<number, number>> = { 1: 3.0, 2: 4.0, 3: 4.75, 4: 4.75, 5: 4.75 };
/** Clicks per second at each tier, before any branch multiplier. */
const CURSOR_RATE_BY_TIER: Readonly<Record<number, number>> = { 1: 1.5, 2: 2.0, 3: 2.75, 4: 2.75, 5: 2.75 };

/** Branch depth: tiers 4 and 5 re-apply the branch multipliers at 1.5x and 2x strength. */
function cursorBranchStrength(tier: Tier): number {
  return 1 + 0.5 * (tier - 3);
}

/** The cursor's operational radius in tiles, including the Wide Search branch. */
export function cursorRadius(t: Tower): number {
  const base = CURSOR_RADIUS_BY_TIER[t.tier];
  if (t.tier < 3 || t.branch !== 'B') return base;
  return base * scaledMultiplier(1.35, cursorBranchStrength(t.tier));
}

/** Clicks per second, including the Overclock (faster) and Wide Search (slower) branches. */
export function cursorClickRate(t: Tower): number {
  const base = CURSOR_RATE_BY_TIER[t.tier];
  if (t.tier < 3) return base;
  if (t.branch === 'A') return base * scaledMultiplier(1.8, cursorBranchStrength(t.tier));
  if (t.branch === 'B') return base * scaledMultiplier(0.7, cursorBranchStrength(t.tier));
  return base;
}

/** Fixed ticks between cursor clicks (the clock gate). */
export function cursorClickIntervalTicks(t: Tower): number {
  return Math.max(1, Math.round(TICK_HZ / cursorClickRate(t)));
}

/** Multiplier on a cursor click's damage from the Overclock branch (1 = no branch). */
export function cursorClickDamageFactor(t: Tower): number {
  if (t.tier < 3 || t.branch !== 'A') return 1;
  return scaledMultiplier(0.6, cursorBranchStrength(t.tier));
}

/**
 * A cursor click's damage: half the player's current click damage, scaled by the spec multiplier
 * and any Overclock branch. The player's click damage and GPU spec multiplier are passed in so this
 * stays pure and free of pointer/state imports.
 */
export function cursorClickDamage(t: Tower, playerClickDamage: number, specMult: number): number {
  return CURSOR_CLICK_DAMAGE_FACTOR * playerClickDamage * specMult * cursorClickDamageFactor(t);
}

// ---------------------------------------------------------------------------------------------
// Minesweeper (Cannon branch B): the cannon stops firing and lays mines on the path instead.
// Every number here is a hypothesis from the mechanism, not a tuned value — see docs/design.md §6.3.

/** Ticks between mine drops (2.5 s). */
export const MINE_INTERVAL_TICKS = secondsToTicks(2.5);
/** Ticks after a mine lands before it arms (0.5 s). */
export const MINE_ARM_TICKS = secondsToTicks(0.5);
/** Ticks a live mine survives unspent before it expires (30 s). */
export const MINE_EXPIRE_TICKS = secondsToTicks(30);
/** The most mines a single minesweeper keeps live at once. */
export const MINE_LIVE_CAP = 6;
/** The minesweeper drops each mine on the nearest path tile within this many tiles. */
export const MINE_PLACE_RANGE = 3;
/** A ground enemy this close (tiles) to a mine's centre triggers it. */
export const MINE_TRIGGER_RADIUS = 0.35;
/** Detonation splash radius in tiles. */
export const MINE_BLAST_RADIUS = 0.9;
/** Damage a detonation deals to every ground enemy in the blast. */
export const MINE_DAMAGE = 60;
/** Chance a mine fires when the first ground enemy reaches it. A miss spends the mine; a boss
 *  always sets it off. */
export const MINE_TRIGGER_CHANCE = 0.6;
/** Extra mines a Minesweeper keeps live per tier above 3. */
export const MINE_CAP_PER_TIER = 2;
/** Extra tiles of mine-drop range per tier above 3. */
export const MINE_RANGE_PER_TIER = 0.75;

/** The most mines one Minesweeper keeps live: a minefield grows with the tower. */
export function mineLiveCap(tier: number): number {
  return MINE_LIVE_CAP + Math.max(0, tier - 3) * MINE_CAP_PER_TIER;
}

/** How far (tiles) a Minesweeper reaches to place a mine. */
export function minePlaceRange(tier: number): number {
  return MINE_PLACE_RANGE + Math.max(0, tier - 3) * MINE_RANGE_PER_TIER;
}

/** True when a Cannon's branch B has turned it into a Minesweeper (it never fires). */
export function isMinesweeper(tower: Tower): boolean {
  return tower.kind === 'cannon' && tower.branch === 'B';
}

/** True when a Cannon's branch A has turned it into a Mortar (its turret kicks when it fires). */
export function isMortar(tower: Tower): boolean {
  return tower.kind === 'cannon' && tower.branch === 'A';
}

/** A wall's hit points at each tier, before the tier-3 branch doubling. Walls stop at tier 3; the
 *  higher entries mirror tier 3 defensively. */
const WALL_HP_BY_TIER: Readonly<Record<number, number>> = { 1: 60, 2: 180, 3: 540, 4: 540, 5: 540 };

/** The wall's hit points at its current tier and branch (Bulwark and Mesh double the tier-3 total). */
export function wallMaxHp(tier: Tier, branch: Branch | null): number {
  const base = WALL_HP_BY_TIER[tier];
  return tier >= 3 && branch !== null && branch !== 'C' ? base * 2 : base;
}

/** True when the tower is a wall. */
export function isWall(tower: Tower): boolean {
  return tower.kind === 'wall';
}

/**
 * True when a non-wall tower's hit points have run out: it is offline, not gone. It stays on the
 * board and can still be repaired, but it no longer fires, projects auras or accepts upgrades.
 * Walls are the exception — a wall at 0 HP is destroyed outright, so it is never "offline".
 */
export function isOffline(tower: Tower): boolean {
  return !isWall(tower) && tower.maxHp > 0 && tower.hp <= 0;
}

/**
 * True while a Wirecutter's EMP has knocked this tower offline at the given clock. It is separate
 * from `isOffline`: the tower keeps its hit points and simply returns when the clock passes
 * `empUntilTick`, so it is never touched by the repair flow.
 */
export function isEmpDisabled(tower: Tower, clock: number): boolean {
  return tower.empUntilTick !== 0 && clock < tower.empUntilTick;
}

/** True when the tower is out of action right now: at 0 HP (offline) or knocked out by an EMP. */
export function isDown(tower: Tower, clock: number): boolean {
  return isOffline(tower) || isEmpDisabled(tower, clock);
}

/**
 * The hit-point pool of every non-wall tower. Walls use `wallMaxHp` (tier and branch dependent);
 * every other kind keeps this fixed pool for its whole life, so an upgrade never changes its
 * ceiling — it only has to not reset current HP.
 */
const TOWER_HP: Readonly<Record<TowerKind, number>> = {
  gun: 100,
  cannon: 140,
  taser: 120,
  laser: 120,
  aa: 100,
  frost: 90,
  beacon: 80,
  repair: 90,
  wall: 0, // walls resolve through wallMaxHp
  cursor: 80,
};

/** The hit-point ceiling for a kind at a given tier and branch. */
export function towerMaxHp(kind: TowerKind, tier: Tier, branch: Branch | null): number {
  return kind === 'wall' ? wallMaxHp(tier, branch) : TOWER_HP[kind];
}

/**
 * A repair tower's heal rate (HP/s) and radius (tiles) at each tier. It is a three-tier tower that
 * stops at tier 3, so tiers 4 and 5 mirror tier 3 rather than being reachable. Each tier buys both a
 * heal step and a radius step: tier 2 used to cost 140 for half a tile of radius and no healing at
 * all (docs/TOWER-REVIEW.md #3).
 */
const REPAIR_HEAL_BY_TIER: Readonly<Record<number, number>> = { 1: 2, 2: 3, 3: 4, 4: 4, 5: 4 };
const REPAIR_RADIUS_BY_TIER: Readonly<Record<number, number>> = { 1: 4.5, 2: 5.0, 3: 5.5, 4: 5.5, 5: 5.5 };

/** The repair tower's live heal rate in HP per second. */
export function repairHealRate(t: Tower): number {
  return REPAIR_HEAL_BY_TIER[t.tier];
}

/** The repair tower's live radius in tiles. */
export function repairRadius(t: Tower): number {
  return REPAIR_RADIUS_BY_TIER[t.tier];
}

/**
 * The damaged towers a repair tower is healing right now: any tower inside its radius that is
 * missing hit points, except the healer itself and any tower mid-repair (which is off the field).
 * A tower at zero HP is already destroyed and never counted.
 */
export function repairHealTargets(towers: readonly Tower[], healer: Tower, clock: number): Tower[] {
  if (healer.kind !== 'repair') return [];
  if (isDown(healer, clock)) return []; // an offline (or EMP'd) repair tower projects no aura
  if (isRepairing(healer, clock)) return []; // a repair tower mid-repair is off the field too
  const r = repairRadius(healer);
  const r2 = r * r;
  const out: Tower[] = [];
  for (const t of towers) {
    if (t.id === healer.id) continue;
    if (t.maxHp <= 0 || t.hp >= t.maxHp) continue; // an offline tower (hp 0) is healed, not skipped
    if (isRepairing(t, clock)) continue;
    const dx = t.col + 0.5 - (healer.col + 0.5);
    const dy = t.row + 0.5 - (healer.row + 0.5);
    if (dx * dx + dy * dy <= r2) out.push(t);
  }
  return out;
}

/** How many damaged towers the repair tower is healing (0 when none or at full health). */
export function repairHealingCount(towers: readonly Tower[], healer: Tower, clock: number): number {
  return repairHealTargets(towers, healer, clock).length;
}

/** The tier at which a branching tower chooses its branch (docs/design.md §6.10). */
export const BRANCH_TIER = 3;

/** True for kinds that offer a branch choice at tier 3 (the repair tower currently does not). */
export function hasBranches(kind: TowerKind): boolean {
  return kind !== 'repair';
}

/** True when this wall blocks flyers (the Mesh branch at tier 3). */
export function wallBlocksFlyers(tower: Tower): boolean {
  return tower.kind === 'wall' && tower.tier >= 3 && tower.branch === 'B';
}

/** True when this tower is a Toggle-branch wall — the tier-3 branch that flips open and closed. */
export function isToggleGate(tower: Tower): boolean {
  return tower.kind === 'wall' && tower.branch === 'C';
}

/** True when this Toggle gate is currently open (walkable, cannot be attacked). */
export function isGateOpen(tower: Tower): boolean {
  return isToggleGate(tower) && tower.open;
}

/** A successful gate flip locks that gate for three seconds (180 fixed ticks). */
export const TOGGLE_LOCK_TICKS = secondsToTicks(3);

/** A full repair (0 HP to max) takes this many seconds; duration scales with the damage restored. */
export const REPAIR_SECONDS = 5;

/** True while this Toggle gate's flip cooldown has not elapsed at the given simulation clock. */
export function isGateLocked(tower: Tower, clock: number): boolean {
  return isToggleGate(tower) && clock < tower.toggleReadyAt;
}

/** Ticks left on a Toggle gate's lock at the given simulation clock (0 when it can flip). */
export function gateLockRemainingTicks(tower: Tower, clock: number): number {
  if (!isToggleGate(tower)) return 0;
  return Math.max(0, tower.toggleReadyAt - clock);
}

/** Seconds left on a Toggle gate's lock, for the status bar and tooltip. */
export function gateLockRemainingSeconds(tower: Tower, clock: number): number {
  return gateLockRemainingTicks(tower, clock) / TICK_HZ;
}

/** Hit points missing from the tower's current total (0 at full health). */
export function repairHpToRestore(tower: Tower): number {
  if (tower.maxHp <= 0) return 0;
  return Math.max(0, tower.maxHp - tower.hp);
}

/**
 * The cost to fully repair the tower's current damage: half its spent value, pro rata for the
 * fraction of hit points missing, rounded up. Restoring a damaged tower is always cheaper than
 * rebuilding it, and much cheaper the earlier the repair is started.
 */
export function repairCost(tower: Tower): number {
  if (tower.maxHp <= 0) return 0;
  const missing = repairHpToRestore(tower);
  if (missing <= 0) return 0;
  return Math.ceil(0.5 * tower.spent * (missing / tower.maxHp));
}

/** How many fixed ticks a full repair of the current damage takes (scales with damage restored and
 *  the Cooling Loop speed multiplier). */
export function repairDurationTicks(tower: Tower, repairSpeedMult = 1): number {
  if (tower.maxHp <= 0) return 0;
  const fraction = Math.max(0, Math.min(1, repairHpToRestore(tower) / tower.maxHp));
  return secondsToTicks((REPAIR_SECONDS * fraction) / repairSpeedMult);
}

/** True while this tower's repair job is still running at the given simulation clock. */
export function isRepairing(tower: Tower, clock: number): boolean {
  return tower.repairReadyAt !== 0 && clock < tower.repairReadyAt;
}

/** Ticks left on a running repair at the given clock (0 when idle or just finished). */
export function repairRemainingTicks(tower: Tower, clock: number): number {
  if (!isRepairing(tower, clock)) return 0;
  return tower.repairReadyAt - clock;
}

/** Seconds left on a running repair, for the button and tooltip. */
export function repairRemainingSeconds(tower: Tower, clock: number): number {
  return repairRemainingTicks(tower, clock) / TICK_HZ;
}

/** Repair progress 0..1 at the given clock (0 when idle), for the progress bar. */
export function repairProgress(tower: Tower, clock: number): number {
  if (!isRepairing(tower, clock) || tower.repairDurationTicks <= 0) return 0;
  const remaining = tower.repairReadyAt - clock;
  return Math.max(0, Math.min(1, (tower.repairDurationTicks - remaining) / tower.repairDurationTicks));
}

/**
 * Re-derive a tower's hit-point total after a tier or branch change. The HP fraction is preserved,
 * so an upgrade raises the ceiling without healing the tower: a tower at half health stays at half
 * of the new maximum.
 */
export function refreshTowerHp(tower: Tower): void {
  const next = towerMaxHp(tower.kind, tower.tier, tower.branch);
  const fraction = tower.maxHp > 0 ? tower.hp / tower.maxHp : 1;
  tower.maxHp = next;
  tower.hp = Math.min(next, next * fraction);
}

export interface Tower {
  readonly id: number;
  readonly kind: TowerKind;
  readonly col: number;
  readonly row: number;
  /** Run-clock tick this tower was placed; the view's animation clock counts from here (not spawn). */
  placedTick: number;
  /** The wave number this tower was built during (for the sell-in-the-same-wave rule). */
  builtWave: number;
  tier: Tier;
  branch: Branch | null;
  /** Total salvage spent on this tower, including the purchase price. */
  spent: number;
  /** Multiplicative damage bonus from beacon auras (1 = none). */
  auraDamage: number;
  /** Additive range bonus (tiles) from beacon auras. */
  auraRange: number;
  /** Current barrel facing in radians; 0 = north, increasing clockwise. */
  angle: number;
  /** Ticks until the tower may fire again. */
  cooldown: number;
  /** Beam weapons only: ticks of aim held on the current target before the shot releases. */
  charge: number;
  /** Minesweeper only: ticks until the next mine drops (0 = due). */
  mineCooldown: number;
  /** AA only: missile salvos fired so far, folded into the launch-direction seed. */
  salvoCount: number;
  /** Shots fired, used to derive a per-shot aim roll without touching the run RNG. */
  shotCount: number;
  /** Enemies this tower landed the killing blow on. */
  kills: number;
  /** Salvage this tower earned from those kills. */
  earned: number;
  /** HP damage this tower has actually dealt, for the balance harness's damage share. */
  damageDealt: number;
  /** Which enemy in range this tower prefers. */
  targetMode: TargetMode;
  /** Current hit points; every tower has a pool now, though nothing damages them yet. */
  hp: number;
  /** Hit points at full health (the kind's fixed pool, or a wall's tier/branch total). */
  maxHp: number;
  /** EMP only: sim tick before which this tower is knocked offline by a Wirecutter (0 = not EMP'd). */
  empUntilTick: number;
  /** Toggle gates only: true while the gate is open (walkable, cannot be attacked). */
  open: boolean;
  /** Toggle gates only: simulation tick before which another flip is refused. */
  toggleReadyAt: number;
  /** Repair: 0 when idle, otherwise the clock tick the repair completes. */
  repairReadyAt: number;
  /** Hit points at the moment the current repair started (drives the constant restore rate). */
  repairStartHp: number;
  /** Hit points missing when the current repair started (maxHp - startHp). */
  repairMissing: number;
  /** Length of the current repair in fixed ticks. */
  repairDurationTicks: number;
  /** Cursor only: the flying cursor's position in world units (tiles). */
  cursorX: number;
  cursorY: number;
  /** Cursor only: the enemy id the cursor is flying toward and clicking, or null while wandering. */
  cursorTargetId: number | null;
  /** Cursor only: the tower id a Maintenance cursor is flying toward to repair, or null. */
  cursorRepairTowerId: number | null;
  /** Cursor only: ticks until the cursor may click again (the clock gate). */
  cursorCooldown: number;
  /** Cursor only: PRNG state for the deterministic wander path. */
  cursorWanderSeed: number;
  /** Cursor only: current wander heading in radians. */
  cursorWanderAngle: number;
  /** Cursor only: ticks remaining on the click-ring effect (8 on a click, 0 idle). */
  cursorClickFx: number;
  /** Cursor only: the world point the last click landed on, for the ring effect. */
  cursorClickX: number;
  cursorClickY: number;
}

export function createTower(id: number, kind: TowerKind, col: number, row: number): Tower {
  return {
    id,
    kind,
    col,
    row,
    placedTick: 0,
    builtWave: 0,
    tier: 1,
    branch: null,
    spent: TOWER_STATS[kind].cost,
    auraDamage: 1,
    auraRange: 0,
    angle: 0,
    cooldown: 0,
    charge: 0,
    mineCooldown: 0,
    salvoCount: 0,
    shotCount: 0,
    kills: 0,
    earned: 0,
    damageDealt: 0,
    targetMode: 'first',
    hp: towerMaxHp(kind, 1, null),
    maxHp: towerMaxHp(kind, 1, null),
    empUntilTick: 0,
    open: false,
    toggleReadyAt: 0,
    repairReadyAt: 0,
    repairStartHp: 0,
    repairMissing: 0,
    repairDurationTicks: 0,
    cursorX: col + 0.5,
    cursorY: row + 0.5,
    cursorTargetId: null,
    cursorRepairTowerId: null,
    cursorCooldown: 0,
    cursorWanderSeed: 0,
    cursorWanderAngle: 0,
    cursorClickFx: 0,
    cursorClickX: col + 0.5,
    cursorClickY: row + 0.5,
  };
}

/** Round a price to a readable figure: nearest 5 under $100, nearest 10 under $1,000, nearest 50 above. */
function roundCost(n: number): number {
  if (n < 100) return Math.round(n / 5) * 5;
  if (n < 1000) return Math.round(n / 10) * 10;
  return Math.round(n / 50) * 50;
}

/**
 * The upgrade-cost factor for a combat kind, as a multiplier of its build cost. Tiers 1-4 keep their
 * current prices (0.9x, 1.6x, 2.9x, 5.2x); from tier 5 the factor grows 1.18x per step. `factor(t)`
 * is the price of the step out of tier `t`.
 */
function combatUpgradeFactor(tier: number): number {
  if (tier <= 4) return [0.9, 1.6, 2.9, 5.2][tier - 1];
  return 5.2 * Math.pow(1.18, tier - 4);
}

/** The cost to step a combat kind from `tier` to `tier + 1`. Tiers 1-4 keep their exact current
 *  prices; tier 5+ round to a readable figure so the ladder reads as a sink, not a spike. */
function combatUpgradeCost(kind: TowerKind, tier: number): number {
  const base = TOWER_STATS[kind].cost;
  if (tier <= 4) return Math.round(base * combatUpgradeFactor(tier));
  return roundCost(base * combatUpgradeFactor(tier));
}

export function upgradeCost(tower: Tower): number | null {
  if (tower.kind === 'wall') {
    // Walls are a three-tier tower: tier 2 costs 12, the tier-3 branch costs 20, then it is done.
    if (tower.tier === 1) return 12;
    if (tower.tier === 2) return 20;
    return null;
  }
  if (tower.kind === 'cursor') {
    // The cursor's tier-2 upgrade and tier-3 branch are priced explicitly; tiers 4 and 5 keep the
    // standard ladder's deepening shape, scaled up from the branch cost.
    if (tower.tier === 1) return 150;
    if (tower.tier === 2) return 260;
    if (tower.tier === 3) return 471;
    if (tower.tier === 4) return 845;
    return null;
  }
  if (tower.kind === 'repair') {
    // The repair tower is a three-tier tower with no branch: tier 2 widens the radius, tier 3
    // deepens the heal, and then it is done.
    if (tower.tier === 1) return 140;
    if (tower.tier === 2) return 260;
    return null;
  }
  if (tower.tier >= kindMaxTier(tower.kind)) return null;
  return combatUpgradeCost(tower.kind, tower.tier);
}

/** Salvage returned when a tower is sold: `refund` of everything spent, rounded down. Walls pay
 *  nothing. The refund defaults to 70 % and the Hot Swap node raises it to 90 %. */
export function sellValue(tower: Tower, refund = 0.7): number {
  if (tower.kind === 'wall') return 0;
  return Math.floor(tower.spent * refund);
}

/**
 * True when the tower has nothing left to buy: a branched tower at its kind's cap. A combat tower or
 * cursor is finished at its cap (MAX_TIER for combat kinds, 5 for the cursor), a wall the moment its
 * tier-3 branch is chosen (walls branch once), and the repair tower at tier 3 (it never branches). A
 * further upgrade that exists but is unaffordable does not count — this is "nothing left to buy", not
 * "you cannot afford the next thing".
 */
export function isFullyUpgraded(tower: Tower): boolean {
  if (tower.kind === 'repair') return tower.tier >= 3;
  return tower.branch !== null && upgradeCost(tower) === null;
}

/**
 * Recompute every tower's beacon aura bonuses. Idempotent; called whenever the set of towers
 * changes. Each tower starts at 1x damage / +0 range, then beacons in range multiply/add.
 */
export function recomputeAuras(towers: Tower[], clock: number): void {
  for (const t of towers) {
    t.auraDamage = 1;
    t.auraRange = 0;
  }
  for (const b of towers) {
    if (isDown(b, clock)) continue; // an offline (or EMP'd) beacon projects no aura
    const st = effectiveStats(b);
    if (st.auraDamage <= 0 && st.auraRange <= 0) continue;
    const r = st.range;
    for (const t of towers) {
      if (t.id === b.id) continue;
      if (t.kind === 'cursor') continue; // pointer-derived damage; tower auras never reach it
      const d2 = (t.col + 0.5 - (b.col + 0.5)) ** 2 + (t.row + 0.5 - (b.row + 0.5)) ** 2;
      if (d2 <= r * r) {
        t.auraDamage *= 1 + st.auraDamage;
        t.auraRange += st.auraRange;
      }
    }
  }
}

/**
 * Branch effects, applied on top of the tier-2 buff at tier 3. Tiers 4 and 5 re-apply the numeric
 * multipliers/adders at 50% strength each (strength 1.5 then 2.0); discrete values (pierce, beams,
 * chain counts, aura magnitudes, targeting flags) are fixed for tiers 3-5.
 */
interface BranchEffect {
  readonly damageMul?: number;
  /** A damage multiplier applied at full strength at every tier, unlike `damageMul` (depth-scaled). */
  readonly alwaysDamageMul?: number;
  readonly rangeMul?: number;
  readonly intervalMul?: number;
  readonly splashAdd?: number;
  readonly damageAdd?: number;
  readonly flyerDamageMul?: number;
  readonly shieldedDamageMul?: number;
  /** Flat armour reduction on every hit the tower lands. */
  readonly armourPierce?: number;
  /** True when the branch's hits ignore armour and plating outright. */
  readonly ignoresArmour?: boolean;
  /** Overrides the kind's beam mode (e.g. Prism turns the laser's line into a fan). */
  readonly beamMode?: BeamMode;
  /** Angle between neighbouring fan lines, in radians. */
  readonly beamSpread?: number;
  /** Sets the tower's aim error, overriding the kind's (0 = perfectly accurate). */
  readonly spread?: number;
  readonly slowFactor?: number;
  readonly slowTicks?: number;
  readonly pierce?: number;
  readonly beams?: number;
  readonly beamDamage?: number;
  readonly targetsFlyersOnly?: boolean;
  readonly chainCount?: number;
  readonly chainDamage?: number;
  readonly auraDamage?: number;
  readonly auraRange?: number;
  readonly auraPointerDamage?: number;
  readonly auraPointerRange?: number;
}

/** Marksman reach multiplier at tier 3; tiers 4 and 5 re-apply it at 1.5x and 2x strength. */
const MARKSMAN_RANGE_MUL = 1.6;
/** The rate the Marksman pays for that reach — deliberately the same number as MARKSMAN_RANGE_MUL. */
const MARKSMAN_INTERVAL_MUL = MARKSMAN_RANGE_MUL;
/** Aura growth per tier: +3 percentage points on top of the base aura, applied from tier 2. */
const AURA_PER_TIER = 0.03;
/** Damage growth per tier for every tower except those listed below. */
const DAMAGE_LADDER_DEFAULT = 1.09;
/**
 * Per-tier damage growth, overridden per kind. The Cannon climbs at 1.12: it was the worst value in
 * the game by a wide margin (18.4 DPS for 34,674 salvage at tier 20, 0.5 per 1,000) and splash is
 * paid for twice — once in cost, once in rate — so its ladder has to be steeper to keep up
 * (docs/TOWER-REVIEW.md: Cannon).
 */
const DAMAGE_LADDER_BY_KIND: Readonly<Partial<Record<TowerKind, number>>> = { cannon: 1.12 };

/** How a beam weapon delivers its hit. `none` = ordinary projectile/hitscan at one target. */
export type BeamMode = 'none' | 'line' | 'fan';
/** Ticks a laser must hold its aim on a target before the beam fires (0.4 s). */
export const LASER_CHARGE_TICKS = secondsToTicks(0.4);
/** Angle between neighbouring lines of the Prism fan, in radians (~10°). */
export const PRISM_SPREAD = (10 * Math.PI) / 180;
/** The beam mode each kind fires by default; a branch can override it. */
const BEAM_MODE_BY_KIND: Readonly<Partial<Record<TowerKind, BeamMode>>> = { laser: 'line' };
/** Charge-up (ticks) each kind needs before firing; a branch can override it. */
const CHARGE_TICKS_BY_KIND: Readonly<Partial<Record<TowerKind, number>>> = { laser: LASER_CHARGE_TICKS };
/**
 * Aim error in radians. A shot is a physical thing: only a tower built for precision (the Marksman)
 * and the beam weapons put it exactly where it was pointed.
 */
const SPREAD_BY_KIND: Readonly<Partial<Record<TowerKind, number>>> = { gun: 0.06, cannon: 0.05, aa: 0.035 };

const BRANCH_EFFECTS: Readonly<Record<TowerKind, Readonly<Partial<Record<Branch, BranchEffect>>>>> = {
  gun: {
    // Marksman buys reach with rate: the interval multiplier mirrors the range multiplier
    // one for one, so a tower that covers 60% more ground takes 60% longer between shots. Its
    // heavy, aimed shot also ignores armour — without that it lost to the Repeater on damage at
    // every tier, including against armoured enemies, and only "won" on reach
    // (docs/TOWER-REVIEW.md: Marksman). Now it is the long-range answer to armour.
    A: { rangeMul: MARKSMAN_RANGE_MUL, damageMul: 1.8, intervalMul: MARKSMAN_INTERVAL_MUL, ignoresArmour: true, spread: 0 },
    B: { intervalMul: 0.5, damageAdd: -1 },
  },
  cannon: {
    // Mortar: the crowd branch. It buys reach and blast rather than rate — a shell that lands in the
    // middle of a queue is worth more than a faster shell that lands on one enemy. Entry numbers are
    // +25 % range, +90 % damage and +1.25 tiles of splash for a 1.33x longer reload; the damage
    // multiplier is what pays for the platform the branch takes away (docs/design.md §6.3).
    A: { splashAdd: 1.25, damageMul: 1.9, intervalMul: 1.33, rangeMul: 1.25 },
    // Minesweeper: the cannon stops firing and lays mines on the path instead. The whole mechanism
    // (drop interval, arming, expiry, the 6-mine cap and the detonation) lives in state.ts; there are
    // no numeric branch multipliers to re-apply, so the effect table stays empty.
    B: {},
  },
  taser: {
    A: { chainCount: 3, chainDamage: 0.6 },
    // Shielded rounds: ×2.5 (to ×7 at depth) against shielded enemies, and +25% against everything
    // else so the branch is never a dead pick on a wave with no shielded units in it.
    B: { shieldedDamageMul: 2.5, alwaysDamageMul: 1.25 },
  },
  frost: {
    // Deep Freeze buys a stronger hold, not a weaker one. The base pulse slows to 30% speed for
    // 3.0 s; the branch takes it to 20% for 4.0 s. It previously read 0.4 / 2.5 s, which was
    // *weaker and shorter* than taking no branch at all (docs/TOWER-REVIEW.md #1).
    A: { slowFactor: 0.2, slowTicks: secondsToTicks(4.0) },
    // Shard: the pulse deals its damage to every enemy in radius, replacing the old single-target
    // hit plus splash. `slowFactor` stays 1 so the pulse reads it as the damage branch (docs/FROST-PULSE.md).
    B: { slowFactor: 1, damageMul: 4 },
  },
  laser: {
    // Focus: the same charged line, at half again the damage. It stays a single line — its identity
    // is depth, cutting a whole lane, not breadth.
    A: { damageMul: 1.5 },
    // Prism: the beam refracts into a fan of three lines at arrayed angles, each dealing a third of
    // the damage. Each line still cuts through everything it crosses, so the fan trades depth for
    // breadth — the answer to enemies spread across an arc rather than queued in a lane.
    B: { beamMode: 'fan', beams: 3, beamDamage: 1 / 3, beamSpread: PRISM_SPREAD, armourPierce: 4 },
  },
  aa: {
    // Flak: a shell that bursts on the target's predicted position, splash 1.2 tiles, full damage to
    // flyers and half to ground. Damage 2.6 (tier-2 3.25) + 0.75 = 4.0 per shell. The burst and the
    // shell are driven by state.ts, not effectiveStats. The interval penalty is 1.2, not the old
    // 1.64: the branch should trade rate for area, not lose raw damage as well.
    A: { damageAdd: 0.75, intervalMul: 1.2, splashAdd: 1.6 },
    // Missile: four homing missiles per salvo, each worth a quarter of a hit. The salvo's own
    // behaviour (launch, homing, retarget) lives in state.ts; the stats are unchanged.
    B: {},
  },
  beacon: {
    A: { auraDamage: 0.3, auraRange: 0 },
    B: { auraPointerDamage: 0.5, auraPointerRange: 0.75 },
  },
  // The repair tower has no branch yet, so its entry is empty; it must exist so effectiveStats can
  // look up a repair tower at tier 3+.
  repair: {
    A: {},
    B: {},
  },
  // Walls carry their branch in hit points (Mesh's flyer block, Toggle's open/closed gate), not in
  // combat stats, so the branch effect table is empty. It must exist so effectiveStats can look up
  // a branched wall.
  wall: {
    A: {},
    B: {},
    C: {},
  },
  // The cursor's branches (Overclock / Wide Search) are applied by the cursorRadius / cursorClickRate
  // / cursorClickDamageFactor accessors above, not by effectiveStats, so this table stays empty too.
  cursor: {
    A: {},
    B: {},
    C: {},
  },
};

/** True for a branch that trades damage for fire rate. Its depth stops buying rate at tier 6, when
 *  the interval ladder hits its four-step plateau, so its depth must stop growing there too. */
function isRateBranch(kind: TowerKind, branch: Branch): boolean {
  const effect = BRANCH_EFFECTS[kind][branch];
  return effect !== undefined && effect.intervalMul !== undefined && effect.intervalMul < 1;
}

export interface EffectiveStats {
  readonly range: number;
  readonly damage: number;
  readonly fireInterval: number;
  readonly turnRate: number;
  readonly splash: number;
  readonly ignoresArmour: boolean;
  readonly slowFactor: number;
  readonly slowTicks: number;
  readonly pierce: number;
  readonly beams: number;
  readonly beamDamage: number;
  readonly targetsFlyersOnly: boolean;
  readonly flyerDamageMult: number;
  readonly shieldedDamageMult: number;
  readonly chainCount: number;
  readonly chainDamage: number;
  /** Flat reduction taken off an enemy's armour on each hit (0 = none). */
  readonly armourPierce: number;
  /** How the tower's beam is delivered: a straight line, a fan of lines, or none. */
  readonly beamMode: BeamMode;
  /** Angle between neighbouring fan lines, in radians (0 for a single line). */
  readonly beamSpread: number;
  /** Ticks the tower must hold its aim before it fires (0 = fires immediately). */
  readonly chargeTicks: number;
  /** Aim error in radians: a shot is thrown off by up to this much either way (0 = exact). */
  readonly spread: number;
  readonly auraDamage: number;
  readonly auraRange: number;
  readonly auraPointerDamage: number;
  readonly auraPointerRange: number;
}

/** A multiplier `m` reapplied at `strength` (1 = full branch, 1.5 = +50%, 2 = doubled). */
function scaledMultiplier(multiplier: number, strength: number): number {
  return 1 + (multiplier - 1) * strength;
}

/** The tower's live combat stats, including the tier-2 buff, branch and branch depth. */
export function effectiveStats(tower: Tower): EffectiveStats {
  const base = TOWER_STATS[tower.kind];
  let range = base.range;
  let damage = base.damage;
  let fireInterval = base.fireInterval;
  let splash = base.splash;
  let slowFactor = base.slowFactor;
  let slowTicks = base.slowTicks;
  let pierce = base.pierce;
  let beams = 1;
  let beamDamage = 1;
  let targetsFlyersOnly = base.targetsFlyersOnly ?? false;
  let flyerDamageMult = base.flyerDamageMult ?? 1;
  let shieldedDamageMult = 1;
  let chainCount = 0;
  let chainDamage = 0;
  let ignoresArmour = base.ignoresArmour;
  let armourPierce = 0;
  let spread = SPREAD_BY_KIND[tower.kind] ?? 0;
  let beamMode: BeamMode = BEAM_MODE_BY_KIND[tower.kind] ?? 'none';
  let beamSpread = 0;
  let chargeTicks = CHARGE_TICKS_BY_KIND[tower.kind] ?? 0;
  let auraDamage = base.auraDamage;
  let auraRange = base.auraRange;
  let auraPointerDamage = 0;
  let auraPointerRange = 0;

  if (tower.tier >= 2) {
    damage *= 1.25;
    range *= 1.02;
  }

  // The damage ladder: ×1.09 per tier (the Cannon climbs at 1.12). A branchless tower follows the
  // pure ladder from tier 3, so its tier-20 damage is 1.25 × ladder^18 of base. A branched tower
  // keeps branch depth for tiers 3-5 (the early ladder does not move) and joins the ladder at tier 6,
  // earning its further power there.
  const ladder = DAMAGE_LADDER_BY_KIND[tower.kind] ?? DAMAGE_LADDER_DEFAULT;
  if (tower.branch === null) {
    if (tower.tier >= 3) damage *= Math.pow(ladder, tower.tier - 2);
  } else if (tower.tier >= 6) {
    damage *= Math.pow(ladder, tower.tier - 5);
  }

  // The range ladder: +1% per tier, capped at +10%, applied from tier 6 so tiers 1-5 keep today's
  // range (the tier-2 +2% and the branch's own range multiplier).
  if (tower.tier >= 6) {
    range *= 1 + Math.min(0.1, 0.01 * (tower.tier - 5));
  }

  // The aura ladder: a beacon's aura grows +3 percentage points per tier, so a tier-20 beacon
  // projects +117% rather than the flat +60% it used to. Without it the whole ladder bought
  // 0.43 tiles of radius for 34,674 salvage (docs/TOWER-REVIEW.md #2).
  if (base.auraDamage > 0 && tower.tier > 1) {
    auraDamage += AURA_PER_TIER * (tower.tier - 1);
  }

  if (tower.branch !== null && tower.tier >= 3) {
    // Branch depth. A rate branch (intervalMul < 1) stops buying rate at tier 6, where the ladder
    // hits its four-step plateau; past that point extra depth only paid the branch's damage cost, so
    // a Repeater lost DPS as you spent money on it. Cap such a branch's depth where its rate stopped.
    const depthCap = isRateBranch(tower.kind, tower.branch) ? 2.5 : 4;
    const strength = Math.min(1 + 0.5 * (tower.tier - 3), depthCap);
    const e = BRANCH_EFFECTS[tower.kind][tower.branch];
    if (e !== undefined) {
      if (e.damageMul !== undefined) damage *= scaledMultiplier(e.damageMul, strength);
      if (e.alwaysDamageMul !== undefined) damage *= e.alwaysDamageMul;
      if (e.rangeMul !== undefined) range *= scaledMultiplier(e.rangeMul, strength);
      if (e.armourPierce !== undefined) armourPierce = e.armourPierce;
      if (e.ignoresArmour === true) ignoresArmour = true;
      if (e.beamMode !== undefined) beamMode = e.beamMode;
      if (e.beamSpread !== undefined) beamSpread = e.beamSpread;
      if (e.spread !== undefined) spread = e.spread;
      if (e.intervalMul !== undefined) {
        // A multiplier below 1 shrinks the interval and must decay geometrically — `intervalMul ^
        // (tier - 2)` is the "fires twice as fast" ladder a branch advertises. The linear rule would
        // interpolate through zero (0.5 -> 0.25 -> 0.00) and turn the tower off at tier 5. The
        // geometric ladder plateaus at four steps (min(tier - 2, 4)); beyond that the damage ladder
        // carries the tower. At or above 1 the linear rule is correct, so Cannon's Mortar and AA's
        // Flak keep it.
        fireInterval *= e.intervalMul < 1
          ? Math.pow(e.intervalMul, Math.min(tower.tier - 2, 4))
          : scaledMultiplier(e.intervalMul, strength);
      }
      if (e.splashAdd !== undefined) splash += e.splashAdd * strength;
      if (e.damageAdd !== undefined) damage += e.damageAdd * strength;
      if (e.flyerDamageMul !== undefined) flyerDamageMult = scaledMultiplier(e.flyerDamageMul, strength);
      if (e.shieldedDamageMul !== undefined) shieldedDamageMult = scaledMultiplier(e.shieldedDamageMul, strength);
      if (e.slowFactor !== undefined) slowFactor = e.slowFactor;
      if (e.slowTicks !== undefined) slowTicks = e.slowTicks;
      if (e.pierce !== undefined) pierce = e.pierce;
      if (e.beams !== undefined) beams = e.beams;
      if (e.beamDamage !== undefined) beamDamage = e.beamDamage;
      if (e.targetsFlyersOnly !== undefined) targetsFlyersOnly = e.targetsFlyersOnly;
      if (e.chainCount !== undefined) chainCount = e.chainCount;
      if (e.chainDamage !== undefined) chainDamage = e.chainDamage;
      // Aura magnitudes are *additive* onto the base, like every other numeric branch effect.
      // They were assignments, which silently made Command (+30%) weaker than the un-branched
      // Beacon (+60%) — the design text reads "+30% damage aura" as the branch's contribution.
      if (e.auraDamage !== undefined) auraDamage += e.auraDamage;
      if (e.auraRange !== undefined) auraRange += e.auraRange;
      if (e.auraPointerDamage !== undefined) auraPointerDamage = e.auraPointerDamage;
      if (e.auraPointerRange !== undefined) auraPointerRange = e.auraPointerRange;
    }
  }

  // Backstops: a tower that deals damage must never report a non-positive stat. The sim reads a
  // `fireInterval <= 0` as "never fires" and would skip it forever, and a negative damage (from a
  // negative `damageAdd` at deep tiers) would heal instead of hurt. A beacon, wall, repair or cursor
  // has base damage 0 and is exempt — its zero is a design choice, not a broken stat.
  if (base.damage > 0) {
    damage = Math.max(1, damage);
    fireInterval = Math.max(1, fireInterval);
  }

  return {
    range,
    damage,
    fireInterval,
    turnRate: base.turnRate,
    splash,
    ignoresArmour,
    slowFactor,
    slowTicks,
    pierce,
    beams,
    beamDamage,
    targetsFlyersOnly,
    flyerDamageMult,
    shieldedDamageMult,
    chainCount,
    chainDamage,
    armourPierce,
    beamMode,
    beamSpread,
    chargeTicks,
    spread,
    auraDamage,
    auraRange,
    auraPointerDamage,
    auraPointerRange,
  };
}
