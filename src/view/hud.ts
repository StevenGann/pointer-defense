import { viewRoutes } from './routes.ts';
import { towerName, enemyName, pointerName, modifierName } from '../i18n/names.ts';
import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { SKIN, applySkinCaptionStyle, CONTROL_BOX_H, CONTROL_BOX_W, drawCheckbox, FONT, FONT_SIZE, disabledControlInk, PAL, pointInRect, type Layout, type Rect } from './chrome.ts';
import { getArtTexture } from './art.ts';
import { canAfford, POINTER_KILL_BONUS } from '../core/economy.ts';
import { formatNumber } from '../core/format.ts';
import { BUFF_NAMES, buffSecondsLeft, hasUpgrade, revealedUpgrades, upgradeBuff } from '../core/upgrades.ts';
import { clickDamage, comboMultiplier, critChance, overclockCeiling, pointerUpgradeState } from '../core/pointer.ts';
import { autoWaveStatus, canCycleLevel, maxSpeed, cursorMaintenanceStatus, isFinalWave, nextWaveSurge, noBuildActive, NO_BUILD_MESSAGE, overclockCap, pointerDamageMult, selectedTower, STARTING_INTEGRITY, synergyLayout, synergyRange, towerCost, towerUnlocked, type RunState } from '../core/state.ts';
import type { EnemyKind } from '../core/enemies.ts';
import { AA_MIN_CLUSTER } from '../core/synergy.ts';

import {
  BRANCHES,
  cursorClickDamage,
  cursorClickRate,
  cursorRadius,
  effectiveStats,
  hasBranches,
  isOffline,
  isRepairing,
  repairCost,
  repairHealRate,
  repairHealingCount,
  repairHpToRestore,
  repairRadius,
  repairRemainingSeconds,
  sellValue,
  TOWER_KINDS,
  TOWER_STATS,
  upgradeCost,
  type Branch,
  type TowerKind,
} from '../core/towers.ts';
import { earlyCallBonus, typeBossKindForWave, waveDef, waveModifiers } from '../core/waves.ts';
import type { QualityLevel } from '../core/quality.ts';
import { branchName, fmtClickDamage, targetModeDisplay } from './tooltipText.ts';
import { currentLocaleName, t } from '../i18n/index.ts';
import { isRtl, textX } from './direction.ts';

/**
 * The HUD: status-bar text (hint / wave / speed), the integrity and salvage readouts, the pointer stage and
 * upgrade button, the build palette or selected-tower detail, the Start Wave button, and the
 * end-of-run modal.
 */

export type HudAction =
  | TowerKind
  | 'pointer'
  | 'override'
  | 'pause'
  | 'speed'
  | 'auto'
  | 'wave'
  | 'map'
  | 'upgrade'
  | 'sell'
  | 'repairTower'
  | 'target'
  | 'closeTower'
  | 'branchA'
  | 'branchB'
  | 'branchC'
  | 'restore'
  | 'upgrades';

const NOTICE_TICKS = 150;

const SPEC_FONT_SIZE = FONT_SIZE.small;
const SPEC_BUTTON_PAD = 12;
const SPEC_BUTTON_MAX = 64;

/** The left panel's sunken readouts (integrity, salvage) share one text size. */
export const READOUT_FONT_SIZE = FONT_SIZE.body;

/** The salvage readout's value: `$1,234`, or `---` while a Blackout wave masks it. */
export function salvageReadoutText(s: RunState): string {
  return s.modifiers.includes('blackout') && s.phase === 'wave' ? '---' : t('hud.salvage', { amount: formatNumber(s.economy.salvage) });
}

/**
 * The status-bar wave label: `Wave 12 / 30 · Daily` in a daily, `Wave 12 / 100` in a normal run,
 * `Wave 101` in endless, with the active modifiers appended mid-wave.
 */
export function waveLabel(s: RunState): string {
  const displayWave = s.phase === 'build' ? s.wave + 1 : s.wave;
  let label: string;
  if (s.daily !== null) label = t('hud.waveDaily', { wave: displayWave, total: s.waveLimit });
  else if (s.endless) label = t('hud.wave', { wave: displayWave });
  else label = t('hud.waveOf', { wave: displayWave, total: s.waveLimit });
  if (s.phase === 'wave' && s.modifiers.length > 0) {
    label += t('hud.waveModifiers', { modifiers: s.modifiers.map((m) => modifierName(m)).join(' + ') });
  }
  return label;
}

/** What the governor's current state contributes to the status-bar speed slot. */
export interface HudPerf {
  quality: QualityLevel;
  /** The smoothed frame time in ms, for the `?fps=1` readout. */
  frameMs: number;
  /** Frames per second, derived from `frameMs`, for the `?fps=1` readout. */
  fps: number;
  /** Whether `?fps=1` is enabled; the readout costs nothing when it is off. */
  showFps: boolean;
}

/** The status-bar speed slot: the multiplier alone. The perf readout has its own slot. */
export function speedStatusText(speed: number): string {
  return t('hud.speed', { speed });
}

/**
 * The `?fps=1` readout and the quality indicator, right-aligned against the wave pane: the speed
 * pane is 44 px wide and cannot hold it. Empty when there is nothing to report.
 */
export function statusPerfText(perf: HudPerf | null): string {
  if (perf === null) return '';
  const parts: string[] = [];
  if (perf.showFps) parts.push(t('hud.perfFrameMs', { ms: perf.frameMs.toFixed(1) }), t('hud.perfFps', { fps: perf.fps }));
  if (perf.quality !== 'full' || perf.showFps) parts.push(t('hud.perfQuality', { quality: perf.quality }));
  return parts.join(' · ');
}

import { textWidth } from './metrics.ts';

export { textWidth };

function fitButtonText(preferred: string, fallbacks: readonly string[], maxWidth = SPEC_BUTTON_MAX): string {
  for (const candidate of [preferred, ...fallbacks]) {
    if (Math.ceil(textWidth(candidate, SPEC_FONT_SIZE)) + SPEC_BUTTON_PAD <= maxWidth) {
      return candidate;
    }
  }
  return fallbacks[fallbacks.length - 1] ?? preferred;
}

/** Short button labels for branch names too long for a full-width row; the tooltip keeps the full
 *  name and description. */
const BRANCH_LABEL_FALLBACKS: Readonly<Partial<Record<TowerKind, Readonly<Partial<Record<Branch, string>>>>>> = {
  cursor: { B: t('hud.branchWide') },
};

/** The label a branch button shows: the full name, or a short form when the full name overflows. */
function branchButtonLabel(kind: TowerKind, branch: Branch, maxWidth: number): string {
  const preferred = branchName(kind, branch);
  const fallback = BRANCH_LABEL_FALLBACKS[kind]?.[branch];
  return fallback === undefined ? preferred : fitButtonText(preferred, [fallback], maxWidth);
}

interface BranchButton {
  branch: Branch;
  label: string;
  rect: Rect;
}

interface TowerDetailLayout {
  box: Rect;
  name: Rect;
  close: Rect;
  /** The branch name's own row directly under the title, only when the tower has picked one. */
  branch: Rect | null;
  stats: Rect;
  route: Rect;
  /** The Synced line for an AA in a cluster: its rect plus the cluster size, or null. */
  synced: { rect: Rect; count: number; range: number | null } | null;
  target: Rect | null;
  upgrade: Rect | null;
  branches: BranchButton[];
  repair: Rect | null;
  sell: Rect;
}

interface MapRow {
  row: Rect;
  next: Rect;
}

interface HudLayout {
  integrity: Rect;
  /** The sunken salvage readout: under the integrity block, above the route line and the shop. */
  salvage: Rect;
  route: Rect | null;
  detail: TowerDetailLayout | null;
  towers: ReadonlyArray<{ kind: TowerKind; rect: Rect }>;
  wave: Rect;
  autoWave: Rect;
  pause: Rect | null;
  speed: Rect | null;
  map: MapRow | null;
}

/** One framed info section in the right panel (title bar plus 13 px rows). */
export interface InfoSection {
  rect: Rect;
  title: string;
  rows: string[];
  /** The surge theme's enemy icon, drawn at the leading edge of `rows[icon.row]` (see computeRightPanel). */
  icon?: { kind: EnemyKind; row: number } | null;
}

/** The pointer's own section: title, three info rows, the upgrade button and the Override box. */
export interface PointerSection {
  rect: Rect;
  rows: { rect: Rect; text: string }[];
  upgrade: Rect;
  upgradeText: string;
  upgradeEnabled: boolean;
  override: Rect | null;
}

/**
 * GLOBAL UPGRADES: two clickable rows. The first opens the Restore dialog (its only entry point), the
 * second the run's Global Upgrades dialog (docs/GLOBAL-UPGRADES.md §6.1).
 */
