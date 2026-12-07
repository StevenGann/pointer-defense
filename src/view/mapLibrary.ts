import { Container, Graphics, Text } from 'pixi.js';
import { SKIN, applySkinCaptionStyle, drawScrollArrows, plainScrollW, scrollArrowLen, FONT, FONT_SIZE, PAL, pointInRect, type Layout, type Rect } from './chrome.ts';
import { t } from '../i18n/index.ts';
import { isRtl, mirrorIfRtl, textX } from './direction.ts';
import type { EditorMapEntry } from '../core/editorstore.ts';
import type { Level } from '../core/levels.ts';

/**
 * The editor's map library dialog (docs/EDITOR-LIBRARY.md): a list of saved maps — name, date and
 * size — with Load / Delete / Cancel in "open" mode, or Replace / Cancel when the 51st save needs a
 * victim. A small name dialog sits beside it for naming a new Save.
 */

export type MapLibraryMode = 'open' | 'replace';

const DLG_W = 460;
const DLG_TITLE_H = 20;
const DLG_PAD = 12;
const DLG_ROW_H = 26;
const DLG_LIST_H = 260;
const DLG_BUTTON_W = 84;
const DLG_BUTTON_H = 28;
const DLG_BUTTON_GAP = 6;
const DLG_SCROLL_W = 10;

/** A compact "size" for a map row: its walls, plus its shutters when it has any. */
export function mapSizeText(level: Level): string {
  const walls = level.walls.length;
  const toggles = (level.toggles ?? []).length;
  return toggles > 0 ? t('dlg.mapLibrary.wallsShutters', { walls, toggles }) : t('dlg.mapLibrary.walls', { walls });
}

/** An ISO timestamp collapsed to the local date, for the row's date column. */
export function formatSavedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

export interface MapLibraryLayout {
  rect: Rect;
  list: Rect;
  /** The visible rows, newest first, already clipped to the viewport and offset by scroll. */
  rows: { id: string; rect: Rect }[];
  primary: Rect;
  del: Rect | null;
  cancel: Rect;
  maxScroll: number;
  scrollbar: Rect;
  thumb: Rect;
  contentY: number;
}

export function computeMapLibrary(l: Layout, maps: readonly EditorMapEntry[], mode: MapLibraryMode, scroll = 0): MapLibraryLayout {
  const w = Math.min(DLG_W, l.client.w - 40);
  const h = DLG_TITLE_H + DLG_PAD + DLG_LIST_H + DLG_PAD + DLG_BUTTON_H + DLG_PAD;
  const rect: Rect = {
    x: l.client.x + Math.floor((l.client.w - w) / 2),
    y: l.client.y + Math.floor((l.client.h - h) / 2),
    w,
    h,
  };
  const list: Rect = { x: rect.x + DLG_PAD, y: rect.y + DLG_TITLE_H + DLG_PAD, w: w - DLG_PAD * 2, h: DLG_LIST_H };

  // The scroll column: the bar plus a pixel each side. The bar is wider on an era that says so.
  const scrollW = plainScrollW(DLG_SCROLL_W - 2) + 2;
  const rowW = list.w - scrollW;
  const contentH = maps.length * DLG_ROW_H;
  const maxScroll = Math.max(0, contentH - list.h);
  const clampedScroll = Math.min(Math.max(0, scroll), maxScroll);
  const contentY = list.y - clampedScroll;
  const rowX = isRtl() ? list.x + scrollW : list.x;
  const rows = maps.map((m, i) => ({
    id: m.id,
    rect: { x: rowX, y: contentY + i * DLG_ROW_H, w: rowW, h: DLG_ROW_H },
  }));

  const btnY = rect.y + h - DLG_PAD - DLG_BUTTON_H;
  let bx = rect.x + w - DLG_PAD;
  const cancel: Rect = { x: bx - DLG_BUTTON_W, y: btnY, w: DLG_BUTTON_W, h: DLG_BUTTON_H };
  bx -= DLG_BUTTON_W + DLG_BUTTON_GAP;
  let del: Rect | null = null;
  if (mode === 'open') {
    del = { x: bx - DLG_BUTTON_W, y: btnY, w: DLG_BUTTON_W, h: DLG_BUTTON_H };
    bx -= DLG_BUTTON_W + DLG_BUTTON_GAP;
  }
  const primary: Rect = { x: bx - DLG_BUTTON_W, y: btnY, w: DLG_BUTTON_W, h: DLG_BUTTON_H };

  const scrollbar: Rect = { x: isRtl() ? list.x + 1 : list.x + list.w - scrollW + 1, y: list.y + 1, w: scrollW - 2, h: Math.max(0, list.h - 2) };
  const arrow = scrollArrowLen(scrollbar);
  const trackH = scrollbar.h - arrow * 2;
  const thumbH = maxScroll > 0 ? Math.max(18, Math.round(trackH * (list.h / Math.max(1, contentH)))) : trackH;
  const thumbY = maxScroll > 0 ? Math.round((trackH - thumbH) * (clampedScroll / maxScroll)) : 0;
  const thumb: Rect = { x: scrollbar.x, y: scrollbar.y + arrow + thumbY, w: scrollbar.w, h: thumbH };

  return {
    rect,
    list,
    rows,
    primary: mirrorIfRtl(primary, rect),
    del: del === null ? null : mirrorIfRtl(del, rect),
    cancel: mirrorIfRtl(cancel, rect),
    maxScroll,
    scrollbar,
    thumb,
    contentY,
  };
}

