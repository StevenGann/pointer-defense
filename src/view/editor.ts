import { dashRects } from './route.ts';
import { TICK_HZ } from '../core/time.ts';
import { MAX_TOGGLES, toggleOpenAt } from '../core/levels.ts';
import { textX } from './direction.ts';
import { FieldTiles, fields, fieldBorder, fieldMarks } from './skins/playfield.ts';
import { Container, Graphics, Text } from 'pixi.js';
import { SKIN, FONT, FONT_SIZE, PAL, pointInRect, type Layout, type Rect } from './chrome.ts';
import { mirrorIfRtl } from './direction.ts';
import { textWidth } from './metrics.ts';
import { t } from '../i18n/index.ts';
import { COLS, ROWS } from '../core/grid.ts';
import {
  EDITOR_TOOLS,
  editorToggleAt,
  editorAnalysis,
  TOOL_NAMES,
  type EditorModel,
  type EditorTool,
} from '../core/editor.ts';

export type EditorAction = 'undo' | 'redo' | 'new' | 'open' | 'save' | 'clear' | 'test' | 'copy';

const TOOLBAR_ACTIONS: readonly EditorAction[] = ['undo', 'redo', 'new', 'open', 'save', 'clear', 'test', 'copy'];
const TOOLBAR_LABELS: Readonly<Record<EditorAction, string>> = {
  undo: t('dlg.editor.undo'),
  redo: t('dlg.editor.redo'),
  new: t('dlg.editor.new'),
  open: t('dlg.editor.open'),
  save: t('dlg.editor.save'),
  clear: t('dlg.editor.clear'),
  test: t('dlg.editor.test'),
  copy: t('dlg.editor.copy'),
};

const PALETTE_H = 36;
const PALETTE_GAP = 6;
const TOOLBAR_W = 88;
const TOOLBAR_H = 26;
const TOOLBAR_GAP = 6;
/** The Exit button in the editor's top strip: a beveled button, 18 px tall so it fits the 22 px menu strip. */
const EXIT_H = 18;
const EXIT_PAD_X = 10;

export interface ToggleFieldLayout {
  field: 'periodTicks' | 'openTicks' | 'phaseTicks';
  label: string;
  minus: Rect;
  plus: Rect;
}

export interface EditorLayout {
  board: { x: number; y: number; cell: number };
  preview: Rect;
  saveAs: Rect;
  palette: { tool: EditorTool; rect: Rect }[];
  toolbar: { id: EditorAction; rect: Rect }[];
  togglePanel: { rect: Rect; fields: ToggleFieldLayout[] } | null;
  /** The editor's top strip (the menu bar), which carries the Exit button at its far end. */
  topStrip: Rect;
  /** The Exit button (docs/EDITOR-EXIT.md), beveled like the editor's other controls. */
  exit: Rect;
}

