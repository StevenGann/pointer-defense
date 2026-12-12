/**
 * The game log: a structured record of what the player did and what happened, kept so a run can be
 * downloaded and read by a script afterwards.
 *
 * The point is not to reproduce the simulation — it cannot, it does not carry the RNG — but to give
 * real play a shape the sims can be checked against: when towers were built, what they cost, what
 * they became, and where they died. Entries are written at the moment of the action, from the same
 * function that performs it, so a cost or a tier in the log is never a second implementation of the
 * rule that decides it.
 *
 * The log is deliberately outside `RunState`: it is not simulation state, it must not affect the RNG,
 * and it must not enter the run save. It caps itself and drops the oldest entries.
 */

export const GAMELOG_VERSION = 1;
/** Most entries kept. A long session at ~30 entries a wave stays well under this. */
export const GAMELOG_LIMIT = 3000;

export type LogType =
  | 'run-start'
  | 'run-end'
  | 'build'
  | 'upgrade'
  | 'branch'
  | 'sell'
  | 'destroyed'
  | 'offline'
  | 'wave-start'
  | 'wave-clear'
  | 'leak';

/** The tower's live combat numbers at the moment of the entry, so curves can be read without a model. */
export interface LogTowerStats {
  range: number;
  damage: number;
  interval: number;
  splash: number;
}

export interface LogEntry {
  /** Which run of the session this belongs to, counting from 1. */
  run: number;
  /** Wall-clock milliseconds, so two logs from different days can be placed on one timeline. */
  t: number;
  /** Milliseconds since the run started. */
  rt: number;
  tick: number;
  clock: number;
  wave: number;
  phase: string;
  type: LogType;
  kind?: string;
  col?: number;
  row?: number;
  tier?: number;
  branch?: string | null;
  /** Salvage spent (positive) or refunded (negative) by this entry. */
  cost?: number;
  /** Salvage on hand after the entry. */
  salvage?: number;
  integrity?: number;
  enemies?: number;
  towers?: number;
  /** Hit points lost, for a destruction or a leak. */
  damage?: number;
  /** Salvage awarded by the entry (a wave clear bonus). */
  bonus?: number;
  stats?: LogTowerStats;
  note?: string;
}

export interface RunMeta {
  levelId: string;
  waveLimit: number;
  dailyDate: string | null;
  dailySeed: number | null;
  /** App version string, so a log can be read against the build that produced it. */
  version: string;
  /** Where the run started from: play, load, editor, daily, continue, reboot. */
  origin?: string;
}

export interface GameLog {
  v: number;
  startedAt: number;
  runs: RunMeta[];
  entries: LogEntry[];
}

/** What a recorder call site has to hand over. `run`, `t` and `rt` are filled in by `record`. */
export interface LogInput {
  type: LogType;
  tick: number;
  clock: number;
  wave: number;
  phase: string;
  kind?: string;
  col?: number;
  row?: number;
  tier?: number;
  branch?: string | null;
  cost?: number;
  salvage?: number;
  integrity?: number;
  enemies?: number;
  towers?: number;
  damage?: number;
  bonus?: number;
  stats?: LogTowerStats;
  note?: string;
}

/** The columns `toCsv` writes, in order. Kept as data so the writer and the tests agree. */
export const CSV_COLUMNS: readonly (keyof LogEntry | 'stats.range' | 'stats.damage' | 'stats.interval' | 'stats.splash')[] = [
  'run', 't', 'rt', 'tick', 'clock', 'wave', 'phase', 'type',
  'kind', 'col', 'row', 'tier', 'branch', 'cost', 'salvage', 'integrity',
  'enemies', 'towers', 'damage', 'bonus', 'stats.range', 'stats.damage', 'stats.interval', 'stats.splash', 'note',
];

function emptyLog(now: number): GameLog {
  return { v: GAMELOG_VERSION, startedAt: now, runs: [], entries: [] };
}

/** A recorder that owns no DOM and no clock: the caller supplies both, which keeps it testable. */
export interface Recorder {
  readonly log: GameLog;
  /** Start a new run: bumps the run counter and records the run-start entry. */
  beginRun(meta: RunMeta, now: number, ctx: Omit<LogInput, 'type'>): void;
  /** Record one entry. `now` is the caller's clock, injected so the recorder stays testable. */
  record(input: LogInput, now: number): void;
  /** True when anything was written since the last `drain`. */
  readonly dirty: boolean;
  drain(): boolean;
}

