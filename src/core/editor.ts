import { buildField, pathTiles } from './pathfield.ts';
import { createGrid, toggleIndex, toggleOpenAt } from './levels.ts';
import { COLS, ROWS, type Tile } from './grid.ts';
import { levelFingerprint, levelProblemMessage, MAX_TOGGLES, validateLevel, type Level, type LevelToggle } from './levels.ts';
import { t } from '../i18n/index.ts';

/**
 * The map editor's model: the board being drawn, kept side-effect free of any rendering so the smoke
 * harness can drive it directly. The editor produces a `Level` — nothing downstream needs to change.
 *
 * The board is `COLS x ROWS` tiles of `floor`, `wall` or `shutter`. Start and exit are single markers
 * that always sit on a floor tile; painting a second start (or exit) moves the marker. A shutter tile
 * carries a `LevelToggle` with its own period/open/phase timing.
 */

export type EditorTileKind = 'floor' | 'wall' | 'shutter' | 'no-build';

export type EditorTool = 'floor' | 'wall' | 'shutter' | 'no-build' | 'start' | 'exit' | 'eraser';

export const EDITOR_TOOLS: readonly EditorTool[] = ['floor', 'wall', 'shutter', 'no-build', 'start', 'exit', 'eraser'];

export const TOOL_NAMES: Readonly<Record<EditorTool, string>> = {
  floor: t('shell.editor.tool.floor'),
  wall: t('name.tower.wall'),
  shutter: t('dlg.editor.shutter'),
  'no-build': t('shell.editor.tool.noBuild'),
  start: t('shell.editor.tool.start'),
  exit: t('shell.editor.tool.exit'),
  eraser: t('shell.editor.tool.eraser'),
};

/** A new shutter's timing: 15 s cycle, open just under half, in phase (matches the Turnstile gate A). */
export const DEFAULT_SHUTTER: Readonly<Omit<LevelToggle, 'col' | 'row'>> = {
  periodTicks: 900,
  openTicks: 420,
  phaseTicks: 0,
};

const MAX_UNDO = 100;
const UINT16_MAX = 0xffff;

interface EditorSnapshot {
  tiles: EditorTileKind[];
  start: Tile | null;
  exit: Tile | null;
  toggles: LevelToggle[];
}

export interface EditorModel {
  cols: number;
  rows: number;
  tiles: EditorTileKind[];
  start: Tile | null;
  exit: Tile | null;
  /** One per shutter tile, row-major ordered. */
  toggles: LevelToggle[];
  tool: EditorTool;
  /** The shutter whose timing fields are open for editing, or null. */
  selectedShutter: Tile | null;
  undoStack: EditorSnapshot[];
  redoStack: EditorSnapshot[];
  /** The drawing's name, prefilled into a Save name prompt; empty while unnamed. */
  name: string;
  /** The library entry this drawing came from (Save updates it), or null when it is unsaved. */
  libraryId: string | null;
}

export function createEditor(): EditorModel {
  return {
    cols: COLS,
    rows: ROWS,
    tiles: new Array<EditorTileKind>(COLS * ROWS).fill('floor'),
    start: null,
    exit: null,
    toggles: [],
    tool: 'wall',
    selectedShutter: null,
    undoStack: [],
    redoStack: [],
    name: '',
    libraryId: null,
  };
}

/** Whether the drawing is empty: no painted tile, marker, shutter or name. */
export function editorIsEmpty(model: EditorModel): boolean {
  if (model.start !== null || model.exit !== null) return false;
  if (model.toggles.length > 0) return false;
  if (model.name !== '') return false;
  for (const t of model.tiles) if (t !== 'floor') return false;
  return true;
}

export function editorIndex(model: EditorModel, col: number, row: number): number {
  return row * model.cols + col;
}

export function editorInBounds(model: EditorModel, col: number, row: number): boolean {
  return col >= 0 && col < model.cols && row >= 0 && row < model.rows;
}

export function editorTileAt(model: EditorModel, col: number, row: number): EditorTileKind | undefined {
  return editorInBounds(model, col, row) ? model.tiles[editorIndex(model, col, row)] : undefined;
}

