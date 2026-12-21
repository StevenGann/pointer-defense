import { fields } from './skins/playfield.ts';
import { Container, Graphics, Sprite, Text, Texture, TextureSource } from 'pixi.js';
import { paintedChrome, dottedLine, drawScrollArrows, SKIN, FONT, FONT_SIZE, PAL, type Layout, type Rect } from './chrome.ts';
import { currentLocaleName, t } from '../i18n/index.ts';
import { levelName } from '../i18n/names.ts';
import { isRtl, textX } from './direction.ts';
import { COLS, ROWS } from '../core/grid.ts';
import type { Level } from '../core/levels.ts';
import { ROSTER, rosterGateAt, rosterLevelAt } from '../core/roster.ts';
import { levelThumbnail, type ThumbCell } from '../core/thumb.ts';
import {
  mapGridMetrics,
  MAP_CARD_W,
  MAP_CARD_H,
  MAP_GRID_COLS,
  MAP_NAME_SIZE,
  MAP_HISTORY_SIZE,
} from './mapSelect.ts';

/**
 * The map-selection gallery (docs/MAP-SELECT.md): a three-column grid of cards inside the main client
 * area, drawn with the same raised bevel and focus ring the menu buttons use. Each card's thumbnail
 * is rasterised once per level at 6 px a cell and cached by level id, so the per-frame draw only
 * moves sprites and sets text — it never re-rasterises or allocates a new graphics object.
 *
 * Cards live in a masked layer clipped to the scrollable view; when the grid overflows, a sunken
 * scrollbar with a raised thumb is drawn on the client edge.
 */

const THUMB_CELL = 6;
const THUMB_W = COLS * THUMB_CELL;
const THUMB_H = ROWS * THUMB_CELL;
const CARD_PAD = 8;

/**
 * The label row below a thumbnail (docs/THEMES-3.md). One shared source for the selection fill and
 * the two text lines, so a highlighted card's label occupies exactly the box an unselected card's
 * does — same x, same y, same height, same baseline — with only the fill and marquee added.
 */
const LABEL_FILL_DY = CARD_PAD + THUMB_H + 3;
const LABEL_FILL_H = 34;
/** The name line's centre, measured from the card top. */
const LABEL_NAME_DY = LABEL_FILL_DY + 8;
/** The history line's centre, measured from the card top. */
const LABEL_HISTORY_DY = LABEL_FILL_DY + 24;

const thumbTextures = new Map<string, Texture>();

/** A hex string for a PAL colour, for the thumbnail canvas. */
function css(color: number): string {
  return '#' + color.toString(16).padStart(6, '0');
}

/** A colour darkened by 8 % (each channel scaled by 0.92), for the no-build thumbnail tile. */
function darken8(color: number): number {
  const r = Math.round(((color >> 16) & 0xff) * 0.92);
  const g = Math.round(((color >> 8) & 0xff) * 0.92);
  const b = Math.round((color & 0xff) * 0.92);
  return (r << 16) | (g << 8) | b;
}

/** The fill colour for a thumbnail cell: the floor colour, darkened 8 % for a no-build tile. */
export function thumbBase(cell: ThumbCell): string {
  const field = fields[SKIN.id];
  switch (cell) {
    case 'wall': return css(field.wall);
    case 'route': return css(field.ink);
    case 'no-build': return css(SKIN.id === 'dos' ? field.ink : darken8(field.floor));
    case 'spawn':
    case 'exit': return css(PAL.shadow);
    default: return css(field.floor);
  }
}

/** Rasterise a level's description once into a 120 x 72 texture, cached by level id. */
export function thumbnailTexture(level: Level): Texture {
  const cached = thumbTextures.get(level.id);
  if (cached) return cached;
  const tex = rasterizeThumb(level);
  thumbTextures.set(level.id, tex);
  return tex;
}

/** The number of levels whose thumbnail has been rasterised so far, for the smoke harness. */
export function thumbCacheSize(): number {
  return thumbTextures.size;
}

/** Drop every cached thumbnail so a theme switch re-rasterises them in the new palette. */
export function clearThumbCache(): void {
  for (const tex of thumbTextures.values()) tex.destroy();
  thumbTextures.clear();
}

/** Rasterise one level's cell description. Headless (no canvas) it returns a blank texture of the
 *  right size so the cache still exercises its one-per-id contract without a renderer. */
function rasterizeThumb(level: Level): Texture {
  const cells = levelThumbnail(level);
  if (typeof document === 'undefined') return new Texture({ source: new TextureSource({ width: THUMB_W, height: THUMB_H }) });
  const canvas = document.createElement('canvas');
  canvas.width = THUMB_W;
  canvas.height = THUMB_H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = cells[r * COLS + c];
        ctx.fillStyle = thumbBase(cell);
        ctx.fillRect(c * THUMB_CELL, r * THUMB_CELL, THUMB_CELL, THUMB_CELL);
        if (cell === 'spawn' || cell === 'exit') {
          ctx.fillStyle = css(cell === 'spawn' ? (SKIN.id === 'dos' ? PAL.ok : PAL.title) : PAL.danger);
          ctx.fillRect(c * THUMB_CELL + 1, r * THUMB_CELL + 1, THUMB_CELL - 2, THUMB_CELL - 2);
        }
      }
    }
  }
  return Texture.from(canvas);
}

