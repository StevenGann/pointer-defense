// Must be first: it installs the locale before any data module evaluates a `t()` call.
import './i18n/boot.ts';
import { viewRoutes } from './view/routes.ts';
import { themeLabel, towerName } from './i18n/names.ts';
import { Application, Container, Graphics, Sprite } from 'pixi.js';
import './style.css';
import {
  buySpec,
  cancelSelection,
  createRunState,
  creditDefeat,
  cursorMaintenanceStatus,
  enemyAt,
  enterEndless,
  killAllEnemies,
  noBuildActive,
  NO_BUILD_MESSAGE,
  notifyAchievement,
  overclockCap,
  pointerDamageMult,
  restartPointsGained,
  restartWindows,
  selectedTower,
  spawnCheatEnemy,
  step,
  synergyLayout,
  toggleAutoWave,
  toggleGodMode,
  towerAt,
  type RunState,
} from './core/state.ts';
import { advanceKonami, cheatsEnabled, KONAMI_SEQUENCE, setCheatsUnlocked, SPAWN_KINDS, spawnKindLabel } from './core/cheats.ts';
import { type Level } from './core/levels.ts';
import { ROSTER, unlockedCount } from './core/roster.ts';
import { dailyAvailable, dailyDate, dailyFor, dailyMenuLabel, DAILY_WAVES } from './core/daily.ts';
import { addSeenEnemies, checkProfileAchievements, effectiveUiScale, MIN_LOGICAL_W, MIN_LOGICAL_H, loadProfile, prefersReducedMotion, saveProfile, SPEC_KINDS, type Profile, type RunOutcome, type SpecKind, type UiScale } from './core/save.ts';
import { clearRunSave, loadRunSave, saveRun } from './core/runsave.ts';
import { appendDailyRun, appendRun, bestByMap, buildRunRecord, runTotals } from './core/runs.ts';
import { readRememberedMap, rememberMap } from './core/mapSave.ts';
import { buyNode, effectsFor, treeNodeById } from './core/tree.ts';
import { achievementName } from './core/achievements.ts';
import { unlockAchievement } from './steam.ts';
import { ChromeView, computeLayout, devicePointToLogical, galleryBackRect, FONT, onThemeFontReady, PAL, pointInRect, scrollArrowLen, scrollbarHitAt, scrollFromThumbY, setSkinRenderer, setTheme, SKIN, type Layout, type MenuName, type Rect, type ThemeId } from './view/chrome.ts';
import { BoardView } from './view/board.ts';
import { HudView, hudControlAt, paletteTowerAt, type HudAction } from './view/hud.ts';
import { SurgeBannerView, surgeBannerPlan, surgeBannerVariant } from './view/surgeBanner.ts';
import { paletteTooltipLines, TooltipView, towerTooltipLines } from './view/tooltip.ts';
import { computeUpgradesLayout, upgradeRowBuyable, upgradesHitAt, pressUpgradesOk, UpgradesSession, globalUpgradeTooltipLines, UpgradesView } from './view/upgrades.ts';import { BUFF_LINES, buyUpgrade, GLOBAL_UPGRADES, type UpgradeId } from './core/upgrades.ts';
import {
  branchTooltipLines,
  enemyTooltipLines,
  lockedPaletteLine,
  pointerTooltipLines,
  repairTooltipLines,
  sellTooltipLines,
  targetLockReason,
  upgradeTooltipLines,
  type TooltipLine,
} from './view/tooltipText.ts';
import { AdView, TrayView } from './view/ad.ts';
import { FloatingNumbersView } from './view/numbers.ts';
import { MenuView, textSizeEntries, textSizeScale, textSizeValueLabel, themeEntries, themeId, type OpenMenu } from './view/menu.ts';
import { ACH_CELL, ACH_GUTTER, AchievementGridView, AchievementSession, achievementGridHitAt, buildAchievementGrid, computeAchievementGrid, type AchievementGridModel } from './view/dialog.ts';
import { dialogButtonAt, DialogView, type DialogModel } from './view/dialog.ts';
import { createHelpReader } from './view/helpReader.ts';
import { HelpSession, HelpView, computeHelpScroll, helpHitAt, helpNavHitAt, helpSearchRowAt, helpRows, helpIndexList, helpSearchResults, helpPrintDocument, helpOptionsHitAt, helpContextHitAt, HELP_LINE_H, HELP_SCROLL_LINES } from './view/help.ts';
import { RestoreView, RestoreSession, computeRestoreLayout, restoreHitAt, restoreDirty, treeNodeTooltipLines } from './view/restore.ts';
import { RecordsSession, RecordsView, computeRecordsLayout, recordsHitAt, RECORDS_ROW_H } from './view/records.ts';
import { MouseController, type Screen } from './input/mouse.ts';
import { EffectsView } from './view/effects.ts';
import { BossBarView } from './view/bossBars.ts';
import { sfx, type SoundName } from './audio/sfx.ts';
import { CameraShake, shakeImpulseFor } from './view/shake.ts';
import { backingStorePixelSize, isLandscape, cssViewportSize, liveDevicePixelRatio, renderRatio } from './view/screen.ts';
import { getArtTexture, onArtInvalidate, preloadArt, setArtDpr } from './view/art.ts';
import { repairHealingCount, TOWER_KINDS, isMortar, MINE_BLAST_RADIUS, type Branch, type TowerKind } from './core/towers.ts';
import { isBossVariant, type EnemyKind } from './core/enemies.ts';
import { encodeLevel, decodeCode } from './core/codec.ts';
import { nextQuality, qualityFrameMs, qualityPin, type QualityLevel } from './core/quality.ts';
import { installDiagnosticsIfRequested } from './debug/diagnostics.ts';
import { createPerfHud } from './debug/perfHud.ts';
import { createRecorder, logFilename, parseLog, serializeLog, setActiveRecorder, toCsv, type Recorder } from './core/gamelog.ts';
import {
  clearEditor,
  createEditor,
  editorIsEmpty,
  editorAnalysis,
  editorLevel,
  editorPlayable,
  editorToggleAt,
  editorValidation,
  EDITOR_TOOLS,
  beginEditorStroke,
  extendEditorStroke,
  endEditorStroke,
  redoEditor,
  selectEditorTool,
  setEditorToggle,
  undoEditor,
  type EditorModel,
} from './core/editor.ts';
import {
  applyDraft,
  applyMapEntry,
  deleteLibraryMap,
  LIBRARY_MAX,
  loadEditorDraft,
  loadLibrary,
  replaceLibraryMap,
  sanitizeMapName,
  saveEditorDraft,
  saveLibrary,
  saveLibraryMap,
  type EditorMapEntry,
} from './core/editorstore.ts';
import { LoadDialogView, menuButtonAt, MenuScreenView, loadDialogButtonAt, computeLoadDialog, menuWindowCloseAt, menuWindowHelpAt, computeMenuNews, menuNewsAt, NEWS_LINE_H, type MenuButtonId } from './view/menuScreen.ts';
import { contextHelpHitAt, contextHelpPage, nextHelpMode } from './view/contexthelp.ts';
import { HELP_PAGES, pageUnlocked, pageById, type HelpPage } from './content/help.ts';
import { EditorView, computeEditorLayout, editorBoardHit, editorExitAt, editorPaletteAt, editorToggleNudgeAt, editorToolbarAt, type EditorAction, type ToggleNudge } from './view/editor.ts';
import { MapLibraryView, NameDialogView, computeMapLibrary, computeNameDialog, DLG_ROW_H, mapLibraryHitAt, nameDialogButtonAt, type MapLibraryHit, type MapLibraryMode } from './view/mapLibrary.ts';
import { clearThumbCache, MapsScreenView } from './view/mapsScreen.ts';
import { mapGridMetrics, clampMapScroll, computeMapGrid, mapCardAt, mapFocusForId, mapGalleryKey, mapLevelAt, scrollForFocus, MAP_GRID_COLS } from './view/mapSelect.ts';
import { t, currentLocaleName } from './i18n/index.ts';
import { TICK_HZ, secondsToTicks } from './core/time.ts';
import { switchLocale } from './i18n/activate.ts';
import { LOCALES } from './i18n/locales.ts';
import pkg from '../package.json';

const host = document.getElementById('app')!;
const landscapeNotice = document.getElementById('landscape-required')!;
function showLandscapeNotice(blocked: boolean): void {
  host.hidden = blocked;
  host.inert = blocked;
  landscapeNotice.hidden = !blocked;
  if (blocked) landscapeNotice.textContent = t('shell.landscapeRequired');
}

// Android pins MainActivity. Browsers can deny the lock, so the viewport
// check remains authoritative even when the orientation API is present.
async function lockLandscape(): Promise<void> {
  const orientation = window.screen.orientation as ScreenOrientation & {
    lock?: (mode: 'landscape') => Promise<void>;
  };
  try {
    await orientation?.lock?.('landscape');
  } catch {
    // The landscape notice handles unsupported or denied requests.
  }
}
void lockLandscape();
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement) void lockLandscape();
});

const viewport = cssViewportSize();
const ready = isLandscape(viewport.width, viewport.height);
showLandscapeNotice(!ready);
const initial = ready ? viewport : { width: MIN_LOGICAL_W, height: MIN_LOGICAL_H };
window.addEventListener('keydown', (e) => {
  if (host.inert) e.stopImmediatePropagation();
}, true);
const app = new Application();
await app.init({
  background: PAL.desktop,
  autoStart: false,
  width: initial.width,
  height: initial.height,
  // Native canvas listeners handle all input.
  eventMode: 'none',
  // Every vector edge in the game is drawn through Graphics: rounded push buttons, the Luna caption's
  // 2 px corners, the close X's diagonals, the checkbox tick, the scroll arrows. With MSAA off all of
  // them are stair-stepped at native size, which is why the Luna caption never converged on XP's
  // antialiased bitmap art (docs/THEMES-3.md, 'Caption buttons, measured').
  antialias: true,
  resolution: renderRatio(initial.width, initial.height, liveDevicePixelRatio()),
  autoDensity: true,
});
setSkinRenderer(app.renderer);

host.appendChild(app.canvas);
// Pixi writes `style.cursor` itself when it wires up events, so the rule has to be important; the
// same rule is in index.html for the first frame, before this module runs.
app.canvas.style.setProperty('cursor', 'none', 'important');

// --- Device pixel ratio ----------------------------------------------------------------------
// Keep the renderer, DOM overlays and input transform in sync.
function applyResolution(): void {
  const size = cssViewportSize();
  if (!isLandscape(size.width, size.height)) {
    if (!host.inert) {
      app.stop();
      endGesture();
      mouse.release();
      showLandscapeNotice(true);
    }
    return;
  }
  if (host.inert) showLandscapeNotice(false);
  if (!app.ticker.started) app.start();
  const dpr = renderRatio(size.width, size.height, liveDevicePixelRatio());
  setArtDpr(dpr);
  const target = backingStorePixelSize(size.width, size.height, dpr);
  const current = backingStorePixelSize(app.screen.width, app.screen.height, app.renderer.resolution);
  if (target.width === current.width && target.height === current.height && dpr === app.renderer.resolution) {
    return;
  }
  app.renderer.resize(size.width, size.height, dpr);
}

function watchResolution(): void {
  applyResolution();
  window.addEventListener('resize', applyResolution);

  // The resolution media query flips exactly when devicePixelRatio changes; re-arm it for the new
  // ratio after each flip. A plain window resize does not always fire on a pure ratio change.
  let detach: (() => void) | null = null;
  const trackDpr = (): void => {
    detach?.();
    detach = null;
    try {
      const dpr = liveDevicePixelRatio();
      const mq = window.matchMedia('(resolution' + ':' + ' ' + dpr + 'dppx)');
      const onChange = (): void => {
        applyResolution();
        trackDpr();
      };
      mq.addEventListener('change', onChange);
      detach = () => mq.removeEventListener('change', onChange);
    } catch {
      // resolution media queries are not available everywhere; the resize listener still covers it.
    }
  };
  trackDpr();

  window.visualViewport?.addEventListener('resize', applyResolution);
}

function palCss(color: number): string {
  return '#' + color.toString(16).padStart(6, '0');
}

let profile: Profile = loadProfile();
// The run-save API uses undefined for browser storage and null to disable all access.
// Apply the same policy to deletes so a debug run cannot erase the player's Continue slot.
const runStorage = new URLSearchParams(window.location.search).has('nosave') ? null : undefined;
window.addEventListener('pagehide', () => flushGameLog(true));
/** The restored run shown by the menu's Continue button, or null when there is nothing to resume. */
let continueState: RunState | null = loadRunSave(profile, runStorage);
// A valid save lands on the menu so Continue is the primary action; otherwise boot follows the
// remembered choice (Play resumes the normal flow straight into a run).
let screen: Screen =
  continueState !== null ? 'menu' : profile.lastChoice === 'editor' ? 'editor' : profile.lastChoice === 'load' ? 'menu' : 'maps';

// Win95 belongs to the editor screen only. Never write this override into the profile.
function screenTheme(): ThemeId {
  return screen === 'editor' ? 'win95' : profile.theme;
}

// System 7 ships its own typeface. Text drawn before the file arrives used a fallback face, so the
// views are rebuilt once it is ready (docs/THEMES-6.md).
onThemeFontReady(() => {
  if (SKIN.id === 'macos7') rebuildChromeAndView();
});
setTheme(screenTheme());
app.renderer.background.color = PAL.desktop;
document.body.style.background = palCss(PAL.desktop);
setCheatsUnlocked(profile.cheatsUnlocked);
let state: RunState = createRunState(profile);

/** The applied scale, floored so the interface never lays out below its design size (docs/UI-SCALE-FLOOR.md). */
function effectiveScale(): number {
  const { width, height } = app.screen;
  return Math.min(effectiveUiScale(profile.uiScale, width, height), width / MIN_LOGICAL_W, height / MIN_LOGICAL_H);
}

/**
 * Position one of the invisible HTML text inputs over a Pixi-drawn field. The Pixi stage is scaled by
 * `effectiveScale()`, so every overlay value is expressed in the same CSS-pixel space the stage sits
 * in (docs/UI-SCALE.md) — the field rect, the font and the padding all scale together.
 */
function applyOverlayRect(input: HTMLInputElement, r: Rect, fontSize: number, padX: number): void {
  const s = effectiveScale();
  input.style.left = r.x * s + 'px';
  input.style.top = r.y * s + 'px';
  input.style.width = r.w * s + 'px';
  input.style.height = r.h * s + 'px';
  input.style.font = fontSize * s + 'px ' + FONT;
  input.style.padding = '0 ' + padX * s + 'px';
}

// Steam Input may present the Deck touchscreen as a mouse. Keep its controls available
// when the platform identifies itself even if Chromium reports zero touch points.
const touchLayout = navigator.maxTouchPoints > 0 || new URLSearchParams(window.location.search).has('touch');
function screenLayout(scale: number): Layout {
  return computeLayout(app.screen.width / scale, app.screen.height / scale, touchLayout);
}

let layout = screenLayout(effectiveScale());

const SAVE_INTERVAL_TICKS = 120; // one write per two seconds of run time
let lastRunSaveClock = -1;

// The gameplay log (docs/DEBUG-LOG.md). It records what the player built, upgraded, sold and lost,
// so a real run can be read after the fact. It survives a reload through localStorage and is written
// through the core, so a cost in the log is the cost that was actually charged.
const GAMELOG_KEY = 'pd-gamelog-v1';
const GAMELOG_FLUSH_MS = 3000;
let gamelogDirtyAt = 0;
function readLogStore(): string | null {
  try {
    return localStorage.getItem(GAMELOG_KEY);
  } catch {
    return null;
  }
}
const recorder: Recorder = createRecorder(Date.now(), parseLog(readLogStore()) ?? undefined);
setActiveRecorder(recorder);