/** The authored toggle on a shutter tile, if any. */
export function editorToggleAt(model: EditorModel, col: number, row: number): LevelToggle | undefined {
  return model.toggles.find((t) => t.col === col && t.row === row);
}

function snapshot(model: EditorModel): EditorSnapshot {
  return { tiles: model.tiles.slice(), start: model.start, exit: model.exit, toggles: model.toggles.map((t) => ({ ...t })) };
}

function restore(model: EditorModel, snap: EditorSnapshot): void {
  model.selectedShutter = null;
  model.tiles = snap.tiles.slice();
  model.start = snap.start;
  model.exit = snap.exit;
  model.toggles = snap.toggles.map((t) => ({ ...t }));
}

// A pointer gesture takes its snapshot on the first actual change. Clicking an
// already painted cell must leave the redo stack intact.
interface Stroke {
  last: Tile;
  erase: boolean;
  lock: boolean;
  axis?: 'col' | 'row';
  changed: boolean;
}
const strokes = new WeakMap<EditorModel, Stroke>();

export function endEditorStroke(model: EditorModel): void {
  strokes.delete(model);
}

export function beginEditorStroke(model: EditorModel, tile: Tile, erase = false, lock = false): string | null {
  endEditorStroke(model);
  if (!erase && (model.tool === 'start' || model.tool === 'exit' || model.tool === 'shutter')) {
    return paintEditor(model, tile.col, tile.row);
  }
  strokes.set(model, { last: tile, erase, lock, changed: false });
  if (!erase) return paintEditor(model, tile.col, tile.row);
  eraseEditor(model, tile.col, tile.row);
  return null;
}

/** Walk grid edges in crossing order, filling corners even between sparse pointer samples. */
export function extendEditorStroke(model: EditorModel, tile: Tile): void {
  const stroke = strokes.get(model);
  if (!stroke || !editorInBounds(model, tile.col, tile.row)) return;
  let { col, row } = stroke.last;
  if (tile.col === col && tile.row === row) return;
  if (stroke.lock) stroke.axis ??= Math.abs(tile.col - col) >= Math.abs(tile.row - row) ? 'col' : 'row';
  const dx = stroke.axis === 'row' ? 0 : tile.col - col;
  const dy = stroke.axis === 'col' ? 0 : tile.row - row;
  const nx = Math.abs(dx), ny = Math.abs(dy);
  for (let i = 0, j = 0; i < nx || j < ny;) {
    if ((2 * i + 1) * ny < (2 * j + 1) * nx) {
      col += Math.sign(dx);
      i++;
    } else {
      row += Math.sign(dy);
      j++;
    }
    if (stroke.erase) eraseEditor(model, col, row);
    else paintEditor(model, col, row);
  }
  stroke.last = { col, row };
}

function pushUndo(model: EditorModel): void {
  const stroke = strokes.get(model);
  if (stroke?.changed) return;
  if (stroke) stroke.changed = true;
  model.undoStack.push(snapshot(model));
  if (model.undoStack.length > MAX_UNDO) model.undoStack.shift();
  model.redoStack.length = 0;
}

export function undoEditor(model: EditorModel): boolean {
  endEditorStroke(model);
  const snap = model.undoStack.pop();
  if (!snap) return false;
  model.redoStack.push(snapshot(model));
  restore(model, snap);
  return true;
}

export function redoEditor(model: EditorModel): boolean {
  endEditorStroke(model);
  const snap = model.redoStack.pop();
  if (!snap) return false;
  model.undoStack.push(snapshot(model));
  restore(model, snap);
  return true;
}

export function clearEditor(model: EditorModel): void {
  endEditorStroke(model);
  pushUndo(model);
  model.tiles = new Array<EditorTileKind>(model.cols * model.rows).fill('floor');
  model.start = null;
  model.exit = null;
  model.toggles = [];
  model.selectedShutter = null;
}

export function selectEditorTool(model: EditorModel, tool: EditorTool): void {
  endEditorStroke(model);
  model.tool = tool;
  if (tool !== 'shutter') model.selectedShutter = null;
}