export interface GlobalUpgradesSection extends InfoSection {
  restore: Rect;
  upgrades: Rect;
  /** The System Tray buff readout while a buff is live; display only, not a link. */
  buff: Rect | null;
}

export interface RightPanelLayout {
  spacing: Spacing;
  nextWave: InfoSection;
  kills: InfoSection;
  pointer: PointerSection;
  globalUpgrades: GlobalUpgradesSection;
}

/** The System Tray buff row while a buff is live (`Turbo — 14 s`), or null when none is. */
export function buffRowText(s: RunState): string | null {
  const b = upgradeBuff(s);
  return b ? t('hud.buffRow', { name: BUFF_NAMES[b.kind], seconds: buffSecondsLeft(s) }) : null;
}

/** Revealed upgrades the run does not own yet — affordable or not. Drives the Upgrades row's text
 *  and its colour, so the two can never disagree. */
export function upgradesNewCount(s: Pick<RunState, 'wave' | 'upgrades'>): number {
  return revealedUpgrades(s).filter((d) => !hasUpgrade(s, d.id)).length;
}

/** The Upgrades row's text: how many revealed upgrades are not owned yet, or why there are none. */
export function upgradesRowText(s: RunState): string {
  if (revealedUpgrades(s).length === 0) return t('hud.upgradesNone');
  const fresh = upgradesNewCount(s);
  if (fresh === 0) return t('hud.upgradesAllOwned');
  return t('hud.upgradesNew', { count: fresh });
}

export function computeHud(l: Layout, s: RunState): HudLayout {
  const pad = 6;
  const x = l.leftPanel.x + pad;
  const w = l.leftPanel.w - pad * 2;
  const y = l.leftPanel.y + pad;

  let cy = y;
  const integrity: Rect = { x, y: cy, w, h: 26 };
  cy += 26 + 4;
  // Salvage sits directly above the shop (or the detail view), present in both layouts.
  const salvage: Rect = { x, y: cy, w, h: 26 };
  cy += 26 + 4;

  const tower = selectedTower(s);
  // Short landscape screens have room for five rows of paired buttons. Keep the
  // palette order identical to the number keys, reading each row in locale order.
  const paired = l.touch && l.leftPanel.h < 640;
  const waveH = l.touch ? 48 : 32;
  const autoH = l.touch ? 48 : 22;
  const mapH = l.touch ? 50 : 22;
  const footer = mapH + waveH + autoH + 18;
  const available = l.leftPanel.h - pad * 2 - 84 - footer;
  const rows = Math.ceil(TOWER_KINDS.length / (paired ? 2 : 1));
  const buttonH = !l.touch ? 24 : tower ? 48 : Math.min(72, Math.floor(available / rows) - 4);

  let route: Rect | null = null;
  if (!tower) {
    route = { x, y: cy, w, h: 18 };
    cy += 18 + 6;
  }

  let towers: { kind: TowerKind; rect: Rect }[] = [];
  let detail: TowerDetailLayout | null = null;

  if (!tower) {
    const width = paired ? Math.floor((w - 4) / 2) : w;
    const stride = buttonH + (l.touch ? 4 : 6);
    towers = TOWER_KINDS.map((kind, i) => {
      const row = paired ? Math.floor(i / 2) : i;
      const offset = paired && (i % 2 === 1) !== isRtl() ? w - width : 0;
      return { kind, rect: { x: x + offset, y: cy + row * stride, w: width, h: buttonH } };
    });
    cy += rows * stride;
  } else {
    const boxTop = cy;
    const innerX = x + 4;
    const innerW = w - 8;
    cy += 6;
    const name: Rect = { x: x + 6, y: cy, w: w - 12, h: l.touch ? 48 : 20 };
    // The detail pane's title row carries a Win95 close box on its outer edge, the same control the
    // help window uses, so the shop list is one click away instead of a click on the board.
    const closeW = l.touch ? 48 : CONTROL_BOX_W;
    const closeH = l.touch ? 48 : CONTROL_BOX_H;
    const close: Rect = {
      x: isRtl() ? name.x : name.x + name.w - closeW,
      y: name.y + Math.floor((name.h - closeH) / 2),
      w: closeW,
      h: closeH,
    };
    cy += name.h;
    // The branch name gets its own 18 px row under the title so the title no longer overflows; it
    // exists only once the tower has picked a branch, so the pane grows by 18 px exactly when it does.
    const branch: Rect | null = tower.branch !== null ? { x: x + 6, y: cy, w: w - 12, h: 18 } : null;
    if (branch) cy += 18;
    const stats: Rect = { x: x + 6, y: cy, w: w - 12, h: 18 };
    cy += 18;
    const routeRow: Rect = { x: x + 6, y: cy, w: w - 12, h: 18 };
    cy += 18 + 4;

    // An AA standing in a cluster states the connection, not a number (docs/SYNERGIES.md §6).
    const cluster = tower.kind === 'aa' ? synergyLayout(s).clusterOf.get(tower.id) : undefined;
    const inCluster = cluster !== undefined && cluster.members.length >= AA_MIN_CLUSTER;
    // A spotted tower states the range it gained; an AA in a cluster states the connection. A tower
    // that is both gets one line, not two (docs/SYNERGIES.md §9).
    const spotted = synergyLayout(s).spotterSources.get(tower.id);
    const spottedRange = spotted !== undefined && spotted.length > 0 ? synergyRange(s, tower) : null;
    const synced = inCluster || spottedRange !== null
      ? {
          rect: { x: x + 6, y: cy, w: w - 12, h: 18 },
          count: inCluster ? cluster.members.length : 0,
          range: spottedRange,
        }
      : null;
    if (synced) cy += 18;

    // Walls and the repair tower never target, so they have no target-mode row.
    const target: Rect | null = tower.kind === 'wall' || tower.kind === 'repair' ? null : { x: innerX, y: cy, w: innerW, h: buttonH };
    if (target) cy += buttonH + 4;

    const cost = upgradeCost(tower);
    let upgrade: Rect | null = null;
    if (cost !== null && (tower.tier !== 2 || !hasBranches(tower.kind))) {
      upgrade = { x: innerX, y: cy, w: innerW, h: buttonH };
      cy += buttonH + 4;
    }

    const branches: BranchButton[] = [];
    if (tower.tier === 2 && hasBranches(tower.kind)) {
      const gap = 4;
      const list: readonly Branch[] = tower.kind === 'wall' || tower.kind === 'cursor' ? BRANCHES : BRANCHES.slice(0, 2);
      if (list.length > 2) {
        // A three-branch tower (wall, cursor) stacks its choices vertically — one full-width button
        // per row — so a long branch name shrinks to fit instead of overprinting its neighbour.
        for (const branch of list) {
          branches.push({
            branch,
            label: branchButtonLabel(tower.kind, branch, innerW),
            rect: { x: innerX, y: cy, w: innerW, h: buttonH },
          });
          cy += buttonH + 4;
        }
      } else {
        const bw = Math.floor((innerW - gap * (list.length - 1)) / list.length);
        list.forEach((branch, i) => {
          const x = innerX + i * (bw + gap);
          const w = i === list.length - 1 ? innerX + innerW - x : bw;
          branches.push({ branch, label: branchName(tower.kind, branch), rect: { x, y: cy, w, h: buttonH } });
        });
        cy += buttonH + 4;
      }
    }

    // A tower with hit points gains a Repair button above Sell. The action is refused at full health
    // and while a repair runs, but the row always exists so its disabled reason shows.
    const repair: Rect | null = tower.maxHp > 0 ? { x: innerX, y: cy, w: innerW, h: buttonH } : null;
    if (repair) cy += buttonH + 4;

    const sell: Rect = { x: innerX, y: cy, w: innerW, h: buttonH };
    cy += buttonH;
    const box: Rect = { x, y: boxTop, w, h: cy - boxTop + 6 };
    detail = { box, name, close, branch, stats, route: routeRow, synced, target, upgrade, branches, repair, sell };
    cy = box.y + box.h + 6;
  }

  let map: MapRow | null = null;
  if (canCycleLevel(s)) {
    const row: Rect = { x, y: cy, w, h: mapH };
    const nextW = l.touch ? 72 : 44;
    const next: Rect = { x: row.x + row.w - nextW, y: row.y + 1, w: nextW, h: mapH - 2 };
    map = { row, next };
    cy += mapH + 6;
  }

  const wave: Rect = { x, y: cy, w, h: waveH };
  cy += waveH + 6;
  const size = Math.max(48, Math.floor(w * 0.26));
  const speed = l.touch ? { x: x + w - size, y: cy, w: size, h: autoH } : null;
  const pause = speed ? { ...speed, x: speed.x - size - 4 } : null;
  const autoWave: Rect = { x: x + 4, y: cy, w: pause ? pause.x - x - 8 : w - 8, h: autoH };

  return { integrity, salvage, route, detail, towers, wave, autoWave, pause, speed, map };
}