export function computeEditorLayout(l: Layout, model: EditorModel): EditorLayout {
  const pad = 6;
  const palette: { tool: EditorTool; rect: Rect }[] = EDITOR_TOOLS.map((tool, i) => ({
    tool,
    rect: { x: l.leftPanel.x + pad, y: l.leftPanel.y + 34 + i * (PALETTE_H + PALETTE_GAP), w: l.leftPanel.w - pad * 2, h: PALETTE_H },
  }));

  const well = l.boardCol;
  const n = TOOLBAR_ACTIONS.length;
  const toolbarW = Math.min(TOOLBAR_W, Math.floor((well.w - pad * 2 - (n - 1) * TOOLBAR_GAP) / n));
  const toolbarX0 = well.x + Math.floor((well.w - n * toolbarW - (n - 1) * TOOLBAR_GAP) / 2);
  const toolbarY = well.y + well.h - TOOLBAR_H - pad;
  const height = toolbarY - well.y - pad * 2;
  const cell = Math.floor(Math.min((well.w - pad * 2) / COLS, height / ROWS));
  const board = {
    x: well.x + Math.floor((well.w - cell * COLS) / 2),
    y: well.y + pad + Math.floor((height - cell * ROWS) / 2),
    cell,
  };
  const preview = { x: l.rightPanel.x + pad, y: well.y + 99, w: l.rightPanel.w - pad * 2, h: 28 };
  const toolbar = TOOLBAR_ACTIONS.map((id, i) => ({
    id,
    rect: { x: toolbarX0 + i * (toolbarW + TOOLBAR_GAP), y: toolbarY, w: toolbarW, h: TOOLBAR_H },
  }));

  // The Exit button sits in the editor's top strip (the menu bar) at its far end, mirroring in RTL.
  const topStrip: Rect = l.menu;
  const exitW = textWidth(t('menu.file.exit'), FONT_SIZE.small) + EXIT_PAD_X * 2;
  const exitLtr: Rect = {
    x: topStrip.x + topStrip.w - 6 - exitW,
    y: topStrip.y + Math.floor((topStrip.h - EXIT_H) / 2),
    w: exitW,
    h: EXIT_H,
  };
  const exit: Rect = mirrorIfRtl(exitLtr, topStrip);

  let togglePanel: EditorLayout['togglePanel'] = null;
  const shutter = model.selectedShutter;
  const timing = shutter ? editorToggleAt(model, shutter.col, shutter.row) : undefined;
  if (shutter && timing) {
    const x = l.rightPanel.x + pad;
    const w = l.rightPanel.w - pad * 2;
    const source: { field: ToggleFieldLayout['field']; label: string }[] = [
      { field: 'periodTicks', label: t('dlg.editor.togglePeriod') },
      { field: 'openTicks', label: t('dlg.editor.toggleOpen') },
      { field: 'phaseTicks', label: t('dlg.editor.togglePhase') },
    ];
    const fields: ToggleFieldLayout[] = source.map((f, i) => {
      const rowY = l.rightPanel.y + 303 + i * 32;
      return {
        field: f.field,
        label: f.label,
        minus: { x: x + 5, y: rowY, w: 22, h: 22 },
        plus: { x: x + w - 27, y: rowY, w: 22, h: 22 },
      };
    });
    togglePanel = { rect: { x, y: l.rightPanel.y + 272, w, h: 152 }, fields };
  }

  const saveAs = { ...preview, y: well.y + 4, h: 26 };
  return { board, preview, saveAs, palette, toolbar, togglePanel, topStrip, exit };
}

export function editorPaletteAt(l: Layout, model: EditorModel, px: number, py: number): EditorTool | null {
  for (const b of computeEditorLayout(l, model).palette) if (pointInRect(b.rect, px, py)) return b.tool;
  return null;
}

export function editorToolbarAt(l: Layout, model: EditorModel, px: number, py: number): EditorAction | null {
  for (const b of computeEditorLayout(l, model).toolbar) if (pointInRect(b.rect, px, py)) return b.id;
  return null;
}

export interface ToggleNudge {
  field: 'periodTicks' | 'openTicks' | 'phaseTicks';
  dir: -1 | 1;
}

export function editorToggleNudgeAt(l: Layout, model: EditorModel, px: number, py: number): ToggleNudge | null {
  const panel = computeEditorLayout(l, model).togglePanel;
  if (!panel) return null;
  for (const f of panel.fields) {
    if (pointInRect(f.minus, px, py)) return { field: f.field, dir: -1 };
    if (pointInRect(f.plus, px, py)) return { field: f.field, dir: 1 };
  }
  return null;
}

/** Whether a point is on the editor's Exit button (docs/EDITOR-EXIT.md). */
export function editorExitAt(l: Layout, model: EditorModel, px: number, py: number): boolean {
  return pointInRect(computeEditorLayout(l, model).exit, px, py);
}

function makeText(text: string, fill: number, bold = false, size: number = FONT_SIZE.body): Text {
  return new Text({
    text,
    style: { fontFamily: FONT, fontSize: size, fill, fontWeight: bold ? 'bold' : 'normal' },
  });
}