/** Clear any marker that sits on a tile being replaced by a wall or shutter. */
function clearMarkersAt(model: EditorModel, col: number, row: number): void {
  if (model.start && model.start.col === col && model.start.row === row) model.start = null;
  if (model.exit && model.exit.col === col && model.exit.row === row) model.exit = null;
}

function setShutter(model: EditorModel, col: number, row: number, remove = false): void {
  if (remove && model.selectedShutter?.col === col && model.selectedShutter.row === row) model.selectedShutter = null;
  model.toggles = model.toggles.filter((t) => t.col !== col || t.row !== row);
  if (!remove) model.toggles.push({ col, row, ...DEFAULT_SHUTTER });
  model.toggles.sort((a, b) => a.row - b.row || a.col - b.col);
}

function shutterCount(model: EditorModel): number {
  return model.toggles.length;
}

/**
 * Paint the currently selected tool onto a tile. Returns a plain refusal reason when the stroke is
 * refused (e.g. exceeding the shutter limit), or null when it was applied. Start and exit move rather than
 * duplicate; a wall or shutter painted over a marker clears that marker.
 */
export function paintEditor(model: EditorModel, col: number, row: number): string | null {
  if (!editorInBounds(model, col, row)) return t('shell.editor.bounds');
  const tool = model.tool;
  const idx = editorIndex(model, col, row);
  const tile = model.tiles[idx];
  const hasToggle = editorToggleAt(model, col, row) !== undefined;
  const markerHere = (model.start !== null && model.start.col === col && model.start.row === row) ||
    (model.exit !== null && model.exit.col === col && model.exit.row === row);

  if (tool === 'start') {
    const exitHere = model.exit?.col === col && model.exit?.row === row;
    if (model.start?.col === col && model.start?.row === row && tile === 'floor' && !hasToggle && !exitHere) return null;
    pushUndo(model);
    model.start = { col, row };
    if (exitHere) model.exit = null;
    // Start must sit on floor: replace whatever occupied the tile.
    model.tiles[idx] = 'floor';
    setShutter(model, col, row, true);
    return null;
  }
  if (tool === 'exit') {
    const startHere = model.start?.col === col && model.start?.row === row;
    if (model.exit?.col === col && model.exit?.row === row && tile === 'floor' && !hasToggle && !startHere) return null;
    pushUndo(model);
    model.exit = { col, row };
    if (startHere) model.start = null;
    model.tiles[idx] = 'floor';
    setShutter(model, col, row, true);
    return null;
  }
  if (tool === 'wall') {
    if (tile === 'wall' && !hasToggle && !markerHere) return null;
    pushUndo(model);
    model.tiles[idx] = 'wall';
    setShutter(model, col, row, true);
    clearMarkersAt(model, col, row);
    return null;
  }
  if (tool === 'shutter') {
    const existing = editorToggleAt(model, col, row);
    if (existing) {
      model.selectedShutter = { col, row };
      return null; // already a shutter: just open its timing fields
    }
    if (shutterCount(model) >= MAX_TOGGLES) return t('level.problem.tooManyShutters');
    pushUndo(model);
    model.tiles[idx] = 'shutter';
    setShutter(model, col, row);
    clearMarkersAt(model, col, row);
    model.selectedShutter = { col, row };
    return null;
  }
  if (tool === 'no-build') {
    // Walkable floor the player cannot build on: painted and erased exactly like floor.
    if (tile === 'no-build' && !hasToggle) return null;
    pushUndo(model);
    model.tiles[idx] = 'no-build';
    setShutter(model, col, row, true);
    return null;
  }
  // floor / eraser: buildable floor.
  const removeMarker = tool === 'eraser' && markerHere;
  if (tile === 'floor' && !hasToggle && !removeMarker) return null;
  pushUndo(model);
  if (removeMarker) clearMarkersAt(model, col, row);
  model.tiles[idx] = 'floor';
  setShutter(model, col, row, true);
  return null;
}

/** Right-click erase: always paints floor and removes any shutter, but leaves the start/exit markers. */
export function eraseEditor(model: EditorModel, col: number, row: number): void {
  if (!editorInBounds(model, col, row)) return;
  const idx = editorIndex(model, col, row);
  if (model.tiles[idx] === 'floor' && editorToggleAt(model, col, row) === undefined) return;
  pushUndo(model);
  model.tiles[idx] = 'floor';
  setShutter(model, col, row, true);
}