/** Persist the log, at most once per flush interval. Compact: the pretty form is for the download. */
function flushGameLog(force = false): void {
  if (!recorder.dirty) return;
  const now = Date.now();
  if (!force && now - gamelogDirtyAt < GAMELOG_FLUSH_MS) return;
  gamelogDirtyAt = now;
  recorder.drain();
  try {
    localStorage.setItem(GAMELOG_KEY, serializeLog(recorder.log, false));
  } catch {
    // A full quota must never take the game down; the in-memory log is still exportable.
  }
}

/** Begin a log run record for a freshly created run. */
function beginLogRun(s: RunState, origin: string): void {
  recorder.beginRun(
    {
      levelId: s.levelId,
      waveLimit: s.waveLimit,
      dailyDate: s.daily?.date ?? null,
      dailySeed: s.daily?.seed ?? null,
      version: pkg.version,
      origin,
    },
    Date.now(),
    {
      tick: s.tick,
      clock: s.clock,
      wave: s.wave,
      phase: s.phase,
      salvage: Math.round(s.economy.salvage),
      integrity: s.integrity,
      enemies: s.enemies.length,
      towers: s.towers.length,
    },
  );
}

/**
 * Save `text` as a file the player can keep.
 *
 * In the desktop build the preload bridge opens a save dialog and writes the file, so the player
 * knows where it went; anywhere else (the web build, the editor in a browser) a blob download is the
 * only option and is handled by the browser.
 */
async function saveTextFile(name: string, text: string, mime: string): Promise<void> {
  const bridge = (window as unknown as { desktopBridge?: { saveText(n: string, t: string): Promise<string | null> } }).desktopBridge;
  if (bridge !== undefined) {
    let written: string | null = null;
    try {
      written = await bridge.saveText(name, text);
    } catch {
      written = null;
    }
    hud.showNotice(written === null ? t('menu.cheats.logSaveCancelled') : t('menu.cheats.logSavedTo', { path: written }), secondsToTicks(6));
    return;
  }
  downloadText(name, text, mime);
  hud.showNotice(t('menu.cheats.logSaved', { count: recorder.log.entries.length }), secondsToTicks(3));
}