export type MapLibraryHit =
  | { type: 'row'; id: string }
  | { type: 'load' }
  | { type: 'delete' }
  | { type: 'cancel' }
  | { type: 'list' }
  | { type: 'window' }
  | null;

export function mapLibraryHitAt(l: Layout, maps: readonly EditorMapEntry[], mode: MapLibraryMode, x: number, y: number, scroll = 0): MapLibraryHit {
  const d = computeMapLibrary(l, maps, mode, scroll);
  if (!pointInRect(d.rect, x, y)) return null;
  if (pointInRect(d.cancel, x, y)) return { type: 'cancel' };
  if (d.del && pointInRect(d.del, x, y)) return { type: 'delete' };
  if (pointInRect(d.primary, x, y)) return { type: 'load' };
  if (pointInRect(d.list, x, y)) {
    for (const r of d.rows) if (pointInRect(r.rect, x, y)) return { type: 'row', id: r.id };
    return { type: 'list' };
  }
  return { type: 'window' };
}

function makeText(text: string, fill: number, bold = false, size: number = FONT_SIZE.body): Text {
  return new Text({
    text,
    style: { fontFamily: FONT, fontSize: size, fill, fontWeight: bold ? 'bold' : 'normal' },
  });
}

const MAX_ROWS = 12;

export class MapLibraryView {
  readonly root = new Container();
  private readonly g = new Graphics();
  private readonly title: Text;
  private readonly nameTexts: Text[] = [];
  private readonly metaTexts: Text[] = [];
  private readonly loadText: Text;
  private readonly deleteText: Text;
  private readonly cancelText: Text;

  constructor() {
    this.root.addChild(this.g);
    this.title = makeText(t('dlg.mapLibrary.openTitle'), PAL.titleInverse, true);
    this.title.anchor.set(0, 0.5);
    this.root.addChild(this.title);
    for (let i = 0; i < MAX_ROWS; i++) {
      const n = makeText('', PAL.text, true);
      n.anchor.set(0, 0.5);
      this.nameTexts.push(n);
      const m = makeText('', PAL.shadow, false, FONT_SIZE.small);
      m.anchor.set(1, 0.5);
      this.metaTexts.push(m);
      this.root.addChild(n, m);
    }
    this.loadText = makeText(t('dlg.mapLibrary.load'), PAL.text);
    this.loadText.anchor.set(0.5, 0.5);
    this.deleteText = makeText(t('dlg.mapLibrary.delete'), PAL.text);
    this.deleteText.anchor.set(0.5, 0.5);
    this.cancelText = makeText(t('dlg.mapLibrary.cancel'), PAL.text);
    this.cancelText.anchor.set(0.5, 0.5);
    this.root.addChild(this.loadText, this.deleteText, this.cancelText);
  }

