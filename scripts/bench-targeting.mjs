// Headless stacked-wave benchmark. Compare medians on the same machine and check the digest
// before attributing a speedup to targeting. Rendering and save serialization are outside timing.
import { createHash } from 'node:crypto';
import { createRunState, placeTower, startWave, tick } from '../src/core/state.ts';
import { captureRun } from '../src/core/runsave.ts';

const samples = [];
const measuredTicks = 180;
for (let run = 0; run < 9; run++) {
  const s = createRunState();
  s.economy.salvage = 1_000_000;
  // Use ordinary placement rules so the map still controls which sites are legal.
  for (let col = 1; col < 19; col++) {
    for (const row of [2, 4, 8]) placeTower(s, 'gun', col, row);
  }
  for (let wave = 0; wave < 60; wave++) startWave(s);
  for (let i = 0; i < 300; i++) tick(s);

  const start = performance.now();
  for (let i = 0; i < measuredTicks; i++) tick(s);
  samples.push((performance.now() - start) / measuredTicks);

  if (run === 8) {
    const snapshot = JSON.stringify([captureRun(s), s.events]);
    console.log(s.towers.length, 'towers,', s.enemies.length, 'enemies');
    console.log('Save and events SHA-256', createHash('sha256').update(snapshot).digest('hex'));
  }
}
samples.sort((a, b) => a - b);
console.log('Median ms/tick', samples[Math.floor(samples.length / 2)].toFixed(3));