function makeText(text: string, fill: number, bold = false, size: number = FONT_SIZE.body): Text {
  return new Text({
    text,
    style: { fontFamily: FONT, fontSize: size, fill, fontWeight: bold ? 'bold' : 'normal' },
  });
}

export class MapsScreenView {
  readonly root = new Container();
  private readonly listGfx = new Graphics();
  private readonly cardsLayer = new Container();
  private readonly cardGfx = new Graphics();
  private readonly scrollGfx = new Graphics();
  /** The clip mask over the cards layer, rebuilt only when the client rect changes. */
  private readonly mask = new Graphics();
  private readonly titleText: Text;
  private readonly thumbSprites: Sprite[] = [];
  private readonly nameTexts: Text[] = [];
  private readonly historyTexts: Text[] = [];
  /** Status-bar text: the focused map's name and the shipped map count (docs/MAP-SELECT.md). */
  private readonly statusName: Text;
  private readonly statusCount: Text;
  /** Pre-allocated card positions, written each frame so a draw never allocates an array. */
  private readonly cardXs: number[] = new Array<number>(ROSTER.length);
  private readonly cardYs: number[] = new Array<number>(ROSTER.length);
  private maskKey = '';
  private lastDraw?: { layout: Layout; best: ReadonlyMap<string, number>; key: string };

  constructor() {
    this.titleText = makeText(t('shell.maps.title'), PAL.accent, true);
    this.titleText.anchor.set(0.5, 0.5);
    this.root.addChild(this.titleText);

    this.statusName = makeText('', PAL.text);
    this.statusName.anchor.set(0, 0.5);
    this.root.addChild(this.statusName);
    this.statusCount = makeText('', PAL.text);
    this.statusCount.anchor.set(0, 0.5);
    this.root.addChild(this.statusCount);

    this.cardsLayer.addChild(this.cardGfx);
    for (let i = 0; i < ROSTER.length; i++) {
      const spr = new Sprite();
      this.thumbSprites.push(spr);
      this.cardsLayer.addChild(spr);
      const name = makeText('', PAL.text, true, MAP_NAME_SIZE);
      name.anchor.set(0.5, 0.5);
      this.nameTexts.push(name);
      this.cardsLayer.addChild(name);
      const history = makeText('', PAL.shadow, false, MAP_HISTORY_SIZE);
      history.anchor.set(0.5, 0.5);
      this.historyTexts.push(history);
      this.cardsLayer.addChild(history);
    }
    this.cardsLayer.mask = this.mask;
    this.root.addChild(this.listGfx, this.cardsLayer, this.scrollGfx);
  }