/** The blob-download path: a file in the browser's default download directory. */
function downloadText(name: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking immediately can cancel the download in some browsers; a minute is cheap insurance.
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const shake = new CameraShake();
shake.setEnabled(profile.shakeOn);

// Sessions hold model state (open/scroll/selection) and survive a theme switch; the views below are
// rebuilt by rebuildChromeAndView() so no baked Text/Graphics colour survives.
const helpSession = new HelpSession();
const reader = createHelpReader(host, () => helpIndexList(profile), () => helpSession.pageId);
const recordsSession = new RecordsSession();
const restoreSession = new RestoreSession();
const upgradesSession = new UpgradesSession();
const achievementSession = new AchievementSession();

let chrome: ChromeView;
let board: BoardView;
let effects: EffectsView;
let bossBars: BossBarView;
let hud: HudView;
let ad: AdView;
let trayView: TrayView;
let surgeBanner: SurgeBannerView;
let numbers: FloatingNumbersView;
let menuView: MenuView;
let dialogView: DialogView;
let tooltip: TooltipView;
let menuScreenView: MenuScreenView;
let loadDialogView: LoadDialogView;
let editorView: EditorView;
let mapLibraryView: MapLibraryView;
let nameDialogView: NameDialogView;
let helpView: HelpView;
let recordsView: RecordsView;
let mapsScreenView: MapsScreenView;
let restoreView: RestoreView;
let upgradesView: UpgradesView;
let achievementView: AchievementGridView;

function buildViews(): void {
  chrome = new ChromeView();
  board = new BoardView();
  effects = new EffectsView();
  board.shots.addChild(effects.tracerRoot);
  bossBars = new BossBarView((seen) => {
    profile.seenBossKinds = seen;
    saveProfile(profile);
  });
  bossBars.syncSeen(profile.seenBossKinds);
  hud = new HudView();
  ad = new AdView();
  trayView = new TrayView();
  surgeBanner = new SurgeBannerView(surgeBannerVariant(prefersReducedMotion()));
  numbers = new FloatingNumbersView();
  menuView = new MenuView();
  dialogView = new DialogView();
  tooltip = new TooltipView();
  menuScreenView = new MenuScreenView();
  loadDialogView = new LoadDialogView();
  editorView = new EditorView();
  mapLibraryView = new MapLibraryView();
  nameDialogView = new NameDialogView();
  helpView = new HelpView();
  recordsView = new RecordsView();
  mapsScreenView = new MapsScreenView();
  restoreView = new RestoreView();
  upgradesView = new UpgradesView();
  achievementView = new AchievementGridView();
}

buildViews();

// Art loads without blocking the first frame; when it (or a DPR change) invalidates, the board drops
// its cached procedural art and re-reads the texture lookup on the next frame.
onArtInvalidate(() => {
  board.invalidateArt();
  drawCursor();
});
void preloadArt().then(() => drawCursor());

const root = new Container();
app.stage.addChild(root);

/** The view roots in draw order, back to front (the cursor is added last, above all of them). */
function viewRoots(): Container[] {
  return [
    chrome.root,
    board.root,
    effects.root,
    numbers.root,
    bossBars.root,
    hud.root,
    surgeBanner.root,
    helpView.root,
    restoreView.root,
    upgradesView.root,
    achievementView.root,
    ad.root,
    trayView.root,
    menuView.root,
    menuScreenView.root,
    mapsScreenView.root,
    loadDialogView.root,
    editorView.root,
    mapLibraryView.root,
    nameDialogView.root,
    recordsView.root,
    tooltip.root,
    dialogView.root,
  ];
}

function mountViews(): void {
  root.addChild(...viewRoots());
  root.scale.set(effectiveScale());
}

mountViews();

sfx.setEnabled(profile.soundOn);
sfx.setVolume(profile.volume);
// Audio may only start inside a user gesture, so create the context on the first click or key.
app.canvas.addEventListener('pointerdown', () => sfx.ensure());
window.addEventListener('keydown', () => sfx.ensure());

let menu: OpenMenu | null = null;
let dialog: DialogModel | null = null;
let cheatNotified: RunState | null = null;
/** The run the Global Upgrades dialog was last drawn for; a different run closes it. */
let upgradesState: RunState | null = null;
/** The context-help mode (docs/CONTEXT-HELP.md): the ? box arms the pointer for one help lookup. */
let helpCursor = false;

/**
 * Open the Global Upgrades dialog — never over another modal (docs/GLOBAL-UPGRADES.md §1): not over
 * an open menu, dialog, the Help viewer, the achievements grid, Restore, or the end-of-run modal.
 */
function openUpgrades(): void {
  if (menu !== null || dialog !== null || helpSession.open || achievementSession.open || restoreSession.open) return;
  if (state.phase === 'halted' || state.phase === 'victory') return;
  upgradesSession.show();
}

/** Buy a global upgrade through the sim's one entry point, with the purchase blip on success. */
function buyGlobalUpgrade(id: UpgradeId): void {
  if (buyUpgrade(state, id)) sfx.play('adClose');
}

// --- Screens ---------------------------------------------------------------------------------
// The app is one of three screens: the main menu, a live run, or the map editor. `runOrigin` says
// where a run came from, so Esc (or File > Exit) returns a Test run to the editor — drawing intact —
// and any other run to the menu.
let runOrigin: 'play' | 'load' | 'editor' = 'play';
// The rolling Konami cursor: how far into the sequence the player has typed (docs/KONAMI-CHEATS.md).
let konamiCursor = 0;
// The map-selection gallery (docs/MAP-SELECT.md): focus is a roster index, remembered by map id.
// Scroll is view state only: it is never persisted and resets to the focused row whenever the gallery
// opens. `mapsThumbDrag` is true while the pointer drags the scrollbar thumb.
let mapsFocus: number = mapFocusForId(readRememberedMap());
let mapsScroll = 0;
let mapsThumbDrag = false;
let swipe: { x: number; y: number; row: number; moved: boolean } | null = null;
/** The scrollbar whose thumb is being dragged, or null when no drag is active (docs/THEMES-3.md). */
type ScrollThumbTarget = 'records' | 'help' | 'achievements' | 'upgrades' | 'library' | 'news';
let scrollThumb: ScrollThumbTarget | null = null;
let mapsBest: ReadonlyMap<string, number> = bestByMapMap(profile.runs);
let mapsHover: number | null = null;
const editor: EditorModel = createEditor();
/** The saved maps (docs/EDITOR-LIBRARY.md), newest first, loaded once at boot. */
let editorLib: EditorMapEntry[] = loadLibrary();
// Opening the editor restores the draft (docs/EDITOR-LIBRARY.md), so a reload never loses work.
{
  const draft = loadEditorDraft();
  if (draft !== null) applyDraft(editor, draft);
  if (!editorLib.some(m => m.id === editor.libraryId)) editor.libraryId = null;
}
let loadText = '';
let loadStatus = '';
let loadOpen = profile.lastChoice === 'load';
/** The News panel's scroll offset (docs/NEWS-PANEL.md): view state only, never persisted. */
let menuNewsScroll = 0;

// --- View/OS achievement state (group D: recorded via notifyAchievement) ----------------------
// Cumulative time a tooltip has been visible this run (shadow-hover).
let tooltipHoverMs = 0;
// Tower kinds whose tooltip has been opened this run (shadow-tooltip).
const tooltipTowerKinds = new Set<TowerKind>();
// OS battery below 10% at boot (shadow-flat-battery), resolved once.
let batteryLow = false;
// Whether this page load was a reload after a prior run (shadow-reload).
let reloadedAfterRun = false;
try {
  const nav = performance.getEntriesByType?.('navigation')?.[0] as { type?: string } | undefined;
  reloadedAfterRun = nav?.type === 'reload' && profile.bestWave > 0;
} catch {
  reloadedAfterRun = false;
}
void (async () => {
  try {
    const nav = (navigator as unknown as { getBattery?: () => Promise<{ level?: number }> }).getBattery;
    if (nav) {
      const b = await nav();
      batteryLow = (b.level ?? 1) <= 0.1;
    }
  } catch {
    batteryLow = false;
  }
})();

/** Grant an achievement outside the run sim (editor / menu actions), stamping and toasting it. */
function grantAchievement(id: string): void {
  if (profile.achievements.includes(id)) return;
  profile.achievements.push(id);
  state.achievements.add(id);
  stampEarnedDates([id]);
  saveProfile(profile);
  toastAchievement(id);
}

/** Reset the view-scoped notify trackers when a fresh run begins. */
function resetRunNotified(): void {
  tooltipTowerKinds.clear();
  tooltipHoverMs = 0;
}

/** Clear stale pooled effects and floats when a run is replaced (docs/RUN-VISUAL-RESET.md). */
function resetRunVisuals(): void {
  effects.reset();
  numbers.reset();
}

function syncViewport(): void {
  state.viewport = {
    width: app.screen.width / effectiveScale(),
    height: app.screen.height / effectiveScale(),
    window: { x: layout.window.x, y: layout.window.y, w: layout.window.w, h: layout.window.h },
    client: { x: layout.client.x, y: layout.client.y, w: layout.client.w, h: layout.client.h },
    boardCol: { x: layout.boardCol.x, y: layout.boardCol.y, w: layout.boardCol.w, h: layout.boardCol.h },
    leftPanel: { x: layout.leftPanel.x, y: layout.leftPanel.y, w: layout.leftPanel.w, h: layout.leftPanel.h },
    rightPanel: {
      x: layout.rightPanel.x,
      y: layout.rightPanel.y,
      w: layout.rightPanel.w,
      h: layout.rightPanel.h,
    },
  };
}
syncViewport();

const cursor = new Sprite();
cursor.anchor.set(0, 0);
cursor.visible = false;
const cursorFallback = new Graphics();
root.addChild(cursor, cursorFallback);

function drawCursorArrow(): void {
  const tex = getArtTexture('cursor-arrow', 16);
  if (tex !== null) {
    cursor.texture = tex;
    cursor.width = 16;
    cursor.height = 16;
    cursor.rotation = 0;
    cursor.alpha = 1;
    cursor.tint = PAL.cursor;
    cursor.visible = true;
    cursorFallback.visible = false;
  } else {
    cursor.visible = false;
    cursorFallback.visible = true;
    cursorFallback.clear();
    cursorFallback
      .poly([0, 0, 0, 13, 3.5, 10, 5.5, 16, 8, 14, 6.5, 10, 11, 10])
      .fill(PAL.highlight)
      .stroke({ width: 1, color: PAL.dark });
  }
}

function drawCursorHelp(): void {
  const tex = getArtTexture('cursor-help', 16);
  if (tex !== null) {
    cursor.texture = tex;
    cursor.width = 16;
    cursor.height = 16;
    cursor.rotation = 0;
    cursor.alpha = 1;
    cursor.tint = PAL.cursor;
    cursor.visible = true;
    cursorFallback.visible = false;
  } else {
    cursor.visible = false;
    cursorFallback.visible = true;
    cursorFallback.clear();
    // The arrow with a drawn ? badge at its heel, so the mode is never invisible before art loads.
    cursorFallback
      .poly([0, 0, 0, 13, 3.5, 10, 5.5, 16, 8, 14, 6.5, 10, 11, 10])
      .fill(PAL.highlight)
      .stroke({ width: 1, color: PAL.dark });
    cursorFallback.circle(11, 11.5, 4.25).fill(PAL.highlight).stroke({ width: 1, color: PAL.dark });
    cursorFallback.arc(11, 10.3, 1.6, Math.PI * 0.8, Math.PI * 1.85).stroke({ width: 1, color: PAL.dark });
    cursorFallback.moveTo(12.2, 10.8).lineTo(11.7, 12.1).stroke({ width: 1, color: PAL.dark });
    cursorFallback.circle(11.7, 13.1, 0.7).fill(PAL.dark);
  }
}

function drawCursor(): void {
  if (helpCursor) drawCursorHelp();
  else drawCursorArrow();
}
drawCursor();

function setHelpCursor(next: boolean): void {
  if (helpCursor === next) return;
  helpCursor = next;
  drawCursor();
}

function helpPress(): void {
  setHelpCursor(nextHelpMode(helpCursor, 'press-help'));
}

function helpCancel(): void {
  setHelpCursor(nextHelpMode(helpCursor, 'cancel'));
}

/** Resolve the thing under the pointer and open Help at its page, or just clear the mode. */
function helpClick(x: number, y: number): void {
  const hit = contextHelpHitAt(state, layout, x, y);
  const pageId = contextHelpPage(hit);
  setHelpCursor(nextHelpMode(helpCursor, 'click'));
  if (pageId !== null) helpSession.openAt(pageId, profile, layout);
}

/** Render a topic to a plain-text document in a new window and print it; report a blocked pop-up. */
function printHelpTopic(page: HelpPage | undefined): void {
  if (!page) return;
  const w = window.open('', '_blank');
  if (!w) {
    helpSession.status = t('screen.help.printBlocked');
    return;
  }
  w.document.open('text/plain');
  w.document.write(helpPrintDocument(page, new Date()));
  w.document.close();
  w.focus();
  w.print();
}

/** Run one Options-menu action (the item is already known to be enabled). */
function doHelpOptionsAction(action: string): void {
  switch (action) {
    case 'hide-tabs':
      helpSession.toggleNav();
      break;
    case 'back':
      helpSession.back();
      break;
    case 'forward':
      helpSession.forward();
      break;
    case 'home':
      helpSession.home();
      break;
    case 'print':
      printHelpTopic(pageById(helpSession.pageId ?? ''));
      break;
    case 'refresh':
      helpSession.refresh();
      break;
  }
}

/** Run one navigation-pane context-menu action against its remembered target row. */
function doHelpContextAction(action: 'open' | 'print', target: { kind: 'tree' | 'index'; row: number }): void {
  if (target.kind === 'tree') {
    const row = helpRows(profile, helpSession.expanded)[target.row];
    if (!row) return;
    if (action === 'open') helpSession.clickTree(row);
    else if (row.kind === 'page') printHelpTopic(row.page);
  } else {
    const page = helpIndexList(profile)[target.row];
    if (!page) return;
    if (action === 'open') helpSession.openPageId(page.id);
    else printHelpTopic(page);
  }
}

// --- Meta-game wiring ---------------------------------------------------------------------------

function syncProfileMeta(): void {
  profile.specs = { ...state.specs };
  profile.rp = state.rp;
  profile.achievements = Array.from(state.achievements);
}

function buyTreeNode(id: string): void {
  const node = treeNodeById(id);
  if (!node || !buyNode(profile, node)) return;
  state.rp = profile.rp;
  state.tree = [...profile.tree];
  state.treeEffects = effectsFor(profile);
  saveProfile(profile);
}

/** Commit the Restore dialog's draft to the profile and the run (docs/VISUAL-PASS.md §3). */
function applyRestore(): void {
  if (!restoreDirty(restoreSession, profile)) return;
  for (const kind of SPEC_KINDS) {
    while (restoreSession.draftSpecs[kind] > profile.specs[kind]) buySpec(state, kind);
  }
  syncProfileMeta();
  for (const id of restoreSession.draftTree) {
    if (!profile.tree.includes(id)) buyTreeNode(id);
  }
  restoreSession.show(profile);
}

function toastAchievement(id: string): void {
  hud.showNotice(t('shell.achievement', { name: achievementName(id) }), 180);
  // The wrapper reports the unlock to Steam when it is live; a no-op in the browser.
  unlockAchievement(id);
}

/** The local date as YYYY-MM-DD, stamped onto an achievement when it fires. */
function todayISO(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const year = d.getFullYear();
  return year + '-' + m + '-' + day;
}

/** Stamp the earned date when an achievement first lands in the profile. */
function stampEarnedDates(ids: readonly string[]): void {
  for (const id of ids) if (profile.achievementDates[id] === undefined) profile.achievementDates[id] = todayISO();
}

/** Record any profile-only achievement (reboot count, help completion) and toast it. */
function syncProfileAchievements(): void {
  const newly = checkProfileAchievements(profile);
  if (newly.length === 0) return;
  for (const id of newly) {
    state.achievements.add(id);
    toastAchievement(id);
  }
  stampEarnedDates(newly);
  saveProfile(profile);
}

/** Push any achievement unlocked in the sim this frame into the profile and toast it. */
function syncAchievements(): void {
  let changed = false;
  const fresh: string[] = [];
  for (const id of state.achievements) {
    if (!profile.achievements.includes(id)) {
      profile.achievements.push(id);
      fresh.push(id);
      toastAchievement(id);
      changed = true;
    }
  }
  if (changed) {
    stampEarnedDates(fresh);
    saveProfile(profile);
  }
}

/** Record the highest wave reached, persisted to the profile as soon as it moves. */
function syncBestWave(): void {
  if (state.wave > profile.bestWave) {
    profile.bestWave = state.wave;
    saveProfile(profile);
  }
}

/** Append a finished-run record (docs/RUN-RECORDS.md); a cheated run records nothing. */
function recordRun(outcome: RunOutcome): void {
  if (state.cheatsUsed) return;
  appendRun(profile, buildRunRecord(state, outcome));
  saveProfile(profile);
}

/**
 * Bank a defeat's Restore Points and persist the profile (docs/DEFEAT-RP.md). The sim's `creditDefeat`
 * is idempotent via the run's `defeatCredited` flag, so a second transition or a later Restart Windows
 * cannot pay twice; a cheated run banks nothing. Newly unlocked achievements (reboot-50) are toasted
 * and date-stamped like any other profile achievement.
 */
function creditDefeatPayout(): void {
  const { profile: next } = creditDefeat(state, profile);
  const newly = next.achievements.filter((id) => !profile.achievements.includes(id));
  profile = next;
  state.profile = next;
  state.rp = next.rp;
  state.rpEarned = next.rpEarned;
  saveProfile(profile);
  for (const id of newly) {
    state.achievements.add(id);
    toastAchievement(id);
  }
  stampEarnedDates(newly);
}

/**
 * Record a finished daily (docs/DAILY.md): one record with `outcome: 'daily'` plus the date and
 * seed, mirrored to `profile.daily` so the menu can disable the button. Idempotent — a daily already
 * recorded for its date is never appended twice.
 */
function recordDaily(): void {
  if (appendDailyRun(profile, state)) saveProfile(profile);
}

// --- Run save (docs/RUN-SAVE.md) ----------------------------------------------------------------

/** The last observed values the save tracker diffs each frame to spot immediate-write events. */
let prevSaveWave = state.wave;
let prevSaveClearedWaves = state.clearedWaves;
let prevSavePhase = state.phase;
let prevSavePaused = state.paused;
let prevTowersBuilt = state.towersBuilt;
let prevUpgradesBought = state.upgradesBought;
let prevBranches = state.branches;
let prevTowersSold = state.towersSold;

/** Re-baseline the tracker after the run object is replaced, so a swap is not read as a wave jump. */
function resetSaveTrackers(): void {
  prevSaveWave = state.wave;
  prevSaveClearedWaves = state.clearedWaves;
  prevSavePhase = state.phase;
  prevSavePaused = state.paused;
  prevTowersBuilt = state.towersBuilt;
  prevUpgradesBought = state.upgradesBought;
  prevBranches = state.branches;
  prevTowersSold = state.towersSold;
}

/** The menu's Continue label: the saved wave and map (docs/RUN-SAVE.md). */
function continueLabel(s: RunState): string {
  return t('shell.continue', { wave: s.wave, map: s.level.name });
}

/**
 * Write the run save, guarded by `?nosave`, a Test run, and the not-yet-started wave. A forced write
 * is the immediate one (wave start/clear, a build action, pause, Esc, pagehide); otherwise the write
 * is throttled to one per two seconds of run time.
 */
function maybeSaveRun(force = false): void {
  if (runStorage === null || runOrigin === 'editor' || state.daily !== null || state.wave < 1) return;
  if (state.phase === 'halted' || state.phase === 'victory') return;
  if (!force && state.clock - lastRunSaveClock < SAVE_INTERVAL_TICKS) return;
  saveRun(state, runStorage);
  lastRunSaveClock = state.clock;
}

/**
 * Called once per run frame after stepping: immediate writes on wave start, wave clear, a build
 * action and pause, the throttled background write otherwise, and the key clear on end-of-run.
 */
function syncRunSave(): void {
  // A completed test must leave the player's suspended run intact.
  if (runOrigin === 'editor') return;
  if (state.wave > prevSaveWave) maybeSaveRun(true);
  else if (state.clearedWaves > prevSaveClearedWaves) maybeSaveRun(true);
  else if (state.paused !== prevSavePaused) maybeSaveRun(true);
  else if (
    state.towersBuilt !== prevTowersBuilt ||
    state.upgradesBought !== prevUpgradesBought ||
    state.branches !== prevBranches ||
    state.towersSold !== prevTowersSold
  ) maybeSaveRun(true);
  else maybeSaveRun(false);

  if (state.phase !== prevSavePhase) {
    if (state.phase === 'victory' || state.phase === 'halted') {
      if (state.daily !== null) {
        // A daily records one attempt and never touches the normal run save or profile.
        recordDaily();
      } else {
        recordRun(state.phase === 'victory' ? 'victory' : 'defeat');
        if (state.phase === 'halted') creditDefeatPayout();
        clearRunSave(runStorage);
      }
    }
  }

  prevSaveWave = state.wave;
  prevSaveClearedWaves = state.clearedWaves;
  prevSavePhase = state.phase;
  prevSavePaused = state.paused;
  prevTowersBuilt = state.towersBuilt;
  prevUpgradesBought = state.upgradesBought;
  prevBranches = state.branches;
  prevTowersSold = state.towersSold;
}

function doRestartWindows(): void {
  if (runOrigin === 'editor') return exitRun();
  const { profile: next } = restartWindows(state, profile);
  // A reboot that ends a still-running (not yet victorious or defeated) run records it; the victory
  // and defeat cases are already recorded on the phase transition.
  if (!state.cheatsUsed && state.phase !== 'victory' && state.phase !== 'halted') {
    appendRun(next, buildRunRecord(state, 'reboot'));
  }
  const newly = next.achievements.filter((id) => !profile.achievements.includes(id));
  profile = next;
  const profileNewly = checkProfileAchievements(profile);
  saveProfile(profile);
  clearRunSave(runStorage);
  state = createRunState(profile);
  beginLogRun(state, 'reboot');
  resetRunNotified();
  resetRunVisuals();
  resetSaveTrackers();
  syncViewport();
  dialog = null;
  menu = null;
  closeRunModals();
  for (const id of newly) toastAchievement(id);
  for (const id of profileNewly) toastAchievement(id);
  stampEarnedDates([...newly, ...profileNewly]);
}

function doNewRun(): void {
  if (runOrigin === 'editor') return testMap();
  state = createRunState(profile);
  beginLogRun(state, 'play');
  resetRunNotified();
  resetRunVisuals();
  resetSaveTrackers();
  syncViewport();
  dialog = null;
  menu = null;
  closeRunModals();
}

const SPAWN_PREFIX = 'spawn' + ':';

/** Change the interface scale: persist, lay out in fewer logical pixels and re-scale the stage. */
function applyUiScale(scale: UiScale): void {
  if (profile.uiScale === scale) return;
  profile.uiScale = scale;
  saveProfile(profile);
  const applied = effectiveScale();
  layout = screenLayout(applied);
  root.scale.set(applied);
  syncViewport();
  helpSession.reclamp(layout);
  hud.showNotice(textSizeValueLabel(effectiveUiScale(scale, app.screen.width, app.screen.height)));
}

/** Rebuild every Pixi view so no Text/Graphics keeps a colour baked at construction (docs/THEMES.md). */
function rebuildChromeAndView(): void {
  for (const v of viewRoots()) {
    root.removeChild(v);
    v.destroy({ children: true });
  }
  root.removeChild(cursor);
  root.removeChild(cursorFallback);
  clearThumbCache();
  buildViews();
  mountViews();
  root.addChild(cursor, cursorFallback);
  app.renderer.background.color = PAL.desktop;
  document.body.style.background = palCss(PAL.desktop);
  drawCursor();
}

function applyTheme(id: ThemeId): void {
  if (profile.theme === id) return;
  profile.theme = id;
  saveProfile(profile);
  syncScreenTheme();
  hud.showNotice(themeLabel(id));
}

function syncScreenTheme(): void {
  const id = screenTheme();
  if (SKIN.id === id) return;
  setTheme(id);                                    // palette, font, metrics first
  const applied = effectiveScale();
  layout = screenLayout(applied); // then geometry
  root.scale.set(applied);
  syncViewport();
  helpSession.reclamp(layout);
  rebuildChromeAndView();                          // then draw, with the new numbers
}

function openMenu(name: MenuName | null): void {
  menu = name ? buildMenu(name) : null;
}

function buildMenu(name: MenuName): OpenMenu {
  if (name === 'view') {
    return {
      name,
      entries: [
        { id: 'records', label: t('menu.view.records') },
        { id: 'separator', label: '', separator: true },
        { id: 'shake', label: profile.shakeOn ? t('menu.view.shakeOn') : t('menu.view.shakeOff') },
        { id: 'synergy', label: showSynergyLines ? t('menu.view.synergyOn') : t('menu.view.synergyOff') },
        { id: 'separator', label: '', separator: true },
        { id: 'text-size', label: t('menu.view.textSize'), submenu: textSizeEntries(profile.uiScale, app.screen.width, app.screen.height) },
        { id: 'separator', label: '', separator: true },
        { id: 'language-header', label: t('menu.view.language'), disabled: true },
        // Each language is named in its own script, so the list is readable whichever one is active.
        ...LOCALES.map((l) => ({ id: l.code, label: l.label, checked: l.code === currentLocaleName() })),
      ],
      submenuParentId: null,
    };
  }
  if (name === 'cheats') {
    return {
      name,
      entries: [
        { id: 'god-mode', label: t('menu.cheats.godMode'), checked: state.godMode },
        { id: 'kill-all', label: t('menu.cheats.killAll') },
        { id: 'separator', label: '', separator: true },
        {
          id: 'spawn',
          label: t('menu.cheats.spawn'),
          submenu: SPAWN_KINDS.map((kind) => ({ id: SPAWN_PREFIX + kind, label: spawnKindLabel(kind) })),
        },
        { id: 'separator', label: '', separator: true },
        {
          id: 'themes',
          label: t('menu.cheats.themes'),
          submenu: themeEntries(profile.theme),
        },
        { id: 'separator', label: '', separator: true },
        { id: 'debug-hud', label: t('menu.cheats.debugHud'), checked: profile.debugHud },
        { id: 'separator', label: '', separator: true },
        { id: 'export-log', label: t('menu.cheats.exportLog') },
        { id: 'export-log-csv', label: t('menu.cheats.exportLogCsv') },
        { id: 'clear-log', label: t('menu.cheats.clearLog') },
      ],
      submenuParentId: null,
    };
  }
  if (name === 'help') {
    return {
      name,
      entries: [
        { id: 'show-help', label: t('menu.help.show') },
        { id: 'separator', label: '', separator: true },
        { id: 'sound', label: profile.soundOn ? t('menu.help.soundOn') : t('menu.help.soundOff') },
        { id: 'volumeLow', label: t('menu.help.volumeLow'), checked: profile.volume === 'low' },
        { id: 'volumeMed', label: t('menu.help.volumeMed'), checked: profile.volume === 'med' },
        { id: 'volumeHigh', label: t('menu.help.volumeHigh'), checked: profile.volume === 'high' },
        { id: 'separator', label: '', separator: true },
        { id: 'achievements', label: t('menu.help.achievements') },
        { id: 'about', label: t('menu.help.about') },
      ],
      submenuParentId: null,
    };
  }
  const ready = state.wave >= 50;
  return {
    name,
    entries: [
      { id: 'restart', label: ready ? t('menu.file.restart') : t('menu.file.restartWave50'), disabled: !ready },
      { id: 'new-run', label: t('menu.file.newRun') },
      { id: 'separator', label: '', separator: true },
      { id: 'exit', label: t('menu.file.exit') },
    ],
    submenuParentId: null,
  };
}

function menuAction(id: string): void {
  menu = null;
  const chosenLocale = LOCALES.find((l) => l.code === id);
  if (chosenLocale) {
    switchLocale(chosenLocale.code);
    return;
  }
  const textScale = textSizeScale(id);
  if (textScale !== null) {
    applyUiScale(textScale);
    return;
  }
  const theme = themeId(id);
  if (theme !== null) {
    applyTheme(theme);
    return;
  }
  switch (id) {
    case 'restart':
      dialog = {
        title: t('shell.confirm.restartTitle'),
        rows: [{ text: t('shell.confirm.restartBody', { points: restartPointsGained(state, profile) }) }],
        buttons: [
          { id: 'restart', label: t('shell.confirm.restart') },
          { id: 'cancel', label: t('shell.confirm.cancel') },
        ],
      };
      break;
    case 'new-run':
      dialog = {
        title: t('shell.confirm.newRunTitle'),
        rows: [{ text: t('shell.confirm.newRunBody') }],
        buttons: [
          { id: 'new-run', label: t('shell.confirm.ok') },
          { id: 'cancel', label: t('shell.confirm.cancel') },
        ],
      };
      break;
    case 'exit':
      if (screen === 'editor') exitEditor();
      else exitRun();
      break;
    case 'achievements':
      achievementSession.show();
      break;
    case 'about':
      dialog = {
        title: t('shell.confirm.aboutTitle'),
        rows: [{ text: t('shell.confirm.aboutVersion', { name: pkg.name, version: pkg.version }) }, { text: pkg.description }],
        buttons: [{ id: 'close', label: t('shell.confirm.close') }],
      };
      break;
    case 'show-help':
      helpSession.show(layout);
      // shadow-help-clippy: open the Help window while a boss is on the board.
      if (state.phase === 'wave' && state.enemies.some((e) => e.isBoss && !e.dead)) {
        notifyAchievement(state, 'shadow-help-clippy');
      }
      break;
    case 'records':
      recordsSession.show();
      break;
    case 'sound':
      profile.soundOn = !profile.soundOn;
      sfx.setEnabled(profile.soundOn);
      saveProfile(profile);
      break;
    case 'volumeLow':
    case 'volumeMed':
    case 'volumeHigh':
      profile.volume = id === 'volumeLow' ? 'low' : id === 'volumeHigh' ? 'high' : 'med';
      sfx.setVolume(profile.volume);
      saveProfile(profile);
      break;
    case 'shake':
      profile.shakeOn = !profile.shakeOn;
      shake.setEnabled(profile.shakeOn);
      saveProfile(profile);
      break;
    case 'synergy':
      showSynergyLines = !showSynergyLines;
      break;
    case 'debug-hud':
      profile.debugHud = !profile.debugHud;
      perfHud.setVisible(profile.debugHud);
      saveProfile(profile);
      break;
    case 'export-log': {
      void saveTextFile(logFilename(Date.now()), serializeLog(recorder.log), 'application/json');
      break;
    }
    case 'export-log-csv': {
      void saveTextFile(logFilename(Date.now(), 'csv'), toCsv(recorder.log), 'text/csv');
      break;
    }
    case 'clear-log':
      recorder.log.entries.length = 0;
      recorder.log.runs.length = 0;
      try {
        localStorage.removeItem(GAMELOG_KEY);
      } catch {
        // Nothing to do: the in-memory log is cleared either way.
      }
      hud.showNotice(t('menu.cheats.logCleared'), secondsToTicks(2));
      break;
    case 'god-mode':
      toggleGodMode(state);
      break;
    case 'kill-all':
      killAllEnemies(state);
      break;
    default:
      if (id.startsWith(SPAWN_PREFIX)) {
        spawnCheatEnemy(state, id.slice(SPAWN_PREFIX.length) as EnemyKind);
      }
      break;
  }
}

function dialogAction(id: string): void {
  if (id === 'restart') {
    doRestartWindows();
    return;
  }
  if (id === 'new-run') {
    doNewRun();
    return;
  }
  if (id === 'editor-delete' || id === 'editor-load' || id === 'editor-replace') {
    dialog = null;
    if (id === 'editor-delete') deleteSelectedMap();
    else if (id === 'editor-load') loadSelectedMap();
    else replaceSelectedMap();
    return;
  }
  if (id === 'editor-new') {
    dialog = null;
    doEditorNew();
    return;
  }
  if (id === 'cancel' || id === 'close') {
    dialog = null;
  }
}

function closeDialog(): void {
  dialog = null;
}

// --- Achievements grid -------------------------------------------------------------------------

function achievementModel(): AchievementGridModel {
  const model = buildAchievementGrid(profile.achievements, profile.achievementDates, achievementSession.filter);
  model.selectedId = achievementSession.selectedId;
  model.scroll = achievementSession.scroll;
  return model;
}

function achievementHit(x: number, y: number) {
  const model = achievementModel();
  const al = computeAchievementGrid(model, layout.client);
  return { model, al, hit: achievementGridHitAt(al, model, x, y) };
}

function achievementPointerDown(x: number, y: number, button: number): boolean {
  const al = computeAchievementGrid(achievementModel(), layout.client);
  if (button === 0 && al.maxScroll > 0 && scrollbarDown('achievements', al.scrollbar, al.thumb, scrollArrowLen(al.scrollbar), al.maxScroll, x, y, ACH_CELL + ACH_GUTTER, Math.max(ACH_CELL + ACH_GUTTER, al.grid.h - (ACH_CELL + ACH_GUTTER)))) return true;
  if (button !== 0) return pointInRect(al.window, x, y);
  const { hit } = achievementHit(x, y);
  if (hit === null) return false;
  if (hit.type === 'close') {
    achievementSession.hide();
  } else if (hit.type === 'filter') {
    achievementSession.setFilter(hit.filter);
  } else if (hit.type === 'cell') {
    achievementSession.clickCell(hit.id);
  }
  return true;
}

function achievementPointerMove(x: number, y: number): void {
  const { hit } = achievementHit(x, y);
  const hoveredId = hit?.type === 'cell' ? hit.id : null;
  if (hoveredId !== achievementSession.hoveredId) achievementSession.hoveredId = hoveredId;
}

function achievementMove(dx: number, dy: number): void {
  const model = achievementModel();
  const al = computeAchievementGrid(model, layout.client);
  achievementSession.moveSelection(dx, dy, model.entries, al);
}

// --- Screen transitions -----------------------------------------------------------------------

function startRun(level: Level, origin: 'play' | 'load' | 'editor'): void {
  state = createRunState(profile, level);
  beginLogRun(state, origin);
  resetRunNotified();
  resetRunVisuals();
  resetSaveTrackers();
  if (batteryLow) notifyAchievement(state, 'shadow-flat-battery');
  syncViewport();
  runOrigin = origin;
  screen = 'run';
  syncScreenTheme();
  menu = null;
  dialog = null;
  closeRunModals();
  loadOpen = false;
  loadInput.blur();
}

/** The best wave per map, from the run history, as a quick map-id -> wave lookup for the gallery. */
function bestByMapMap(runs: Profile['runs']): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  for (const b of bestByMap(runs)) out.set(b.mapId, b.wave);
  return out;
}