  draw(
    l: Layout,
    maps: readonly EditorMapEntry[],
    mode: MapLibraryMode,
    selectedId: string | null,
    hover: MapLibraryHit,
    scroll: number,
  ): void {
    const g = this.g;
    g.clear();

    const d = computeMapLibrary(l, maps, mode, scroll);
    g.rect(l.client.x, l.client.y, l.client.w, l.client.h).fill({ color: PAL.dark, alpha: 0.4 });
    SKIN.frame(g, d.rect, true);
    const titleText = mode === 'open' ? t('dlg.mapLibrary.openTitle') : t('dlg.mapLibrary.replaceTitle');
    SKIN.caption(g, { x: d.rect.x + 2, y: d.rect.y + 2, w: d.rect.w - 4, h: DLG_TITLE_H }, titleText, true);

    this.title.text = titleText;
    applySkinCaptionStyle(this.title);
    this.title.position.set(d.rect.x + 6, d.rect.y + 2 + DLG_TITLE_H / 2);

    SKIN.field(g, d.list);

    // Only fully-visible rows are drawn, like the achievements grid.
    let visible = 0;
    for (let i = 0; i < maps.length; i++) {
      const entry = maps[i];
      const r = d.rows[i].rect;
      if (r.y < d.list.y || r.y + r.h > d.list.y + d.list.h) continue;
      if (visible >= MAX_ROWS) break;
      const selected = entry.id === selectedId;
      const rowHovered = hover?.type === 'row' && hover.id === entry.id;
      if (selected) SKIN.selection(g, r);
      else SKIN.push(g, r, rowHovered ? 'hot' : 'normal');
      const nameT = this.nameTexts[visible];
      const metaT = this.metaTexts[visible];
      nameT.text = entry.name;
      nameT.style.fill = selected ? SKIN.textColor('inverse') : PAL.text;
      const np = textX(r, 'start', 6);
      nameT.anchor.x = np.anchor;
      nameT.position.set(np.x, r.y + r.h / 2);
      metaT.text = t('dlg.mapLibrary.meta', { date: formatSavedAt(entry.savedAt), size: mapSizeText(entry.level) });
      metaT.style.fill = selected ? SKIN.textColor('inverse') : PAL.shadow;
      const mp = textX(r, 'end', 6);
      metaT.anchor.x = mp.anchor;
      metaT.position.set(mp.x, r.y + r.h / 2);
      visible++;
    }
    for (let i = visible; i < MAX_ROWS; i++) {
      this.nameTexts[i].text = '';
      this.metaTexts[i].text = '';
    }

    if (d.maxScroll > 0) {
      SKIN.scrollTrack(g, d.scrollbar);
      drawScrollArrows(g, d.scrollbar);
      SKIN.scrollThumb(g, d.thumb, 'normal');
    }

    const primaryLabel = mode === 'open' ? t('dlg.mapLibrary.load') : t('dlg.mapLibrary.replace');
    const primaryHover = hover?.type === 'load';
    const delHover = hover?.type === 'delete';
    const cancelHover = hover?.type === 'cancel';
    const primaryEnabled = selectedId !== null;
    SKIN.push(g, d.primary, primaryHover ? 'hot' : 'normal');
    this.loadText.text = primaryLabel;
    this.loadText.style.fill = primaryEnabled ? PAL.text : PAL.shadow;
    this.loadText.position.set(d.primary.x + d.primary.w / 2, d.primary.y + d.primary.h / 2);
    if (d.del) {
      SKIN.push(g, d.del, delHover ? 'hot' : 'normal');
      this.deleteText.text = t('dlg.mapLibrary.delete');
      this.deleteText.style.fill = selectedId !== null ? PAL.text : PAL.shadow;
      this.deleteText.position.set(d.del.x + d.del.w / 2, d.del.y + d.del.h / 2);
    } else {
      this.deleteText.text = '';
    }
    SKIN.push(g, d.cancel, cancelHover ? 'hot' : 'normal');
    this.cancelText.text = t('dlg.mapLibrary.cancel');
    this.cancelText.style.fill = PAL.text;
    this.cancelText.position.set(d.cancel.x + d.cancel.w / 2, d.cancel.y + d.cancel.h / 2);
  }
}

// --- Name dialog ------------------------------------------------------------------------------

