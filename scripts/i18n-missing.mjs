#!/usr/bin/env node
/**
 * Report how complete each locale is against the English catalogue.
 *
 * Usage: npm run i18n:missing [-- --verbose]   report only, always exits 0
 *        npm run i18n:missing:strict           report and exit 1 if any locale is below 100%
 *
 * A locale file that does not exist yet reports every key as missing, which is the honest answer at
 * the start of a translation. The default is advisory (`i18n:missing`) because a missing string is
 * not a runtime error — `t()` falls back to English per key. `--strict` (or `i18n:missing:strict`)
 * turns missing strings, mismatched placeholders and untranslated required labels into a non-zero exit for gates that must keep every locale at 100%.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const { en } = await import(pathToFileURL(join(root, 'src/i18n/en/index.ts')).href);
const { LOCALES } = await import(pathToFileURL(join(root, 'src/i18n/locales.ts')).href);
const englishKeys = Object.keys(en);

// Product names, shortcuts and abbreviations can legitimately match English.
// Flag unchanged text for surfaces which require a localized label in every shipped language.
const requiresTranslation = /^(level\..+\.name|menu\.cheats\.themes|hud\.surge\..+|tooltip\.synergy|synergy\..+\.name|shell\.editor\.tool\.noBuild(Hint)?|shell\.refusal\.noBuildTile)$/;
const slots = text => [...new Set(text.match(/\{[a-zA-Z0-9_]+\}/g))].sort().join();

const verbose = process.argv.includes('--verbose');
let incomplete = 0;

for (const locale of LOCALES) {
  if (locale.code === 'en') continue;
  const path = join(root, 'src/i18n', locale.code, 'index.ts');
  if (!existsSync(path)) {
    incomplete += 1;
    console.log(`${locale.code.padEnd(8)} ${'0'.padStart(4)} / ${englishKeys.length}  (no catalogue yet)`);
    continue;
  }
  const mod = await import(pathToFileURL(path).href);
  const catalogue = mod[Object.keys(mod)[0]];
  const missing = englishKeys.filter(k => typeof catalogue?.[k] !== 'string' || !catalogue[k].trim());
  const issues = new Map();
  for (const key of englishKeys) {
    if (missing.includes(key)) continue;
    const value = catalogue[key];
    if (slots(value) !== slots(en[key])) issues.set(key, 'placeholder mismatch');
    if (requiresTranslation.test(key) && (value.trim() === en[key] || (key.startsWith('hud.surge.') && /\bSURGE\b/.test(value)))) {
      issues.set(key, 'English text');
    }
  }
  for (const [key, problem] of issues) console.log(locale.code + ' — ' + key + ' (' + problem + ')');
  const translated = englishKeys.length - missing.length - issues.size;
  if (missing.length > 0 || issues.size > 0) incomplete += 1;
  const pct = ((translated / englishKeys.length) * 100).toFixed(1);
  console.log(
    `${locale.code.padEnd(8)} ${String(translated).padStart(4)} / ${englishKeys.length}  ${pct}%` +
      (locale.draft ? '  (draft)' : '') +
      (missing.length === 0 && issues.size === 0 ? '  complete' : ''),
  );
  if (verbose && missing.length > 0) {
    for (const key of missing.slice(0, 40)) console.log(`    missing: ${key}`);
    if (missing.length > 40) console.log(`    ... and ${missing.length - 40} more`);
  }
}

console.log(
  incomplete === 0
    ? `\nall ${LOCALES.length} locales complete against ${englishKeys.length} keys`
    : `\n${incomplete} locale(s) incomplete against ${englishKeys.length} keys`,
);
// Advisory by default: a missing string falls back to English, so a plain report never fails.
// `--strict` (the `i18n:missing:strict` script) turns any incompleteness into a non-zero exit.
const strict = process.argv.includes('--strict');
process.exit(strict && incomplete > 0 ? 1 : 0);