/** Play opens the gallery (docs/MAP-SELECT.md): pick a map, then start it. */
function openMaps(): void {
  profile.lastChoice = 'play';
  saveProfile(profile);
  recordsSession.hide();
  mapsFocus = Math.min(mapFocusForId(readRememberedMap()), unlockedCount(profile.runs) - 1);
  mapsScroll = Math.floor(mapsFocus / MAP_GRID_COLS);
  mapsBest = bestByMapMap(profile.runs);
  mapsHover = null;
  screen = 'maps';
}

/** Start the focused gallery card's map and remember the choice for the next launch. */
function startSelectedMap(): void {
  if (mapsFocus >= unlockedCount(profile.runs)) return; // a locked card is visible but not selectable
  const level = mapLevelAt(mapsFocus);
  rememberMap(level.id);
  startRun(level, 'play');
}

/** Esc from the gallery returns to the menu (docs/MAP-SELECT.md). */
function closeMaps(): void {
  mapsHover = null;
  screen = 'menu';
}

/** Map a pointer y to a gallery row by inverting the thumb's proportional travel. */
function mapsScrollForThumbY(y: number): number {
  const grid = computeMapGrid(layout.client, ROSTER.length, mapsScroll);
  return scrollFromThumbY(grid.scrollbar, grid.thumb, scrollArrowLen(grid.scrollbar), grid.scrollMax, y);
}

/** Clamp a scroll delta into `[0, maxScroll]` and assign it to the target's scroll state. */
function applyScrollStep(target: ScrollThumbTarget, delta: number, maxScroll: number): void {
  const clamp = (v: number) => Math.max(0, Math.min(maxScroll, v));
  switch (target) {
    case 'records':
      recordsSession.scroll = clamp(recordsSession.scroll + delta);
      break;
    case 'help':
      helpSession.scroll = clamp(helpSession.scroll + delta);
      break;
    case 'achievements':
      achievementSession.scroll = clamp(achievementSession.scroll + delta);
      break;
    case 'upgrades':
      upgradesSession.scroll = clamp(upgradesSession.scroll + delta);
      break;
    case 'library':
      libScroll = clamp(libScroll + delta);
      break;
    case 'news':
      menuNewsScroll = clamp(menuNewsScroll + delta);
      break;
  }
}

/**
 * Handle a pointer-down on a scrollbar: grab the thumb for a drag, step an arrow, or page the track
 * toward the click. Returns true when the point landed on the bar (the caller stops its own hit test).
 * `arrow` is the cap length at each end, 0 for the arrow-less bars (the News panel's thin bar).
 */
function scrollbarDown(target: ScrollThumbTarget, track: Rect, thumb: Rect, arrow: number, maxScroll: number, x: number, y: number, step: number, page: number): boolean {
  const hit = scrollbarHitAt(track, thumb, arrow, x, y);
  if (hit === null) return false;
  if (hit === 'thumb') {
    scrollThumb = target;
    return true;
  }
  if (hit === 'up') applyScrollStep(target, -step, maxScroll);
  else if (hit === 'down') applyScrollStep(target, step, maxScroll);
  else applyScrollStep(target, (y < thumb.y ? -1 : 1) * page, maxScroll);
  return true;
}

/** Move the active thumb drag to a pointer y, using the shared inverted-travel helper. */
function scrollbarDragMove(target: ScrollThumbTarget, y: number): void {
  switch (target) {
    case 'records': {
      const rl = computeRecordsLayout(layout, profile.runs, recordsSession.scroll);
      recordsSession.scroll = scrollFromThumbY(rl.scrollbar, rl.thumb, scrollArrowLen(rl.scrollbar), rl.maxScroll, y);
      break;
    }
    case 'help': {
      const hl = helpSession.layout();
      const page = pageById(helpSession.pageId ?? '');
      const sc = computeHelpScroll(page, hl.pageText, helpSession.scroll);
      helpSession.scroll = scrollFromThumbY(sc.scrollbar, sc.thumb, scrollArrowLen(sc.scrollbar), sc.maxScroll, y);
      break;
    }
    case 'achievements': {
      const al = computeAchievementGrid(achievementModel(), layout.client);
      achievementSession.scroll = scrollFromThumbY(al.scrollbar, al.thumb, scrollArrowLen(al.scrollbar), al.maxScroll, y);
      break;
    }
    case 'upgrades': {
      const ul = computeUpgradesLayout(layout, state, upgradesSession.tab, upgradesSession.scroll);
      upgradesSession.scroll = scrollFromThumbY(ul.list.scrollbar, ul.list.thumb, scrollArrowLen(ul.list.scrollbar), ul.list.scrollMax, y);
      break;
    }
    case 'library': {
      const ml = computeMapLibrary(layout, editorLib, libMode, libScroll);
      libScroll = scrollFromThumbY(ml.scrollbar, ml.thumb, scrollArrowLen(ml.scrollbar), ml.maxScroll, y);
      break;
    }
    case 'news': {
      const news = computeMenuNews(layout, menuNewsScroll);
      menuNewsScroll = scrollFromThumbY(news.scrollbar, news.thumb, scrollArrowLen(news.scrollbar), news.maxScroll, y);
      break;
    }
  }
}

/** The Daily button's label and disabled state, computed from the profile and the local date. */
function dailyMenu(): { label: string; disabled: boolean } {
  const today = dailyDate();
  return {
    label: dailyMenuLabel(profile.daily, today),
    disabled: !dailyAvailable(profile.daily, today),
  };
}

/** Start today's daily (docs/DAILY.md), or do nothing when it has already been played. */
function startDaily(): void {
  const date = dailyDate();
  if (!dailyAvailable(profile.daily, date)) return;
  const { seed, level } = dailyFor(date, profile);
  state = createRunState(profile, level, { waveLimit: DAILY_WAVES, daily: { date, seed }, seed });
  beginLogRun(state, 'daily');
  resetRunNotified();
  resetRunVisuals();
  resetSaveTrackers();
  if (batteryLow) notifyAchievement(state, 'shadow-flat-battery');
  syncViewport();
  runOrigin = 'play';
  screen = 'run';
  menu = null;
  dialog = null;
  closeRunModals();
  loadOpen = false;
  loadInput.blur();
  hud.showNotice(t('shell.daily', { date }), 180);
}

/** Resume the saved run from the main menu's Continue button. */
function startContinue(): void {
  if (continueState === null) return;
  state = continueState;
  continueState = null;
  beginLogRun(state, 'continue');
  resetRunNotified();
  resetRunVisuals();
  resetSaveTrackers();
  syncViewport();
  runOrigin = 'play';
  screen = 'run';
  menu = null;
  dialog = null;
  closeRunModals();
  loadOpen = false;
  loadInput.blur();
}

/** Play asks once before discarding a save: show the confirm with No as the default button. */
function askDiscardSave(): void {
  if (continueState === null) return;
  dialog = {
    title: t('shell.confirm.discardTitle'),
    rows: [{ text: t('shell.confirm.discardBody', { wave: continueState.wave }) }],
    buttons: [
      { id: 'discard-run', label: t('shell.confirm.yes') },
      { id: 'cancel-discard', label: t('shell.confirm.no') },
    ],
  };
}

/** The Play-discard confirm's buttons: Yes discards and starts fresh, No keeps the save. */
function menuDialogAction(id: string): void {
  if (id === 'discard-run') {
    clearRunSave(runStorage);
    continueState = null;
    dialog = null;
    openMaps();
  } else if (id === 'cancel-discard') {
    dialog = null;
  }
}

function openEditorScreen(): void {
  profile.lastChoice = 'editor';
  saveProfile(profile);
  loadOpen = false;
  loadInput.blur();
  recordsSession.hide();
  screen = 'editor';
  syncScreenTheme();
}

function openLoadDialog(): void {
  profile.lastChoice = 'load';
  saveProfile(profile);
  loadText = '';
  loadStatus = '';
  loadOpen = true;
  recordsSession.hide();
  screen = 'menu';
  loadInput.value = '';
  loadInput.focus();
}

function attemptLoad(): void {
  const result = decodeCode(loadText.trim());
  if (!result.ok) {
    loadStatus = result.reason;
    return;
  }
  loadInput.blur();
  grantAchievement('map-import');
  startRun(result.level, 'load');
}

function testMap(): void {
  if (!editorPlayable(editor)) return;
  scheduleDraftSave(true);
  startRun(editorLevel(editor), 'editor');
}

async function copyCode(): Promise<void> {
  if (!editorPlayable(editor)) return;
  const code = encodeLevel(editorLevel(editor));
  try {
    await navigator.clipboard.writeText(code);
  } catch {
    if (screen === 'editor') window.prompt(t('dlg.editor.copy'), code);
    return;
  }
  showEditorNotice(t('shell.editor.codeCopied'));
  grantAchievement('map-export');
}

/** Leave the editor for the menu, saving the draft first (docs/EDITOR-EXIT.md). */
function exitEditor(): void {
  scheduleDraftSave(true);
  libOpen = false;
  libSelectedId = null;
  saveNameOpen = false;
  nameInput.blur();
  nameInput.style.display = 'none';
  dialog = null;
  menu = null;
  finishStroke();
  editorPointer = null;
  screen = 'menu';
  syncScreenTheme();
}

/** Esc from a run: a Test run returns to the editor (drawing intact), anything else to the menu. */
function exitRun(): void {
  if (state.daily !== null) recordDaily(); // abandoning a daily still records it (docs/DAILY.md)
  maybeSaveRun(true);
  if (runOrigin === 'editor') {
    screen = 'editor';
    syncScreenTheme();
  } else {
    screen = 'menu';
    // The menu's Continue button reflects the save just written (or the absence of one).
    continueState = loadRunSave(profile, runStorage);
  }
  menu = null;
  dialog = null;
  closeRunModals();
  cancelSelection(state);
}

/** No run-scoped window survives a run boundary: Restore, Global Upgrades and achievements close. */
function closeRunModals(): void {
  helpSession.hide();
  restoreSession.hide();
  upgradesSession.hide();
  achievementSession.hide();
  recordsSession.hide();
}

let editorNotice = '';
let editorNoticeTimer: ReturnType<typeof setTimeout> | null = null;
function showEditorNotice(msg: string, ms = 2500): void {
  editorNotice = msg;
  if (editorNoticeTimer !== null) clearTimeout(editorNoticeTimer);
  editorNoticeTimer = setTimeout(() => {
    editorNotice = '';
  }, ms);
}

// --- Editor draft persistence (docs/EDITOR-LIBRARY.md) ----------------------------------------

