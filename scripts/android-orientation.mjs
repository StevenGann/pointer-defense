// Force the Android app into landscape.
//
// The Capacitor project is generated in CI (`npx cap add android`), so there is no manifest in the
// repo to edit. This runs straight after generation and patches the one attribute that matters:
// Pointer Defense lays out a wide board and a side panel, and a portrait phone squeezes both into a
// letterbox. `sensorLandscape` keeps the device upright in either direction while refusing portrait;
// use `landscape` instead if the game should never flip.
//
//   node scripts/android-orientation.mjs            # patch android/ in place
//   node scripts/android-orientation.mjs --check    # exit 1 if the manifest is not patched
//
// Idempotent: running it twice changes nothing the second time.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const MANIFEST = 'android/app/src/main/AndroidManifest.xml';
const ORIENTATION = 'sensorLandscape';

/**
 * Set `android:screenOrientation` on the activity that hosts the web view.
 *
 * Returns the patched XML, or throws when the activity cannot be found — a silent no-op here would
 * ship a phone build that still rotates.
 */
export function applyOrientation(xml, orientation = ORIENTATION) {
  const activity = /<activity\b[\s\S]*?>/.exec(xml);
  if (activity === null) throw new Error('no <activity> element in the manifest');
  const tag = activity[0];
  if (!tag.includes('.MainActivity')) {
    throw new Error('the first <activity> is not .MainActivity; refusing to guess');
  }
  const attr = /android:screenOrientation\s*=\s*"[^"]*"/;
  const patched = attr.test(tag)
    ? tag.replace(attr, `android:screenOrientation="${orientation}"`)
    : tag.replace(/\s*>$/, `\n            android:screenOrientation="${orientation}">`);
  return xml.replace(tag, patched);
}

const check = process.argv.includes('--check');

if (existsSync(MANIFEST)) {
  const before = readFileSync(MANIFEST, 'utf8');
  const after = applyOrientation(before);
  if (before === after) {
    console.log(`android: screenOrientation already ${ORIENTATION}`);
  } else if (check) {
    console.error(`android: ${MANIFEST} is missing screenOrientation="${ORIENTATION}"`);
    process.exit(1);
  } else {
    writeFileSync(MANIFEST, after);
    console.log(`android: pinned screenOrientation="${ORIENTATION}" in ${MANIFEST}`);
  }
} else if (check) {
  console.error(`android: ${MANIFEST} does not exist`);
  process.exit(1);
} else {
  console.error(`android: ${MANIFEST} does not exist — run "npx cap add android" first`);
  process.exit(1);
}
