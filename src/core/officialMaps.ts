import { decodeCode } from './codec.ts';
import type { Level } from './levelCore.ts';
import { t } from '../i18n/index.ts';

/**
 * The official maps, stored as `PD2.` share codes (docs/design.md §20). The code is the canonical
 * form: `levels.ts` builds its `LEVELS` list from here, so a map can only change by editing its code
 * and the two can never drift apart. The codes were generated from the authored geometry with a
 * one-off script; the base64 is never written by hand.
 *
 * `officialLevels()` throws — with the map id and the codec's own message — if any code fails to
 * decode or validate. A broken official map must fail loudly at build and test time, never silently
 * disappear from the gallery.
 */

export const OFFICIAL_MAPS: readonly { id: string; code: string }[] = [
  { id: 'corridor', code: 'PD2.AhQMAAEAAQAAAQABAAABAAEAAAEBAQEAAQEBAQABAQEBAAEBAQEAAQEBAQABAQEBAAABAAEAAAEAAQAAAQABAAAGABMABgAADFRoZSBDb3JyaWRvcg8' },
  { id: 'dumbbell', code: 'PD2.AhQMAAAAAAAAAAAAAFAVAFQFEAAAAAQQAAAABBAAQQAEEABBAAQQAEEABBAAAAAEUBUAVAUAAAAAAAAAAAAAAAAGABMABgAACER1bWJiZWxsRQ' },
  { id: 'open-field', code: 'PD2.AhQMAABAAQAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAQAAAAAAAAAAAAAAFAAAAAAEAAAAAABQAAAAAAAGABMABgAACk9wZW4gRmllbGTv' },
  { id: 'turnstile', code: 'PD2.AhQMAAAAAAAAAAgAAAAAAAAAAAAAAABUVVVVFQAAEAAAAAAgAABVVVVVVQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGABMABgACCgAGAIQDpAEAAAkAAQBYAvAALAEJVHVybnN0aWxlTg' },
  { id: 'fork', code: 'PD2.AxQMAAAAAABVVVVVVQAAAAAAAAAAAAAAAAAAAAAAAAAAVFVVVRUAAAAAAAAAAAAAAAAAAAAAAAAAAFVVVVVVAAAGABMABgAAAlIABgACAQICAgMCBAIFAgYCBwIIAgkCCgILAgwCDQIOAg8CEAIRAhICEwIAAwEDAgMDAwQDBQMGAwcDCAMJAwoDCwMMAw0DDgMPAxADEQMSAxMDAAQBBAIEAwQEBAUEBgQHBAgECQQKBAsEDAQNBA4EDwQQBBEEEgQTBAAFAQUCBQMFBAUFBQYFBwUIBQkFCgULBQwFDQUOBQ8FEAURBRIFEwUTBlIABgAHAQcCBwMHBAcFBwYHBwcIBwkHCgcLBwwHDQcOBw8HEAcRBxIHEwcACAEIAggDCAQIBQgGCAcICAgJCAoICwgMCA0IDggPCBAIEQgSCBMIAAkBCQIJAwkECQUJBgkHCQgJCQkKCQsJDAkNCQ4JDwkQCREJEgkTCQAKAQoCCgMKBAoFCgYKBwoICgkKCgoLCgwKDQoOCg8KEAoRChIKEwoTBghUaGUgRm9ya8U' },
  { id: 'ladder', code: 'PD2.AxQMVVBVVVVVUFVVVQAAAABQAAAAAFAAAAAAUAAAAABQAAAAAFAAAAAAUAAAAABQAAAAAFBVVVUFVVVVVQVVAAACABEACQAAAhkAAgADAAQABQAGAAcACAAJAQkCCQMJBAkFCQYJBwkICQkJCgkLCQwJDQkOCQ8JEAkRCRkAAgECAgIDAgQCBQIGAgcCCAIJAgoCCwIMAg0CDgIPAhACEQIRAxEEEQURBhEHEQgRCQpUaGUgTGFkZGVyiw' },
  { id: 'moat', code: 'PD2.AhQMVVVVVVUBAAAAQFFVVVVFEQAAAEQRAAAARBEAAABEEQAAAEQRAAAARBEAAABEUVVVVUUBAAAAQFVVVVVVAQABABIACgAACFRoZSBNb2F0Ug' },
  { id: 'hourglass', code: 'PD2.AhQMAAAEAAAAAAQAAEABBEABQAEEQAEAAAQAAAAAAAAAAAAEAAAAAAQAAEABBEABQAEEQAEAAAQAAAAABAAAAAACABMACQAADVRoZSBIb3VyZ2xhc3Od' },
  { id: 'trident', code: 'PD2.AxQMAAAAAAAAAAAAAAAAAAAAAAUAFAAABQAUAAAAAAAAAAAAAAAABQAUAAAFABQAAAAAAAAAAAAAAAAAAAAAAAAFABMABQAAAxsABQABAAIAAwAEAQECAQMBBAEFAQYBBwEIAQkBCgELAQwBDQEOAQ8BEAERARIBEwETAhMDEwQUAAUBBQIFAwUEBQUFBgUHBQgFCQUKBQsFDAUNBQ4FDwUQBREFEgUTBR0ABQAGAAcACAAJAAoBCgIKAwoECgUKBgoHCggKCQoKCgsKDAoNCg4KDwoQChEKEgoTChMGEwcTCBMJC1RoZSBUcmlkZW50nQ' },
  { id: 'switchyard', code: 'PD2.AhQMABAABAAAAAAEAAAQAAgAABAABAUAEAAEBQAQAAQAABAABABQEAAEAFAQAAQAACAABAAAEAAAAAAQAAQAAAAFABMABQACBgAJANACLAEAAA0AAgAcAvAAtAAOVGhlIFN3aXRjaHlhcmRd' },
  { id: 'comb', code: 'PD2.AhQMAAEBAQEAAQEBAQABAQEBAAEBAQEQERERERAREREREBEREREQERERERAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAABMACwAACFRoZSBDb21iww' },
  { id: 'shelves', code: 'PD2.AhQMAAAAAAAAAAAAAFVVVVUBAAAAAABAVVVVVQAAAAAAVVVVVQEAAAAAAEBVVVVVAAAAAABVVVVVAQAAAAAAEQAAABMACwAAC1RoZSBTaGVsdmVz1Q' },
  { id: 'pinwheel', code: 'PD2.AhQMAAABAAAAAAEAAAAAQVUFUFVBAAAAAEAAAAAAQAAAAABAAAAAAEAAAFBVQVUFAABBAAAAAEEAAAAAQQAAAAAFABMABgAADFRoZSBQaW53aGVlbHw' },
  { id: 'twin-halls', code: 'PD2.AhQMAAAQAAAAABAAAEAFEFABQAUQUAEAABAAAAAAAAAAAAAAAABABRBQAUAFEFABAAAQAAAAABAAAAAAEAAAAAABABMACgAAClR3aW4gSGFsbHMb' },
  { id: 'ziggurat', code: 'PD2.AhQMAAAAAABUVVVVFQQAAAAQBFVVVRAEAQBAEARBVUEQBEEAQRAEQQBBEAQBAAAQBAAAABAEAAAAAAAAAAAACQAAAAoACwAADFRoZSBaaWdndXJhdDQ' },
  { id: 'gauntlet', code: 'PD2.AhQMAAAAAAAAAAAAAEBBQUEBQEFBQQEAAAAAAAAUFBQAABQUFAAAAAAAAEBBQUEBQEFBQQEAAAAAAAAAAAAAAAAAABMACwAADFRoZSBHYXVudGxldIY' },
  { id: 'quarry', code: 'PD2.AhQMAAAAAAAAAAAAAFBVQVUFUFVBVQVQVUFVBVBVQVUFAAAAAABQVUFVBVBVQVUFUFVBVQVQVUFVBQAAAAAAAAAAABMACwAAClRoZSBRdWFycnlV' },
];