/** Trailing debounce: at most one draft write a second, whatever the edit rate. */
let draftTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleDraftSave(force = false): void {
  if (force) {
    if (draftTimer !== null) {
      clearTimeout(draftTimer);
      draftTimer = null;
    }
    if (!saveEditorDraft(editor)) showEditorNotice(t('shell.editor.storage'));
    return;
  }
  if (draftTimer !== null) return;
  draftTimer = setTimeout(() => {
    draftTimer = null;
    if (!saveEditorDraft(editor)) showEditorNotice(t('shell.editor.storage'));
  }, 1000);
}

// --- Editor library dialog ---------------------------------------------------------------------

let libOpen = false;
let libMode: MapLibraryMode = 'open';
let libSelectedId: string | null = null;
let libScroll = 0;
let libHover: MapLibraryHit = null;

let saveNameOpen = false;
let replacementName = '';
let nameHover: 'ok' | 'cancel' | null = null;

function openLibrary(): void {
  libMode = 'open';
  libSelectedId = null;
  libScroll = 0;
  libOpen = true;
}

function closeLibrary(): void {
  libOpen = false;
  libSelectedId = null;
}

const savedDrawings = new WeakMap<EditorMapEntry, string>();
function editorDirty(): boolean {
  const saved = editorLib.find(m => m.id === editor.libraryId);
  if (!saved) return !editorIsEmpty(editor);
  // Compare actual terrain. A level fingerprint alone cannot distinguish
  // a wall from a no-build tile at the same coordinates.
  if (!savedDrawings.has(saved)) {
    const model = createEditor();
    applyMapEntry(model, saved);
    savedDrawings.set(saved, editorAnalysis(model).key);
  }
  return saved.name !== editor.name || savedDrawings.get(saved) !== editorAnalysis(editor).key;
}

function confirmLibraryAction(action: 'load' | 'delete' | 'replace'): void {
  const entry = editorLib.find(m => m.id === libSelectedId);
  if (!entry) return;
  if (action === 'load' && !editorDirty()) return loadSelectedMap();
  const question = action === 'delete' ? t('shell.editor.delete') :
    action === 'replace' ? t('shell.editor.replace') : t('shell.editor.discard');
  dialog = {
    title: t('shell.menu.editor'),
    rows: [{ text: question }, { text: entry.name }],
    buttons: [
      { id: 'editor-' + action, label: t('shell.confirm.ok') },
      { id: 'cancel', label: t('shell.confirm.cancel') },
    ],
  };
}

function loadSelectedMap(): void {
  if (libSelectedId === null) return;
  const entry = editorLib.find((m) => m.id === libSelectedId);
  if (!entry) return;
  applyMapEntry(editor, entry);
  previewClosed = false;
  scheduleDraftSave(true);
  closeLibrary();
  showEditorNotice(t('shell.editor.loaded', { name: entry.name }));
}

function deleteSelectedMap(): void {
  if (libSelectedId === null) return;
  const remaining = deleteLibraryMap(editorLib, libSelectedId);
  if (!saveLibrary(remaining)) return showEditorNotice(t('shell.editor.storage'));
  editorLib = remaining;
  if (editor.libraryId === libSelectedId) {
    editor.libraryId = null;
    scheduleDraftSave(true);
  }
  libSelectedId = null;
}

function storeMap(name: string, id: string | null, replace = false): void {
  if (!editorPlayable(editor)) return;
  if (id === null && editorLib.length >= LIBRARY_MAX) {
    replacementName = name;
    libMode = 'replace';
    libSelectedId = null;
    libScroll = 0;
    libOpen = true;
    return;
  }
  const savedAt = new Date().toISOString();
  const level = { ...editorLevel(editor), name };
  const result = replace && id !== null
    ? replaceLibraryMap(editorLib, id, name, level, savedAt)
    : saveLibraryMap(editorLib, id, name, level, savedAt);
  if (!saveLibrary(result.maps)) return showEditorNotice(t('shell.editor.storage'));
  editorLib = result.maps;
  editor.libraryId = result.entry.id;
  editor.name = result.entry.name;
  if (replace) closeLibrary();
  scheduleDraftSave(true);
  showEditorNotice(t('shell.editor.saved', { name: result.entry.name }));
}

function editorSave(asCopy = false): void {
  const reason = editorValidation(editor);
  if (reason) return showEditorNotice(t('shell.editor.cannotSave', { reason }));
  if (asCopy || (editor.libraryId === null && editor.name === '')) {
    saveNameOpen = true;
    nameInput.value = editor.name;
    nameInput.style.color = palCss(PAL.text);
    nameInput.style.display = 'block';
    nameInput.focus();
    nameInput.select();
    return;
  }
  storeMap(editor.name, editor.libraryId);
}

function confirmSaveName(): void {
  const name = sanitizeMapName(nameInput.value);
  saveNameOpen = false;
  nameInput.blur();
  storeMap(name, null);
}

function replaceSelectedMap(): void {
  if (libSelectedId !== null) storeMap(replacementName, libSelectedId, true);
}

function editorNew(): void {
  if (!editorIsEmpty(editor)) {
    dialog = {
      title: t('shell.confirm.newMapTitle'),
      rows: [{ text: t('shell.confirm.newMapBody') }],
      buttons: [
        { id: 'editor-new', label: t('shell.confirm.ok') },
        { id: 'cancel', label: t('shell.confirm.cancel') },
      ],
    };
    return;
  }
  doEditorNew();
}

function doEditorNew(): void {
  Object.assign(editor, createEditor());
  previewClosed = false;
  scheduleDraftSave(true);
  showEditorNotice(t('shell.editor.newMap'));
}

// One contact owns a gesture across both the shell and the run controller. Capture
// mouse drags too, so releasing outside the canvas cannot leave a held action.
let activePointer: number | null = null;
let touchActive = navigator.maxTouchPoints > 0 && window.matchMedia?.('(pointer' + ':' + ' coarse)').matches === true;
for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'] as const) {
  app.canvas.addEventListener(type, (e) => {
    const ending = type !== 'pointerdown' && type !== 'pointermove';
    if (!e.isPrimary || ((ending || activePointer !== null) && activePointer !== e.pointerId)) {
      e.stopImmediatePropagation();
      return;
    }
    if (type === 'pointerdown' || type === 'pointermove') touchActive = e.pointerType === 'touch';
    if (type === 'pointerdown') {
      activePointer = e.pointerId;
      app.canvas.setPointerCapture(e.pointerId);
    } else if (ending) activePointer = null;
  }, true);
}

const mouse = new MouseController(app, {
  layout: () => layout,
  state: () => state,
  menu: () => menu,
  dialog: () => dialog,
  screen: () => screen,
  localPoint: canvasPoint,
  restartWindows: doRestartWindows,
  startEndless: () => {
    enterEndless(state);
  },
  newRun: doNewRun,
  openMenu,
  menuAction,
  dialogAction,
  closeDialog,
  exitRun,
  buySpec: (kind: SpecKind) => {
    if (buySpec(state, kind)) {
      syncProfileMeta();
      saveProfile(profile);
    }
  },
  toggleAutoWave: () => {
    toggleAutoWave(state);
    profile.autoWave = state.autoWave;
    saveProfile(profile);
  },
  notice: (message) => hud.showNotice(message),
  helpMode: () => helpCursor,
  helpPress,
  helpClick,
  helpCancel,
  helpOpen: () => helpSession.open,
  helpTreeSelected: () => helpSession.open && helpSession.navVisible && helpSession.navTab === 'contents' && helpSession.treeSelected >= 0,
  helpTreeKey: (key: string) => {
    helpSession.helpTreeKey(key, profile);
  },
  helpMenuOpen: () => helpSession.optionsOpen || helpSession.ctxMenu !== null,
  helpCloseMenu: () => helpSession.closeMenus(),
  helpPointerDown: (x: number, y: number, button: number): boolean => {
    const hl = helpSession.layout();
    const rows = helpRows(profile, helpSession.expanded);

    // A click anywhere closes an open floating menu first; a click on an item fires it and closes.
    if (helpSession.optionsOpen) {
      const action = helpOptionsHitAt(hl, helpSession, x, y);
      helpSession.optionsOpen = false;
      if (button === 0 && action) doHelpOptionsAction(action);
      return pointInRect(hl.window, x, y);
    }
    if (helpSession.ctxMenu) {
      const action = helpContextHitAt(hl, helpSession.ctxMenu, x, y);
      const target = helpSession.ctxMenu.target;
      helpSession.ctxMenu = null;
      if (button === 0 && action) doHelpContextAction(action, target);
      return pointInRect(hl.window, x, y);
    }

    const helpPage = pageById(helpSession.pageId ?? '');
    const helpScroll = computeHelpScroll(helpPage, hl.pageText, helpSession.scroll);
    if (button === 0 && helpScroll.maxScroll > 0 && scrollbarDown('help', helpScroll.scrollbar, helpScroll.thumb, scrollArrowLen(helpScroll.scrollbar), helpScroll.maxScroll, x, y, HELP_LINE_H, Math.max(HELP_LINE_H, hl.pageText.h - HELP_LINE_H))) return true;

    const hit = helpHitAt(hl, rows, x, y, helpSession.navTab);
    if (hit === null) return false;

    if (button === 2) {
      // Right-click a Contents page row or an Index entry: open the Open/Print context menu.
      if (helpSession.navTab === 'contents' && hit.type === 'tree' && hit.row >= 0) {
        const row = rows[hit.row];
        if (row.kind === 'page') helpSession.ctxMenu = { x, y, target: { kind: 'tree', row: hit.row } };
      } else if (helpSession.navTab === 'index') {
        const list = helpIndexList(profile);
        const idx = helpNavHitAt(hl, 'index', list.length, x, y);
        if (idx && idx.type === 'index') helpSession.ctxMenu = { x, y, target: { kind: 'index', row: idx.row } };
      }
      return true;
    }

    if (button === 0) {
      switch (hit.type) {
        case 'close':
          helpSession.hide();
          break;
        case 'title':
          helpSession.startDrag(x, y);
          break;
        case 'splitter':
          splitterDrag = true;
          break;
        case 'toolbar':
          if (hit.action === 'back') helpSession.back();
          else if (hit.action === 'forward') helpSession.forward();
          else if (hit.action === 'home') helpSession.home();
          else if (hit.action === 'nav') helpSession.toggleNav();
          else if (hit.action === 'locate') helpSession.locate(profile);
          else if (hit.action === 'print') printHelpTopic(pageById(helpSession.pageId ?? ''));
          else if (hit.action === 'options') helpSession.optionsOpen = true;
          break;
        case 'nav-tab':
          helpSession.setNavTab(hit.tab);
          break;
        case 'tree':
          if (helpSession.navTab === 'contents') {
            if (hit.row >= 0) {
              helpSession.treeSelected = hit.row;
              helpSession.clickTree(rows[hit.row]);
            }
          } else if (helpSession.navTab === 'index') {
            const list = helpIndexList(profile);
            const idx = helpNavHitAt(hl, 'index', list.length, x, y);
            if (idx && idx.type === 'index') helpSession.openPageId(list[idx.row].id);
          } else {
            const results = helpSearchResults(helpSession.searchText, profile);
            const row = helpSearchRowAt(hl, results, x, y);
            if (row >= 0) helpSession.openPageId(results[row].id);
          }
          break;
        case 'search-field':
          searchInput.focus();
          break;
        case 'page':
        case 'window':
          break;
      }
    }
    return true;
  },
  helpPointerMove: (x: number, y: number) => {
    if (splitterDrag) {
      const hl = helpSession.layout();
      helpSession.dragSplitter(x - hl.treePanel.x);
      return;
    }
    helpSession.dragTo(layout, x, y);
  },
  helpPointerUp: () => {
    splitterDrag = false;
    // shadow-drag: drag the Help window to the clamped edge and release.
    if (helpSession.draggedToEdge) {
      notifyAchievement(state, 'shadow-drag');
      helpSession.draggedToEdge = false;
    }
    helpSession.endDrag();
  },
  helpScrollBy: (dy: number) => {
    const hl = helpSession.layout();
    helpSession.scrollBy(dy, hl);
  },
  helpPage: (dir: number) => {
    const hl = helpSession.layout();
    helpSession.scrollPage(dir, hl);
  },
  closeHelp: () => helpSession.hide(),
  recordsOpen: () => recordsSession.open,
  recordsPointerDown: (x: number, y: number, button: number): boolean => {
    const rl = computeRecordsLayout(layout, profile.runs, recordsSession.scroll);
    if (button === 0 && rl.maxScroll > 0 && scrollbarDown('records', rl.scrollbar, rl.thumb, scrollArrowLen(rl.scrollbar), rl.maxScroll, x, y, RECORDS_ROW_H, Math.max(RECORDS_ROW_H, rl.data.h - RECORDS_ROW_H))) return true;
    const hit = recordsHitAt(rl, x, y);
    if (hit === null) return false;
    if (button !== 0) return true;
    if (hit === 'close') recordsSession.hide();
    return true;
  },
  closeRecords: () => recordsSession.hide(),
  achievementOpen: () => achievementSession.open,
  achievementPointerDown,
  achievementPointerMove,
  achievementMove,
  closeAchievement: () => achievementSession.hide(),
  restoreOpen: () => restoreSession.open,
  openRestore: () => {
    upgradesSession.hide();
    restoreSession.show(profile);
  },
  closeRestore: () => {
    restoreSession.hide();
  },
  upgradesOpen: () => upgradesSession.open,
  openUpgrades,
  closeUpgrades: () => upgradesSession.hide(),
  upgradesPointerDown: (x: number, y: number, button: number): boolean => {
    const ul = computeUpgradesLayout(layout, state, upgradesSession.tab, upgradesSession.scroll);
    if (button === 0 && ul.list.overflow && scrollbarDown('upgrades', ul.list.scrollbar, ul.list.thumb, scrollArrowLen(ul.list.scrollbar), ul.list.scrollMax, x, y, 1, Math.max(1, ul.list.rowsVisible - 1))) return true;
    const hit = upgradesHitAt(ul, x, y);
    if (hit === null) return false;
    if (button !== 0) return true;
    if (hit.type === 'close') upgradesSession.hide();
    else if (hit.type === 'tab') upgradesSession.setTab(hit.tab);
    else if (hit.type === 'toolbar') {
      if (hit.action === 'buy') {
        const row = ul.rows[upgradesSession.selected];
        if (row && upgradeRowBuyable(row)) buyGlobalUpgrade(row.def.id);
      } else if (hit.action === 'scroll') {
        upgradesSession.scrollBy(3, ul);
      }
    } else if (hit.type === 'row') {
      const index = ul.rows.findIndex((r) => r.def.id === hit.id);
      if (index >= 0) upgradesSession.selected = index;
    } else if (hit.type === 'ok') {
      if (pressUpgradesOk(state, upgradesSession, ul)) sfx.play('adClose');
    } else if (hit.type === 'cancel') {
      upgradesSession.hide();
    }
    return true;
  },
  upgradesKey: (key) => {
    const ul = computeUpgradesLayout(layout, state, upgradesSession.tab, upgradesSession.scroll);
    if (key === 'up') upgradesSession.move(-1, ul.rows.length);
    else if (key === 'down') upgradesSession.move(1, ul.rows.length);
    else {
      const row = ul.rows[upgradesSession.selected];
      if (row && upgradeRowBuyable(row)) buyGlobalUpgrade(row.def.id);
    }
  },
  restorePointerDown: (x: number, y: number, button: number): boolean => {
    const rl = computeRestoreLayout(layout, profile, state, restoreSession);
    if (!pointInRect(rl.window, x, y)) return false;
    if (button !== 0) return true;
    const hit = restoreHitAt(rl, x, y);
    if (hit === null) return true;
    if (hit.type === 'close' || hit.type === 'close-button') restoreSession.hide();
    else if (hit.type === 'tab') restoreSession.setTab(hit.tab);
    else if (hit.type === 'restart') {
      restoreSession.hide();
      doRestartWindows();
    } else if (hit.type === 'spec-plus') restoreSession.incSpec(hit.kind, profile);
    else if (hit.type === 'spec-minus') restoreSession.decSpec(hit.kind, profile);
    else if (hit.type === 'node') restoreSession.toggleNode(hit.id, profile);
    else if (hit.type === 'tier') restoreSession.expanded = restoreSession.expanded === hit.tier ? null : hit.tier;
    else if (hit.type === 'apply') applyRestore();
    return true;
  },
  scrollThumbMove: (_x: number, y: number) => {
    if (scrollThumb !== null) scrollbarDragMove(scrollThumb, y);
  },
  scrollThumbUp: () => {
    scrollThumb = null;
  },
});

