// Monotower comparison (feat/monotower): reads builder run sets and prints a side-by-side table
// answering "is a single damage tower kind stronger than the mixed board at equal spend?".
//
//   node scripts/mono-compare.mjs <mixed.jsonl> <onlyKind=gun.jsonl> ...
//
// Arms whose params carry an `onlyKind` are sanity-gated: their tower mix must contain zero copies
// of every *other* damage kind. A failed gate is reported as VOID instead of numbers.

import { readFileSync } from 'node:fs';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('usage: node scripts/mono-compare.mjs <mixed.jsonl> <onlyKind=gun.jsonl> ...');
  process.exit(1);
}

const DAMAGE_KINDS = ['gun', 'cannon', 'taser', 'laser'];

function load(path) {
  return readFileSync(path, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

function median(sorted) {
  if (sorted.length === 0) return 0;
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

// Waves a run survived. Records written before `clearedWaves` was added carry only `waveReached`
// (the last wave *started*); a defeat died during that wave, so it cleared one fewer.
function clearedWavesOf(r) {
  if (typeof r.clearedWaves === 'number') return r.clearedWaves;
  return r.ended === 'defeat' ? r.waveReached - 1 : r.waveReached;
}

const FLYER_KINDS = new Set(['flyer', 'flyer-boss']);

function armLabel(recs) {
  const p = recs[0]?.params ?? {};
  const tags = [];
  if (typeof p.onlyKind === 'string' && p.onlyKind) tags.push(`onlyKind=${p.onlyKind}`);
  if (p.aaBattery === 0) tags.push('aaBattery=0');
  if (p.aaPairs === 0) tags.push('aaPairs=0');
  return tags.length ? tags.join(',') : 'builder';
}

function onlyKindOf(recs) {
  const v = recs[0]?.params?.onlyKind;
  return typeof v === 'string' && DAMAGE_KINDS.includes(v) ? v : null;
}

/** A sanity gate: every damage kind other than `onlyKind` must have zero towers in every run. */
function sanityGate(recs, onlyKind) {
  if (!onlyKind) return { pass: true, violators: [] };
  const others = DAMAGE_KINDS.filter((k) => k !== onlyKind);
  const violators = [];
  for (const r of recs) {
    for (const k of others) {
      const n = r.towerMix?.[k] ?? 0;
      if (n > 0) violators.push(`${r.map} seed=${r.seed}: ${k} x${n}`);
    }
  }
  return { pass: violators.length === 0, violators };
}

function analyze(recs) {
  const waves = recs.map(clearedWavesOf);
  const sorted = [...waves].sort((a, b) => a - b);
  const meanSpent = mean(recs.map((r) => r.salvageSpent));
  const wavesPerK = mean(recs.map((r) => (r.salvageSpent > 0 ? (clearedWavesOf(r) * 1000) / r.salvageSpent : 0)));

  const kinds = new Set();
  for (const r of recs) for (const k of Object.keys(r.towerMix ?? {})) kinds.add(k);
  const towerMix = {};
  for (const k of [...kinds].sort()) towerMix[k] = mean(recs.map((r) => r.towerMix?.[k] ?? 0));

  let flyerLeaks = 0;
  let totalLeaks = 0;
  for (const r of recs) {
    for (const [k, n] of Object.entries(r.leaksByKind ?? {})) {
      totalLeaks += n;
      if (FLYER_KINDS.has(k)) flyerLeaks += n;
    }
  }
  const flyerShare = totalLeaks > 0 ? flyerLeaks / totalLeaks : 0;

  return {
    label: armLabel(recs),
    onlyKind: onlyKindOf(recs),
    mean: mean(waves),
    median: median(sorted),
    meanSpent,
    wavesPerK,
    towerMix,
    flyerShare,
    runs: recs.length,
  };
}

const rows = files.map((f) => {
  const recs = load(f);
  const row = analyze(recs);
  row.gate = sanityGate(recs, row.onlyKind);
  return row;
});

const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');

function mixStr(mix) {
  return Object.entries(mix)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${k}:${v.toFixed(1)}`)
    .join(' ');
}

console.log('config            mean  median  spend   waves/1k  leaksFlyer  towerMix');
for (const r of rows) {
  const name = r.gate.pass ? r.label : `${r.label} [VOID]`;
  if (!r.gate.pass) {
    console.log(name.padEnd(17) + '  VOID — sanity gate failed (other damage kinds present)');
    continue;
  }
  console.log(
    name.padEnd(17) +
      fmt(r.mean).padStart(6) +
      fmt(r.median).padStart(8) +
      fmt(r.meanSpent, 0).padStart(8) +
      fmt(r.wavesPerK, 2).padStart(10) +
      (fmt(r.flyerShare * 100, 1) + '%').padStart(12) +
      '  ' + mixStr(r.towerMix),
  );
}

console.log('\nmean towerMix per kind (counts):');
const allKinds = [...new Set(rows.flatMap((r) => Object.keys(r.towerMix)))].sort();
console.log('  kind      ' + rows.map((r) => r.label.padEnd(18)).join(''));
for (const k of allKinds) {
  console.log(
    '  ' + k.padEnd(10) + rows.map((r) => (r.gate.pass ? fmt(r.towerMix[k] ?? 0).padStart(18) : 'VOID'.padStart(18))).join(''),
  );
}

console.log('\nsanity gate (onlyKind arms: zero copies of every other damage kind):');
for (const r of rows) {
  if (!r.onlyKind) continue;
  if (r.gate.pass) {
    console.log(`  ${r.label.padEnd(20)} PASS`);
  } else {
    console.log(`  ${r.label.padEnd(20)} FAIL: ${r.gate.violators.join(', ')}`);
  }
}

console.log('\nflyer leak share per arm (flyer leaks / total leaks):');
for (const r of rows) {
  console.log(`  ${r.label.padEnd(20)} ${fmt(r.flyerShare * 100, 1)}%`);
}

console.log('\nunbuildable maze (onlyKind arms that placed zero towers of their own kind):');
let anyUnbuildable = false;
for (const r of rows) {
  if (!r.onlyKind) continue;
  if ((r.towerMix[r.onlyKind] ?? 0) === 0) {
    anyUnbuildable = true;
    console.log(`  ${r.label.padEnd(20)} maze never built — kind locked or too expensive before the run ended (mean wave ${fmt(r.mean)})`);
  }
}
if (!anyUnbuildable) console.log('  (none)');