/** Map a kebab-case id to its display name. Each key is passed to `t()` as a literal string, one
 *  per map, so the static i18n scanner sees every `level.*.name` reference. */
const LEVEL_NAMES: Readonly<Record<string, string>> = {
  corridor: t('level.corridor.name'),
  dumbbell: t('level.dumbbell.name'),
  'open-field': t('level.openField.name'),
  turnstile: t('level.turnstile.name'),
  fork: t('level.fork.name'),
  ladder: t('level.ladder.name'),
  moat: t('level.moat.name'),
  hourglass: t('level.hourglass.name'),
  trident: t('level.trident.name'),
  switchyard: t('level.switchyard.name'),
  comb: t('level.comb.name'),
  shelves: t('level.shelves.name'),
  pinwheel: t('level.pinwheel.name'),
  'twin-halls': t('level.twinHalls.name'),
  ziggurat: t('level.ziggurat.name'),
  gauntlet: t('level.gauntlet.name'),
  quarry: t('level.quarry.name'),
};

/** Decode every official code and set the id and display name. Throws on a broken map. */
export function officialLevels(): Level[] {
  return OFFICIAL_MAPS.map(({ id, code }) => {
    const result = decodeCode(code);
    if (!result.ok) throw new Error(`official map "${id}": ${result.reason}`);
    return { ...result.level, id, name: LEVEL_NAMES[id] ?? id };
  });
}
