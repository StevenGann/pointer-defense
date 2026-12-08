// Batch runner (PHASE 2): fans the task list across worker_threads and writes a deterministic
// JSONL file. Records are written sorted by (map, policy, seed) regardless of the order workers
// finish, and each JSON object has its keys sorted (deep) with `wallClockMs` omitted, so the file is
// byte-identical whether it was produced by --jobs 1 or --jobs N.
//
//   node scripts/sim.mjs --maps authored --policies spread,clicker --seeds 3 --jobs 8 --out runs.jsonl

import { readFileSync, writeFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { cpus } from 'node:os';
import { runOne } from '../src/sim/run.ts';
import { LEVELS } from '../src/core/levels.ts';
import { generateCorpus, generateMixedCorpus } from '../src/sim/maps.ts';

const args = process.argv.slice(2);
function flag(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
}

const mapsFlag = flag('--maps', 'authored');
const policiesFlag = flag('--policies', 'spread');
const seedsN = Math.max(1, parseInt(flag('--seeds', '1'), 10) || 1);
const outPath = flag('--out', 'runs.jsonl');
const jobs = Math.max(1, parseInt(flag('--jobs', String(cpus().length)), 10) || 1);
const mapOutPath = flag('--map-out', null);
const count = Math.max(1, parseInt(flag('--count', '256'), 10) || 1);
const mapSeed = parseInt(flag('--map-seed', '1'), 10) || 1;
const mapStyleFlag = flag('--map-style', 'mixed');

// `--param k=v,k=v` — a policy parameter set applied to every run. Values that parse as finite
// numbers become numbers; everything else stays a string.
function parseParams(raw) {
  const out = {};
  if (!raw) return out;
  for (const part of raw.split(',')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (!k || v === '') continue;
    const n = Number(v);
    out[k] = Number.isFinite(n) ? n : v;
  }
  return out;
}
const params = parseParams(flag('--param', ''));

// `authored` is every level the game ships (what scripts/balance.mjs also runs by default). A comma
// list narrows it. `generated` builds a corpus in-process; a `.json` argument loads a corpus that was
// previously written with --map-out.
const AUTHORED = LEVELS.map((l) => l.id);

/** Resolved map list: each entry carries an id and, for generated/loaded maps, the level itself. */
let mapLevels;
if (mapsFlag === 'authored') {
  mapLevels = AUTHORED.map((id) => ({ id }));
} else if (mapsFlag === 'generated') {
  const styles = new Set(['maze', 'medium', 'open', 'mixed']);
  if (!styles.has(mapStyleFlag)) {
    console.error(`sim: unknown --map-style "${mapStyleFlag}" (expected maze|medium|open|mixed)`);
    process.exit(1);
  }
  const corpus = mapStyleFlag === 'mixed' ? generateMixedCorpus(count, mapSeed) : generateCorpus(count, mapSeed, mapStyleFlag);
  if (mapOutPath) writeFileSync(mapOutPath, JSON.stringify(corpus, null, 2) + '\n');
  mapLevels = corpus.map((lvl) => ({ id: lvl.id, level: lvl }));
} else if (mapsFlag.endsWith('.json')) {
  const corpus = JSON.parse(readFileSync(mapsFlag, 'utf8'));
  mapLevels = corpus.map((lvl) => ({ id: lvl.id, level: lvl }));
} else {
  mapLevels = mapsFlag.split(',').map((s) => s.trim()).filter(Boolean).map((id) => ({ id }));
}

const maps = mapLevels.map((m) => m.id);
const policies = policiesFlag.split(',').map((s) => s.trim()).filter(Boolean);
const seeds = Array.from({ length: seedsN }, (_, i) => i + 1);

// The complete task list up front: maps x policies x seeds, in that order. The final file order is
// exactly this order, so it is stable no matter how tasks are dispatched or completed.
const hasParams = Object.keys(params).length > 0;
const tasks = [];
for (const { id, level } of mapLevels) {
  for (const policyId of policies) {
    for (const seed of seeds) {
      const task = level ? { mapId: id, policyId, seed, level } : { mapId: id, policyId, seed };
      if (hasParams) task.params = params;
      tasks.push(task);
    }
  }
}

// Serialize a record with keys sorted recursively. `wallClockMs` is the one field that depends on
// machine load, so it is excluded here (it stays in the in-memory record for the progress line).
function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + stable(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function lineFor(rec) {
  const { wallClockMs, ...rest } = rec;
  return stable(rest);
}

const total = tasks.length;
const t0 = performance.now();

if (total === 0) {
  console.error('sim: empty task list (no maps, policies or seeds)');
  process.exit(1);
}

const workerCount = Math.min(jobs, total);
console.log(
  `sim: ${total} runs (${maps.length} maps x ${policies.length} policies x ${seedsN} seeds) ` +
    `on ${jobs === 1 ? '1 worker' : workerCount + ' workers'}`,
);

const reportEvery = Math.max(1, Math.ceil(total / 20));
function progress(done) {
  if (done === total || done % reportEvery === 0) {
    const pct = total ? Math.round((done / total) * 100) : 100;
    console.log(`  ${done}/${total} runs done (${pct}%)`);
  }
}

const results = new Array(total);

if (jobs === 1) {
  for (let i = 0; i < total; i++) {
    results[i] = runOne(tasks[i]);
    progress(i + 1);
  }
} else {
  await new Promise((resolve, reject) => {
    const workers = [];
    let next = 0;
    let done = 0;
    let failed = false;

    const dispatch = (w) => {
      if (failed) return;
      if (next < total) {
        const idx = next++;
        w.postMessage({ index: idx, task: tasks[idx] });
      } else if (done === total) {
        Promise.all(workers.map((x) => x.terminate())).then(resolve);
      }
    };

    for (let i = 0; i < workerCount; i++) {
      const w = new Worker(new URL('./sim-worker.mjs', import.meta.url));
      workers.push(w);
      w.on('message', (msg) => {
        results[msg.index] = msg.rec;
        done++;
        progress(done);
        dispatch(w);
      });
      w.on('error', (err) => {
        failed = true;
        reject(err);
      });
    }

    for (const w of workers) dispatch(w);
  });
}

const lines = [];
for (let i = 0; i < total; i++) lines.push(lineFor(results[i]));
writeFileSync(outPath, lines.length > 0 ? lines.join('\n') + '\n' : '');

const elapsed = (performance.now() - t0) / 1000;
const rpm = elapsed > 0 ? total / (elapsed / 60) : 0;
console.log(`${total} runs in ${elapsed.toFixed(2)}s — ${rpm.toFixed(1)} runs/min`);
