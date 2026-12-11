#!/usr/bin/env node
// Generate `public/art/manifest.json` from the SVG files on disk.
//
// An artist animates an asset by adding numbered siblings plus an optional JSON, with no TypeScript
// change. `grunt.svg` is frame 0 (the existing still); `grunt.1.svg`, `grunt.2.svg`, ... are frames
// 1 upward. `grunt.json` carries the animation metadata. This script is the single place that reads
// the directory and turns it into the manifest the runtime fetches; it is wired into `predev` and
// `prebuild` and is also exposed as `npm run art:manifest`.
//
// Validation errors fail the build with the offending path; warnings print and continue. See
// docs/ART-ANIMATION.md for the contract and the exact messages.
//
// Usage:
//   node scripts/art-manifest.mjs            # scan and write public/art/manifest.json
//   node scripts/art-manifest.mjs --check    # regenerate in memory and fail if the committed file differs

import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ART_DIR = fileURLToPath(new URL('../public/art', import.meta.url));
const MANIFEST_FILE = join(ART_DIR, 'manifest.json');

const VALID_LOOPS = new Set(['loop', 'pingpong', 'once', 'hold0']);
const VALID_WHEN = new Set(['always', 'moving']);
const KNOWN_KEYS = new Set(['fps', 'loop', 'hold', 'holdAfter', 'randomStart', 'when']);

const DEFAULTS = { fps: 8, loop: 'loop', hold: 0, holdAfter: 0, randomStart: true, when: 'always' };

/** `enemies/grunt.3.svg` -> `{ base: 'enemies/grunt', frame: 3 }`, or null for a non-frame file. */
function parseFrame(rel) {
  const m = /^(.*)\.(\d+)\.svg$/.exec(rel);
  if (m) return { base: m[1], frame: Number(m[2]) };
  return null;
}

/** A relative path with forward slashes and no `.svg` suffix. */
function baseName(rel) {
  return rel.replace(/\.svg$/, '');
}

/**
 * A short content hash of every file that makes up an asset (all frames plus the `.json`). The
 * runtime appends it to each request, so a replaced file is fetched fresh instead of being served
 * from the CDN's four-hour cache under the name it already had.
 */
function assetRev(artDir, base, count) {
  const hash = createHash('sha1');
  for (let i = 0; i < count; i++) {
    hash.update(readFileSync(join(artDir, i === 0 ? `${base}.svg` : `${base}.${i}.svg`)));
  }
  const jsonPath = join(artDir, `${base}.json`);
  if (existsSync(jsonPath)) hash.update(readFileSync(jsonPath));
  return hash.digest('hex').slice(0, 10);
}

/**
 * The reason a category is drawn static (never frame-animated), or null when the asset may animate.
 * Branch marks are a permanent badge, board tiles and the wall face are chrome that already changes
 * with state, and every UI glyph except the two shutter leaves is an affordance where motion is noise.
 */
function staticReason(base) {
  if (base.startsWith('branches/')) return 'branch marks are static';
  if (base.startsWith('board/')) return 'board tiles are static';
  if (base.startsWith('wall/')) return 'the wall face is static';
  if (base.startsWith('ui/')) {
    if (base === 'ui/shutter-open' || base === 'ui/shutter-closed') return null;
    return 'ui glyphs are static';
  }
  return null;
}

/** Recursively list every file under `dir`, as slash-separated paths relative to `dir`. */
function walk(dir) {
  const out = [];
  const visit = (d, rel) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const r = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) visit(join(d, entry.name), r);
      else out.push(r);
    }
  };
  visit(dir, '');
  return out;
}