// --- Menu and editor input --------------------------------------------------------------------

let menuHover: MenuButtonId | null = null;
let loadHover: 'ok' | 'cancel' | null = null;
let editorPointer: { x: number; y: number } | null = null;
let previewClosed = false;
let painting: number | null = null;

function finishStroke(): void {
  endEditorStroke(editor);
  painting = null;
}

function startStroke(e: PointerEvent, tile: { col: number; row: number }): void {
  editorNotice = '';
  const refusal = beginEditorStroke(editor, tile, e.button === 2, e.shiftKey);
  if (refusal) return showEditorNotice(refusal);
  if (e.button === 2 || !['start', 'exit', 'shutter'].includes(editor.tool)) {
    painting = e.pointerId;
  }
  scheduleDraftSave();
  if (e.button === 0) grantAchievement('editor-first');
}
let splitterDrag = false;

function canvasPoint(e: PointerEvent): { x: number; y: number } {
  const rect = app.canvas.getBoundingClientRect();
  return devicePointToLogical(e.clientX - rect.left, e.clientY - rect.top, effectiveScale());
}

function handleEditorAction(action: EditorAction): void {
  finishStroke();
  editorNotice = '';
  switch (action) {
    case 'undo':
      undoEditor(editor);
      scheduleDraftSave();
      break;
    case 'redo':
      redoEditor(editor);
      scheduleDraftSave();
      break;
    case 'new':
      editorNew();
      break;
    case 'open':
      openLibrary();
      break;
    case 'save':
      editorSave();
      break;
    case 'clear':
      clearEditor(editor);
      scheduleDraftSave(true);
      break;
    case 'test':
      testMap();
      break;
    case 'copy':
      void copyCode();
      break;
  }
}

function nudgeEditorToggle(nudge: ToggleNudge, fine: boolean): void {
  const s = editor.selectedShutter;
  if (!s) return;
  const t = editorToggleAt(editor, s.col, s.row);
  if (!t) return;
  const step = fine ? 1 : TICK_HZ;
  setEditorToggle(editor, s.col, s.row, nudge.field, t[nudge.field] + nudge.dir * step);
  scheduleDraftSave();
}

// The load-code text field: an invisible HTML input overlaid on the Pixi-drawn field, so paste and
// keyboard editing work natively while the look stays in the canvas. Pixi draws the text.
const loadInput = document.createElement('input');
loadInput.type = 'text';
loadInput.autocomplete = 'off';
loadInput.spellcheck = false;
loadInput.style.position = 'fixed';
loadInput.style.border = 'none';
loadInput.style.background = 'transparent';
loadInput.style.color = 'transparent';
loadInput.style.caretColor = '#000000';
loadInput.style.outline = 'none';
loadInput.style.padding = '0 ' + '4px';
loadInput.style.boxSizing = 'border-box';
loadInput.style.font = '13px ' + FONT;
loadInput.style.display = 'none';
loadInput.style.zIndex = '10';
host.appendChild(loadInput);
loadInput.addEventListener('input', () => {
  loadText = loadInput.value;
  loadStatus = '';
});
loadInput.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'enter') attemptLoad();
  else if (key === 'escape') {
    loadOpen = false;
    loadText = '';
    loadStatus = '';
    loadInput.blur();
  }
});

// Native text selection, scrolling and IME composition inside the skin's field.
const nameInput = document.createElement('input');
nameInput.type = 'text';
nameInput.autocomplete = 'off';
nameInput.spellcheck = false;
nameInput.maxLength = 24;
nameInput.style.position = 'fixed';
nameInput.style.border = 'none';
nameInput.style.background = 'transparent';
nameInput.dir = 'auto';
nameInput.setAttribute('aria-label', t('dlg.mapLibrary.saveTitle'));
nameInput.style.caretColor = 'currentColor';
nameInput.style.outline = 'none';
nameInput.style.padding = '0 ' + '4px';
nameInput.style.boxSizing = 'border-box';
nameInput.style.font = '13px ' + FONT;
nameInput.style.display = 'none';
nameInput.style.zIndex = '10';
host.appendChild(nameInput);
nameInput.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  e.stopPropagation();
  const key = e.key.toLowerCase();
  if (key === 'enter') confirmSaveName();
  else if (key === 'escape') {
    saveNameOpen = false;
    nameInput.blur();
  }
});

// Let the native input scroll long queries and draw its own caret and focus indicator.
const searchInput = document.createElement('input');
searchInput.type = 'text';
searchInput.autocomplete = 'off';
searchInput.spellcheck = false;
searchInput.style.position = 'fixed';
searchInput.style.border = 'none';
searchInput.style.background = 'transparent';
searchInput.setAttribute('aria-label', t('screen.help.nav.search'));
searchInput.style.padding = '0 ' + '4px';
searchInput.style.boxSizing = 'border-box';
searchInput.style.font = '11px ' + FONT;
searchInput.style.display = 'none';
searchInput.style.zIndex = '10';
host.appendChild(searchInput);
searchInput.addEventListener('input', () => {
  helpSession.searchText = searchInput.value;
});
searchInput.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'escape') searchInput.blur();
});

app.canvas.addEventListener('pointermove', (e) => {
  const { x, y } = canvasPoint(e);
  if (screen === 'menu') {
    if (scrollThumb !== null && (scrollThumb === 'records' || scrollThumb === 'news')) {
      scrollbarDragMove(scrollThumb, y);
      return;
    }
    menuHover = loadOpen ? null : menuButtonAt(layout, x, y, continueState !== null ? continueLabel(continueState) : null, dailyMenu());
    loadHover = loadOpen ? loadDialogButtonAt(layout, x, y) : null;
    return;
  }
  if (screen === 'editor') {
    if (scrollThumb === 'library') {
      scrollbarDragMove('library', y);
      return;
    }
    editorPointer = { x, y };
    if (libOpen) {
      libHover = mapLibraryHitAt(layout, editorLib, libMode, x, y, libScroll);
    } else if (saveNameOpen) {
      nameHover = nameDialogButtonAt(layout, x, y);
    }
    const modalOpen = libOpen || saveNameOpen || dialog !== null;
    if (!modalOpen && painting === e.pointerId) {
      const hit = editorBoardHit(computeEditorLayout(layout, editor), x, y);
      if (!hit || !(e.buttons & 3)) finishStroke();
      else {
        extendEditorStroke(editor, hit);
        scheduleDraftSave();
      }
    }
    return;
  }
  if (screen === 'maps') {
    if (swipe) {
      const dy = swipe.y - y;
      swipe.moved ||= Math.hypot(x - swipe.x, dy) * effectiveScale() > 8;
      if (swipe.moved) {
        const grid = mapGridMetrics(layout.client, ROSTER.length, swipe.row);
        mapsScroll = clampMapScroll(swipe.row + Math.round(dy / (grid.rowStep * 0.5)), grid.scrollMax);
        mapsHover = null;
      }
      return;
    }
    if (mapsThumbDrag) {
      mapsScroll = mapsScrollForThumbY(y);
      return;
    }
    mapsHover = mapCardAt(layout.client, x, y, ROSTER.length, mapsScroll);
    return;
  }
});

// MouseController runs before the shell listeners. A click or Escape that
// leaves a test run belongs to that run, even if the screen has since changed.
const testEvents = new WeakSet<Event>();
function rememberTestEvent(event: Event): void {
  if (screen === 'run' && runOrigin === 'editor') testEvents.add(event);
}
window.addEventListener('keydown', rememberTestEvent, true);
app.canvas.addEventListener('pointerdown', rememberTestEvent, true);

app.canvas.addEventListener('pointerdown', (e) => {
  if (testEvents.has(e)) return;
  const { x, y } = canvasPoint(e);
  if (screen === 'maps') {
    if (e.button !== 0) return;
    if (pointInRect(galleryBackRect(layout), x, y)) return closeMaps();
    const grid = computeMapGrid(layout.client, ROSTER.length, mapsScroll);
    if (grid.overflow) {
      if (pointInRect(grid.thumb, x, y)) {
        mapsThumbDrag = true;
        return;
      }
      if (pointInRect(grid.scrollbar, x, y)) {
        // An arrow button steps one row.
        const arrow = scrollArrowLen(grid.scrollbar);
        if (arrow > 0 && (y < grid.scrollbar.y + arrow || y >= grid.scrollbar.y + grid.scrollbar.h - arrow)) {
          const step = y < grid.scrollbar.y + arrow ? -1 : 1;
          mapsScroll = clampMapScroll(mapsScroll + step, grid.scrollMax);
          return;
        }
        // A click on the track pages toward the click, keeping one row of overlap for context.
        const dir = y < grid.thumb.y ? -1 : 1;
        mapsScroll = clampMapScroll(mapsScroll + dir * (grid.rowsVisible - 1), grid.scrollMax);
        return;
      }
    }
    if (e.pointerType === 'touch' && pointInRect(grid.view, x, y)) {
      swipe = { x, y, row: grid.firstRow, moved: false };
      return;
    }
    const idx = mapCardAt(layout.client, x, y, ROSTER.length, mapsScroll);
    if (idx !== null) {
      if (idx >= unlockedCount(profile.runs)) return; // a locked card is visible but not selectable
      mapsFocus = idx;
      startSelectedMap();
    }
    return;
  }
  if (screen === 'menu') {
    // The context-help box toggles the mode; while on, any click (left or right) clears it.
    if (!loadOpen && menuWindowHelpAt(layout, x, y)) {
      if (e.button === 0) helpPress();
      return;
    }
    if (helpCursor) {
      if (e.button === 2 || e.button === 0) helpCancel();
      return;
    }
    // The menu window's close box does nothing but a soft beep (it is the menu; there is nowhere to go).
    if (!loadOpen && menuWindowCloseAt(layout, x, y)) {
      sfx.play('adClose');
      return;
    }
    // The Records viewer, when open on the menu, owns clicks inside it (its close box, or the window
    // swallowing a stray click); a click outside falls through to the menu buttons.
    if (recordsSession.open) {
      const rl = computeRecordsLayout(layout, profile.runs, recordsSession.scroll);
      if (e.button === 0 && rl.maxScroll > 0 && scrollbarDown('records', rl.scrollbar, rl.thumb, scrollArrowLen(rl.scrollbar), rl.maxScroll, x, y, RECORDS_ROW_H, Math.max(RECORDS_ROW_H, rl.data.h - RECORDS_ROW_H))) return;
      const hit = recordsHitAt(rl, x, y);
      if (hit === 'close') {
        recordsSession.hide();
        return;
      }
      if (hit === 'window') return;
    }
    if (loadOpen) {
      const btn = loadDialogButtonAt(layout, x, y);
      if (btn === 'ok') attemptLoad();
      else if (btn === 'cancel') {
        loadOpen = false;
        loadText = '';
        loadStatus = '';
        loadInput.blur();
      }
      return;
    }
    // The Play-discard confirm is a modal over the menu; it owns every click while it is open.
    if (dialog) {
      const id = dialogButtonAt(layout, dialog, x, y);
      if (id) menuDialogAction(id);
      return;
    }
    // The News panel's scrollbar, when the panel fits the gutter beside the menu window.
    {
      const news = computeMenuNews(layout, menuNewsScroll);
      if (news.window !== null && news.overflow && e.button === 0 && scrollbarDown('news', news.scrollbar, news.thumb, 0, news.maxScroll, x, y, NEWS_LINE_H, Math.max(NEWS_LINE_H, news.body.h - NEWS_LINE_H))) return;
    }
    const label = continueState !== null ? continueLabel(continueState) : null;
    const btn = menuButtonAt(layout, x, y, label, dailyMenu());
    if (btn === 'continue') startContinue();
    else if (btn === 'play') {
      if (continueState !== null) askDiscardSave();
      else openMaps();
    } else if (btn === 'daily') startDaily();
    else if (btn === 'editor') openEditorScreen();
    else if (btn === 'load') openLoadDialog();
    else if (btn === 'records') recordsSession.show();
    return;
  }
  if (screen === 'editor') {
    if (painting !== null) return;
    if (dialog) {
      if (e.button !== 0) return;
      const id = dialogButtonAt(layout, dialog, x, y);
      if (id) dialogAction(id);
      return;
    }
    if (!libOpen && !saveNameOpen && editorExitAt(layout, editor, x, y)) {
      if (e.button === 0) exitEditor();
      return;
    }
    if (libOpen) {
      if (e.button !== 0) return;
      const ml = computeMapLibrary(layout, editorLib, libMode, libScroll);
      if (ml.maxScroll > 0 && scrollbarDown('library', ml.scrollbar, ml.thumb, scrollArrowLen(ml.scrollbar), ml.maxScroll, x, y, DLG_ROW_H, Math.max(DLG_ROW_H, ml.list.h - DLG_ROW_H))) return;
      const hit = mapLibraryHitAt(layout, editorLib, libMode, x, y, libScroll);
      if (hit?.type === 'row') libSelectedId = hit.id;
      else if (hit?.type === 'load') {
        confirmLibraryAction(libMode === 'replace' ? 'replace' : 'load');
      } else if (hit?.type === 'delete') confirmLibraryAction('delete');
      else if (hit?.type === 'cancel') closeLibrary();
      return;
    }
    if (saveNameOpen) {
      if (e.button !== 0) return;
      const btn = nameDialogButtonAt(layout, x, y);
      if (btn === 'ok') confirmSaveName();
      else if (btn === 'cancel') {
        saveNameOpen = false;
        nameInput.blur();
      }
      return;
    }
    const el = computeEditorLayout(layout, editor);
    const hit = editorBoardHit(el, x, y);
    if (e.button === 2) {
      e.preventDefault();
      if (hit) startStroke(e, hit);
      return;
    }
    if (e.button !== 0) return;
    if (pointInRect(el.saveAs, x, y)) {
      editorSave(true);
      return;
    }
    if (pointInRect(el.preview, x, y) && editor.toggles.length) {
      previewClosed = !previewClosed;
      return;
    }
    const tool = editorPaletteAt(layout, editor, x, y);
    if (tool) {
      selectEditorTool(editor, tool);
      return;
    }
    const action = editorToolbarAt(layout, editor, x, y);
    if (action) {
      handleEditorAction(action);
      return;
    }
    const nudge = editorToggleNudgeAt(layout, editor, x, y);
    if (nudge) {
      nudgeEditorToggle(nudge, e.shiftKey);
      return;
    }
    if (hit) startStroke(e, hit);
    return;
  }
});

function endGesture(): void {
  activePointer = null;
  swipe = null;
  mapsThumbDrag = false;
  scrollThumb = null;
  if (painting !== null) finishStroke();
  if (touchActive) {
    mouse.hover.hud = null;
    mouse.hover.onBoard = false;
    mouse.hover.menuItem = -1;
    mouse.hover.titleControl = null;
    editorPointer = null;
    menuHover = null;
    mapsHover = null;
  }
}

window.addEventListener('blur', endGesture);
for (const event of ['pointercancel', 'lostpointercapture', 'pointerup'] as const) {
  app.canvas.addEventListener(event, (e) => {
    const tap = swipe;
    endGesture();
    if (event === 'pointerup' && screen === 'maps' && tap && !tap.moved) {
      const { x, y } = canvasPoint(e);
      if (Math.hypot(x - tap.x, y - tap.y) * effectiveScale() > 8) return;
      const idx = mapCardAt(layout.client, tap.x, tap.y, ROSTER.length, mapsScroll);
      if (idx !== null && idx < unlockedCount(profile.runs)) {
        mapsFocus = idx;
        startSelectedMap();
      }
    }
  });
}
app.canvas.addEventListener('pointerleave', () => { editorPointer = null; });