/** Edit one timing field of a shutter, clamped to the legal range. Returns null on success. */
export function setEditorToggle(
  model: EditorModel,
  col: number,
  row: number,
  field: 'periodTicks' | 'openTicks' | 'phaseTicks',
  value: number,
): string | null {
  const idx = model.toggles.findIndex((t) => t.col === col && t.row === row);
  if (idx < 0) return t('shell.editor.noShutter');
  const toggle = model.toggles[idx];
  if (!Number.isFinite(value)) return t('shell.editor.invalid');

  const period = field === 'periodTicks' ? Math.max(1, Math.min(UINT16_MAX, Math.round(value))) : toggle.periodTicks;
  const open =
    field === 'openTicks'
      ? Math.max(0, Math.min(toggle.periodTicks, Math.round(value)))
      : Math.min(toggle.openTicks, period);
  const phase = field === 'phaseTicks' ? Math.max(0, Math.min(UINT16_MAX, Math.round(value))) : toggle.phaseTicks;

  if (period === toggle.periodTicks && open === toggle.openTicks && phase === toggle.phaseTicks) return null;
  pushUndo(model);
  model.toggles[idx] = { col, row, periodTicks: period, openTicks: open, phaseTicks: phase };
  return null;
}

/** The first validation problem in the current drawing, or null when the map is legal. */
export function editorValidation(model: EditorModel): string | null {
  return editorAnalysis(model).problem;
}

interface Analysis {
  key: string;
  problem: string | null;
  initial: Tile[];
  closed: Tile[];
}
const analyses = new WeakMap<EditorModel, Analysis>();

/** Cache by content so restoring a draft, loading a map or undoing invalidates the preview too. */
export function editorAnalysis(model: EditorModel): Analysis {
  const key = JSON.stringify([model.tiles, model.start, model.exit, model.toggles]);
  const previous = analyses.get(model);
  if (previous?.key === key) return previous;
  const result: Analysis = { key, problem: null, initial: [], closed: [] };
  const { start, exit } = model;
  if (start && exit) {
    const level = editorLevel(model);
    const reason = validateLevel(level);
    if (reason) result.problem = levelProblemMessage(reason);
    const grid = createGrid(level);
    const route = (closed: boolean): Tile[] => {
      const blocked = new Set(model.toggles.filter(gate =>
        closed ? gate.openTicks < gate.periodTicks : !toggleOpenAt(gate, 0)).map(toggleIndex));
      const path = pathTiles(buildField(grid, blocked, exit), start);
      return path.length > 1 ? path : [];
    };
    result.initial = route(false);
    result.closed = model.toggles.length ? route(true) : result.initial;
    if (result.initial.length && !result.closed.length) result.problem = t('shell.editor.sealed');
  } else result.problem = start ? t('shell.editor.placeExit') : t('shell.editor.placeStart');
  analyses.set(model, result);
  return result;
}

/** The level the drawing describes. Call only once a start and exit exist. */
export function editorLevel(model: EditorModel): Level {
  const walls: (readonly [number, number])[] = [];
  const noBuild: (readonly [number, number])[] = [];
  for (let row = 0; row < model.rows; row++) {
    for (let col = 0; col < model.cols; col++) {
      const kind = model.tiles[editorIndex(model, col, row)];
      if (kind === 'wall') walls.push([col, row]);
      else if (kind === 'no-build') noBuild.push([col, row]);
    }
  }
  const toggles = model.toggles.map((t) => ({ ...t }));
  const starts: Tile[] = model.start ? [model.start] : [];
  const exits: Tile[] = model.exit ? [model.exit] : [];
  const level: Level = { id: '', name: model.name, walls, noBuild, starts, exits, toggles };
  return { ...level, id: levelFingerprint(level) };
}

/** Whether the drawing is currently playable (a route exists through floor and open shutters). */
export function editorPlayable(model: EditorModel): boolean {
  return editorValidation(model) === null;
}