// Compact only the readouts and padding. Four stacked touch actions still need their
// full hit areas during a long wave preview, even with both a combo and a buff active.
const regularSpacing = { pad: 6, line: 18, gap: 6 };
const compactSpacing = { pad: 2, line: 16, gap: 3 };
type Spacing = typeof regularSpacing;

/** The surge theme's enemy icon, drawn at the leading edge of the preview row. */
export const SURGE_ICON_PX = 14;

function pct(fraction: number): number {
  return Math.round(fraction * 100);
}

/**
 * The right column: NEXT WAVE, KILLS, POINTER (the pointer's full home), then GLOBAL UPGRADES with
 * its Restore and Upgrades rows. Sections stack by measured height, so rows can be added to any
 * section later without re-measuring the others.
 */
export function computeRightPanel(l: Layout, s: RunState): RightPanelLayout {
  const pad = 6;
  const x = l.rightPanel.x + pad;
  const w = l.rightPanel.w - pad * 2;
  let y = l.rightPanel.y + pad;
  const spacing = l.touch && l.rightPanel.h < 660 ? compactSpacing : regularSpacing;
  const infoSectionHeight = (rows: number) => 2 * spacing.pad + (rows + 1) * spacing.line;

  // The combo readout floats above the first section while the multiplier is above x1.
  if (comboMultiplier(s.pointer) > 1) y += 20;

  const wave = s.wave + 1;
  const def = waveDef(wave);
  const composition = def ? def.groups.map((grp) => t('hud.compositionEntry', { count: grp.count, kind: enemyName(grp.kind) })) : [];
  const mods = waveModifiers(wave);
  if (mods.length > 0) composition.unshift(t('hud.compositionMods', { modifiers: mods.map((m) => modifierName(m)).join(' + ') }));
  // Name the type boss ahead of time so its first appearance is telegraphed before it spawns.
  const typeBoss = typeBossKindForWave(wave);
  if (typeBoss) composition.unshift(t('hud.compositionBoss', { name: enemyName(typeBoss) }));

  // A surge wave announces its theme one wave ahead (docs/THEMED-WAVES.md "The announcement"): the
  // row carries the theme's name and its enemy icon is drawn at that row's leading edge.
  const surge = nextWaveSurge(s);
  if (surge) composition.unshift(t('hud.surge.preview', { theme: enemyName(surge.creep) }));

  const nextWave: InfoSection = {
    rect: { x, y, w, h: infoSectionHeight(composition.length) },
    title: t('hud.nextWaveTitle'),
    rows: composition,
    icon: surge ? { kind: surge.creep, row: 0 } : null,
  };
  y += nextWave.rect.h + spacing.gap;

  const kills: InfoSection = {
    rect: { x, y, w, h: infoSectionHeight(3) },
    title: t('hud.killsTitle'),
    rows: [
      t('hud.killsByTower', { count: s.economy.kills.tower }),
      t('hud.killsByPointer', { count: s.economy.kills.pointer }),
      t('hud.killsPointerBonus', { bonus: POINTER_KILL_BONUS }),
    ],
  };
  y += kills.rect.h + spacing.gap;

  const pointer = computePointerSection(s, x, y, w, !!l.touch, spacing);
  y += pointer.rect.h + spacing.gap;

  const linkH = l.touch ? 48 : spacing.line;
  const rowY = (i: number): number => y + spacing.pad + spacing.line + i * linkH;
  // A live System Tray buff adds a third, non-clickable row under the two links.
  const buff = buffRowText(s);
  const globalRows = [t('hud.restoreRow', { rp: formatNumber(s.rp) }), upgradesRowText(s)];
  if (buff) globalRows.push(buff);
  const globalUpgrades: GlobalUpgradesSection = {
    rect: { x, y, w, h: infoSectionHeight(globalRows.length) + 2 * (linkH - spacing.line) },
    title: t('hud.globalUpgradesTitle'),
    rows: globalRows,
    restore: { x: x + 2, y: rowY(0), w: w - 4, h: linkH },
    upgrades: { x: x + 2, y: rowY(1), w: w - 4, h: linkH },
    buff: buff ? { x: x + 2, y: rowY(2), w: w - 4, h: spacing.line } : null,
  };

  return { nextWave, kills, pointer, globalUpgrades, spacing };
}

/** Split a row at its ` · ` separators so no line is wider than `maxWidth`; never breaks a part. */
export function wrapRowText(text: string, maxWidth: number, size: number): string[] {
  if (Math.ceil(textWidth(text, size)) <= maxWidth) return [text];
  const parts = text.split(' · ');
  const out: string[] = [];
  let current = '';
  for (const part of parts) {
    const next = current === '' ? part : current + ' · ' + part;
    if (current !== '' && Math.ceil(textWidth(next, size)) > maxWidth) {
      out.push(current);
      current = part;
    } else {
      current = next;
    }
  }
  if (current !== '') out.push(current);
  return out;
}

function computePointerSection(s: RunState, x: number, y: number, w: number, touch: boolean, spacing: Spacing): PointerSection {
  const name = pointerName(s.pointer.stage);
  const dmg = fmtClickDamage(clickDamage(s.pointer));
  const stage = s.pointer.stage;
  const overclock =
    stage >= 2 ? t('hud.pointerOverclock', { level: s.pointer.clickLevel, ceiling: overclockCeiling(s.wave, overclockCap(s)) }) : t('hud.pointerOverclockNone');
  const crit = t('hud.pointerCrit', {
    crit: pct(critChance(false, false)),
    mark: pct(critChance(true, false)),
    weak: pct(critChance(false, true)),
  });

  // The right column is 156 px wide: the crit line is too long to fit on one row, so every row is
  // wrapped at its separators rather than clipped or shrunk.
  const rowWidth = w - 12 - 4;
  const rows = [t('hud.pointerNameClick', { name, damage: dmg }), overclock, crit].flatMap((text) =>
    wrapRowText(text, rowWidth, FONT_SIZE.body),
  );

  const hasOverride = stage >= 2;
  const innerX = x + 4;
  const innerW = w - 8;
  const upgradeH = touch ? 48 : 24;
  const overrideH = touch ? 48 : 22;
  const h =
    spacing.pad + spacing.line + rows.length * spacing.line + upgradeH + (hasOverride ? overrideH : 0) + spacing.pad;
  const rect: Rect = { x, y, w, h };

  const rowRects = rows.map((text, i) => ({
    rect: { x: x + 6, y: y + spacing.pad + spacing.line + i * spacing.line, w: w - 12, h: spacing.line },
    text,
  }));

  const upgradeY = y + spacing.pad + spacing.line + rows.length * spacing.line;
  const upgrade: Rect = { x: innerX, y: upgradeY, w: innerW, h: upgradeH };
  const override: Rect | null = hasOverride ? { x: innerX, y: upgradeY + upgradeH, w: innerW, h: overrideH } : null;

  const state = pointerUpgradeState(s.wave, overclockCap(s), s.pointer);
  const cost = state.cost;
  const upgradeEnabled = state.block === null && cost !== null && canAfford(s.economy, cost);
  const upgradeText = cost === null ? t('hud.maxLevel') : t('hud.pointerUpgrade', { cost: formatNumber(cost) });

  return { rect, rows: rowRects, upgrade, upgradeText, upgradeEnabled, override };
}

/**
 * The build-palette tower button under a point, regardless of whether it is currently affordable.
 * Returns null when a placed tower is selected for inspection (the palette is replaced by detail),
 * so the tooltip does not report a tower button that is not on screen.
 */
export function paletteTowerAt(l: Layout, s: RunState, px: number, py: number): TowerKind | null {
  if (!pointInRect(l.leftPanel, px, py) || selectedTower(s)) return null;
  const h = computeHud(l, s);
  for (const t of h.towers) {
    if (pointInRect(t.rect, px, py)) return t.kind;
  }
  return null;
}

export interface HudControlHit {
  action: HudAction;
  enabled: boolean;
}

/**
 * The HUD control under a point, hit-tested whether or not it is currently clickable. Tooltips use
 * this so a disabled control can still explain why it is disabled; `hudButtonAt` filters it down to
 * the clickable set.
 */