app.canvas.addEventListener('wheel', (e) => {
  const { x, y } = canvasPoint(e as unknown as PointerEvent);
  // The Help window scrolls its page three lines per notch while the pointer is over the page panel.
  if (helpSession.open) {
    const hl = helpSession.layout();
    if (pointInRect(hl.pagePanel, x, y)) {
      e.preventDefault();
      helpSession.scrollBy(Math.sign(e.deltaY) * HELP_LINE_H * HELP_SCROLL_LINES, hl);
      return;
    }
  }
  if (screen === 'editor' && libOpen && !dialog) {
    const ml = computeMapLibrary(layout, editorLib, libMode, libScroll);
    if (pointInRect(ml.list, x, y)) {
      e.preventDefault();
      libScroll = Math.min(Math.max(0, libScroll + Math.sign(e.deltaY) * 26), ml.maxScroll);
      return;
    }
  }
  // The Records viewer scrolls its table three rows per notch while the pointer is over the data panel.
  if (recordsSession.open) {
    const rl = computeRecordsLayout(layout, profile.runs, recordsSession.scroll);
    if (pointInRect(rl.data, x, y)) {
      e.preventDefault();
      recordsSession.scrollBy(Math.sign(e.deltaY) * RECORDS_ROW_H * 3, rl);
      return;
    }
  }
  // The Global Upgrades list scrolls three rows per notch while the pointer is over its list field.
  if (upgradesSession.open) {
    const ul = computeUpgradesLayout(layout, state, upgradesSession.tab, upgradesSession.scroll);
    if (pointInRect(ul.listField, x, y)) {
      e.preventDefault();
      upgradesSession.scrollBy(Math.sign(e.deltaY) * 3, ul);
      return;
    }
  }
  // The gallery scrolls one row per notch while the pointer is inside its view.
  if (screen === 'maps') {
    const grid = computeMapGrid(layout.client, ROSTER.length, mapsScroll);
    if (pointInRect(grid.view, x, y)) {
      e.preventDefault();
      mapsScroll = clampMapScroll(mapsScroll + Math.sign(e.deltaY), grid.scrollMax);
      return;
    }
  }
  // The News panel scrolls three lines per notch while the pointer is over it (docs/NEWS-PANEL.md).
  if (screen === 'menu' && menuNewsAt(layout, x, y)) {
    e.preventDefault();
    const news = computeMenuNews(layout, menuNewsScroll);
    menuNewsScroll = Math.max(0, Math.min(news.maxScroll, menuNewsScroll + Math.sign(e.deltaY) * NEWS_LINE_H * 3));
    return;
  }
  if (!achievementSession.open) return;
  const { al } = achievementHit(x, y);
  if (!pointInRect(al.window, x, y)) return;
  e.preventDefault();
  achievementSession.scrollBy(e.deltaY, al);
}, { passive: false });

function typingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

window.addEventListener('keydown', (e) => {
  if (testEvents.has(e) && screen !== 'run') return;
  if (e.repeat) return;
  if (typingTarget(e.target)) return;
  if (screen === 'run' && e.key === 'F1' && !dialog && !recordsSession.open &&
      !restoreSession.open && !achievementSession.open && !upgradesSession.open) {
    e.preventDefault();
    helpCancel();
    menuAction('show-help');
    helpSession.locate(profile);
    return;
  }
  // The Konami code runs on every screen but only while the gate is still closed; once unlocked it
  // never listens again, and a focused text field (save-name, seed, load) never feeds it.
  if (!cheatsEnabled()) {
    konamiCursor = advanceKonami(konamiCursor, e.key);
    if (konamiCursor >= KONAMI_SEQUENCE.length) {
      profile.cheatsUnlocked = true;
      saveProfile(profile);
      setCheatsUnlocked(true);
      konamiCursor = 0;
      hud.showNotice(t('menu.cheats'), secondsToTicks(2));
    }
  }
  const key = e.key.toLowerCase();
  if (screen === 'menu') {
    if (helpCursor && key === 'escape') {
      helpCancel();
      return;
    }
    if (recordsSession.open && key === 'escape') {
      recordsSession.hide();
      return;
    }
    if (loadOpen) {
      if (key === 'escape') {
        loadOpen = false;
        loadText = '';
        loadStatus = '';
      }
      return;
    }
    // The Play-discard confirm: Enter (the default) keeps the save, Esc closes, Y discards.
    if (dialog) {
      if (key === 'enter' || key === 'escape') dialog = null;
      else if (key === 'y') menuDialogAction('discard-run');
      return;
    }
    if (key === 'enter') {
      if (continueState !== null) startContinue();
      else openMaps();
    } else if (key === 'p') {
      if (continueState !== null) askDiscardSave();
      else openMaps();
    } else if (key === 'e') openEditorScreen();
    else if (key === 'l') openLoadDialog();
    else if (key === 'd') startDaily();
    return;
  }
  if (screen === 'maps') {
    const grid = computeMapGrid(layout.client, ROSTER.length, mapsScroll);
    const r = mapGalleryKey(mapsFocus, key, grid.rowsVisible, unlockedCount(profile.runs));
    mapsFocus = r.focus;
    if (r.action === 'start') startSelectedMap();
    else if (r.action === 'back') closeMaps();
    else mapsScroll = scrollForFocus(mapsFocus, grid.scrollMax, mapsScroll, grid.rowsVisible);
    return;
  }
  if (screen === 'editor') {
    if (key === 'escape') {
      // Each modal closes on its own first; the visible Exit button and File > Exit are the
      // guaranteed ways out, so nothing can be mistaken for a dead end any more.
      if (dialog && libOpen) { dialog = null; return; }
      if (libOpen) closeLibrary();
      else if (saveNameOpen) {
        saveNameOpen = false;
        nameInput.blur();
      } else if (dialog) dialog = null;
      else exitEditor();
      return;
    }
    if (libOpen || saveNameOpen || dialog || e.altKey) return;
    if (e.ctrlKey || e.metaKey) {
      const action = key === 'z' ? (e.shiftKey ? 'redo' : 'undo') :
        key === 'y' ? 'redo' : key === 's' ? 'save' : key === 'o' ? 'open' : null;
      if (action) {
        e.preventDefault();
        if (action === 'save' && e.shiftKey) {
          finishStroke();
          editorSave(true);
        } else handleEditorAction(action);
      }
    } else if (/^[1-7]$/.test(key)) {
      finishStroke();
      selectEditorTool(editor, EDITOR_TOOLS[Number(key) - 1]);
    } else if (key === 'enter') handleEditorAction('test');
    return;
  }
});

function towerSound(kind: TowerKind): SoundName {
  switch (kind) {
    case 'gun':
      return 'gun';
    case 'cannon':
      return 'cannon';
    case 'taser':
      return 'taser';
    case 'laser':
      return 'laser';
    case 'frost':
      return 'frost';
    case 'aa':
      return 'cannon';
    case 'beacon':
      return 'cannon';
    case 'repair':
      return 'gun';
    case 'wall':
      return 'cannon';
    case 'cursor':
      return 'gun';
  }
}

/** Drain the sim's one-shot events into sound and view effects, clearing the queue each frame. */
function drainEvents(): void {
  if (state.events.length === 0) return;
  let shakeAmplitude = 0;
  let shakeFreezeMs = 0;
  for (const ev of state.events) {
    const impulse = shakeImpulseFor(ev);
    if (impulse) {
      shakeAmplitude = Math.max(shakeAmplitude, impulse.amplitude);
      shakeFreezeMs = Math.max(shakeFreezeMs, impulse.freezeMs);
    }
    switch (ev.type) {
      case 'shot': {
        const tower = state.towers.find((t) => t.id === ev.towerId);
        effects.addShot(tower, ev.x, ev.y);
        if (tower) {
          sfx.play(towerSound(tower.kind));
          // A Mortar (Cannon branch A) kicks its turret; the shake is presentation-only (docs/MORTAR-RECOIL.md).
          if (isMortar(tower)) board.noteRecoil(tower.id, state.tick);
          // A Frost fires a radial pulse: the ring expands from the tower to its radius (docs/FROST-PULSE.md).
          if (tower.kind === 'frost') board.noteFrostPulse(tower, state);
        }
        break;
      }
      case 'damage': {
        // A shielded enemy (or a Bastion) shows a shield arc instead of a hit spark.
        const target = state.enemies.find((e) => e.id === ev.id);
        if (target && (target.kind === 'shielded' || target.kind === 'shielded-boss')) {
          effects.addShieldHit(ev.x, ev.y);
        } else {
          effects.addHitSpark(ev.x, ev.y);
        }
        if (ev.dirX !== undefined && ev.dirY !== undefined) {
          effects.addKnockback(ev.id, ev.dirX, ev.dirY, state.tick);
        }
        numbers.addDamage(ev.x, ev.y, ev.amount, ev.weak, !!ev.crit, state.tick, ev.id);
        effects.addHitFlash(ev.id, ev.damageType, state.tick);
        break;
      }
      case 'hit':
        effects.addHitFlash(ev.id, ev.damageType, state.tick);
        break;
      case 'shieldHit':
        effects.addShieldHit(ev.x, ev.y);
        numbers.addShield(ev.x, ev.y, ev.absorbed, state.tick);
        break;
      case 'kill':
        effects.addDeath(ev.kind, ev.x, ev.y, ev.heading);
        sfx.play('kill', { pitch: 1 + 0.06 * Math.min(state.pointer.combo, 12) });
        break;
      case 'leak':
        effects.addLeak(ev.x, ev.y);
        sfx.play('leak');
        break;
      case 'popupEscaped':
        hud.showNotice(t('shell.notice.popupEscaped'));
        break;
      case 'waveStarted': {
        sfx.play('waveStart');
        const plan = surgeBannerPlan(ev.wave, state.surgeSeed);
        if (plan) surgeBanner.show(plan, state.tick);
        break;
      }
      case 'waveCleared':
        sfx.play('waveClear');
        break;
      case 'wallDamaged':
        effects.addHitSpark(ev.x, ev.y);
        break;
      case 'wallDestroyed':
        effects.addHitSpark(ev.x, ev.y);
        sfx.play('cannon');
        break;
      case 'turretShot':
        effects.addBreacherShot(ev.x, ev.y, ev.targetX, ev.targetY);
        effects.addHitSpark(ev.targetX, ev.targetY);
        sfx.play('gun');
        break;
      case 'towerOffline':
        effects.addHitSpark(ev.x, ev.y);
        sfx.play('cannon');
        break;
      case 'towerWrecked':
        effects.addBurst(ev.x, ev.y, 1.2);
        effects.addHitSpark(ev.x, ev.y);
        sfx.play('cannon');
        break;
      case 'adSpawned':
        sfx.play('ad');
        break;
      case 'adDismissed':
        sfx.play('adClose');
        break;
      case 'traySpawned':
        sfx.play('ad');
        break;
      case 'trayClaimed':
        sfx.play('adClose');
        hud.showNotice(BUFF_LINES[ev.kind]);
        break;
      case 'toggleChanged':
        if (ev.open) hud.showNotice(t('shell.notice.shutterOpen', { index: ev.index }), 120);
        else hud.showNotice(t('shell.notice.shutterClosed', { index: ev.index }), 120);
        break;
      case 'burst':
        effects.addBurst(ev.x, ev.y, ev.radius);
        break;
      case 'mineDetonated':
        effects.addHitSpark(ev.x, ev.y);
        effects.addBurst(ev.x, ev.y, MINE_BLAST_RADIUS);
        sfx.play('cannon');
        break;
      case 'towerUnlocked':
        hud.showNotice(ev.kinds.map((k) => t('shell.notice.towerUnlocked', { name: towerName(k) })).join(', '));
        break;
      case 'enemySpawned':
        if (addSeenEnemies(profile, [ev.kind])) saveProfile(profile);
        break;
      case 'click':
        break;
    }
  }
  if (shakeAmplitude > 0) shake.impulse(shakeAmplitude, state.tick, shakeFreezeMs);
  state.events = [];
}

const PERF_HIDDEN: ReadonlySet<string> = (() => {
  const raw = new URLSearchParams(location.search).get('hide');
  return new Set(raw ? raw.split(',').filter(Boolean) : []);
})();

/** The frame-time readout (`?fps=1`) shows the smoothed frame time and the derived rate. */
const PERF_FPS = new URLSearchParams(location.search).get('fps') === '1';

/**
 * The frame-time governor (docs/PERFORMANCE.md §1). Presentation-only: it decides the quality level
 * `board.draw` uses, and nothing else. `?quality=full` pins it so a comparison run never steps down.
 */
const QUALITY_PIN = qualityPin();
let quality: QualityLevel = QUALITY_PIN ?? 'full';
let governorSamples = 0;

// The Cheats -> Debug HUD readout (docs/PERFORMANCE.md). Built once and hidden by default; the
// per-frame call is a no-op while it is hidden, so an ordinary session pays nothing for it.
const perfHud = createPerfHud({
  app,
  root,
  quality: () => quality,
  boardCell: () => layout.board.cell,
  clientSize: () => ({ w: layout.client.w, h: layout.client.h }),
  uiScale: effectiveScale,
});
perfHud.setVisible(profile.debugHud);

// The View -> Synergy lines toggle. Session-only on purpose: it changes nothing but what is drawn,
// so it never touches the save, the sim or the RNG (docs/SYNERGIES.md §5).
let showSynergyLines = true;

/** Debug-only per-stage timings: `?prof=1`, read back from `window.__perf`. */
const PERF_PROF = new URLSearchParams(location.search).get('prof') === '1';
function pmark(name: string, fn: () => void): void {
  if (!PERF_PROF) {
    fn();
    return;
  }
  const t0 = performance.now();
  fn();
  const w = window as unknown as { __perf?: Record<string, { sum: number; max: number; n: number }> };
  const all = (w.__perf ??= {});
  const s = (all[name] ??= { sum: 0, max: 0, n: 0 });
  const dt = performance.now() - t0;
  s.sum += dt;
  s.n += 1;
  if (dt > s.max) s.max = dt;
}

