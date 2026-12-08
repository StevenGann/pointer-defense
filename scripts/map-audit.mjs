// Standalone audit of the official maps: turn "this map is bad" into numbers. Imports src/core only
// (read-only), like the other headless scripts, and never touches the game state.
//
//   node scripts/map-audit.mjs
//   node scripts/map-audit.mjs --json /tmp/audit.json
//   node scripts/map-audit.mjs --only corridor,fork,trident
//
// For each map it reports board composition (buildable / wall / no-build / shutter, counts and share
// of the 20 x 12 board), the untouched ground route length measured through the game's own pathing,
// the flyer (air) route length for comparison, the exact minimum cut (seal cost) over the grid, the
// number of internally vertex-disjoint start-to-exit paths (capped at 6), dead ends, and how many
// route tiles touch the spawn and the exit.

import { writeFileSync } from 'node:fs';
import { officialLevels } from '../src/core/officialMaps.ts';
import { createGrid } from '../src/core/levelCore.ts';
import { COLS, ROWS } from '../src/core/grid.ts';
import { buildField, buildAirField, pathTiles, isSealed } from '../src/core/pathfield.ts';

const BOARD = COLS * ROWS;
const DIRS = [[0, -1], [-1, 0], [1, 0], [0, 1]];
const INF = 1e9;

const args = process.argv.slice(2);
let jsonPath = null;
let only = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') jsonPath = args[++i];
  else if (args[i] === '--only') only = args[++i];
}
const onlyIds = only ? new Set(only.split(',').map((s) => s.trim()).filter(Boolean)) : null;

function maxFlow(nodeCount, edges, source, sink) {
  const m = edges.length;
  const to = new Int32Array(m * 2);
  const cap = new Float64Array(m * 2);
  const head = new Int32Array(nodeCount).fill(-1);
  const next = new Int32Array(m * 2);
  for (let i = 0; i < m; i++) {
    const [u, v, c] = edges[i];
    const e = i * 2;
    to[e] = v; cap[e] = c; next[e] = head[u]; head[u] = e;
    to[e + 1] = u; cap[e + 1] = 0; next[e + 1] = head[v]; head[v] = e + 1;
  }

  let flow = 0;
  for (;;) {
    const prev = new Int32Array(nodeCount).fill(-1);
    const preve = new Int32Array(nodeCount).fill(-1);
    const q = new Int32Array(nodeCount);
    let qh = 0;
    let qt = 0;
    q[qt++] = source;
    prev[source] = source;
    while (qh < qt && prev[sink] === -1) {
      const u = q[qh++];
      for (let e = head[u]; e !== -1; e = next[e]) {
        const v = to[e];
        if (prev[v] === -1 && cap[e] > 0) {
          prev[v] = u;
          preve[v] = e;
          q[qt++] = v;
          if (v === sink) break;
        }
      }
    }
    if (prev[sink] === -1) break;
    let aug = Infinity;
    for (let v = sink; v !== source; v = prev[v]) {
      const c = cap[preve[v]];
      if (c < aug) aug = c;
    }
    for (let v = sink; v !== source; v = prev[v]) {
      cap[preve[v]] -= aug;
      cap[preve[v] ^ 1] += aug;
    }
    flow += aug;
  }

  const reach = new Uint8Array(nodeCount);
  const q = new Int32Array(nodeCount);
  let qh = 0;
  let qt = 0;
  q[qt++] = source;
  reach[source] = 1;
  while (qh < qt) {
    const u = q[qh++];
    for (let e = head[u]; e !== -1; e = next[e]) {
      const v = to[e];
      if (!reach[v] && cap[e] > 0) {
        reach[v] = 1;
        q[qt++] = v;
      }
    }
  }
  return { flow, reach };
}

