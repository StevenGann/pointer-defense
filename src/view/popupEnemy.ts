import { POPUP_H, POPUP_W, isBossKind, isFlyerKind, type Enemy } from '../core/enemies.ts';
import { CONTROL_BOX_H, CONTROL_BOX_W, TITLE_H } from './chrome.ts';

/**
 * Geometry for the pop-up enemy's Win95 window. The window keeps its tile footprint, but its title
 * bar, close box and caption are drawn at the main window's full chrome scale (a 22 px title bar and
 * a 16x14 close box), not a shrunken copy. Positions are canvas pixels; the board origin and
 * pixels-per-tile are supplied by the view and the input layer.
 */

export interface PopupBoard {
  x: number;
  y: number;
  cell: number;
}

export interface PopupRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function popupWindowRect(e: Enemy, board: PopupBoard): PopupRect {
  const cx = board.x + e.x * board.cell;
  const cy = board.y + e.y * board.cell;
  const w = POPUP_W * board.cell;
  const h = POPUP_H * board.cell;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

export function popupTitleH(r: PopupRect): number {
  return Math.min(TITLE_H, r.h);
}

/** The close box: a hit target in the top-right of the title bar, at the main window's scale. */
export function popupCloseRect(e: Enemy, board: PopupBoard): PopupRect {
  const r = popupWindowRect(e, board);
  const titleH = popupTitleH(r);
  return {
    x: r.x + r.w - CONTROL_BOX_W - 2,
    y: r.y + (titleH - CONTROL_BOX_H) / 2,
    w: CONTROL_BOX_W,
    h: CONTROL_BOX_H,
  };
}

export function popupCloseHit(e: Enemy, board: PopupBoard, px: number, py: number): boolean {
  const c = popupCloseRect(e, board);
  return px >= c.x && px < c.x + c.w && py >= c.y && py < c.y + c.h;
}

/**
 * Where an enemy sits in the draw order. Bosses draw over regular enemies so a boss is never hidden
 * behind the crowd escorting it, and flyers draw over everything because they are above the board — a
 * flyer boss is a flyer first and a boss second. Ties keep spawn order.
 */
export function enemyDrawOrder(enemies: readonly Enemy[], out = {
  popups: [] as Enemy[], others: [] as Enemy[], bosses: [] as Enemy[], flyers: [] as Enemy[],
}) {
  const { popups, others, bosses, flyers } = out;
  popups.length = others.length = bosses.length = flyers.length = 0;
  // Stable linear partition, with reusable storage for crowded waves.
  for (const e of enemies) {
    if (e.kind === 'popup') popups.push(e);
    else if (isFlyerKind(e.kind)) flyers.push(e);
    else if (isBossKind(e.kind)) bosses.push(e);
    else others.push(e);
  }
  for (const e of bosses) others.push(e);
  for (const e of flyers) others.push(e);
  return out;
}
