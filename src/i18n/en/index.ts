import type { Catalogue } from '../index.ts';
import { achievements } from './achievements.ts';
import { ads } from './ads.ts';
import { dialogs } from './dialogs.ts';
import { help } from './help.ts';
import { hud } from './hud.ts';
import { levels } from './levels.ts';
import { menu } from './menu.ts';
import { names } from './names.ts';
import { screen } from './screen.ts';
import { shell } from './shell.ts';
import { status } from './status.ts';
import { synergy } from './synergy.ts';
import { tooltip } from './tooltip.ts';
import { upgrades } from './upgrades.ts';

/**
 * The English catalogue — the source locale and the runtime fallback.
 *
 * Split by surface so several people (or several agents) can extend different parts at once without
 * touching the same file. Every key is referenced by code, checked by `npm run i18n:check`.
 */
export const en = {
  ...menu,
  ...status,
  ...hud,
  ...ads,
  ...tooltip,
  ...dialogs,
  ...help,
  ...achievements,
  ...upgrades,
  ...levels,
  ...names,
  ...shell,
  ...screen,
  ...synergy,

  // Window title.
  'window.title': 'Pointer Defense',

  // Editor, map codes, tower descriptions and in-game status messages.
  'shell.editor.historyKeys': 'Ctrl+Z  /  Ctrl+Y',
  'shell.editor.fileKeys': 'Ctrl+S  /  Ctrl+O',
  'shell.editor.testKey': 'Enter · Test',
  'shell.editor.sealed': 'Closing shutters can block the route. Leave another path open.',
  'shell.editor.saveAs': 'Save as…',
  'shell.editor.seconds': '{value} s',
  'shell.editor.tools': 'Tools',
  'shell.editor.straight': 'Shift + drag in a line',
  'shell.editor.erase': 'Right-drag to erase',
  'shell.editor.valid': 'Playable',
  'shell.editor.incomplete': 'Needs work',
  'shell.editor.initial': 'View at start',
  'shell.editor.closed': 'Gates closed',
  'shell.editor.fine': 'Shift ± 1 tick',
  'shell.editor.storage': 'Local save failed. Copy the map code.',
  'shell.editor.delete': 'Delete this saved map?',
  'shell.editor.replace': 'Overwrite this saved map?',
  'shell.editor.discard': 'Discard edits and open this map?',
  'shell.editor.tool.floor': 'Floor',
  'shell.editor.tool.start': 'Start',
  'shell.editor.tool.exit': 'Exit',
  'shell.editor.tool.eraser': 'Eraser',
  'shell.editor.bounds': 'out of bounds',
  'shell.editor.noShutter': 'no shutter on that tile',
  'shell.editor.invalid': 'invalid value',
  'shell.editor.placeStart': 'place a start tile',
  'shell.editor.placeExit': 'place an exit tile',
  'level.problem.noBuildBounds': 'no-build out of bounds',
  'level.problem.noBuildWall': 'no-build on a wall tile',
  'shell.load.older': 'that code is from an older version',
  'shell.load.newer': 'that code is from a newer version',
  'shell.load.invalid': 'that code is not a valid share code',
  'shell.load.incomplete': 'that code is incomplete',
  'shell.load.misplaced': 'a shutter is misplaced',
  'shell.load.duplicate': 'a shutter is listed twice',
  'shell.load.routeBounds': 'a route tile is out of bounds',
  'tooltip.blurb.gun': 'Cheap, single target',
  'tooltip.blurb.cannon': 'Slow, splash',
  'tooltip.blurb.taser': 'Short range, fast, ignores armour',
  'tooltip.blurb.frost': 'Slows enemies',
  'tooltip.blurb.laser': 'A charged beam that cuts through everything in a line',
  'tooltip.blurb.wall': 'Blocks the route, has hit points',
  'buff.turbo.name': 'Turbo',
  'buff.overdrive.name': 'Overdrive',
  'buff.windfall.name': 'Windfall',
  'buff.turbo.notice': '{name}: towers fire faster for 20 s',
  'buff.overdrive.notice': '{name}: click damage x2 for 20 s',
  'buff.windfall.notice': '{name}: kills pay +25% for 20 s',
  'spec.disk': 'Disk',
  'spec.damage': '+{n}% dmg',
  'spec.salvage': '+{n} sal',
  'spec.integrity': '+{n} int',
  'hud.noBuildWave': '{modifier} — the board is frozen this wave',
  'hud.autoRepair': 'Auto: waiting for repairs',
  'hud.autoNext': 'Auto: next wave in {seconds} s',
  'hud.idleEnemies': 'Idle — enemies in range',
  'hud.idleUndamaged': 'Idle — nothing to repair',
  'hud.repairTarget': 'Repairing {tower} {pct}%',
} as const satisfies Catalogue;