/** Read and validate an asset's `.json`; returns `{ anim }` or null, pushing errors/warnings. */
function readMetadata(artDir, base, pushError, pushWarning) {
  const jsonPath = join(artDir, `${base}.json`);
  if (!existsSync(jsonPath)) return null;

  let raw;
  try {
    raw = JSON.parse(readFileSync(jsonPath, 'utf8'));
  } catch (err) {
    pushError(`${base}.json: not valid JSON (${err.message})`);
    return null;
  }

  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    pushError(`${base}.json: the top level must be an object`);
    return null;
  }

  for (const key of Object.keys(raw)) {
    if (!KNOWN_KEYS.has(key)) pushWarning(`${base}.json: unknown key "${key}" ignored`);
  }

  const nonNegative = (key) => {
    const v = raw[key];
    if (v === undefined) return DEFAULTS[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
      pushError(`${base}.json: ${key} must be a number >= 0 (got ${JSON.stringify(v)})`);
      return DEFAULTS[key];
    }
    return v;
  };

  let fps = DEFAULTS.fps;
  if (raw.fps !== undefined) {
    if (typeof raw.fps !== 'number' || !Number.isInteger(raw.fps) || raw.fps < 1 || raw.fps > 60) {
      pushError(`${base}.json: fps must be a whole number 1-60 (got ${JSON.stringify(raw.fps)})`);
    } else {
      fps = raw.fps;
    }
  }

  let loop = DEFAULTS.loop;
  if (raw.loop !== undefined) {
    if (!VALID_LOOPS.has(raw.loop)) {
      pushError(`${base}.json: loop must be one of loop, pingpong, once, hold0 (got ${JSON.stringify(raw.loop)})`);
    } else {
      loop = raw.loop;
    }
  }

  let randomStart = DEFAULTS.randomStart;
  if (raw.randomStart !== undefined) {
    if (typeof raw.randomStart !== 'boolean') {
      pushError(`${base}.json: randomStart must be true or false (got ${JSON.stringify(raw.randomStart)})`);
    } else {
      randomStart = raw.randomStart;
    }
  }

  let when = DEFAULTS.when;
  if (raw.when !== undefined) {
    if (!VALID_WHEN.has(raw.when)) {
      pushError(`${base}.json: when must be "always" or "moving" (got ${JSON.stringify(raw.when)})`);
    } else {
      when = raw.when;
    }
  }

  return {
    anim: {
      fps,
      loop,
      hold: nonNegative('hold'),
      holdAfter: nonNegative('holdAfter'),
      randomStart,
      when,
    },
  };
}

/**
 * Scan `artDir` and return `{ assets, warnings, errors }`. `assets` is a sorted list of
 * `{ name, frames, anim? }`; a still is `frames: 1` with no `anim`, an animation is `frames >= 2`
 * with a fully-defaulted `anim`.
 */
export function scanArt(artDir = ART_DIR) {
  const errors = [];
  const warnings = [];
  const files = walk(artDir);

  const framesByBase = new Map(); // base (no ext) -> Set of frame numbers (0 is the base file)

  for (const rel of files) {
    if (!rel.endsWith('.svg')) continue;

    const parsed = parseFrame(rel);
    if (parsed === null) {
      const base = baseName(rel);
      if (!framesByBase.has(base)) framesByBase.set(base, new Set());
      framesByBase.get(base).add(0);
      continue;
    }

    const { base, frame } = parsed;
    if (frame === 0) {
      warnings.push(`${rel}: ".0" frames are not used — rename to ${base}.svg`);
      continue;
    }
    if (!framesByBase.has(base)) framesByBase.set(base, new Set());
    framesByBase.get(base).add(frame);
  }

  const assets = [];
  for (const base of [...framesByBase.keys()].sort()) {
    const frames = framesByBase.get(base);
    const max = Math.max(...frames);

    // A numbered frame with no base file is a dangling sibling, not an animation.
    if (!frames.has(0)) {
      errors.push(`${base}: numbered frames present but ${base}.svg (frame 0) is missing`);
      continue;
    }

    // A numbered frame on a static category is ignored and warned: the consumer never reads frames,
    // so a silent no-op would read as the game being broken (see docs/ART-ANIMATION.md).
    const reason = staticReason(base);
    if (reason !== null && max >= 1) {
      for (let i = 1; i <= max; i++) {
        warnings.push(`${base}.${i}.svg will never play: ${reason}`);
      }
      assets.push({ name: base, frames: 1, rev: assetRev(artDir, base, max + 1) });
      continue;
    }

    // Frames must be contiguous from 1.
    for (let i = 1; i <= max; i++) {
      if (!frames.has(i)) {
        errors.push(`${base}: numbered frames must be contiguous from 1 (missing ${base}.${i}.svg)`);
      }
    }
    if (errors.some((e) => e.startsWith(`${base}:`))) continue;

    const count = max + 1; // frame 0 plus 1..max

    if (count === 1) {
      // A JSON with no numbered frames cannot animate: ignore it without parsing its contents, so a
      // still's notes never fail the build.
      if (existsSync(join(artDir, `${base}.json`))) {
        warnings.push(`${base}.json: animation metadata ignored (${base}.svg has no numbered frames)`);
      }
      assets.push({ name: base, frames: 1, rev: assetRev(artDir, base, 1) });
      continue;
    }

    const meta = readMetadata(artDir, base, (msg) => errors.push(msg), (msg) => warnings.push(msg));
    assets.push({ name: base, frames: count, anim: meta ? meta.anim : { ...DEFAULTS }, rev: assetRev(artDir, base, count) });
  }

  return { assets, warnings, errors };
}