export function editorBoardHit(el: EditorLayout, x: number, y: number) {
  const { board } = el;
  const col = Math.floor((x - board.x) / board.cell);
  const row = Math.floor((y - board.y) / board.cell);
  return col >= 0 && col < COLS && row >= 0 && row < ROWS ? { col, row } : null;
}

export class EditorView {
  readonly root = new Container();
  private readonly fieldTiles = new FieldTiles();
  private readonly icons = new FieldTiles();
  private readonly terrain = this.root.addChild(new Graphics());
  private terrainKey = '';
  private readonly g = this.root.addChild(new Graphics());
  private readonly labels = new Map<string, Text>();

  private label(id: string, value: string, rect: Rect, color = PAL.text, bold = false,
    align: 'start' | 'center' | 'end' = 'center', size: number = FONT_SIZE.small): void {
    let label = this.labels.get(id);
    if (!label) {
      label = this.root.addChild(makeText(value, color, bold, size));
      this.labels.set(id, label);
    }
    label.visible = true;
    label.text = value;
    label.style.fill = color;
    const { anchor, x } = textX(rect, align, 4);
    label.anchor.set(anchor, 0.5);
    label.position.set(Math.round(x), Math.round(rect.y + rect.h / 2));
    label.scale.x = Math.min(1, (rect.w - 8) / Math.max(1, label.getLocalBounds().width));
  }

  private tile(tiles: FieldTiles, tool: EditorTool, x: number, y: number, size: number, open = false): void {
    const g = tiles === this.fieldTiles ? this.terrain : this.g;
    const kind = tool === 'wall' ? 'blocked' : tool === 'no-build' ? 'no-build' : 'buildable';
    const texture = tiles.texture(SKIN.id, kind, size);
    if (texture) g.rect(x, y, size, size).fill({ texture, textureSpace: 'local' });
    fieldMarks(g, SKIN.id, kind, x, y, size, texture !== null);
    if (tool === 'shutter') {
      const ink = SKIN.textColor('accent');
      g.rect(x + 2, y + 2, size - 4, size - 4).stroke({ width: 2, color: ink });
      for (let i = 1; i <= 3; i++) {
        const dx = Math.round(i * size / 4);
        const h = open ? Math.floor(size / 5) : size - 4;
        g.rect(x + dx - 1, y + 2, 2, h).fill(ink);
        if (open) g.rect(x + dx - 1, y + size - 2 - h, 2, h).fill(ink);
      }
    }
  }

