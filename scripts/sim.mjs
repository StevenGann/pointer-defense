// Batch runner (PHASE 1): serial, no worker threads yet.
//
//   node scripts/sim.mjs --maps authored --policies spread,clicker --seeds N --out runs.jsonl
//
// `--maps authored` runs the three authored levels (corridor, dumbbell, open-field). One JSON record
// is written per line to --out, and one summary line is printed per run. Order is deterministic:
// maps, then policies, then seeds.

import { writeFileSync } from 'node:fs';
import { runOne } from '../src/sim/run.ts';
import { LEVELS } from '../src/core/levels.ts';

const args = process.argv.slice(2);
function flag(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
}

const mapsFlag = flag('--maps', 'authored');
const policiesFlag = flag('--policies', 'spread');
const seedsN = Math.max(1, parseInt(flag('--seeds', '1'), 10) || 1);
const outPath = flag('--out', 'runs.jsonl');

// `authored` is every level the game ships, which is also what scripts/balance.mjs runs by
// default. Pass a comma list to narrow it.
const AUTHORED = LEVELS.map((l) => l.id);
const maps = mapsFlag === 'authored' ? AUTHORED : mapsFlag.split(',').map((s) => s.trim()).filter(Boolean);

const policies = policiesFlag.split(',').map((s) => s.trim()).filter(Boolean);
const seeds = Array.from({ length: seedsN }, (_, i) => i + 1);

const lines = [];
for (const mapId of maps) {
  for (const policyId of policies) {
    for (const seed of seeds) {
      const rec = runOne({ mapId, policyId, seed });
      lines.push(JSON.stringify(rec));
      console.log(
        `${rec.map} ${rec.policy} seed=${rec.seed} ended=${rec.ended} wave=${rec.waveReached} ` +
          `integrity=${rec.integrityLeft} salvage=${rec.salvageEarned} clickShare=${rec.clickShare.toFixed(3)} ` +
          `wallMs=${rec.wallClockMs}`,
      );
    }
  }
}

writeFileSync(outPath, lines.length > 0 ? lines.join('\n') + '\n' : '');