  draw(l: Layout, focus: number, hover: number | null, best: ReadonlyMap<string, number>, scroll: number, unlocked: number): void {
    // History is a fresh snapshot each time the gallery opens.
    const drawKey = [focus, hover, scroll, unlocked, currentLocaleName(), SKIN.id].join('|');
    const last = this.lastDraw;
    if (last && last.layout === l && last.best === best && last.key === drawKey) return;
    this.lastDraw = { layout: l, best, key: drawKey };
    const g = this.cardGfx;
    g.clear();
    this.scrollGfx.clear();
    this.listGfx.clear();

    this.titleText.text = t('shell.maps.title');
    // Luna's menu bar rides a little lower, so the heading drops 3 px to keep it from crowding the
    // menu band; the bevel styles keep their original 14 px offset (docs/THEMES-3.md).
    const titleDy = paintedChrome() ? 17 : 14;
    // Luna has no accent-coloured headings: #316AC5 on the face reads as a hyperlink. The heading is
    // body text there and keeps the accent only in the bevel styles (docs/THEMES-3.md).
    this.titleText.style.fill = paintedChrome() ? SKIN.textColor('body') : PAL.accent;
    this.titleText.position.set(l.client.x + Math.floor(l.client.w / 2), l.client.y + titleDy);

    const m = mapGridMetrics(l.client, ROSTER.length, scroll);

    // Luna paints its own list: a single 1px #7F9DB9 field on white, below the static heading, with
    // no per-card panel behind the items (docs/THEMES-3.md). The bevel styles keep the board well.
    if (paintedChrome()) SKIN.field(this.listGfx, m.view);

    const key = l.client.x + ',' + l.client.y + ',' + l.client.w + ',' + l.client.h;
    if (key !== this.maskKey) {
      this.maskKey = key;
      this.mask.clear();
      this.mask.rect(m.view.x, m.view.y, m.view.w, m.view.h).fill(0xffffff);
    }

    for (let i = 0; i < ROSTER.length; i++) {
      const col = i % MAP_GRID_COLS;
      const row = Math.floor(i / MAP_GRID_COLS);
      const visualCol = isRtl() ? MAP_GRID_COLS - 1 - col : col;
      this.cardXs[i] = m.ox + visualCol * m.colStep;
      this.cardYs[i] = m.oy + row * m.rowStep;
    }

    for (let i = 0; i < ROSTER.length; i++) {
      const level = rosterLevelAt(i);
      const locked = i >= unlocked;
      const x = this.cardXs[i];
      const y = this.cardYs[i];
      const visible = y < m.view.y + m.view.h && y + MAP_CARD_H > m.view.y;
      this.thumbSprites[i].visible = this.nameTexts[i].visible = this.historyTexts[i].visible = visible;
      if (!visible) continue;
      const rect: Rect = { x, y, w: MAP_CARD_W, h: MAP_CARD_H };
      const hovered = hover === i && !locked;
      const selected = i === focus && !locked;
      const lunaSelected = paintedChrome() && selected;

      if (!paintedChrome()) {
        SKIN.surface(g, rect, 'raised', hovered ? 'hot' : undefined);
        if (selected) SKIN.focusRing(g, rect);
      } else if (selected) {
        // Selection is the label row alone: a #316AC5 fill with white text and a dotted focus
        // marquee inset 2px, leaving the thumbnail un-tinted (docs/THEMES-3.md).
        const labelRow: Rect = { x: rect.x, y: rect.y + LABEL_FILL_DY, w: rect.w, h: LABEL_FILL_H };
        SKIN.selection(g, labelRow);
        const mq: Rect = { x: labelRow.x + 2, y: labelRow.y + 2, w: labelRow.w - 4, h: labelRow.h - 4 };
        dottedLine(g, mq.x, mq.y, mq.x + mq.w, mq.y, 0xffffff);
        dottedLine(g, mq.x + mq.w, mq.y, mq.x + mq.w, mq.y + mq.h, 0xffffff);
        dottedLine(g, mq.x + mq.w, mq.y + mq.h, mq.x, mq.y + mq.h, 0xffffff);
        dottedLine(g, mq.x, mq.y + mq.h, mq.x, mq.y, 0xffffff);
      }

      const spr = this.thumbSprites[i];
      spr.texture = thumbnailTexture(level);
      spr.width = THUMB_W;
      spr.height = THUMB_H;
      spr.position.set(rect.x + Math.floor((rect.w - THUMB_W) / 2), rect.y + CARD_PAD);
      // A locked map stays visible but muted: its thumbnail is dimmed, so a selectable map reads clearly.
      spr.tint = locked ? PAL.shadow : 0xffffff;
      spr.alpha = locked ? 0.55 : 1;

      this.nameTexts[i].text = levelName(level.id);
      this.nameTexts[i].style.fill = lunaSelected ? 0xffffff : locked ? PAL.shadow : PAL.text;
      this.nameTexts[i].position.set(rect.x + Math.floor(rect.w / 2), rect.y + LABEL_NAME_DY);

      // A locked card says what unlocks it; an unlocked card shows its history (docs/PROGRESSION.md).
      if (locked) {
        this.historyTexts[i].text = t('shell.maps.unlock', { wave: rosterGateAt(i) });
        this.historyTexts[i].style.fill = PAL.shadow;
      } else {
        const wave = best.get(level.id);
        this.historyTexts[i].text = wave === undefined ? t('shell.maps.best.none') : t('shell.maps.best', { n: wave });
        this.historyTexts[i].style.fill = lunaSelected ? 0xffffff : PAL.shadow;
      }
      this.historyTexts[i].position.set(rect.x + Math.floor(rect.w / 2), rect.y + LABEL_HISTORY_DY);
    }

    if (m.overflow) {
      SKIN.scrollTrack(this.scrollGfx, m.scrollbar);
      drawScrollArrows(this.scrollGfx, m.scrollbar);
      SKIN.scrollThumb(this.scrollGfx, m.thumb, 'normal');
    }

    // Status bar: the focused map's name and the shipped map count. Luna's gallery is the screen whose
    // panes were empty decoration (docs/MAP-SELECT.md); the bevel styles keep their own empty panes so
    // Windows 95 stays pixel-identical.
    if (paintedChrome()) {
      const sp = l.statusPanes;
      this.statusName.text = levelName(rosterLevelAt(focus).id);
      const np = textX(sp.left, 'start', 4);
      this.statusName.anchor.x = np.anchor;
      this.statusName.position.set(np.x, sp.left.y + Math.floor(sp.left.h / 2));
      this.statusCount.text = t('shell.maps.count', { n: ROSTER.length });
      const cp = textX(sp.middle, 'start', 4);
      this.statusCount.anchor.x = cp.anchor;
      this.statusCount.position.set(cp.x, sp.middle.y + Math.floor(sp.middle.h / 2));
    } else {
      this.statusName.text = '';
      this.statusCount.text = '';
    }
  }
}