// Node-capacitated min cut: split each tile into in/out, cap the in->out edge by capOf(tile), and
// join orthogonal neighbours with infinite edges. Source is the spawn's out-node, sink the exit's
// in-node, so spawn and exit can never be cut themselves.
function vertexCut(grid, spawnIdx, exitIdx, capOf) {
  const tiles = grid.tiles;
  const walkable = (i) => tiles[i] !== 'blocked';
  const nodeCount = BOARD * 2;
  const edges = [];
  for (let i = 0; i < BOARD; i++) {
    if (!walkable(i)) continue;
    edges.push([i * 2, i * 2 + 1, capOf(i)]);
  }
  for (let i = 0; i < BOARD; i++) {
    if (!walkable(i)) continue;
    const col = i % COLS;
    const row = (i - col) / COLS;
    for (const [dc, dr] of DIRS) {
      const c2 = col + dc;
      const r2 = row + dr;
      if (c2 < 0 || c2 >= COLS || r2 < 0 || r2 >= ROWS) continue;
      const ni = r2 * COLS + c2;
      if (!walkable(ni)) continue;
      edges.push([i * 2 + 1, ni * 2, INF]);
      edges.push([ni * 2 + 1, i * 2, INF]);
    }
  }
  return maxFlow(nodeCount, edges, spawnIdx * 2 + 1, exitIdx * 2);
}

function audit(level) {
  const grid = createGrid(level);
  const spawn = level.starts[0];
  const exit = level.exits[0];
  const spawnIdx = spawn.row * COLS + spawn.col;
  const exitIdx = exit.row * COLS + exit.col;

  const cat = new Array(BOARD).fill('buildable');
  for (const [c, r] of level.walls) cat[r * COLS + c] = 'wall';
  for (const [c, r] of level.noBuild ?? []) cat[r * COLS + c] = 'noBuild';
  for (const t of level.toggles ?? []) cat[t.row * COLS + t.col] = 'shutter';

  let buildable = 0;
  let wall = 0;
  let noBuild = 0;
  let shutters = 0;
  for (let i = 0; i < BOARD; i++) {
    if (cat[i] === 'buildable') buildable++;
    else if (cat[i] === 'wall') wall++;
    else if (cat[i] === 'noBuild') noBuild++;
    else shutters++;
  }

  const groundRoute = pathTiles(buildField(grid, new Set(), exit), spawn);
  const airRoute = pathTiles(buildAirField(COLS, ROWS, new Set(), exit), spawn);

  const seal = vertexCut(grid, spawnIdx, exitIdx, (i) => {
    if (i === spawnIdx || i === exitIdx) return INF;
    return cat[i] === 'buildable' ? 1 : INF;
  });
  const sealCost = seal.flow >= INF ? Infinity : seal.flow;

  const cut = [];
  for (let i = 0; i < BOARD; i++) {
    if (cat[i] === 'buildable' && seal.reach[i * 2] && !seal.reach[i * 2 + 1]) cut.push(i);
  }

  const alt = vertexCut(grid, spawnIdx, exitIdx, (i) => {
    if (i === spawnIdx || i === exitIdx) return INF;
    return 1;
  });
  const alternatives = Math.min(6, alt.flow);

  let deadEnds = 0;
  for (let i = 0; i < BOARD; i++) {
    if (cat[i] !== 'buildable') continue;
    const col = i % COLS;
    const row = (i - col) / COLS;
    let open = 0;
    for (const [dc, dr] of DIRS) {
      const c2 = col + dc;
      const r2 = row + dr;
      if (c2 < 0 || c2 >= COLS || r2 < 0 || r2 >= ROWS) continue;
      if (cat[r2 * COLS + c2] !== 'wall') open++;
    }
    if (open <= 1) deadEnds++;
  }

  const routeSet = new Set(groundRoute.map((t) => t.row * COLS + t.col));
  const approach = (tile) => {
    let c = 0;
    for (const [dc, dr] of DIRS) {
      const c2 = tile.col + dc;
      const r2 = tile.row + dr;
      if (c2 < 0 || c2 >= COLS || r2 < 0 || r2 >= ROWS) continue;
      if (routeSet.has(r2 * COLS + c2)) c++;
    }
    return c;
  };

  const pct = (n) => (n / BOARD) * 100;
  return {
    id: level.id,
    name: level.name,
    buildable,
    buildablePct: pct(buildable),
    wall,
    wallPct: pct(wall),
    noBuild,
    noBuildPct: pct(noBuild),
    shutters,
    shuttersPct: pct(shutters),
    groundRoute: groundRoute.length,
    airRoute: airRoute.length,
    sealCost,
    alternatives,
    deadEnds,
    exitApproach: approach(exit),
    spawnApproach: approach(spawn),
    cut,
    grid,
    spawn,
    exit,
  };
}

