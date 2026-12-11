// Report generator (PHASE 2): reads a runs.jsonl and writes a standalone HTML report with inline
// SVG charts (survival curve, wave histogram, leak-by-kind stacked bars, per-policy box plot), plus
// a plain-text summary table on stdout.
//
//   node scripts/sim-report.mjs --in runs.jsonl --out report.html

import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
function flag(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
}
const inPath = flag('--in', 'runs.jsonl');
const outPath = flag('--out', 'report.html');

const records = readFileSync(inPath, 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter(Boolean)
  .map((l) => JSON.parse(l));

if (records.length === 0) {
  console.error(`sim-report: no records in ${inPath}`);
  process.exit(1);
}

// Waves a run survived. Records written before `clearedWaves` was added carry only `waveReached`
// (the last wave *started*); a defeat died during that wave, so it cleared one fewer.
function clearedWavesOf(r) {
  if (typeof r.clearedWaves === 'number') return r.clearedWaves;
  return r.ended === 'defeat' ? r.waveReached - 1 : r.waveReached;
}

// --- grouping and stats -------------------------------------------------------------------------

const policies = [];
const byPolicy = new Map();
for (const r of records) {
  if (!byPolicy.has(r.policy)) {
    byPolicy.set(r.policy, []);
    policies.push(r.policy);
  }
  byPolicy.get(r.policy).push(r);
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}
function mean(arr) {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

const stats = policies.map((p) => {
  const runs = byPolicy.get(p);
  const waves = runs.map(clearedWavesOf).sort((a, b) => a - b);
  const defeats = runs.filter((r) => r.ended === 'defeat').length;
  return {
    policy: p,
    runs: runs.length,
    mean: mean(waves),
    median: percentile(waves, 0.5),
    p10: percentile(waves, 0.1),
    p25: percentile(waves, 0.25),
    p75: percentile(waves, 0.75),
    p90: percentile(waves, 0.9),
    defeatRate: runs.length ? defeats / runs.length : 0,
  };
});

// Plain-text summary on stdout.
const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');
console.log('policy    runs  mean  median   p10   p90  defeat');
for (const s of stats) {
  console.log(
    s.policy.padEnd(9) +
      String(s.runs).padStart(6) +
      fmt(s.mean).padStart(7) +
      fmt(s.median).padStart(9) +
      fmt(s.p10).padStart(6) +
      fmt(s.p90).padStart(6) +
      (fmt(s.defeatRate * 100, 1) + '%').padStart(8),
  );
}

// --- chart helpers ------------------------------------------------------------------------------

const PALETTE = ['#4e79a7', '#f28e2b', '#e15759', '#59a14f', '#b07aa1', '#76b7b2', '#edc948', '#ff9da7'];
const policyColor = (i) => PALETTE[i % PALETTE.length];

function svgWrap(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">${body}</svg>`;
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// (a) survival curve: fraction of runs alive at each wave, one line per policy.
function survivalChart() {
  const maxWave = Math.max(...records.map(clearedWavesOf));
  const W = 820, H = 380, padL = 52, padR = 24, padT = 20, padB = 44;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const x = (w) => padL + ((w - 1) / Math.max(1, maxWave - 1)) * plotW;
  const y = (f) => padT + (1 - f) * plotH;

  let lines = '';
  for (let i = 0; i < policies.length; i++) {
    const runs = byPolicy.get(policies[i]);
    const pts = [];
    for (let w = 1; w <= maxWave; w++) {
      const alive = runs.filter((r) => clearedWavesOf(r) >= w).length / runs.length;
      pts.push(`${x(w).toFixed(2)},${y(alive).toFixed(2)}`);
    }
    lines += `<path d="M ${pts.join(' L ')}" fill="none" stroke="${policyColor(i)}" stroke-width="2"/>`;
  }

  // y gridlines and labels at 0, 0.25, 0.5, 0.75, 1.
  let grid = '';
  for (const f of [0, 0.25, 0.5, 0.75, 1]) {
    grid += `<line x1="${padL}" y1="${y(f).toFixed(1)}" x2="${W - padR}" y2="${y(f).toFixed(1)}" stroke="#e5e5e5"/>`;
    grid += `<text x="${padL - 8}" y="${(y(f) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#666">${f}</text>`;
  }
  // x-axis ticks (a handful).
  let ticks = '';
  const step = Math.max(1, Math.ceil(maxWave / 12));
  for (let w = 1; w <= maxWave; w += step) {
    ticks += `<text x="${x(w).toFixed(1)}" y="${H - padB + 18}" text-anchor="middle" font-size="11" fill="#666">${w}</text>`;
  }

  const legend = policies
    .map(
      (p, i) =>
        `<span class="legend"><span class="swatch" style="background:${policyColor(i)}"></span>${escapeHtml(p)}</span>`,
    )
    .join('');

  return `<h2>Survival curve</h2><p class="caption">Fraction of runs still alive at each wave (a run survives wave w if it cleared at least w)</p>${svgWrap(
    W,
    H,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>` +
      grid +
      ticks +
      `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#333"/>` +
      `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#333"/>` +
      `<text x="${padL + plotW / 2}" y="${H - 6}" text-anchor="middle" font-size="12" fill="#333">waves cleared</text>` +
      `<text x="16" y="${padT + plotH / 2}" text-anchor="middle" font-size="12" fill="#333" transform="rotate(-90 16 ${padT + plotH / 2})">alive</text>` +
      lines,
  )}<div class="legend-row">${legend}</div>`;
}

// (b) histogram of waves cleared.
function histogramChart() {
  const cleared = records.map(clearedWavesOf);
  const minW = Math.min(...cleared);
  const maxW = Math.max(...cleared);
  const counts = new Map();
  for (const w of cleared) counts.set(w, (counts.get(w) ?? 0) + 1);
  const maxCount = Math.max(...counts.values());

  const W = 820, H = 340, padL = 52, padR = 24, padT = 20, padB = 44;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const n = maxW - minW + 1;
  const barW = Math.max(2, plotW / n - 1);
  const x = (w) => padL + ((w - minW) / Math.max(1, maxW - minW)) * (plotW - barW);
  const y = (c) => padT + (1 - c / Math.max(1, maxCount)) * plotH;

  let bars = '';
  for (let w = minW; w <= maxW; w++) {
    const c = counts.get(w) ?? 0;
    if (c === 0) continue;
    bars += `<rect x="${x(w).toFixed(1)}" y="${y(c).toFixed(1)}" width="${barW.toFixed(1)}" height="${(plotH - (y(c) - padT)).toFixed(1)}" fill="#4e79a7"/>`;
  }

  let grid = '';
  for (const f of [0, 0.5, 1]) {
    const gy = padT + (1 - f) * plotH;
    grid += `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}" stroke="#e5e5e5"/>`;
    grid += `<text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#666">${Math.round(f * maxCount)}</text>`;
  }
  let ticks = '';
  const step = Math.max(1, Math.ceil(n / 12));
  for (let w = minW; w <= maxW; w += step) {
    ticks += `<text x="${(x(w) + barW / 2).toFixed(1)}" y="${H - padB + 18}" text-anchor="middle" font-size="11" fill="#666">${w}</text>`;
  }

  return `<h2>Waves cleared</h2><p class="caption">Histogram of waves cleared across all runs</p>${svgWrap(
    W,
    H,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>` +
      grid +
      ticks +
      bars +
      `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#333"/>` +
      `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#333"/>` +
      `<text x="${padL + plotW / 2}" y="${H - 6}" text-anchor="middle" font-size="12" fill="#333">waves cleared</text>` +
      `<text x="16" y="${padT + plotH / 2}" text-anchor="middle" font-size="12" fill="#333" transform="rotate(-90 16 ${padT + plotH / 2})">runs</text>`,
  )}`;
}

// (c) stacked bar of leaksByKind per policy.
function leaksChart() {
  const kinds = [];
  const kindSet = new Set();
  for (const r of records) for (const k of Object.keys(r.leaksByKind ?? {})) if (!kindSet.has(k)) { kindSet.add(k); kinds.push(k); }
  kinds.sort();

  const W = 820, H = 340, padL = 52, padR = 24, padT = 20, padB = 60;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const totals = policies.map((p) => {
    const sum = {};
    for (const k of kinds) sum[k] = 0;
    for (const r of byPolicy.get(p)) for (const k of Object.keys(r.leaksByKind ?? {})) sum[k] += r.leaksByKind[k];
    return { policy: p, sum, total: Object.values(sum).reduce((a, b) => a + b, 0) };
  });
  const maxTotal = Math.max(1, ...totals.map((t) => t.total));
  const slotW = plotW / policies.length;
  const barW = slotW * 0.6;

  let bars = '';
  for (let i = 0; i < policies.length; i++) {
    const t = totals[i];
    const bx = padL + i * slotW + (slotW - barW) / 2;
    let cursor = padT + plotH;
    for (let j = 0; j < kinds.length; j++) {
      const k = kinds[j];
      const h = (t.sum[k] / maxTotal) * plotH;
      if (h <= 0) continue;
      bars += `<rect x="${bx.toFixed(1)}" y="${(cursor - h).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="${PALETTE[j % PALETTE.length]}"><title>${escapeHtml(policies[i])} · ${escapeHtml(k)}: ${t.sum[k]}</title></rect>`;
      cursor -= h;
    }
    bars += `<text x="${(bx + barW / 2).toFixed(1)}" y="${H - padB + 18}" text-anchor="middle" font-size="12" fill="#333">${escapeHtml(policies[i])}</text>`;
    bars += `<text x="${(bx + barW / 2).toFixed(1)}" y="${H - padB + 34}" text-anchor="middle" font-size="11" fill="#666">${t.total}</text>`;
  }

  let grid = '';
  for (const f of [0, 0.5, 1]) {
    const gy = padT + (1 - f) * plotH;
    grid += `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}" stroke="#e5e5e5"/>`;
    grid += `<text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#666">${Math.round(f * maxTotal)}</text>`;
  }

  const legend = kinds
    .map((k, i) => `<span class="legend"><span class="swatch" style="background:${PALETTE[i % PALETTE.length]}"></span>${escapeHtml(k)}</span>`)
    .join('');

  return `<h2>Leaks by kind</h2><p class="caption">Total leaked enemies per policy, stacked by kind</p>${svgWrap(
    W,
    H,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>` +
      grid +
      bars +
      `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#333"/>` +
      `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#333"/>` +
      `<text x="16" y="${padT + plotH / 2}" text-anchor="middle" font-size="12" fill="#333" transform="rotate(-90 16 ${padT + plotH / 2})">leaks</text>`,
  )}<div class="legend-row">${legend}</div>`;
}

// (d) box plot per policy: p10/p25/median/p75/p90 of waves cleared.
function boxPlot() {
  const W = 820, H = 340, padL = 52, padR = 24, padT = 20, padB = 44;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const yMax = Math.max(...stats.map((s) => s.p90), ...records.map(clearedWavesOf));
  const y = (v) => padT + (1 - v / Math.max(1, yMax)) * plotH;
  const slotW = plotW / policies.length;
  const boxW = slotW * 0.5;

  let marks = '';
  for (let i = 0; i < policies.length; i++) {
    const s = stats[i];
    const cx = padL + i * slotW + slotW / 2;
    const x0 = cx - boxW / 2;
    const x1 = cx + boxW / 2;
    const color = policyColor(i);
    marks += `<line x1="${cx}" y1="${y(s.p90).toFixed(1)}" x2="${cx}" y2="${y(s.p10).toFixed(1)}" stroke="${color}" stroke-width="1.5"/>`;
    marks += `<line x1="${(cx - boxW / 4).toFixed(1)}" y1="${y(s.p90).toFixed(1)}" x2="${(cx + boxW / 4).toFixed(1)}" y2="${y(s.p90).toFixed(1)}" stroke="${color}" stroke-width="1.5"/>`;
    marks += `<line x1="${(cx - boxW / 4).toFixed(1)}" y1="${y(s.p10).toFixed(1)}" x2="${(cx + boxW / 4).toFixed(1)}" y2="${y(s.p10).toFixed(1)}" stroke="${color}" stroke-width="1.5"/>`;
    marks += `<rect x="${x0.toFixed(1)}" y="${y(s.p75).toFixed(1)}" width="${boxW.toFixed(1)}" height="${(y(s.p25) - y(s.p75)).toFixed(1)}" fill="${color}" fill-opacity="0.25" stroke="${color}"/>`;
    marks += `<line x1="${x0.toFixed(1)}" y1="${y(s.median).toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y(s.median).toFixed(1)}" stroke="${color}" stroke-width="2.5"/>`;
    marks += `<text x="${cx.toFixed(1)}" y="${H - padB + 18}" text-anchor="middle" font-size="12" fill="#333">${escapeHtml(s.policy)}</text>`;
  }

  let grid = '';
  const ySteps = 4;
  for (let i = 0; i <= ySteps; i++) {
    const v = (yMax / ySteps) * i;
    const gy = y(v);
    grid += `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}" stroke="#e5e5e5"/>`;
    grid += `<text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#666">${Math.round(v)}</text>`;
  }

  return `<h2>Waves cleared by policy</h2><p class="caption">Box: p25–p75, line: median, whiskers: p10–p90</p>${svgWrap(
    W,
    H,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>` +
      grid +
      marks +
      `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#333"/>` +
      `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#333"/>` +
      `<text x="16" y="${padT + plotH / 2}" text-anchor="middle" font-size="12" fill="#333" transform="rotate(-90 16 ${padT + plotH / 2})">waves cleared</text>`,
  )}`;
}

// --- HTML assembly ------------------------------------------------------------------------------

const tableRows = stats
  .map(
    (s) =>
      `<tr><td>${escapeHtml(s.policy)}</td><td>${s.runs}</td><td>${fmt(s.mean)}</td><td>${fmt(s.median)}</td>` +
      `<td>${fmt(s.p10)}</td><td>${fmt(s.p25)}</td><td>${fmt(s.median)}</td><td>${fmt(s.p75)}</td>` +
      `<td>${fmt(s.p90)}</td><td>${fmt(s.defeatRate * 100, 1)}%</td></tr>`,
  )
  .join('');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Simulation report</title>
<style>
  :root { color-scheme: light; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 24px; color: #222; }
  h1 { font-size: 22px; margin-bottom: 4px; }
  .sub { color: #666; margin-bottom: 24px; }
  h2 { font-size: 16px; margin: 28px 0 2px; }
  .caption { color: #888; font-size: 13px; margin: 0 0 8px; }
  section { margin-bottom: 8px; }
  svg { border: 1px solid #eee; border-radius: 4px; }
  .legend-row { margin-top: 6px; display: flex; flex-wrap: wrap; gap: 14px; }
  .legend { font-size: 13px; display: inline-flex; align-items: center; gap: 6px; }
  .swatch { display: inline-block; width: 12px; height: 12px; border-radius: 2px; }
  table { border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #ddd; padding: 5px 10px; text-align: right; font-size: 13px; }
  th:first-child, td:first-child { text-align: left; }
  th { background: #f5f5f5; }
</style>
</head>
<body>
<h1>Simulation report</h1>
<p class="sub">${records.length} runs · ${policies.length} policies</p>
<section>
<h2>Summary</h2>
<table>
<thead><tr><th>policy</th><th>runs</th><th>mean</th><th>median</th><th>p10</th><th>p25</th><th>p75</th><th>p90</th><th>defeat</th></tr></thead>
<tbody>${tableRows}</tbody>
</table>
</section>
<section>${survivalChart()}</section>
<section>${histogramChart()}</section>
<section>${leaksChart()}</section>
<section>${boxPlot()}</section>
</body>
</html>
`;

writeFileSync(outPath, html);
console.log(`report written to ${outPath}`);