export function createRecorder(now: number, initial?: GameLog): Recorder {
  const log = initial ?? emptyLog(now);
  // Continue the run numbering of a log read back from storage, so entries never collide.
  let run = log.entries.reduce((max, e) => (e.run > max ? e.run : max), 0);
  let runStart = now;
  let dirty = false;

  const push = (entry: LogEntry): void => {
    log.entries.push(entry);
    if (log.entries.length > GAMELOG_LIMIT) log.entries.splice(0, log.entries.length - GAMELOG_LIMIT);
    dirty = true;
  };

  return {
    log,
    get dirty() {
      return dirty;
    },
    drain() {
      const was = dirty;
      dirty = false;
      return was;
    },
    beginRun(meta, at, ctx) {
      run++;
      runStart = at;
      log.runs.push(meta);
      push({ ...ctx, run, t: at, rt: 0, type: 'run-start', note: meta.levelId });
    },
    record(input, now) {
      if (run === 0) {
        // Nothing to attach it to; a run must be begun first. Silently dropping is better than
        // inventing a run number that will never match a run-start entry.
        return;
      }
      push({ ...input, run, t: now, rt: Math.max(0, now - runStart) });
    },
  };
}

/**
 * The recorder the game writes through. Attached once at boot by main.ts; a `null` recorder makes
 * every call a no-op, which is what keeps the core testable and the bot sim quiet.
 */
let active: Recorder | null = null;

export function setActiveRecorder(recorder: Recorder | null): void {
  active = recorder;
}

export function getActiveRecorder(): Recorder | null {
  return active;
}

/** Record one entry now, on the wall clock. No-op when nothing is attached. */
export function recordNow(input: LogInput): void {
  active?.record(input, Date.now());
}

/** Apply a log's entry cap in place; used by the loader for a log read back from storage. */
export function trimLog(log: GameLog): GameLog {
  if (log.entries.length > GAMELOG_LIMIT) log.entries.splice(0, log.entries.length - GAMELOG_LIMIT);
  return log;
}

/** Serialize for download. Pretty-printed: a person will open it too. */
export function serializeLog(log: GameLog, pretty = true): string {
  return pretty ? JSON.stringify(log, null, 2) : JSON.stringify(log);
}

/** Flat CSV, one row per entry, with the tower stats expanded into their own columns. */
export function toCsv(log: GameLog): string {
  const cell = (v: unknown): string => {
    if (v === undefined || v === null) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [CSV_COLUMNS.join(',')];
  for (const e of log.entries) {
    const row = CSV_COLUMNS.map((col) => {
      if (col.startsWith('stats.')) {
        const key = col.slice(6) as keyof LogTowerStats;
        const v = e.stats?.[key];
        // A stat row is only meaningful when the entry carries stats; round so the CSV stays readable.
        return v === undefined ? '' : String(Math.round(v * 100) / 100);
      }
      return cell(e[col as keyof LogEntry]);
    });
    lines.push(row.join(','));
  }
  return lines.join('\n') + '\n';
}

/** A filename that sorts chronologically. `ext` picks the file type (json or csv). */
export function logFilename(at: number, ext = 'json'): string {
  const d = new Date(at);
  const p = (n: number): string => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  return `pointer-defense-log-${stamp}.${ext}`;
}

/** Parse a log read back from storage. Returns null on anything doubtful, never throws. */
export function parseLog(raw: string | null): GameLog | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const o = parsed as Record<string, unknown>;
  if (o.v !== GAMELOG_VERSION) return null;
  if (!Array.isArray(o.entries) || !Array.isArray(o.runs)) return null;
  const entries = o.entries.filter((e): e is LogEntry => typeof e === 'object' && e !== null && typeof (e as LogEntry).type === 'string');
  const runs = o.runs.filter((r): r is RunMeta => typeof r === 'object' && r !== null && typeof (r as RunMeta).levelId === 'string');
  return trimLog({
    v: GAMELOG_VERSION,
    startedAt: typeof o.startedAt === 'number' ? o.startedAt : 0,
    runs,
    entries,
  });
}