function manifestText(assets) {
  return `${JSON.stringify({ assets }, null, 2)}\n`;
}

function reportScan({ warnings, errors }, verb) {
  for (const w of warnings) console.warn(`[art] warning: ${w}`);
  for (const e of errors) console.error(`[art] error: ${e}`);
  if (errors.length > 0) {
    console.error(`[art] ${verb}: ${errors.length} validation error(s)`);
    process.exit(1);
  }
}

/**
 * A unified diff of two text blobs: a shared prefix/suffix is trimmed, then a longest-common-
 * subsequence pass over the (small) middle yields the changed lines. The output groups changes into
 * hunks with three lines of context, so an artist sees exactly which `rev` hashes went stale.
 */
function unifiedDiff(aText, bText) {
  const a = aText.split('\n');
  const b = bText.split('\n');

  let start = 0;
  const aLen = a.length;
  const bLen = b.length;
  while (start < aLen && start < bLen && a[start] === b[start]) start++;
  let aEnd = aLen;
  let bEnd = bLen;
  while (aEnd > start && bEnd > start && a[aEnd - 1] === b[bEnd - 1]) {
    aEnd--;
    bEnd--;
  }

  const aMid = a.slice(start, aEnd);
  const bMid = b.slice(start, bEnd);
  const n = aMid.length;
  const m = bMid.length;
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = aMid[i] === bMid[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  // Backtrack the LCS table into an op list (each op carries its 1-based source line numbers).
  const ops = [];
  let i = 0;
  let j = 0;
  let minusNo = start + 1;
  let plusNo = start + 1;
  while (i < n && j < m) {
    if (aMid[i] === bMid[j]) {
      ops.push({ type: ' ', text: aMid[i], minus: minusNo++, plus: plusNo++ });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      ops.push({ type: '-', text: aMid[i], minus: minusNo++ });
      i++;
    } else {
      ops.push({ type: '+', text: bMid[j], plus: plusNo++ });
      j++;
    }
  }
  while (i < n) ops.push({ type: '-', text: aMid[i++], minus: minusNo++ });
  while (j < m) ops.push({ type: '+', text: bMid[j++], plus: plusNo++ });

  // Split into hunks: a run of changed lines plus up to three context lines on either side.
  const hunks = [];
  let current = null;
  for (const op of ops) {
    if (op.type !== ' ') {
      if (!current) current = { ops: [] };
      current.ops.push(op);
    } else if (current) {
      current.ops.push(op);
      // Close the hunk once three unchanged lines follow the last change.
      let trailing = 0;
      for (let k = current.ops.length - 1; k >= 0 && current.ops[k].type === ' '; k--) trailing++;
      if (trailing >= 3) {
        hunks.push(current);
        current = null;
      }
    }
  }
  if (current) hunks.push(current);

  const out = [];
  for (const hunk of hunks) {
    const first = hunk.ops.find((o) => o.type !== ' ');
    const minusLines = hunk.ops.filter((o) => o.type !== '+');
    const plusLines = hunk.ops.filter((o) => o.type !== '-');
    const minusStart = minusLines.length ? Math.min(...minusLines.map((o) => o.minus)) : first.minus;
    const plusStart = plusLines.length ? Math.min(...plusLines.map((o) => o.plus)) : first.plus;
    out.push(`@@ -${minusStart},${minusLines.length} +${plusStart},${plusLines.length} @@`);
    for (const op of hunk.ops) out.push(`${op.type}${op.text}`);
  }
  return out.length > 0 ? out.join('\n') : '(no textual difference)';
}

function writeManifest(artDir) {
  const { assets, warnings, errors } = scanArt(artDir);
  reportScan({ warnings, errors }, 'manifest not written');
  writeFileSync(MANIFEST_FILE, manifestText(assets));
  console.log(`[art] wrote manifest.json (${assets.length} assets)`);
}

function checkManifest(artDir) {
  const { assets, warnings, errors } = scanArt(artDir);
  reportScan({ warnings, errors }, 'check failed');

  const committed = readFileSync(MANIFEST_FILE, 'utf8');
  const fresh = manifestText(assets);
  if (committed !== fresh) {
    console.error('art:check FAIL — public/art/manifest.json differs from a fresh scan:');
    console.error(unifiedDiff(committed, fresh));
    process.exit(1);
  }
  console.log(`art:check OK (${assets.length} assets match)`);
}

const invoked = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invoked) {
  const mode = process.argv.includes('--check') ? 'check' : 'write';
  if (mode === 'check') checkManifest(ART_DIR);
  else writeManifest(ART_DIR);
}