function flagsOf(a) {
  const f = [];
  // An air route shorter than the ground route is intentional: flyers ignoring terrain and most
  // towers is what makes them the threat, and the wobble on their flight path is the counterweight.
  // The ratio belongs in the report as a description of the map's character, not as a defect.
  // Placement refuses a wall that would seal the route, so a seal cost of 1 is a maze ceiling of
  // one tile. That is only a defect when the authored route is also short enough to need mazing.
  if (a.sealCost <= 1 && a.groundRoute < 40) f.push('no mazing room, short route');
  if (a.deadEnds > 8) f.push('dead ends > 8');
  if (a.buildablePct < 55) f.push('buildable < 55%');
  return f;
}

const levels = officialLevels().filter((l) => !onlyIds || onlyIds.has(l.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
const rows = levels.map(audit);
for (const a of rows) a.flags = flagsOf(a);

// Sanity: the min cut (number of buildable tiles to wall) must agree with isSealed.
const sealedOk = [];
for (const a of rows) {
  const blocked = new Set(a.cut);
  sealedOk.push({ id: a.id, cut: a.cut.length, sealed: isSealed(a.grid, blocked, a.spawn, a.exit) });
}

const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const cell = (n, pct) => `${n} (${f1(pct)}%)`;

const cols = [
  ['id', (a) => a.id],
  ['name', (a) => a.name],
  ['build', (a) => cell(a.buildable, a.buildablePct)],
  ['wall', (a) => cell(a.wall, a.wallPct)],
  ['no-build', (a) => cell(a.noBuild, a.noBuildPct)],
  ['shutter', (a) => cell(a.shutters, a.shuttersPct)],
  ['ground', (a) => String(a.groundRoute)],
  ['air', (a) => String(a.airRoute)],
  ['seal', (a) => String(a.sealCost)],
  ['alt', (a) => String(a.alternatives)],
  ['dead', (a) => String(a.deadEnds)],
  ['exit', (a) => String(a.exitApproach)],
  ['spawn', (a) => String(a.spawnApproach)],
];

const widths = cols.map(([h], i) =>
  Math.max(h.length, ...rows.map((a) => cols[i][1](a).length)),
);

const line = (vals) => vals.map((v, i) => v.padStart(widths[i])).join('  ');
console.log(line(cols.map(([h]) => h)));
for (const a of rows) console.log(line(cols.map(([, fn]) => fn(a))));

console.log('\nAIR SHARE (air route as a share of the ground route; low is a map where flyers cut across)');
for (const a of [...rows].sort((x, y) => x.airRoute / x.groundRoute - y.airRoute / y.groundRoute)) {
  console.log(`  ${a.id.padEnd(12)} ${((100 * a.airRoute) / a.groundRoute).toFixed(0)}%`);
}

console.log('\nFLAGS');
const flagged = rows.filter((a) => a.flags.length > 0);
if (flagged.length === 0) {
  console.log('  (none)');
} else {
  for (const a of flagged) console.log(`  ${a.id}: ${a.flags.join(', ')}`);
}
const total = rows.length;
const retired = flagged.length;
console.log(`\nretired if every flagged map were retired: ${retired}`);
console.log(`fraction of maps flagged: ${retired}/${total} (${f1((retired / total) * 100)}%)`);

const sealDisagree = sealedOk.filter((s) => !s.sealed || s.cut !== rows.find((a) => a.id === s.id).sealCost);
console.log(`min-cut agrees with isSealed on ${sealedOk.length - sealDisagree.length}/${sealedOk.length} maps`);

if (jsonPath) {
  const out = rows.map((a) => ({
    id: a.id,
    name: a.name,
    buildable: a.buildable,
    buildablePct: Math.round(a.buildablePct * 10) / 10,
    wall: a.wall,
    wallPct: Math.round(a.wallPct * 10) / 10,
    noBuild: a.noBuild,
    noBuildPct: Math.round(a.noBuildPct * 10) / 10,
    shutters: a.shutters,
    shuttersPct: Math.round(a.shuttersPct * 10) / 10,
    groundRoute: a.groundRoute,
    airRoute: a.airRoute,
    sealCost: a.sealCost,
    alternatives: a.alternatives,
    deadEnds: a.deadEnds,
    exitApproach: a.exitApproach,
    spawnApproach: a.spawnApproach,
    flags: a.flags,
  }));
  writeFileSync(jsonPath, JSON.stringify(out, null, 2) + '\n');
  console.log(`wrote ${jsonPath}`);
}