export function hudControlAt(l: Layout, s: RunState, px: number, py: number): HudControlHit | null {
  // Board motion is the common case. Don't lay out either panel for it.
  if (pointInRect(l.rightPanel, px, py)) {
    const right = computeRightPanel(l, s);
    if (pointInRect(right.pointer.upgrade, px, py)) {
      return { action: 'pointer', enabled: right.pointer.upgradeEnabled };
    }
    if (right.pointer.override && pointInRect(right.pointer.override, px, py)) {
      return { action: 'override', enabled: true };
    }
    if (pointInRect(right.globalUpgrades.upgrades, px, py)) return { action: 'upgrades', enabled: true };
    if (right.globalUpgrades.buff && pointInRect(right.globalUpgrades.buff, px, py)) return null;
    if (pointInRect(right.globalUpgrades.restore, px, py)) return { action: 'restore', enabled: true };
    return null;
  }
  if (!pointInRect(l.leftPanel, px, py)) return null;
  const h = computeHud(l, s);
  const frozen = noBuildActive(s);
  const tower = selectedTower(s);
  if (h.detail && tower) {
    if (pointInRect(h.detail.close, px, py)) return { action: 'closeTower', enabled: true };
    const upgradePrice = upgradeCost(tower);
    const affordable = upgradePrice !== null && canAfford(s.economy, upgradePrice);
    if (h.detail.target && pointInRect(h.detail.target, px, py)) {
      return { action: 'target', enabled: !frozen && TOWER_STATS[tower.kind].targetLock === null && tower.kind !== 'cursor' };
    }
    if (h.detail.upgrade && pointInRect(h.detail.upgrade, px, py)) return { action: 'upgrade', enabled: !frozen && affordable };
    for (const b of h.detail.branches) {
      if (pointInRect(b.rect, px, py)) {
        const action = b.branch === BRANCHES[0] ? 'branchA' : b.branch === BRANCHES[1] ? 'branchB' : 'branchC';
        return { action, enabled: !frozen && affordable };
      }
    }
    if (h.detail.repair && pointInRect(h.detail.repair, px, py)) {
      const repairing = isRepairing(tower, s.clock);
      const full = repairHpToRestore(tower) <= 0;
      const affordableRepair = canAfford(s.economy, repairCost(tower));
      return { action: 'repairTower', enabled: !frozen && !repairing && !full && affordableRepair };
    }
    if (pointInRect(h.detail.sell, px, py)) return { action: 'sell', enabled: !frozen };
  } else {
    for (const t of h.towers) {
      if (pointInRect(t.rect, px, py)) {
        return { action: t.kind, enabled: !frozen && towerUnlocked(s, t.kind) && canAfford(s.economy, towerCost(s, t.kind)) };
      }
    }
  }

  if (h.map && pointInRect(h.map.next, px, py)) return { action: 'map', enabled: true };

  if (s.phase === 'build' || s.phase === 'wave') {
    if (h.pause && pointInRect(h.pause, px, py)) return { action: 'pause', enabled: true };
    if (h.speed && pointInRect(h.speed, px, py)) return { action: 'speed', enabled: maxSpeed(s) > 1 };
    if (pointInRect(h.wave, px, py)) return { action: 'wave', enabled: !isFinalWave(s) };
    if (pointInRect(h.autoWave, px, py)) return { action: 'auto', enabled: true };
  }

  return null;
}

export function hudButtonAt(l: Layout, s: RunState, px: number, py: number): HudAction | null {
  const hit = hudControlAt(l, s, px, py);
  return hit && hit.enabled ? hit.action : null;
}

export function modalRect(l: Layout): Rect {
  const w = 300;
  const h = l.touch ? 154 : 132;
  return {
    x: l.client.x + Math.floor((l.client.w - w) / 2),
    y: l.client.y + Math.floor((l.client.h - h) / 2),
    w,
    h,
  };
}

function restartRect(m: Rect, touch = false): Rect {
  const w = 128;
  const h = touch ? 48 : 26;
  return { x: m.x + Math.floor((m.w - w) / 2), y: m.y + m.h - h - 10, w, h };
}

/** The defeat modal message: the wave the lane broke, then what was banked (or that cheats record nothing). */
export function defeatMessage(s: RunState): string {
  const broke = t('hud.gameOverMessage', { wave: s.wave });
  const banked = s.cheatsUsed ? t('shell.notice.cheats') : t('dlg.restore.payout', { points: s.defeatGained });
  return `${broke}\n${banked}`;
}

export function modalMenuAt(l: Layout, s: RunState, px: number, py: number): boolean {
  if (s.phase !== 'halted') return false;
  return pointInRect(restartRect(modalRect(l), l.touch), px, py);
}

export function victoryModalRect(l: Layout): Rect {
  const w = 320;
  const h = l.touch ? 194 : 172;
  return {
    x: l.client.x + Math.floor((l.client.w - w) / 2),
    y: l.client.y + Math.floor((l.client.h - h) / 2),
    w,
    h,
  };
}

/**
 * Top edge of the end-of-run message block. The message is top-anchored and starts under the title
 * bar; it used to be centre-anchored, which made a four-line victory message grow upward into the bar.
 */
export function modalMessageTop(m: Rect): number {
  return m.y + 2 + 20 + 6;
}

export interface VictoryButtons {
  endless: Rect;
  restart: Rect;
}

export function victoryButtons(m: Rect, touch = false): VictoryButtons {
  const bh = touch ? 48 : 26;
  const pad = 10;
  const gap = 6;
  const restartW = 142;
  const endlessW = 92;
  const y = m.y + m.h - bh - pad;
  const restart: Rect = { x: m.x + m.w - pad - restartW, y, w: restartW, h: bh };
  const endless: Rect = { x: restart.x - gap - endlessW, y, w: endlessW, h: bh };
  return { endless, restart };
}

export type VictoryAction = 'endless' | 'restart';

export function victoryButtonAt(l: Layout, s: RunState, px: number, py: number): VictoryAction | null {
  if (s.phase !== 'victory') return null;
  const b = victoryButtons(victoryModalRect(l), l.touch);
  if (s.daily === null && pointInRect(b.endless, px, py)) return 'endless';
  if (pointInRect(b.restart, px, py)) return 'restart';
  return null;
}

/** The status-bar hint while the context-help mode is on (docs/CONTEXT-HELP.md). */
export const CONTEXT_HELP_HINT = t('status.contextHelp');

function hintFor(s: RunState): string {
  if (s.selected) return t('status.placeTower', { name: towerName(s.selected) });
  if (selectedTower(s)) return t('status.inspectTower');
  switch (s.phase) {
    case 'build':
      return s.towers.length === 0 ? t('status.pickTower') : t('status.startWave');
    case 'wave':
      return s.calledEarly
        ? t('status.shoot')
        : t('status.callEarly');
    case 'halted':
      return t('status.laneBroke');
    case 'victory':
      return t('status.victory');
  }
}

function makeText(text: string, bold = false): Text {
  return new Text({
    text,
    style: { fontFamily: FONT, fontSize: FONT_SIZE.body, fill: PAL.text, fontWeight: bold ? 'bold' : 'normal' },
  });
}

export class HudView {
  readonly root = new Container();
  private readonly g = new Graphics();
  private readonly palette = new Graphics();
  private paletteKey = '';
  private readonly paletteCosts = new Array<number>(TOWER_KINDS.length);
  private readonly modalG = new Graphics();
  private readonly checks = new Container();
  readonly checkSprites: Sprite[] = [];
  private checkIndex = 0;

  private readonly statusHint = makeText('');
  private readonly statusWave = makeText('');
  private readonly touchSpeed = makeText('', true);
  private readonly statusSpeed = makeText('');
  private readonly statusPerf: Text = makeText('');
  private readonly statusPaused = makeText('', true);
  private readonly cheatMarker = makeText('');
  private readonly integrity = makeText('');
  private readonly salvage = makeText('');
  private readonly route = makeText('');
  private readonly towerName = makeText('', true);
  private readonly towerBranch = makeText('');
  private readonly towerStats = makeText('');
  private readonly towerRoute = makeText('');
  private readonly towerSynced = makeText('');
  private readonly upgradeButton = makeText('');
  private readonly branchButtons: Text[] = [makeText(''), makeText(''), makeText('')];
  private readonly repairButton = makeText('');
  private readonly sellButton = makeText('');
  private readonly targetButton = makeText('');
  private readonly targetValue = makeText('');
  private notice = '';
  private noticeUntilTick = 0;
  private lastTick = 0;
  private readonly pointerButton = makeText('');
  private readonly pointerOverrideButton = makeText('');
  private readonly towerButtons: Text[];
  private readonly waveButton = makeText('', true);
  private readonly autoWaveButton = makeText('');
  private readonly mapLabel = makeText('');
  private readonly mapNext = makeText('');
  private readonly modalTitle = makeText('', true);
  private readonly modalMessage = makeText('');
  private readonly modalMenu = makeText(t('hud.mainMenu'));
  private readonly modalButton2 = makeText('');
  private readonly nextWaveTitle = makeText(t('hud.nextWaveTitle'), true);
  private readonly nextWaveRows: Text[] = [makeText(''), makeText(''), makeText(''), makeText(''), makeText('')];
  private readonly killsTitle = makeText(t('hud.killsTitle'), true);
  private readonly killsRows: Text[] = [makeText(''), makeText(''), makeText('')];
  private readonly comboText = makeText('', true);
  private readonly surgeIcon = new Sprite();
  private readonly pointerTitle = makeText(t('hud.pointerTitle'), true);
  private readonly pointerRows: Text[] = [makeText(''), makeText(''), makeText(''), makeText(''), makeText(''), makeText('')];
  private readonly globalTitle = makeText(t('hud.globalUpgradesTitle'), true);
  private readonly globalRows: Text[] = [makeText(''), makeText(''), makeText('')];