const NAME_W = 360;
const NAME_TITLE_H = 20;
const NAME_PAD = 12;
const NAME_FIELD_H = 24;
const NAME_BUTTON_W = 84;
const NAME_BUTTON_H = 28;

export interface NameDialogLayout {
  rect: Rect;
  field: Rect;
  ok: Rect;
  cancel: Rect;
}

export function computeNameDialog(l: Layout): NameDialogLayout {
  const h = NAME_TITLE_H + NAME_PAD + NAME_FIELD_H + NAME_PAD + NAME_BUTTON_H + NAME_PAD;
  const w = Math.min(NAME_W, l.client.w - 40);
  const rect: Rect = {
    x: l.client.x + Math.floor((l.client.w - w) / 2),
    y: l.client.y + Math.floor((l.client.h - h) / 2),
    w,
    h,
  };
  const field: Rect = { x: rect.x + NAME_PAD, y: rect.y + NAME_TITLE_H + NAME_PAD, w: w - NAME_PAD * 2, h: NAME_FIELD_H };
  const ok: Rect = { x: rect.x + w - NAME_PAD - NAME_BUTTON_W * 2 - 6, y: rect.y + h - NAME_PAD - NAME_BUTTON_H, w: NAME_BUTTON_W, h: NAME_BUTTON_H };
  const cancel: Rect = { x: ok.x + NAME_BUTTON_W + 6, y: ok.y, w: NAME_BUTTON_W, h: NAME_BUTTON_H };
  return { rect, field, ok: mirrorIfRtl(ok, rect), cancel: mirrorIfRtl(cancel, rect) };
}

export function nameDialogButtonAt(l: Layout, px: number, py: number): 'ok' | 'cancel' | null {
  const d = computeNameDialog(l);
  if (pointInRect(d.ok, px, py)) return 'ok';
  if (pointInRect(d.cancel, px, py)) return 'cancel';
  return null;
}

export class NameDialogView {
  readonly root = new Container();
  private readonly g = new Graphics();
  private readonly title: Text;
  private readonly field: Text;
  private readonly ok: Text;
  private readonly cancel: Text;

  constructor() {
    this.title = makeText(t('dlg.mapLibrary.saveTitle'), PAL.titleInverse, true);
    this.field = makeText('', PAL.text);
    this.ok = makeText(t('dlg.mapLibrary.ok'), PAL.text);
    this.cancel = makeText(t('dlg.mapLibrary.cancel'), PAL.text);
    this.title.anchor.set(0, 0.5);
    this.field.anchor.set(0, 0.5);
    this.ok.anchor.set(0.5, 0.5);
    this.cancel.anchor.set(0.5, 0.5);
    this.root.addChild(this.g, this.title, this.field, this.ok, this.cancel);
  }

  draw(l: Layout, text: string, hover: 'ok' | 'cancel' | null): void {
    const g = this.g;
    g.clear();
    const d = computeNameDialog(l);

    g.rect(l.client.x, l.client.y, l.client.w, l.client.h).fill({ color: PAL.dark, alpha: 0.4 });
    SKIN.frame(g, d.rect, true);
    SKIN.caption(g, { x: d.rect.x + 2, y: d.rect.y + 2, w: d.rect.w - 4, h: NAME_TITLE_H }, t('dlg.mapLibrary.saveTitle'), true);

    this.title.text = t('dlg.mapLibrary.saveTitle');
    applySkinCaptionStyle(this.title);
    this.title.position.set(d.rect.x + 6, d.rect.y + 2 + NAME_TITLE_H / 2);

    SKIN.field(g, d.field);
    this.field.text = text;
    this.field.position.set(d.field.x + 4, d.field.y + d.field.h / 2);

    SKIN.push(g, d.ok, hover === 'ok' ? 'hot' : 'normal');
    SKIN.push(g, d.cancel, hover === 'cancel' ? 'hot' : 'normal');
    this.ok.text = t('dlg.mapLibrary.ok');
    this.ok.position.set(d.ok.x + d.ok.w / 2, d.ok.y + d.ok.h / 2);
    this.cancel.text = t('dlg.mapLibrary.cancel');
    this.cancel.position.set(d.cancel.x + d.cancel.w / 2, d.cancel.y + d.cancel.h / 2);
  }
}