  draw(l: Layout, model: EditorModel, pointer: { x: number; y: number } | null,
    previewClosed: boolean, dirty: boolean, notice = ''): void {
    const g = this.g;
    g.clear();
    for (const label of this.labels.values()) label.visible = false;
    const el = computeEditorLayout(l, model);
    const { board, preview } = el;
    const { cell } = board;
    const accent = SKIN.textColor('accent');
    const analysis = editorAnalysis(model);
    const closed = previewClosed && model.toggles.length > 0;
    const route = closed ? analysis.closed : analysis.initial;
    const hot = (r: Rect) => pointer && pointInRect(r, pointer.x, pointer.y);
    const button = (id: string, r: Rect, value: string, enabled = true) => {
      SKIN.push(g, r, !enabled ? 'disabled' : hot(r) ? 'hot' : 'normal');
      this.label(id, value, r, enabled ? PAL.text : PAL.shadow);
    };
    button('leave', el.exit, t('menu.file.exit'));
    for (const { id, rect } of el.toolbar) {
      const enabled = id === 'undo' ? !!model.undoStack.length : id === 'redo' ? !!model.redoStack.length :
        id === 'save' || id === 'copy' || id === 'test' ? !analysis.problem : true;
      button(id, rect, TOOLBAR_LABELS[id], enabled);
    }

    const square = ({ col, row }: { col: number; row: number }): Rect =>
      ({ x: board.x + col * cell, y: board.y + row * cell, w: cell, h: cell });
    const marker = (id: string, tool: 'start' | 'exit', r: Rect) => {
      const color = tool === 'start' ? accent : PAL.danger;
      g.rect(r.x + 1, r.y + 1, r.w - 2, r.h - 2).fill(PAL.face).stroke({ width: 2, color });
      this.label(id, tool === 'start' ? t('dlg.editor.start') : t('dlg.editor.exit'), r, color, true, 'center', FONT_SIZE.body);
    };
    const counts = { floor: 0, wall: 0, shutter: 0, 'no-build': 0 };
    for (const kind of model.tiles) counts[kind]++;
    // SVG textures can become available after the first draw. Rebuild the
    // retained layer when either texture changes, even on an idle board.
    const floor = this.fieldTiles.texture(SKIN.id, 'buildable', cell);
    const wall = this.fieldTiles.texture(SKIN.id, 'blocked', cell);
    const key = [analysis.key, board.x, board.y, cell, SKIN.id, closed, floor?.uid, wall?.uid].join('/');
    if (key !== this.terrainKey) {
      this.terrainKey = key;
      this.terrain.clear();
      model.tiles.forEach((kind, i) => {
        const col = i % COLS, row = Math.floor(i / COLS);
        const { x, y } = square({ col, row });
        const gate = kind === 'shutter' && editorToggleAt(model, col, row);
        this.tile(this.fieldTiles, kind, x, y, cell, !!gate && (closed ? gate.openTicks === gate.periodTicks : toggleOpenAt(gate, 0)));
      });
      fieldBorder(this.terrain, SKIN.id, board);
    }
    const style = fields[SKIN.id];
    for (let i = 1; i < route.length; i++) {
      const a = square(route[i - 1]), b = square(route[i]);
      for (const d of dashRects(a.x + cell / 2, a.y + cell / 2, b.x + cell / 2, b.y + cell / 2, style.dash, style.gap, style.width)) {
        g.rect(d.x, d.y, d.w, d.h).fill(style.ink);
      }
    }
    if (model.start) marker('spawn', 'start', square(model.start));
    if (model.exit) marker('goal', 'exit', square(model.exit));
    if (model.selectedShutter) {
      const r = square(model.selectedShutter);
      g.rect(r.x + 1, r.y + 1, cell - 2, cell - 2).stroke({ width: 3, color: PAL.danger });
    }
    const hit = pointer && editorBoardHit(el, pointer.x, pointer.y);
    if (hit) {
      const r = square(hit);
      g.rect(r.x + 1, r.y + 1, cell - 2, cell - 2).fill({ color: accent, alpha: 0.18 }).stroke({ color: accent, width: 2 });
      const here = (tile: EditorModel['start']) => tile?.col === hit.col && tile.row === hit.row;
      const tool = here(model.start) ? 'start' : here(model.exit) ? 'exit' : model.tiles[hit.row * COLS + hit.col];
      this.label('coord', TOOL_NAMES[tool] + '  (' + (hit.col + 1) + ', ' + (hit.row + 1) + ')', l.statusPanes.middle);
    }
    this.label('dimensions', COLS + '×' + ROWS, l.statusPanes.speed);

    const rowRect = (p: Rect, dy: number, h = 24) => ({ x: p.x + 6, y: p.y + dy, w: p.w - 12, h });
    const left = l.leftPanel, right = l.rightPanel;
    this.label('tools', t('shell.editor.tools'), rowRect(left, 5), accent, true, 'start', FONT_SIZE.body);
    el.palette.forEach(({ tool, rect }, i) => {
      const active = tool === model.tool;
      if (active) SKIN.surface(g, rect, 'field');
      else SKIN.push(g, rect, hot(rect) ? 'hot' : 'normal');
      const icon = mirrorIfRtl({ x: rect.x + 8, y: rect.y + 7, w: 22, h: 22 }, rect);
      if (tool === 'start' || tool === 'exit') marker('icon' + i, tool, icon);
      else if (tool === 'eraser') {
        g.poly([icon.x + 1, icon.y + 14, icon.x + 13, icon.y + 2, icon.x + 21, icon.y + 10, icon.x + 11, icon.y + 20, icon.x + 7, icon.y + 20])
          .fill(PAL.face).stroke({ width: 2, color: PAL.text });
        g.moveTo(icon.x + 7, icon.y + 8).lineTo(icon.x + 15, icon.y + 16).stroke({ color: PAL.text, width: 2 });
      } else this.tile(this.icons, tool, icon.x, icon.y, icon.w);
      const caption = mirrorIfRtl({ ...rect, x: rect.x + 33, w: rect.w - 56 }, rect);
      this.label('tool' + i, TOOL_NAMES[tool], caption, active ? accent : PAL.text, false, 'start', FONT_SIZE.body);
      this.label('key' + i, String(i + 1), { ...rect, x: rect.x + 5, w: rect.w - 10 }, active ? accent : PAL.text, true, 'end');
    });
    const hints = [t('shell.editor.straight'), t('shell.editor.erase'), t('shell.editor.historyKeys'), t('shell.editor.fileKeys'), t('shell.editor.testKey')];
    SKIN.surface(g, rowRect(left, 339, 124), 'group');
    hints.forEach((hint, i) => this.label('hint' + i, hint, { ...rowRect(left, 345 + i * 22), x: left.x + 10, w: left.w - 20 }, PAL.text, false, 'start'));

    this.label('name', (model.name || t('shell.editor.untitled')) + (dirty ? ' *' : ''),
      { x: l.menu.x + Math.floor(l.menu.w / 4), y: l.menu.y, w: Math.floor(l.menu.w / 2), h: l.menu.h }, accent, true);
    button('save-as', el.saveAs, t('shell.editor.saveAs'), !analysis.problem);
    SKIN.surface(g, rowRect(right, 34, 58), 'group');
    this.label('route', t('hud.route', { count: route.length ? route.length : '—' }), rowRect(right, 38), PAL.text, true);
    this.label('valid', analysis.problem ? t('shell.editor.incomplete') : t('shell.editor.valid'), rowRect(right, 62), analysis.problem ? PAL.danger : accent, true);
    button('preview', preview, closed ? t('shell.editor.closed') : t('shell.editor.initial'), !!model.toggles.length);
    SKIN.surface(g, rowRect(right, 140, 116), 'group');
    (['floor', 'wall', 'no-build', 'shutter'] as const).forEach((kind, i) => {
      const r = { ...rowRect(right, 146 + i * 26), x: right.x + 10, w: right.w - 20 };
      this.label('kind' + i, TOOL_NAMES[kind], mirrorIfRtl({ ...r, w: r.w - 50 }, r), PAL.text, false, 'start');
      this.label('count' + i, String(counts[kind]) + (kind === 'shutter' ? ' / ' + MAX_TOGGLES : ''), r, PAL.text, true, 'end');
    });
    if (el.togglePanel && model.selectedShutter) {
      const panel = el.togglePanel;
      const timing = editorToggleAt(model, model.selectedShutter.col, model.selectedShutter.row)!;
      SKIN.surface(g, panel.rect, 'group');
      this.label('timing', TOOL_NAMES.shutter, rowRect(right, 275), accent, true);
      for (const f of panel.fields) {
        button(f.field + '-', f.minus, '−');
        button(f.field + '+', f.plus, '+');
        const seconds = Math.round(timing[f.field] * 100 / TICK_HZ) / 100;
        this.label(f.field, t('dlg.editor.toggleValue', { label: f.label, value: t('shell.editor.seconds', { value: seconds }) }),
          { ...f.minus, x: f.minus.x + 22, w: panel.rect.w - 54 });
      }
      this.label('fine', t('shell.editor.fine'), rowRect(right, 396));
    }
    const message = notice || analysis.problem || (model.tool === 'no-build' ? t('shell.editor.tool.noBuildHint') : t('dlg.editor.ready'));
    this.label('status', message, l.statusPanes.left, notice ? accent : analysis.problem ? PAL.danger : PAL.text, false, 'start');
  }
}