  constructor() {
    this.statusPerf.anchor.set(1, 0.5);
    this.towerButtons = TOWER_KINDS.map(() => makeText(''));
    this.root.addChild(this.g, this.palette, this.checks);
    this.surgeIcon.anchor.set(0.5, 0.5);
    this.surgeIcon.visible = false;
    this.root.addChild(this.surgeIcon);
    for (const t of [
      this.statusHint,
      this.statusWave,
      this.touchSpeed,
      this.statusSpeed,
      this.statusPerf,
      this.statusPaused,
      this.cheatMarker,
      this.integrity,
      this.salvage,
      this.route,
      this.towerName,
      this.towerBranch,
      this.towerStats,
      this.towerRoute,
      this.towerSynced,
      this.upgradeButton,
      ...this.branchButtons,
      this.repairButton,
      this.sellButton,
      this.targetButton,
      this.targetValue,
      this.pointerButton,
      this.pointerOverrideButton,
      ...this.towerButtons,
      this.waveButton,
      this.autoWaveButton,
      this.mapLabel,
      this.mapNext,
      this.nextWaveTitle,
      ...this.nextWaveRows,
      this.killsTitle,
      ...this.killsRows,
      this.pointerTitle,
      ...this.pointerRows,
      this.globalTitle,
      ...this.globalRows,
      this.comboText,
    ]) {
      t.anchor.set(0, 0.5);
      this.root.addChild(t);
    }
    for (const t of this.branchButtons) t.anchor.set(0.5, 0.5);
    this.targetValue.anchor.set(1, 0.5);
    this.salvage.anchor.set(1, 0.5);
    this.integrity.style.fontSize = READOUT_FONT_SIZE;
    this.salvage.style.fontSize = READOUT_FONT_SIZE;
    this.mapNext.anchor.set(0.5, 0.5);
    this.root.addChild(this.modalG);
    for (const t of [this.modalTitle, this.modalMenu, this.modalButton2]) {
      t.anchor.set(0, 0.5);
      this.root.addChild(t);
    }
    // The message block is top-anchored: it is one line on a game over and four on a victory, so a
    // centred anchor grew upward into the title bar as soon as the second line arrived.
    this.modalMessage.anchor.set(0, 0);
    this.root.addChild(this.modalMessage);
    this.modalTitle.style.fill = PAL.titleInverse;
    this.modalMenu.anchor.set(0.5, 0.5);
    this.modalButton2.anchor.set(0.5, 0.5);
    this.comboText.style.fill = SKIN.textColor('accent');
    this.statusPaused.style.fill = SKIN.textColor('accent');
    this.cheatMarker.style.fill = PAL.danger;
  }

  showNotice(message: string, ticks = NOTICE_TICKS): void {
    this.notice = message;
    this.noticeUntilTick = this.lastTick + ticks;
  }

  /** The pooled tick sprite for the `index`-th checkbox, grown on demand. */
  private checkSprite(index: number): Sprite {
    let s = this.checkSprites[index];
    if (!s) {
      s = new Sprite();
      s.anchor.set(0.5, 0.5);
      this.checkSprites.push(s);
      this.checks.addChild(s);
    }
    s.visible = true;
    return s;
  }

  /** A checkbox drawn by the shared chrome primitive (docs/THEMES-2.md). */
  private drawCheckbox(g: Graphics, r: Rect, checked: boolean): void {
    drawCheckbox(g, r, { check: checked, mark: checked ? this.checkSprite(this.checkIndex++) : undefined });
  }

  draw(s: RunState, l: Layout, hoverHud: HudAction | null, perf: HudPerf | null = null, helpMode = false, px = -1, py = -1): void {
    const g = this.g;
    g.clear();
    this.checkIndex = 0;

    // Status bar text.
    const sp = l.statusPanes;
    this.lastTick = s.tick;
    if (this.notice !== '' && s.tick >= this.noticeUntilTick) this.notice = '';

    // A small sunken CHEATS chip sits on the far side of the hint pane while a cheat is active.
    if (s.cheatsUsed) {
      const cr: Rect = {
        x: isRtl() ? sp.left.x + 4 : sp.left.x + sp.left.w - 64 - 4,
        y: sp.left.y + 2,
        w: 64,
        h: sp.left.h - 4,
      };
      SKIN.surface(g, cr, 'sunken');
      this.cheatMarker.text = t('hud.cheats');
      const cp = textX(cr, 'start');
      this.cheatMarker.anchor.x = cp.anchor;
      this.cheatMarker.position.set(cp.x, cr.y + Math.floor(cr.h / 2));
    } else {
      this.cheatMarker.text = '';
    }

    // A paused run shows a sunken PAUSED box and keeps the speed readout; otherwise the hint shows.
    if (s.paused) {
      const pr: Rect = {
        x: isRtl() ? sp.left.x + sp.left.w - 4 - 64 : sp.left.x + 4,
        y: sp.left.y + 2,
        w: 64,
        h: sp.left.h - 4,
      };
      SKIN.surface(g, pr, 'sunken');
      this.statusPaused.text = t('hud.paused');
      const pp = textX(pr, 'start');
      this.statusPaused.anchor.x = pp.anchor;
      this.statusPaused.position.set(pp.x, pr.y + Math.floor(pr.h / 2));
      this.statusHint.text = '';
    } else {
      this.statusPaused.text = '';
      this.statusHint.text = helpMode
        ? CONTEXT_HELP_HINT
        : this.notice || autoWaveStatus(s) || (noBuildActive(s) ? NO_BUILD_MESSAGE : hintFor(s));
      const hp = textX(sp.left, 'start', 4);
      this.statusHint.anchor.x = hp.anchor;
      this.statusHint.position.set(hp.x, sp.left.y + Math.floor(sp.left.h / 2));
    }

    this.statusWave.text = waveLabel(s);
    const wp = textX(sp.middle, 'start', 4);
    this.statusWave.anchor.x = wp.anchor;
    this.statusWave.position.set(wp.x, sp.middle.y + Math.floor(sp.middle.h / 2));
    this.statusSpeed.text = speedStatusText(s.speed);
    this.statusPerf.text = statusPerfText(perf);
    this.statusPerf.anchor.x = isRtl() ? 0 : 1;
    this.statusPerf.position.set(
      isRtl() ? sp.middle.x + sp.middle.w + 6 : sp.middle.x - 6,
      sp.middle.y + Math.floor(sp.middle.h / 2),
    );
    const spP = textX(sp.speed, 'start', 4);
    this.statusSpeed.anchor.x = spP.anchor;
    this.statusSpeed.position.set(spP.x, sp.speed.y + Math.floor(sp.speed.h / 2));

    // Toolbar.
    const h = computeHud(l, s);

    SKIN.surface(g, h.integrity, 'sunken');
    this.integrity.text = t('hud.integrity', { current: s.integrity, max: STARTING_INTEGRITY });
    const ip = textX(h.integrity, 'start');
    this.integrity.anchor.x = ip.anchor;
    this.integrity.position.set(ip.x, h.integrity.y + Math.floor(h.integrity.h / 2));

    SKIN.surface(g, h.salvage, 'sunken');
    this.salvage.text = salvageReadoutText(s);
    this.salvage.position.set(h.salvage.x + h.salvage.w - 6, h.salvage.y + Math.floor(h.salvage.h / 2));

    this.drawTowerControls(s, h, hoverHud);

    if (h.route) {
      this.route.text = t('hud.route', { count: viewRoutes(s)[0].length });
      const rp = textX(h.route, 'start');
      this.route.anchor.x = rp.anchor;
      this.route.position.set(rp.x, h.route.y + Math.floor(h.route.h / 2));
    } else {
      this.route.text = '';
    }

    if (h.map) {
      const name = s.level.name;
      const mapLabel = (name: string) => l.touch ? name : t('hud.mapLabel', { name });
      drawButton(g, h.map.next, true, hoverHud === 'map');
      this.mapNext.text = t('hud.mapNext');
      this.mapNext.style.fill = PAL.text;
      this.mapNext.position.set(h.map.next.x + h.map.next.w / 2, h.map.next.y + Math.floor(h.map.next.h / 2));
      // The label shares its row with the Next button. A name too wide for the space left of the
      // button is cut and ends in an ellipsis, so it never runs under the button.
      const labelMaxW = h.map.row.w - h.map.next.w - 10;
      let shown = name;
      let label = mapLabel(name);
      while (shown.length > 1 && textWidth(label, FONT_SIZE.body) > labelMaxW) {
        shown = shown.slice(0, -1).trimEnd();
        label = mapLabel(shown + '…');
      }
      this.mapLabel.text = label;
      const mp = textX(h.map.row, 'start');
      this.mapLabel.anchor.x = mp.anchor;
      this.mapLabel.position.set(mp.x, h.map.row.y + Math.floor(h.map.row.h / 2));
    } else {
      this.mapLabel.text = '';
      this.mapNext.text = '';
    }

    this.touchSpeed.visible = false;
    if (s.phase === 'build' || s.phase === 'wave') {
      if (h.pause && h.speed) {
        drawButton(g, h.pause, true, hoverHud === 'pause');
        const cx = h.pause.x + Math.floor(h.pause.w / 2);
        const cy = h.pause.y + Math.floor(h.pause.h / 2);
        if (s.paused) g.poly([cx - 6, cy - 9, cx + 9, cy, cx - 6, cy + 9]).fill(PAL.text);
        else g.rect(cx - 7, cy - 8, 5, 16).rect(cx + 2, cy - 8, 5, 16).fill(PAL.text);
        const canSpeed = maxSpeed(s) > 1;
        drawButton(g, h.speed, canSpeed, hoverHud === 'speed');
        this.touchSpeed.visible = true;
        this.touchSpeed.text = speedStatusText(s.speed);
        this.touchSpeed.style.fill = canSpeed ? PAL.text : disabledControlInk();
        this.touchSpeed.anchor.set(0.5);
        this.touchSpeed.position.set(h.speed.x + h.speed.w / 2, h.speed.y + h.speed.h / 2);
      }
      const enabled = !isFinalWave(s);
      drawButton(g, h.wave, enabled, hoverHud === 'wave');
      this.waveButton.text =
        s.phase === 'build'
          ? t('hud.startWave', { wave: s.wave + 1 })
          : t('hud.callWave', { wave: s.wave + 1, bonus: earlyCallBonus(s.waveTick, s.wave + 1) });
      this.waveButton.style.fill = enabled ? PAL.text : disabledControlInk();
      const wv = textX(h.wave, 'start');
      this.waveButton.anchor.x = wv.anchor;
      this.waveButton.position.set(wv.x, h.wave.y + Math.floor(h.wave.h / 2));

      this.drawCheckbox(g, h.autoWave, s.autoWave);
      this.autoWaveButton.text = t('hud.auto');
      this.autoWaveButton.style.fill = PAL.text;
      const aw = textX(h.autoWave, 'start', 20);
      this.autoWaveButton.anchor.x = aw.anchor;
      this.autoWaveButton.position.set(aw.x, h.autoWave.y + Math.floor(h.autoWave.h / 2));
    } else {
      this.waveButton.text = '';
      this.autoWaveButton.text = '';
    }

    this.drawRightPanel(s, l, hoverHud);

    // End-of-run modal.
    this.modalG.clear();
    if (s.phase === 'halted' || s.phase === 'victory') {
      this.drawModal(s, l, px, py);
    } else {
      this.modalTitle.text = '';
      this.modalMessage.text = '';
      this.modalMenu.text = '';
      this.modalButton2.text = '';
    }

    for (let i = this.checkIndex; i < this.checkSprites.length; i++) this.checkSprites[i].visible = false;
  }