app.ticker.add((ticker) => {
  // The modal reader covers the board. Freeze time without changing the saved pause setting.
  if (reader.dialog.open) return;
  const jsStart = performance.now();
  let simMs = 0;
  const running = screen === 'run';
  if (running) {
    // The governor samples the real frame time every run frame and picks the quality level; a pin
    // (`?quality=`) still samples (for the readout) but never lets the level move.
    const governorDecides = nextQuality(quality, ticker.deltaMS, governorSamples++);
    quality = QUALITY_PIN ?? governorDecides;

    const simStart = performance.now();
    const alpha = step(state, ticker.deltaMS);
    simMs = performance.now() - simStart;
    drainEvents();
    if (!state.cheatsUsed) {
      syncAchievements();
      syncBestWave();
      syncProfileAchievements();
    }
    syncRunSave();
    // Persist cross-run counters the sim just advanced (maps cleared, lifetime boss kills).
    if (state.profileDirty) {
      state.profileDirty = false;
      saveProfile(profile);
    }
    // shadow-reload: a reload after a prior run, then the first wave of the new session clears.
    if (reloadedAfterRun && state.clearedWaves >= 1) {
      notifyAchievement(state, 'shadow-reload');
      reloadedAfterRun = false;
    }
    // shadow-hover: a tooltip stays open for 60 cumulative seconds.
    if (tooltip.showing) {
      tooltipHoverMs += ticker.deltaMS;
      if (tooltipHoverMs >= 60_000) {
        notifyAchievement(state, 'shadow-hover');
        tooltipHoverMs = 0;
      }
    } else {
      tooltipHoverMs = 0;
    }
    // shadow-clippy: every currently-unlocked Help page visited before any wave clears.
    if (state.wave === 0 && helpSession.visitedCount(profile) >= HELP_PAGES.filter((p) => pageUnlocked(p, profile)).length) {
      notifyAchievement(state, 'shadow-clippy');
    }
    if (state.cheatsUsed && cheatNotified !== state) {
      cheatNotified = state;
      hud.showNotice(t('shell.notice.cheats'), 240);
    }
    pmark('board', () =>
      board.draw(
        state,
        layout,
        alpha,
        { col: mouse.hover.col, row: mouse.hover.row, onBoard: mouse.hover.onBoard, x: mouse.hover.x, y: mouse.hover.y },
        (id, tick) => effects.knockbackOffset(id, tick),
        quality,
        showSynergyLines,
        (id, tick) => effects.hitFlash(id, tick),
      ),
    );
    if (!PERF_HIDDEN.has('fx')) pmark('effects', () => effects.draw(state, layout, quality));
    if (!PERF_HIDDEN.has('fx')) pmark('numbers', () => numbers.draw(state, layout));
    pmark('bossBars', () => bossBars.draw(state, layout, profile.shakeOn));
    const frameMs = qualityFrameMs();
    pmark('hud', () =>
      hud.draw(
        state,
        layout,
        mouse.hover.hud,
        {
          quality,
          frameMs,
          fps: Math.round(1000 / frameMs),
          showFps: PERF_FPS,
        },
        helpCursor,
        mouse.hover.x,
        mouse.hover.y,
      ),
    );
    pmark('ad', () => ad.draw(state));
    pmark('tray', () => trayView.draw(state));
    surgeBanner.draw(state, layout);
    helpView.draw(helpSession, profile, mouse.hover.x, mouse.hover.y, state.clock);
    if (helpSession.open && helpSession.navVisible && helpSession.navTab === 'search') {
      const shl = helpSession.layout();
      searchInput.style.color = palCss(PAL.text);
      searchInput.style.display = 'block';
      applyOverlayRect(searchInput, { x: shl.searchField.x + 4, y: shl.searchField.y, w: shl.searchField.w - 48, h: shl.searchField.h }, 11, 4);
    } else {
      searchInput.style.display = 'none';
    }
    restoreView.draw(restoreSession.open, profile, state, layout, restoreSession);
    // The run ending (or a new run starting) takes the dialog down with it.
    if (upgradesSession.open && (state.phase === 'halted' || state.phase === 'victory' || upgradesState !== state)) {
      upgradesSession.hide();
    }
    // The Records viewer is for a live run; once the run ends, it steps aside for the end-of-run modal.
    if (recordsSession.open && (state.phase === 'halted' || state.phase === 'victory')) {
      recordsSession.hide();
    }
    upgradesState = state;
    upgradesView.draw(upgradesSession.open, state, layout, upgradesSession);
    if (achievementSession.open) {
      const m = achievementModel();
      const al = computeAchievementGrid(m, layout.client);
      const hit = achievementGridHitAt(al, m, mouse.hover.x, mouse.hover.y);
      m.hoveredId = hit?.type === 'cell' ? hit.id : null;
      achievementView.draw(m, layout, mouse.hover.x, mouse.hover.y);
    } else {
      achievementView.draw(null, layout);
    }
    dialogView.draw(dialog, layout, mouse.hover.x, mouse.hover.y);
    updateTooltip();
    const shakeOffset = shake.offset(state.tick);
    root.position.set(shakeOffset.x, shakeOffset.y);
  } else {
    root.position.set(0, 0);
  }

  chrome.draw(layout, running ? mouse.hover.menuItem : -1, running ? mouse.hover.titleControl : null, screen === 'maps');
  menuView.draw(layout, running ? menu : null, running ? mouse.hover.menuHover : null, running ? mouse.hover.menuKeyboard : null);
  recordsView.draw(recordsSession, profile, layout);

  // Per-screen content; run-only views are hidden on the menu and in the editor.
  board.root.visible = running;
  effects.root.visible = running;
  numbers.root.visible = running;
  bossBars.root.visible = running;
  hud.root.visible = running;
  surgeBanner.root.visible = running;
  helpView.root.visible = running && helpSession.open;
  reader.button.hidden = !helpView.root.visible || !!dialog || !!menu || achievementSession.open ||
    recordsSession.open || upgradesSession.open || restoreSession.open;
  if (!reader.button.hidden) {
    const { toolbar } = helpSession.layout();
    const scale = effectiveScale();
    // Leave room for the caption controls even when the native button exceeds the toolbar height.
    reader.button.style.left = (toolbar.x + toolbar.w - 80) * scale - 48 + 'px';
    reader.button.style.top = (toolbar.y + toolbar.h) * scale - 25 + 'px';
  }
  if (!running) searchInput.style.display = 'none';
  recordsView.root.visible = recordsSession.open;
  restoreView.root.visible = running && restoreSession.open;
  upgradesView.root.visible = running && upgradesSession.open;
  achievementView.root.visible = running && achievementSession.open;
  ad.root.visible = running;
  menuView.root.visible = running;
  dialogView.root.visible = running || screen === 'menu' || screen === 'editor';
  tooltip.root.visible = running;
  menuScreenView.root.visible = screen === 'menu';
  mapsScreenView.root.visible = screen === 'maps';
  loadDialogView.root.visible = screen === 'menu' && loadOpen;
  editorView.root.visible = screen === 'editor';
  mapLibraryView.root.visible = screen === 'editor' && libOpen;
  nameDialogView.root.visible = screen === 'editor' && saveNameOpen;

  if (screen === 'menu') {
    const label = continueState !== null ? continueLabel(continueState) : null;
    const menuTime = (performance.now() / 1000) % 1_000_000;
    const totals = runTotals(profile.runs);
    menuScreenView.draw(layout, menuHover, {
      continueLabel: label,
      daily: dailyMenu(),
      time: menuTime,
      route: viewRoutes(state)[0],
      bestWave: profile.bestWave,
      runs: totals.runs,
      achievements: profile.achievements.length,
      version: 'v' + pkg.version,
      marqueeOffset: quality === 'lean' ? 0 : undefined,
      newsScroll: menuNewsScroll,
    });
    dialogView.draw(dialog, layout, mouse.hover.x, mouse.hover.y);
    if (loadOpen) {
      loadDialogView.draw(layout, loadText, loadStatus, loadHover);
      const d = computeLoadDialog(layout);
      loadInput.style.display = 'block';
      applyOverlayRect(loadInput, d.field, 13, 4);
    } else {
      loadInput.style.display = 'none';
    }
  } else if (screen === 'editor') {
    editorView.draw(layout, editor, libOpen || saveNameOpen || dialog ? null : editorPointer,
      previewClosed, editorDirty(), editorNotice);
    loadInput.style.display = 'none';
    if (libOpen) {
      mapLibraryView.draw(layout, editorLib, libMode, libSelectedId, libHover, libScroll);
    }
    if (saveNameOpen) {
      nameDialogView.draw(layout, nameHover);
      const d = computeNameDialog(layout);
      nameInput.style.display = 'block';
      applyOverlayRect(nameInput, d.field, 13, 4);
    } else {
      nameInput.style.display = 'none';
    }
    dialogView.draw(dialog, layout, mouse.hover.x, mouse.hover.y);
  } else if (screen === 'maps') {
    loadInput.style.display = 'none';
    nameInput.style.display = 'none';
    mapsScreenView.draw(layout, mapsFocus, mapsHover, mapsBest, mapsScroll, unlockedCount(profile.runs));
  }

  cursor.position.set(mouse.hover.x, mouse.hover.y);
  cursorFallback.position.copyFrom(cursor.position);
  cursor.renderable = cursorFallback.renderable = !touchActive;
  perfHud.frame(performance.now() - jsStart, simMs, ticker.deltaMS);
  flushGameLog();
});

/** True when the pointer is over the help window, which sits above the board and HUD. */
function overHelpWindow(x: number, y: number): boolean {
  if (!helpSession.open) return false;
  const hl = helpSession.layout();
  return pointInRect(hl.window, x, y);
}

/** True when the pointer is over the Records viewer, so a tooltip never shows through it. */
function overRecordsWindow(x: number, y: number): boolean {
  if (!recordsSession.open) return false;
  const rl = computeRecordsLayout(layout, profile.runs, recordsSession.scroll);
  return pointInRect(rl.window, x, y);
}

/** The tooltip lines for a HUD spend control, computed from the same functions the click applies. */
function hudTooltipLines(action: HudAction, s: RunState): TooltipLine[] {
  const tower = selectedTower(s);
  switch (action) {
    case 'pointer':
      return pointerTooltipLines(s.pointer, s.economy.salvage, s.wave, overclockCap(s));
    case 'override':
      return noBuildActive(s)
        ? [t('shell.tooltip.override'), t('shell.tooltip.noBuildRetarget')]
        : [t('shell.tooltip.override')];
    case 'auto':
      return [t('shell.tooltip.auto')];
    case 'upgrade':
      if (noBuildActive(s)) return [NO_BUILD_MESSAGE];
      return tower ? upgradeTooltipLines(tower, s.economy.salvage) : [];
    case 'branchA':
    case 'branchB':
    case 'branchC': {
      if (noBuildActive(s)) return [NO_BUILD_MESSAGE];
      if (!tower) return [];
      const branch: Branch = action.slice('branch'.length) as Branch;
      return branchTooltipLines(tower, branch, s.economy.salvage);
    }
    case 'sell':
      if (noBuildActive(s)) return [NO_BUILD_MESSAGE];
      return tower ? sellTooltipLines(tower, s.treeEffects.sellRefund) : [];
    case 'repairTower':
      if (noBuildActive(s)) return [NO_BUILD_MESSAGE];
      return tower ? repairTooltipLines(tower, s.clock, s.economy.salvage, s.treeEffects.repairSpeedMult) : [];
    case 'target': {
      if (noBuildActive(s)) return [NO_BUILD_MESSAGE];
      if (!tower) return [];
      const reason = targetLockReason(tower.kind);
      return reason === null ? [] : [reason];
    }
    case 'restore':
      return [t('shell.tooltip.restore')];
    case 'upgrades':
      return [t('shell.tooltip.upgrades')];
    default:
      return [];
  }
}

/** Decide what the pointer is over and hand the tooltip its content (or nothing). */
function updateTooltip(): void {
  tooltip.boardScale = effectiveScale();
  const h = mouse.hover;
  const suppressed =
    (touchActive && activePointer === null) ||
    state.selected !== null || // placing a tower
    menu !== null || // dropdown open
    dialog !== null || // modal open
    achievementSession.open || // achievements grid open
    h.menuItem >= 0 || // over the menu bar
    state.phase === 'halted' ||
    state.phase === 'victory' ||
    (state.ad !== null && pointInRect(state.ad, h.x, h.y)) || // over an ad
    overHelpWindow(h.x, h.y) || // over the help viewer
    overRecordsWindow(h.x, h.y); // over the Records viewer

  const viewportW = app.screen.width / effectiveScale();
  const viewportH = app.screen.height / effectiveScale();

  // Over the Global Upgrades window: a row's detail (and its shortfall), or nothing at all, so the
  // board and HUD tooltips never show through the dialog.
  if (!suppressed && upgradesSession.open) {
    const hit = upgradesHitAt(computeUpgradesLayout(layout, state, upgradesSession.tab, upgradesSession.scroll), h.x, h.y);
    if (hit !== null) {
      const def = hit.type === 'row' ? GLOBAL_UPGRADES.find((d) => d.id === hit.id) : undefined;
      if (def) {
        tooltip.update({ key: 'upgrade' + ':' + def.id, lines: globalUpgradeTooltipLines(def, state) }, h.x, h.y, viewportW, viewportH);
      } else {
        tooltip.update({ key: null, lines: [] }, h.x, h.y, viewportW, viewportH);
      }
      return;
    }
  }

  // Over the Restore dialog's Tree tab: a hovered node row shows its tooltip; anything else clears the
  // tooltip and returns, so a board or HUD tooltip can never show through the dialog. Tier rows get no
  // tooltip — their whole label is already on screen (docs/TREE-TOOLTIPS.md).
  if (!suppressed && restoreSession.open && restoreSession.tab === 'tree') {
    const hit = restoreHitAt(computeRestoreLayout(layout, profile, state, restoreSession), h.x, h.y);
    if (hit !== null && hit.type === 'node') {
      const node = treeNodeById(hit.id);
      if (node) {
        tooltip.update({ key: 'tree' + ':' + hit.id, lines: treeNodeTooltipLines(node, profile) }, h.x, h.y, viewportW, viewportH);
        return;
      }
    }
    tooltip.update({ key: null, lines: [] }, h.x, h.y, viewportW, viewportH);
    return;
  }

  if (!suppressed) {
    const palette = paletteTowerAt(layout, state, h.x, h.y);
    if (palette !== null) {
      const lines = noBuildActive(state)
        ? [NO_BUILD_MESSAGE]
        : ((): TooltipLine[] => {
            const locked = lockedPaletteLine(palette, state);
            const desc = paletteTooltipLines(palette, state);
            return locked === null ? desc : [locked, ...desc];
          })();
      tooltip.update({ key: 'palette' + ':' + palette, lines }, h.x, h.y, viewportW, viewportH);
      return;
    }
    const hoveredEnemy = h.onBoard && state.phase === 'wave' ? enemyAt(state, h.worldX, h.worldY) : undefined;
    if (hoveredEnemy && isBossVariant(hoveredEnemy.kind)) {
      tooltip.update(
        { key: 'enemy' + ':' + hoveredEnemy.id, lines: enemyTooltipLines(hoveredEnemy) },
        h.x,
        h.y,
        viewportW,
        viewportH,
      );
      return;
    }
    const tower = h.onBoard ? towerAt(state, h.col, h.row) : undefined;
    if (tower) {
      tooltipTowerKinds.add(tower.kind);
      if (tooltipTowerKinds.size >= TOWER_KINDS.length) notifyAchievement(state, 'shadow-tooltip');
      const healed = tower.kind === 'repair' ? repairHealingCount(state.towers, tower, state.clock) : 0;
      const maintenance = tower.kind === 'cursor' ? cursorMaintenanceStatus(state, tower) : null;
      tooltip.update(
        { key: 'tower' + ':' + tower.id, lines: towerTooltipLines(tower, state.clock, state.pointer, pointerDamageMult(state), healed, maintenance, synergyLayout(state).rowsOf.get(tower.id) ?? []) },
        h.x,
        h.y,
        viewportW,
        viewportH,
      );
      return;
    }
    const control = hudControlAt(layout, state, h.x, h.y);
    if (control) {
      const lines = hudTooltipLines(control.action, state);
      if (lines.length > 0) {
        tooltip.update({ key: 'hud' + ':' + control.action, lines }, h.x, h.y, viewportW, viewportH);
        return;
      }
    }
  }

  tooltip.update({ key: null, lines: [] }, h.x, h.y, viewportW, viewportH);
}

app.renderer.on('resize', () => {
  endGesture();
  mouse.release();
  const scale = effectiveScale();
  root.scale.set(scale);
  layout = screenLayout(scale);
  syncViewport();
  helpSession.reclamp(layout);
  // shadow-resize: play in an 800×600 window.
  if (screen === 'run' && Math.abs(app.screen.width - 800) <= 1 && Math.abs(app.screen.height - 600) <= 1) {
    notifyAchievement(state, 'shadow-resize');
  }
});

// Start only once the input controller and resize listener are ready.
watchResolution();

// A closing or backgrounded tab writes immediately (docs/RUN-SAVE.md), so the run and the editor
// draft survive.
window.addEventListener('pagehide', () => {
  maybeSaveRun(true);
  scheduleDraftSave(true);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    endGesture();
    mouse.release();
    maybeSaveRun(true);
    scheduleDraftSave(true);
  }
});

installDiagnosticsIfRequested({
  app,
  root,
  boardCell: () => layout.board.cell,
  clientSize: () => ({ w: layout.client.w, h: layout.client.h }),
  uiScale: effectiveScale,
});