  private drawTowerControls(s: RunState, h: HudLayout, hoverHud: HudAction | null): void {
    const g = this.g;
    const frozen = noBuildActive(s);
    const tower = selectedTower(s);

    this.palette.visible = !h.detail;
    if (h.detail && tower) {
      this.paletteKey = '';
      const d = h.detail;
      for (const text of this.towerButtons) text.visible = false;

      SKIN.surface(g, d.box, 'raised');

      this.towerName.visible = true;
      this.towerBranch.visible = d.branch !== null;
      this.towerStats.visible = true;
      this.towerRoute.visible = true;
      this.upgradeButton.visible = true;
      this.sellButton.visible = true;
      this.repairButton.visible = d.repair !== null;
      this.targetButton.visible = d.target !== null;
      this.targetValue.visible = d.target !== null;
      for (const text of this.branchButtons) text.visible = true;

      this.towerName.text = t('hud.towerName', { name: towerName(tower.kind), tier: tower.tier }) + (isOffline(tower) ? t('hud.towerOffline') : '');
      this.towerName.scale.x = Math.min(1, (d.name.w - d.close.w - 8) / Math.max(1, textWidth(this.towerName.text, FONT_SIZE.body, { bold: true })));
      const tn = textX(d.name, 'start');
      this.towerName.anchor.x = tn.anchor;
      this.towerName.position.set(tn.x, d.name.y + Math.floor(d.name.h / 2));

      if (d.branch) {
        this.towerBranch.text = t('hud.towerBranch', { branch: branchName(tower.kind, tower.branch!) });
        const tb = textX(d.branch, 'start');
        this.towerBranch.anchor.x = tb.anchor;
        this.towerBranch.position.set(tb.x, d.branch.y + Math.floor(d.branch.h / 2));
      } else {
        this.towerBranch.text = '';
      }

      // The detail pane's close box: a raised Win95 box with the same X glyph the help window uses.
      SKIN.push(g, d.close, 'normal');
      const ccx = d.close.x + Math.floor(d.close.w / 2);
      const ccy = d.close.y + Math.floor(d.close.h / 2);
      g.moveTo(ccx - 4, ccy - 4).lineTo(ccx + 4, ccy + 4).stroke({ width: 1, color: PAL.text });
      g.moveTo(ccx + 4, ccy - 4).lineTo(ccx - 4, ccy + 4).stroke({ width: 1, color: PAL.text });

      if (tower.kind === 'wall') {
        this.towerStats.text = tower.branch === null ? t('hud.wallHp', { hp: Math.ceil(tower.hp) }) : t('hud.wallHpMax', { hp: Math.ceil(tower.hp), max: tower.maxHp });
      } else if (tower.kind === 'cursor') {
        if (tower.tier >= 3 && tower.branch === BRANCHES[2]) {
          this.towerStats.text = cursorMaintenanceStatus(s, tower) ?? t('hud.idle');
        } else {
          const rate = cursorClickRate(tower);
          const radius = cursorRadius(tower);
          const dmg = cursorClickDamage(tower, clickDamage(s.pointer), pointerDamageMult(s));
          this.towerStats.text = t('hud.cursorStats', { rate: rate.toFixed(1), damage: fmtClickDamage(dmg), radius: radius.toFixed(1) });
        }
      } else if (tower.kind === 'repair') {
        const heal = repairHealRate(tower);
        const radius = repairRadius(tower);
        const healed = repairHealingCount(s.towers, tower, s.clock);
        this.towerStats.text = t('hud.repairStats', { heal: heal.toFixed(1), radius: radius.toFixed(1), count: healed });
      } else {
        const st = effectiveStats(tower);
        const damage = st.damage * tower.auraDamage;
        const range = synergyRange(s, tower, st);
        this.towerStats.text = t('hud.combatStats', { damage: damage.toFixed(1), range: range.toFixed(1) });
      }
      const ts = textX(d.stats, 'start');
      // Maintenance includes a localized tower name and a percentage in a fixed-width row.
      this.towerStats.scale.x = tower.kind === 'cursor'
        ? Math.min(1, (d.stats.w - 12) / Math.max(1, textWidth(this.towerStats.text, FONT_SIZE.body)))
        : 1;
      this.towerStats.anchor.x = ts.anchor;
      this.towerStats.position.set(ts.x, d.stats.y + Math.floor(d.stats.h / 2));

      this.towerRoute.text = t('hud.route', { count: viewRoutes(s)[0].length });
      const tr = textX(d.route, 'start');
      this.towerRoute.anchor.x = tr.anchor;
      this.towerRoute.position.set(tr.x, d.route.y + Math.floor(d.route.h / 2));

      if (d.synced) {
        this.towerSynced.visible = true;
        this.towerSynced.text =
          d.synced.count > 0 && d.synced.range !== null
            ? t('hud.synergy.syncedSpotted', { count: d.synced.count, range: d.synced.range.toFixed(1) })
            : d.synced.count > 0
              ? t('hud.synergy.synced', { count: d.synced.count })
              : t('hud.synergy.spotted', { range: (d.synced.range ?? 0).toFixed(1) });
        const sc = textX(d.synced.rect, 'start');
        this.towerSynced.anchor.x = sc.anchor;
        this.towerSynced.position.set(sc.x, d.synced.rect.y + Math.floor(d.synced.rect.h / 2));
      } else {
        this.towerSynced.text = '';
        this.towerSynced.visible = false;
      }

      if (d.target) {
        const fixed = frozen || TOWER_STATS[tower.kind].targetLock !== null || tower.kind === 'cursor';
        drawButton(g, d.target, !fixed, hoverHud === 'target' && !fixed);
        this.targetButton.text = t('hud.target');
        this.targetButton.style.fill = fixed ? disabledControlInk() : PAL.text;
        const tgb = textX(d.target, 'start');
        this.targetButton.anchor.x = tgb.anchor;
        this.targetButton.position.set(tgb.x, d.target.y + Math.floor(d.target.h / 2));
        this.targetValue.text = targetModeDisplay(tower);
        this.targetValue.style.fill = fixed ? disabledControlInk() : PAL.text;
        const tgv = textX(d.target, 'end');
        this.targetValue.anchor.x = tgv.anchor;
        this.targetValue.position.set(tgv.x, d.target.y + Math.floor(d.target.h / 2));
      } else {
        this.targetButton.text = '';
        this.targetValue.text = '';
      }

      const price = upgradeCost(tower);
      if (d.upgrade && price !== null) {
        const enabled = !frozen && canAfford(s.economy, price);
        drawButton(g, d.upgrade, enabled, hoverHud === 'upgrade');
        this.upgradeButton.text = t('hud.upgrade', { cost: formatNumber(price) });
        this.upgradeButton.style.fill = enabled ? PAL.text : disabledControlInk();
        const up = textX(d.upgrade, 'start');
        this.upgradeButton.anchor.x = up.anchor;
        this.upgradeButton.position.set(up.x, d.upgrade.y + Math.floor(d.upgrade.h / 2));
      } else {
        this.upgradeButton.text = '';
      }

      for (let i = 0; i < this.branchButtons.length; i++) {
        const text = this.branchButtons[i];
        const b = d.branches[i];
        if (!b) {
          text.text = '';
          continue;
        }
        const enabled = !frozen && price !== null && canAfford(s.economy, price);
        drawButton(
          g,
          b.rect,
          enabled,
          hoverHud === (b.branch === BRANCHES[0] ? 'branchA' : b.branch === BRANCHES[1] ? 'branchB' : 'branchC'),
        );
        text.text = b.label;
        text.style.fill = enabled ? PAL.text : disabledControlInk();
        text.position.set(b.rect.x + b.rect.w / 2, b.rect.y + Math.floor(b.rect.h / 2));
      }

      if (d.repair) {
        const repairing = isRepairing(tower, s.clock);
        const hp = repairHpToRestore(tower);
        const cost = repairCost(tower);
        const enabled = !frozen && !repairing && hp > 0 && canAfford(s.economy, cost);
        drawButton(g, d.repair, enabled, hoverHud === 'repairTower');
        this.repairButton.text = repairing
          ? t('hud.repairing', { seconds: repairRemainingSeconds(tower, s.clock).toFixed(1) })
          : hp <= 0
            ? t('hud.noDamage')
            : t('hud.repair', { hp: Math.ceil(hp), cost: formatNumber(cost) });
        this.repairButton.style.fill = enabled ? PAL.text : disabledControlInk();
        const rp = textX(d.repair, 'start');
        this.repairButton.anchor.x = rp.anchor;
        this.repairButton.position.set(rp.x, d.repair.y + Math.floor(d.repair.h / 2));
      } else {
        this.repairButton.text = '';
      }

      drawButton(g, d.sell, !frozen, hoverHud === 'sell');
      this.sellButton.text = t('hud.sell', { amount: formatNumber(sellValue(tower, s.treeEffects.sellRefund)) });
      this.sellButton.style.fill = frozen ? disabledControlInk() : PAL.text;
      const sl = textX(d.sell, 'start');
      this.sellButton.anchor.x = sl.anchor;
      this.sellButton.position.set(sl.x, d.sell.y + Math.floor(d.sell.h / 2));
      return;
    }

    // The palette's bevels and labels usually survive many frames unchanged.
    // Key affordability, not the constantly changing balance.
    let enabledMask = 0;
    let pricesChanged = false;
    for (let i = 0; i < h.towers.length; i++) {
      const kind = h.towers[i].kind;
      const cost = towerCost(s, kind);
      if (this.paletteCosts[i] !== cost) pricesChanged = true;
      this.paletteCosts[i] = cost;
      if (!frozen && towerUnlocked(s, kind) && canAfford(s.economy, cost)) enabledMask |= 1 << i;
    }
    const first = h.towers[0].rect;
    const pulsing = s.onboarding && !s.placedFirstTower && s.tick % 120 < 24;
    const key = [SKIN.id, currentLocaleName(), first.x, first.y, first.w, first.h,
      enabledMask, s.selected, hoverHud, pulsing].join('|');
    if (!pricesChanged && this.paletteKey === key) return;
    this.paletteKey = key;
    this.palette.clear();
    this.towerName.text = '';
    this.towerBranch.text = '';
    this.towerStats.text = '';
    this.towerRoute.text = '';
    this.towerSynced.text = '';
    this.upgradeButton.text = '';
    this.repairButton.text = '';
    this.sellButton.text = '';
    this.targetButton.text = '';
    this.targetValue.text = '';
    this.towerName.visible = false;
    this.towerBranch.visible = false;
    this.towerStats.visible = false;
    this.towerRoute.visible = false;
    this.towerSynced.visible = false;
    this.upgradeButton.visible = false;
    this.repairButton.visible = false;
    this.sellButton.visible = false;
    this.targetButton.visible = false;
    this.targetValue.visible = false;
    for (const text of this.branchButtons) {
      text.text = '';
      text.visible = false;
    }

    for (let i = 0; i < h.towers.length; i++) {
      this.towerButtons[i].visible = true;
      const { kind, rect } = h.towers[i];
      const enabled = (enabledMask & (1 << i)) !== 0;
      const armed = s.selected === kind;
      // Onboarding: on a fresh profile the Gun button pulses every 2 s until the first placement.
      drawButton(this.palette, rect, enabled, hoverHud === kind, armed);
      if (kind === 'gun' && pulsing && enabled) {
        this.palette.rect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2).stroke({ width: 2, color: SKIN.textColor('accent') });
      }
      const btn = this.towerButtons[i];
      btn.text = t('hud.towerButton', { name: towerName(kind), cost: formatNumber(this.paletteCosts[i]) });
      const paired = rect.w < 120;
      if (paired) btn.text = btn.text.replace('  ', '\n');
      const labelW = Math.max(1, ...btn.text.split('\n').map(line => textWidth(line, FONT_SIZE.body)));
      btn.scale.set(Math.min(paired ? 1.35 : h.pause ? 1.2 : 1, (rect.w - 10) / labelW));
      btn.style.align = paired ? 'center' : 'left';
      btn.style.fill = enabled ? (armed ? SKIN.textColor('accent') : PAL.text) : disabledControlInk();
      const bp = textX(rect, paired ? 'center' : 'start');
      btn.anchor.x = bp.anchor;
      btn.position.set(bp.x, rect.y + Math.floor(rect.h / 2));
    }
  }

  private drawRightPanel(s: RunState, l: Layout, hoverHud: HudAction | null): void {
    const g = this.g;
    const rp = computeRightPanel(l, s);
    const { spacing } = rp;

    // Combo readout: visible while the multiplier is above x1, so the timer ticking down is legible.
    const mult = comboMultiplier(s.pointer);
    if (mult > 1) {
      this.comboText.text = t('hud.combo', { multiplier: mult.toFixed(1) });
      const cp = textX(rp.nextWave.rect, 'start', 2);
      this.comboText.anchor.x = cp.anchor;
      this.comboText.position.set(cp.x, rp.nextWave.rect.y - 10);
      this.comboText.visible = true;
    } else {
      this.comboText.text = '';
      this.comboText.visible = false;
    }

    // Bosses and modifiers add lines beyond the ordinary five enemy groups.
    while (this.nextWaveRows.length < rp.nextWave.rows.length) {
      const row = makeText('');
      row.anchor.set(0, 0.5);
      this.nextWaveRows.push(row);
      this.root.addChildAt(row, this.root.getChildIndex(this.nextWaveTitle) + 1);
    }
    this.drawInfoSection(g, this.nextWaveTitle, this.nextWaveRows, rp.nextWave, spacing);
    this.drawSurgeIcon(rp.nextWave, spacing);
    this.drawInfoSection(g, this.killsTitle, this.killsRows, rp.kills, spacing);

    // POINTER: the pointer's home — stage, click damage, overclock, crits, the upgrade and Override.
    SKIN.surface(g, rp.pointer.rect, 'group');
    this.pointerTitle.text = t('hud.pointerTitle');
    const pt = textX(rp.pointer.rect, 'start');
    this.pointerTitle.anchor.x = pt.anchor;
    this.pointerTitle.position.set(
      pt.x,
      rp.pointer.rect.y + spacing.pad + spacing.line / 2,
    );
    for (let i = 0; i < this.pointerRows.length; i++) {
      const row = rp.pointer.rows[i];
      if (row) {
        this.pointerRows[i].text = row.text;
        this.pointerRows[i].style.fill = PAL.text;
        const rw = textX(row.rect, 'start');
        this.pointerRows[i].anchor.x = rw.anchor;
        this.pointerRows[i].position.set(rw.x, row.rect.y + Math.floor(row.rect.h / 2));
      } else {
        this.pointerRows[i].text = '';
      }
    }
    drawButton(g, rp.pointer.upgrade, rp.pointer.upgradeEnabled, hoverHud === 'pointer');
    this.pointerButton.text = rp.pointer.upgradeText;
    this.pointerButton.style.fill = rp.pointer.upgradeEnabled ? PAL.text : disabledControlInk();
    const pb = textX(rp.pointer.upgrade, 'start');
    this.pointerButton.anchor.x = pb.anchor;
    this.pointerButton.position.set(
      pb.x,
      rp.pointer.upgrade.y + Math.floor(rp.pointer.upgrade.h / 2),
    );
    if (rp.pointer.override) {
      this.drawCheckbox(g, rp.pointer.override, s.pointer.manualOverride);
      this.pointerOverrideButton.text = t('hud.override');
      this.pointerOverrideButton.style.fill = PAL.text;
      const ov = textX(rp.pointer.override, 'start', 20);
      this.pointerOverrideButton.anchor.x = ov.anchor;
      this.pointerOverrideButton.position.set(
        ov.x,
        rp.pointer.override.y + Math.floor(rp.pointer.override.h / 2),
      );
    } else {
      this.pointerOverrideButton.text = '';
    }

    // GLOBAL UPGRADES: the Restore row and the Upgrades row, each a link to its dialog.
    this.drawInfoSection(g, this.globalTitle, this.globalRows, rp.globalUpgrades, spacing);
    if (l.touch) {
      const links = rp.globalUpgrades;
      drawButton(g, links.restore, true, hoverHud === 'restore');
      drawButton(g, links.upgrades, true, hoverHud === 'upgrades');
      this.globalRows[0].y = links.restore.y + links.restore.h / 2;
      this.globalRows[1].y = links.upgrades.y + links.upgrades.h / 2;
      if (links.buff) this.globalRows[2].y = links.buff.y + links.buff.h / 2;
    }
    this.globalRows[0].style.fill = SKIN.textColor('accent');
    this.globalRows[1].style.fill = upgradesNewCount(s) > 0 ? SKIN.textColor('accent') : PAL.text;
    this.globalRows[2].style.fill = PAL.text;
  }

  private drawInfoSection(g: Graphics, title: Text, rows: Text[], section: InfoSection, spacing: Spacing): void {
    const rect = section.rect;
    SKIN.surface(g, rect, 'group');
    title.text = section.title;
    const tp = textX(rect, 'start');
    title.anchor.x = tp.anchor;
    title.position.set(tp.x, rect.y + spacing.pad + spacing.line / 2);
    for (let i = 0; i < rows.length; i++) {
      rows[i].text = i < section.rows.length ? section.rows[i] : '';
      // The surge row is indented past its enemy icon so the name never overprints the art.
      const icon = section.icon && section.icon.row === i ? section.icon : null;
      const rp = textX(rect, 'start', icon ? 6 + SURGE_ICON_PX + 2 : 6);
      // The same Text is reused on ordinary waves after the surge icon disappears.
      rows[i].scale.x = icon
        ? Math.min(1, (rect.w - SURGE_ICON_PX - 14) / Math.max(1, textWidth(rows[i].text, FONT_SIZE.body)))
        : 1;
      rows[i].anchor.x = rp.anchor;
      rows[i].position.set(
        rp.x,
        rect.y + spacing.pad + spacing.line + i * spacing.line + spacing.line / 2,
      );
    }
  }

  /** The surge theme's enemy icon, at the leading edge of its preview row (docs/THEMED-WAVES.md). */
  private drawSurgeIcon(section: InfoSection, spacing: Spacing): void {
    if (!section.icon) {
      this.surgeIcon.visible = false;
      return;
    }
    const tex = getArtTexture(section.icon.kind, SURGE_ICON_PX);
    this.surgeIcon.texture = tex ?? Texture.EMPTY;
    this.surgeIcon.visible = true;
    const cy = section.rect.y + spacing.pad + spacing.line + section.icon.row * spacing.line + spacing.line / 2;
    // The icon sits at the leading edge (6 px in), mirrored with the writing direction.
    const iconX = isRtl() ? section.rect.x + section.rect.w - 6 - SURGE_ICON_PX / 2 : section.rect.x + 6 + SURGE_ICON_PX / 2;
    this.surgeIcon.position.set(iconX, cy);
    this.surgeIcon.width = SURGE_ICON_PX;
    this.surgeIcon.height = SURGE_ICON_PX;
  }

  private drawModal(s: RunState, l: Layout, px: number, py: number): void {
    const g = this.modalG;
    if (s.phase === 'victory') {
      this.drawVictoryModal(s, l, px, py);
      return;
    }
    const m = modalRect(l);
    g.rect(l.client.x, l.client.y, l.client.w, l.client.h).fill({ color: PAL.dark, alpha: 0.4 });

    SKIN.frame(g, m, true);
    SKIN.caption(g, { x: m.x + 2, y: m.y + 2, w: m.w - 4, h: 20 }, t('hud.gameOver'), true);
    this.modalTitle.text = t('hud.gameOver');
    applySkinCaptionStyle(this.modalTitle);
    this.modalTitle.position.set(m.x + 6, m.y + 2 + 10);

    this.modalMessage.text = defeatMessage(s);
    this.modalMessage.style.wordWrap = true;
    this.modalMessage.style.wordWrapWidth = m.w - 24;
    this.modalMessage.position.set(m.x + 12, modalMessageTop(m));
    this.modalButton2.text = '';

    const r = restartRect(m, l.touch);
    SKIN.push(g, r, pointInRect(r, px, py) ? 'hot' : 'normal');
    this.modalMenu.text = t('hud.mainMenu');
    this.modalMenu.position.set(r.x + r.w / 2, r.y + r.h / 2);
  }

  private drawVictoryModal(s: RunState, l: Layout, px: number, py: number): void {
    const g = this.modalG;
    const m = victoryModalRect(l);
    g.rect(l.client.x, l.client.y, l.client.w, l.client.h).fill({ color: PAL.dark, alpha: 0.4 });

    SKIN.frame(g, m, true);
    SKIN.caption(g, { x: m.x + 2, y: m.y + 2, w: m.w - 4, h: 20 }, t('hud.victory'), true);
    this.modalTitle.text = t('hud.victory');
    applySkinCaptionStyle(this.modalTitle);
    this.modalTitle.position.set(m.x + 6, m.y + 2 + 10);

    this.modalMessage.text = [
      s.daily !== null ? t('hud.victoryDaily') : t('hud.victoryAll'),
      t('hud.victoryKills', { tower: s.economy.kills.tower, pointer: s.economy.kills.pointer }),
      t('hud.victorySalvage', { earned: formatNumber(s.economy.earned) }),
      t('hud.victoryIntegrity', { integrity: s.integrity }),
    ].join('\n');
    this.modalMessage.style.wordWrap = true;
    this.modalMessage.style.wordWrapWidth = m.w - 24;
    this.modalMessage.position.set(m.x + 12, modalMessageTop(m));

    const b = victoryButtons(m, l.touch);
    if (s.daily === null) {
      SKIN.push(g, b.endless, pointInRect(b.endless, px, py) ? 'hot' : 'normal');
      this.modalButton2.text = t('hud.endless');
      this.modalButton2.position.set(b.endless.x + b.endless.w / 2, b.endless.y + b.endless.h / 2);
    } else {
      this.modalButton2.text = '';
    }

    SKIN.push(g, b.restart, pointInRect(b.restart, px, py) ? 'hot' : 'normal');
    this.modalMenu.text = t('hud.restartWindows');
    this.modalMenu.position.set(b.restart.x + b.restart.w / 2, b.restart.y + b.restart.h / 2);
  }
}

function drawButton(g: Graphics, r: Rect, enabled: boolean, hovered: boolean, pressed = false): void {
  const state = !enabled ? 'disabled' : pressed ? 'pressed' : hovered ? 'hot' : 'normal';
  SKIN.push(g, r, state);
  // A broken underline also identifies disabled actions without relying on a hue change.
  if (!enabled && r.h >= 32) {
    const cx = r.x + Math.floor(r.w / 2);
    g.rect(cx - 9, r.y + r.h - 6, 7, 2).rect(cx + 2, r.y + r.h - 6, 7, 2).fill(disabledControlInk());
  }
}
