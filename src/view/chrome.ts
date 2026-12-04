import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { COLS, ROWS } from '../core/grid.ts';
import { cheatsEnabled } from '../core/cheats.ts';
import { getArtTexture } from './art.ts';
import { t } from '../i18n/index.ts';
import { isRtl, mirrorX } from './direction.ts';

/**
 * Windows 95 chrome primitives and the single window model.
 *
 * Every rectangle derives from one outer rect so nothing can drift:
 *
 *   window:     x, y, w, h
 *     frame:    2px raised bevel around the whole window
 *     title:    x+2, y+2,          w-4, 22    navy #000080
 *     menu:     x+2, y+24,         w-4, 22    face #c0c0c0
 *     client:   x+2, y+46,         w-4, h-72  three columns: a 168px build palette, a sunken
 *                                             board well, and a 168px info panel, each split by
 *                                             a 2px separator
 *     status:   x+2, y+h-24,       w-4, 22    sunken panes
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ThemeId = 'win95' | 'winxp' | 'win7' | 'dos' | 'macos7';

/** The 18 colour roles a theme must supply (docs/THEMES.md). */
export interface Palette {
  desktop: number;
  face: number;
  light: number;
  slight: number;
  highlight: number;
  shadow: number;
  dark: number;
  text: number;
  textDim: number;
  title: number;
  titleInverse: number;
  accent: number;
  tooltipFace: number;
  ok: number;
  warn: number;
  danger: number;
  amber: number;
  purple: number;
  /** The pointer art is white; the tint is what makes the cursor belong (docs/THEMES-2.md). */
  cursor: number;
}

/** Phase 3 reserved (docs/THEMES.md); empty for every theme this branch ships. */
export interface EraRules {}

/** The four chrome vocabularies: the Win95 bevel, DOS box-drawing, System 7 rules, Luna (docs/THEMES-3.md). */
export type ChromeStyle = 'bevel' | 'rule' | 'box' | 'luna';

/** The nine window measurements a theme supplies (docs/THEMES-2.md). */
export interface ThemeMetrics {
  titleH: number;
  menuH: number;
  statusH: number;
  controlBoxW: number;
  controlBoxH: number;
  tabH: number;
  listScrollW: number;
  listHeaderH: number;
  windowMargin: number;
}

export interface Theme {
  id: ThemeId;
  colors: Palette;
  /** CSS font stack for every Text in the game (docs/THEMES-2.md). */
  font: string;
  /** A second face for the caption. Falls back to `font` when absent (docs/THEMES-3.md). */
  captionFont?: string;
  /** The caption's three stops when the style paints a gradient (docs/THEMES-3.md). */
  caption?: { top: number; peak: number; foot: number; peakAt: number };
  /** 1,1 offset colour behind the caption text (docs/THEMES-3.md). */
  captionShadow?: number;
  /** Which chrome vocabulary this theme draws. */
  chrome: ChromeStyle;
  metrics: ThemeMetrics;
  /** Phase 3 reserved: a theme and an era are the same selection, not two settings. */
  era?: EraRules;
}

/** The five selectable themes, in menu order (docs/THEMES.md). */
export const THEMES: Readonly<Record<ThemeId, Theme>> = {
  win95: {
    id: 'win95',
    colors: {
      desktop: 0x008080,
      face: 0xc0c0c0,
      light: 0xdfdfdf,
      slight: 0xe0e0e0,
      highlight: 0xffffff,
      shadow: 0x808080,
      dark: 0x000000,
      text: 0x000000,
      textDim: 0x808080,
      title: 0x000080,
      titleInverse: 0xffffff,
      accent: 0x000080,
      tooltipFace: 0xffffe1,
      ok: 0x008080,
      warn: 0x808000,
      danger: 0x800000,
      amber: 0x806000,
      purple: 0x800080,
      cursor: 0xffffff,
    },
    font: 'Tahoma, Verdana, Geneva, sans-serif',
    chrome: 'bevel',
    metrics: { titleH: 22, menuH: 22, statusH: 22, controlBoxW: 16, controlBoxH: 14, tabH: 18, listScrollW: 12, listHeaderH: 18, windowMargin: 24 },
  },
  winxp: {
    id: 'winxp',
    colors: {
      desktop: 0x004e98,
      face: 0xece9d8,
      light: 0xf1efe2,
      slight: 0xf5f2e8,
      highlight: 0xffffff,
      shadow: 0xaca899,
      dark: 0x716f64,
      text: 0x000000,
      textDim: 0xaca899,
      title: 0x0055e5,
      titleInverse: 0xffffff,
      accent: 0x316ac5,
      tooltipFace: 0xffffe1,
      ok: 0x1a7f37,
      warn: 0x9a6700,
      danger: 0xb32020,
      amber: 0x8a6d00,
      purple: 0x7a2a7a,
      cursor: 0xffffff,
    },
    font: 'Tahoma, Verdana, Geneva, sans-serif',
    captionFont: "'Trebuchet MS', Tahoma, sans-serif",
    caption: { top: 0x0055e5, peak: 0x026afe, foot: 0x0043cf, peakAt: 0.66 },
    captionShadow: 0x0a1883,
    chrome: 'luna',
    metrics: { titleH: 25, menuH: 22, statusH: 22, controlBoxW: 21, controlBoxH: 21, tabH: 20, listScrollW: 17, listHeaderH: 18, windowMargin: 20 },
  },
  win7: {
    id: 'win7',
    colors: {
      desktop: 0x0a2a4a,
      face: 0xf0f0f0,
      light: 0xffffff,
      slight: 0xfafafa,
      highlight: 0xffffff,
      shadow: 0xb0b0b0,
      dark: 0x000000,
      text: 0x000000,
      textDim: 0x8a8a8a,
      title: 0x1f1f1f,
      titleInverse: 0xffffff,
      accent: 0x1f5f9f,
      tooltipFace: 0xf7f7f7,
      ok: 0x1a7f37,
      warn: 0x9a6700,
      danger: 0xb32020,
      amber: 0x8a6d00,
      purple: 0x7a2a7a,
      cursor: 0xffffff,
    },
    font: "'Segoe UI', Tahoma, sans-serif",
    chrome: 'bevel',
    metrics: { titleH: 26, menuH: 22, statusH: 22, controlBoxW: 18, controlBoxH: 16, tabH: 20, listScrollW: 14, listHeaderH: 18, windowMargin: 16 },
  },
  dos: {
    id: 'dos',
    colors: {
      desktop: 0x000000,
      face: 0x000000,
      light: 0x00aa00,
      slight: 0x00aa00,
      highlight: 0x00ff00,
      shadow: 0x005500,
      dark: 0x00aa00,
      text: 0x00ff00,
      textDim: 0x008800,
      title: 0x000000,
      titleInverse: 0x00ff00,
      accent: 0x00ff00,
      tooltipFace: 0x000000,
      ok: 0x00ff00,
      warn: 0xaaaa00,
      danger: 0xff5555,
      amber: 0xffb000,
      purple: 0xaa00aa,
      cursor: 0x00ff00,
    },
    font: "'Courier New', 'DejaVu Sans Mono', monospace",
    chrome: 'box',
    metrics: { titleH: 20, menuH: 20, statusH: 20, controlBoxW: 10, controlBoxH: 10, tabH: 18, listScrollW: 12, listHeaderH: 18, windowMargin: 8 },
  },
  macos7: {
    id: 'macos7',
    colors: {
      desktop: 0xaaaaaa,
      face: 0xdddddd,
      light: 0xffffff,
      slight: 0xeeeeee,
      highlight: 0xffffff,
      shadow: 0x808080,
      dark: 0x000000,
      text: 0x000000,
      textDim: 0x808080,
      title: 0x000000,
      titleInverse: 0xffffff,
      accent: 0x000080,
      tooltipFace: 0xffffcc,
      ok: 0x008000,
      warn: 0x808000,
      danger: 0x800000,
      amber: 0x806000,
      purple: 0x800080,
      cursor: 0x000000,
    },
    font: "Geneva, 'Helvetica Neue', Helvetica, Arial, sans-serif",
    chrome: 'rule',
    metrics: { titleH: 19, menuH: 22, statusH: 20, controlBoxW: 11, controlBoxH: 11, tabH: 18, listScrollW: 15, listHeaderH: 18, windowMargin: 14 },
  },
};

/** The menu order of the five themes (docs/THEMES.md). */
export const THEME_ORDER: readonly ThemeId[] = ['win95', 'winxp', 'win7', 'dos', 'macos7'];

/**
 * The active theme's palette. Mutated in place by `setTheme` so every existing `PAL.*` read keeps
 * working without an import change (docs/THEMES.md).
 */
export const PAL: Palette = { ...THEMES.win95.colors };

export function setTheme(id: ThemeId): void {
  Object.assign(PAL, THEMES[id].colors);
  setFontStack(THEMES[id].font);
  setMetrics(THEMES[id].metrics);
  CHROME = THEMES[id].chrome;
  CAPTION_FONT = THEMES[id].captionFont ?? THEMES[id].font;
  CAPTION = THEMES[id].caption ?? null;
  CAPTION_SHADOW = THEMES[id].captionShadow ?? null;
}

import { FONT, setFontStack, textWidth } from './metrics.ts';

export { FONT };
/** The monospace stack for code runs inside Help pages. */
export const CODE_FONT = 'Courier New, monospace';

/**
 * The type scale: body / list rows / tooltips at 13 px, section labels / small rows / stats at
 * 11 px, and the tiny board labels at 10 px. Everything keeps Tahoma and the existing palette.
 */
export const FONT_SIZE = {
  body: 13,
  small: 11,
  board: 10,
} as const;

/**
 * The active theme's chrome vocabulary. Mutated in place by `setTheme`; `bevel`, `drawWindowChrome`
 * and `drawScrollbar` dispatch on it (docs/THEMES-2.md).
 */
export let CHROME: ChromeStyle = 'bevel';

/** The active caption face, separate from the body font (docs/THEMES-3.md). */
export let CAPTION_FONT = THEMES.win95.font;
/** The active caption gradient stops, or null when the style draws a flat bar. */
export let CAPTION: Theme['caption'] | null = null;
/** The active caption text shadow colour, or null for no shadow. */
export let CAPTION_SHADOW: number | null = null;

export let TITLE_H = 22;
let MENU_H = 22;
let STATUS_H = 22;
let WINDOW_MARGIN = 24;

/** The title-bar control boxes (min/max/close): 16x14, shared by every window at full scale. */
export let CONTROL_BOX_W = 16;
export let CONTROL_BOX_H = 14;

/** Assign the active theme's nine window measurements (docs/THEMES-2.md). */
export function setMetrics(m: ThemeMetrics): void {
  TITLE_H = m.titleH;
  MENU_H = m.menuH;
  STATUS_H = m.statusH;
  WINDOW_MARGIN = m.windowMargin;
  CONTROL_BOX_W = m.controlBoxW;
  CONTROL_BOX_H = m.controlBoxH;
  TAB_H = m.tabH;
  LIST_SCROLL_W = m.listScrollW;
  LIST_HEADER_H = m.listHeaderH;
}

export interface BoardGeometry {
  x: number;
  y: number;
  cell: number;
}

/** Hint | wave | speed. Salvage lives in the left panel, above the shop, not here. */
export interface StatusPanes {
  left: Rect;
  middle: Rect;
  speed: Rect;
}

export interface Layout {
  window: Rect;
  title: Rect;
  menu: Rect;
  client: Rect;
  leftPanel: Rect;
  boardCol: Rect;
  rightPanel: Rect;
  status: Rect;
  statusPanes: StatusPanes;
  board: BoardGeometry;
  boardW: number;
  boardH: number;
}

export function computeLayout(vw: number, vh: number): Layout {
  const win: Rect = {
    x: WINDOW_MARGIN,
    y: WINDOW_MARGIN,
    w: vw - WINDOW_MARGIN * 2,
    h: vh - WINDOW_MARGIN * 2,
  };
  const title: Rect = { x: win.x + 2, y: win.y + 2, w: win.w - 4, h: TITLE_H };
  const menu: Rect = { x: win.x + 2, y: win.y + 2 + TITLE_H, w: win.w - 4, h: MENU_H };
  const client: Rect = {
    x: win.x + 2,
    y: win.y + 2 + TITLE_H + MENU_H,
    w: win.w - 4,
    h: win.h - 4 - TITLE_H - MENU_H - 2 - STATUS_H,
  };
  const status: Rect = { x: win.x + 2, y: win.y + win.h - 2 - STATUS_H, w: win.w - 4, h: STATUS_H };

  const PANEL_W = 168;
  const leftPanel: Rect = { x: client.x, y: client.y, w: PANEL_W, h: client.h };
  const boardCol: Rect = {
    x: client.x + PANEL_W + 2,
    y: client.y,
    w: client.w - PANEL_W * 2 - 4,
    h: client.h,
  };
  const rightPanel: Rect = { x: client.x + client.w - PANEL_W, y: client.y, w: PANEL_W, h: client.h };

  // RTL swaps the two side panels so the build palette sits right and the info panel left, while the
  // board column keeps its byte-identical rect (docs/RTL.md). The board itself never mirrors.
  const buildPanel = isRtl() ? rightPanel : leftPanel;
  const infoPanel = isRtl() ? leftPanel : rightPanel;

  const inner: Rect = { x: boardCol.x + 2, y: boardCol.y + 2, w: boardCol.w - 4, h: boardCol.h - 4 };
  const cell = Math.max(1, Math.floor(Math.min(inner.w / COLS, inner.h / ROWS)));
  const boardW = cell * COLS;
  const boardH = cell * ROWS;
  const ox = Math.round((inner.w - boardW) / 2);
  const oy = Math.round((inner.h - boardH) / 2);
  const board: BoardGeometry = { x: inner.x + ox, y: inner.y + oy, cell };

  const speed: Rect = { x: status.x + status.w - 44, y: status.y, w: 44, h: status.h };
  const middle: Rect = { x: speed.x - 180, y: status.y, w: 178, h: status.h };
  const left: Rect = { x: status.x, y: status.y, w: middle.x - 2 - status.x, h: status.h };

  const statusPanes: StatusPanes = isRtl()
    ? { left: mirrorX(left, status), middle: mirrorX(middle, status), speed: mirrorX(speed, status) }
    : { left, middle, speed };

  return {
    window: win,
    title,
    menu,
    client,
    leftPanel: buildPanel,
    boardCol,
    rightPanel: infoPanel,
    status,
    statusPanes,
    board,
    boardW,
    boardH,
  };
}

export function worldToPixel(l: Layout, wx: number, wy: number): { x: number; y: number } {
  return { x: l.board.x + wx * l.board.cell, y: l.board.y + wy * l.board.cell };
}

export function pixelToWorld(l: Layout, px: number, py: number): { x: number; y: number } {
  return { x: (px - l.board.x) / l.board.cell, y: (py - l.board.y) / l.board.cell };
}

export function pointInRect(r: Rect, px: number, py: number): boolean {
  return px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;
}

/** Map a device (canvas) point into the logical space the interface is laid out in (docs/UI-SCALE.md). */
export function devicePointToLogical(x: number, y: number, uiScale: number): { x: number; y: number } {
  return { x: x / uiScale, y: y / uiScale };
}

function hline(g: Graphics, x0: number, x1: number, y: number, color: number): void {
  g.moveTo(x0, y).lineTo(x1, y).stroke({ width: 1, color });
}

function vline(g: Graphics, x: number, y0: number, y1: number, color: number): void {
  g.moveTo(x, y0).lineTo(x, y1).stroke({ width: 1, color });
}

/** The three frame kinds `frame()` distinguishes: a button (raised/sunken) or a flat data well. */
export type FrameKind = 'raised' | 'sunken' | 'field';

/** A chrome surface whose frame kind `frameKind()` chooses by name (docs/THEMES-3.md). */
export type FrameSurface = 'board-well' | 'status-pane' | 'map-list' | 'list-panel' | 'button';

/**
 * The frame kind a named surface resolves to (docs/THEMES-3.md): the board well, the status panes,
 * the map list and a list panel are flat `field`s; every control is a `raised` button.
 */
export function frameKind(surface: FrameSurface): FrameKind {
  return surface === 'button' ? 'raised' : 'field';
}

/**
 * A frame around `r`, filled with `face`, dispatched on the theme's chrome style. `kind` names the
 * surface: Luna draws a rounded push button for `raised`/`sunken` and a flat field for `field`, while
 * the bevel/box/rule styles ignore `field` and fall back to the sunken well they always drew.
 */
export function frame(g: Graphics, r: Rect, kind: FrameKind, face: number = PAL.face): void {
  if (CHROME === 'luna') {
    lunaFrame(g, r, kind);
    return;
  }
  const raised = kind === 'raised';
  if (CHROME === 'box') boxFrame(g, r, raised, face);
  else if (CHROME === 'rule') ruleFrame(g, r, raised, face);
  else classicBevel(g, r, raised, face);
}

/** A raised or sunken frame around `r`, filled with `face`, dispatched on the theme's chrome style. */
export function bevel(g: Graphics, r: Rect, raised: boolean, face: number = PAL.face): void {
  frame(g, r, raised ? 'raised' : 'sunken', face);
}

// ---------------------------------------------------------------------------------------------
// Luna push buttons and fields (docs/THEMES-3.md)

/** Luna's field border: a single 1 px line on white, no bevel. */
const LUNA_FIELD_BORDER = 0x7f9db9;
/** Luna's push-button border. */
const LUNA_BUTTON_BORDER = 0x003c74;
/** Luna's disabled push-button border. */
const LUNA_DISABLED_BORDER = 0xc9c7ba;
/** Luna's disabled-control text colour (the gap table's A1A192). */
const LUNA_DISABLED_TEXT = 0xa1a192;

/** Linear mix of two packed RGB colours at `t` in [0,1]. */
function lunaMix(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

/**
 * The Luna caption gradient (docs/THEMES-3.md): `#0055E5` at 0, `#026AFE` at `peakAt`, `#0043CF`
 * at 1, linear in each channel between the stops. Pure, so the smoke harness can assert the stops
 * and the monotone rise and fall.
 */
export function lunaCaptionColor(t: number, cap: NonNullable<Theme['caption']>): number {
  const f = Math.min(1, Math.max(0, t));
  if (f <= cap.peakAt) {
    return lunaMix(cap.top, cap.peak, cap.peakAt <= 0 ? 0 : f / cap.peakAt);
  }
  return lunaMix(cap.peak, cap.foot, (f - cap.peakAt) / (1 - cap.peakAt));
}

/** A three-stop vertical ramp (`top` -> `mid` -> `bot`) at `t` in [0,1], mid at the halfway point. */
function lunaRamp(top: number, mid: number, bot: number, t: number): number {
  if (t <= 0.5) return lunaMix(top, mid, t * 2);
  return lunaMix(mid, bot, (t - 0.5) * 2);
}

/** A Luna push button: a 3 px-rounded rectangle filled with a vertical face ramp and a 1 px border. */
function lunaPushButton(g: Graphics, r: Rect, top: number, mid: number, bot: number, border: number): void {
  g.roundRect(r.x, r.y, r.w, r.h, 3).fill(bot);
  const n = Math.max(1, r.h);
  for (let y = 0; y < r.h; y++) {
    g.rect(r.x + 1, r.y + y, r.w - 2, 1).fill(lunaRamp(top, mid, bot, y / (n - 1)));
  }
  g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 3).stroke({ width: 1, color: border });
}

/** A Luna frame: raised/sunken push buttons, and a flat white field with a 1 px `#7F9DB9` border. */
function lunaFrame(g: Graphics, r: Rect, kind: FrameKind): void {
  if (kind === 'field') {
    g.rect(r.x, r.y, r.w, r.h).fill(0xffffff);
    g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: LUNA_FIELD_BORDER });
    return;
  }
  const pressed = kind === 'sunken';
  const top = pressed ? 0xd1ccc1 : 0xfcfcfb;
  const bot = pressed ? 0xf2f1ee : 0xecebe6;
  const mid = pressed ? lunaMix(top, bot, 0.5) : 0xf3f3ef;
  lunaPushButton(g, r, top, mid, bot, LUNA_BUTTON_BORDER);
}

/** Luna's disabled push button: `#F5F4EA` with a `#C9C7BA` border (docs/THEMES-3.md). */
export function lunaDisabledButton(g: Graphics, r: Rect): void {
  g.roundRect(r.x, r.y, r.w, r.h, 3).fill(0xf5f4ea);
  g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 3).stroke({ width: 1, color: LUNA_DISABLED_BORDER });
}

/** Luna's disabled-control text colour (docs/THEMES-3.md); `PAL.shadow` on the classic styles. */
export function lunaDisabledText(): number {
  return CHROME === 'luna' ? LUNA_DISABLED_TEXT : PAL.shadow;
}

/** The selection fill: Luna's accent blue, or the classic title navy elsewhere (docs/THEMES-3.md). */
export function selColor(): number {
  return CHROME === 'luna' ? PAL.accent : PAL.title;
}

/**
 * The amber hover ring (docs/THEMES-3.md): `#FFF0CF → #FDD98C → #F8B330 → #E59700`, drawn as four
 * 1 px rounded strokes inset 2 px so the face underneath stays exactly as drawn.
 */
export function lunaHoverRing(g: Graphics, r: Rect): void {
  const colors = [0xfff0cf, 0xfdd98c, 0xf8b330, 0xe59700];
  for (let i = 0; i < colors.length; i++) {
    const inset = 2 + i;
    g.roundRect(r.x + inset + 0.5, r.y + inset + 0.5, r.w - inset * 2 - 1, r.h - inset * 2 - 1, 2).stroke({ width: 1, color: colors[i] });
  }
}

/** Scale every channel of a packed RGB colour by `f` (1 = unchanged), clamped to the byte range. */
function lunaScale(c: number, f: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((c >> 16) & 0xff) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((c >> 8) & 0xff) * f)));
  const b = Math.min(255, Math.max(0, Math.round((c & 0xff) * f)));
  return (r << 16) | (g << 8) | b;
}

/** The Luna caption-button face: a 3 px-rounded ramp, a 1 px border one step darker than the foot,
 *  and a 1 px specular light line along the top third of the left edge (docs/THEMES-3.md). */
function lunaCaptionFace(g: Graphics, r: Rect, top: number, mid: number, bot: number): void {
  g.roundRect(r.x, r.y, r.w, r.h, 3).fill(bot);
  const n = Math.max(1, r.h);
  for (let y = 0; y < r.h; y++) {
    g.rect(r.x + 1, r.y + y, r.w - 2, 1).fill(lunaRamp(top, mid, bot, y / (n - 1)));
  }
  g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 3).stroke({ width: 1, color: lunaScale(bot, 0.85) });
  const spec = Math.max(1, Math.floor(r.h / 3));
  g.rect(r.x + 1, r.y + 2, 1, spec).fill(0xffffff);
}

/** The white 9 px Luna caption glyph: a horizontal bar, a square, or an X (docs/THEMES-3.md). */
function lunaCaptionGlyph(g: Graphics, r: Rect, kind: 'min' | 'max' | 'close'): void {
  const cx = r.x + Math.floor(r.w / 2);
  const cy = r.y + Math.floor(r.h / 2);
  if (kind === 'min') {
    g.rect(cx - 4, cy + 3, 9, 2).fill(0xffffff);
  } else if (kind === 'max') {
    g.rect(cx - 4, cy - 4, 9, 9).stroke({ width: 1, color: 0xffffff });
    g.rect(cx - 4, cy - 4, 9, 2).fill(0xffffff);
  } else {
    g.moveTo(cx - 3, cy - 3).lineTo(cx + 3, cy + 3).stroke({ width: 2, color: 0xffffff });
    g.moveTo(cx + 3, cy - 3).lineTo(cx - 3, cy + 3).stroke({ width: 2, color: 0xffffff });
  }
}

/** One Luna caption button (21 × 21): the blue/red ramp, lightened ~12% when hot (docs/THEMES-3.md). */
function drawLunaCaptionButton(g: Graphics, r: Rect, kind: 'min' | 'max' | 'close', state: 'normal' | 'hot'): void {
  const close = kind === 'close';
  let top = close ? 0xe0a18c : 0x93bdea;
  let mid = close ? 0xc5452b : 0x2b62c4;
  let bot = close ? 0x9c2b15 : 0x123e8c;
  if (state === 'hot') {
    top = lunaScale(top, 1.12);
    mid = lunaScale(mid, 1.12);
    bot = lunaScale(bot, 1.12);
  }
  lunaCaptionFace(g, r, top, mid, bot);
  lunaCaptionGlyph(g, r, kind);
}

/** The five-pixel face frame below the caption: lighter on the left, darker right and bottom. */
function lunaWindowFrame(g: Graphics, r: Rect): void {
  g.rect(r.x, r.y + TITLE_H, 5, r.h - TITLE_H - 5).fill(PAL.light);
  g.rect(r.x + r.w - 5, r.y + TITLE_H, 5, r.h - TITLE_H - 5).fill(PAL.shadow);
  g.rect(r.x, r.y + r.h - 5, r.w, 5).fill(PAL.shadow);
}

/** The Luna caption: the three-stop gradient as one-pixel rows, with the top corners rounded over
 *  five rows by painting the clipped corner pixels with `PAL.desktop` (docs/THEMES-3.md). */
function lunaCaption(g: Graphics, r: Rect): void {
  const cap = CAPTION ?? { top: 0x0055e5, peak: 0x026afe, foot: 0x0043cf, peakAt: 0.66 };
  const last = Math.max(1, TITLE_H - 1);
  for (let y = 0; y < TITLE_H; y++) {
    const inset = y < 5 ? 5 - y : 0;
    const color = lunaCaptionColor(y / last, cap);
    if (inset > 0) {
      g.rect(r.x, r.y + y, inset, 1).fill(PAL.desktop);
      g.rect(r.x + r.w - inset, r.y + y, inset, 1).fill(PAL.desktop);
    }
    g.rect(r.x + inset, r.y + y, r.w - inset * 2, 1).fill(color);
  }
}

/**
 * Apply the active chrome style's caption face, fill and (Luna) 1,1 shadow to a title `Text`. The
 * caption font falls back to the body font when the style has none, so a bevel/box/rule title keeps
 * its existing type (docs/THEMES-3.md).
 */
export function applyCaptionStyle(text: Text, geom: WindowChromeGeom): void {
  text.style.fill = geom.titleTextColor;
  text.style.fontFamily = geom.titleFont ?? FONT;
  if (geom.titleShadow !== undefined) {
    text.style.dropShadow = { color: geom.titleShadow, alpha: 1, angle: Math.PI / 4, distance: Math.SQRT2, blur: 0 };
  } else {
    text.style.dropShadow = false;
  }
}

/** The Windows 95/XP/7 2px raised or sunken bevel around `r`, filled with `face`. */
function classicBevel(g: Graphics, r: Rect, raised: boolean, face: number): void {
  g.rect(r.x, r.y, r.w, r.h).fill(face);
  const tl = raised ? [PAL.highlight, PAL.light] : [PAL.shadow, PAL.dark];
  const br = raised ? [PAL.dark, PAL.shadow] : [PAL.highlight, PAL.light];
  const x0 = r.x;
  const y0 = r.y;
  const x1 = r.x + r.w;
  const y1 = r.y + r.h;
  hline(g, x0, x1, y0 + 0.5, tl[0]);
  hline(g, x0, x1, y0 + 1.5, tl[1]);
  hline(g, x0, x1, y1 - 1.5, br[1]);
  hline(g, x0, x1, y1 - 0.5, br[0]);
  vline(g, x0 + 0.5, y0, y1, tl[0]);
  vline(g, x0 + 1.5, y0, y1, tl[1]);
  vline(g, x1 - 1.5, y0, y1, br[1]);
  vline(g, x1 - 0.5, y0, y1, br[0]);
}

/** DOS: a fill plus a single 1 px line all the way round — light raised, dark sunken (docs/THEMES-2.md). */
function boxFrame(g: Graphics, r: Rect, raised: boolean, face: number): void {
  g.rect(r.x, r.y, r.w, r.h).fill(face);
  g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: raised ? PAL.light : PAL.dark });
}

/** System 7: a fill, a 1 px dark outline and one inner top/left line (docs/THEMES-2.md). */
function ruleFrame(g: Graphics, r: Rect, raised: boolean, face: number): void {
  g.rect(r.x, r.y, r.w, r.h).fill(face);
  g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: PAL.dark });
  const inner = raised ? PAL.highlight : PAL.shadow;
  hline(g, r.x + 1, r.x + r.w - 1, r.y + 1.5, inner);
  vline(g, r.x + 1.5, r.y + 1, r.y + r.h - 1, inner);
}

export type MenuName = 'file' | 'view' | 'cheats' | 'help';

interface MenuItem {
  name: MenuName;
  label: string;
}

/** The menu-bar words. Cheats is inserted after View, only while the cheats gate is open. */
export function menuItems(): readonly MenuItem[] {
  if (cheatsEnabled()) {
    return [
      { name: 'file', label: t('menu.file') },
      { name: 'view', label: t('menu.view') },
      { name: 'cheats', label: t('menu.cheats') },
      { name: 'help', label: t('menu.help') },
    ];
  }
  return [
    { name: 'file', label: t('menu.file') },
    { name: 'view', label: t('menu.view') },
    { name: 'help', label: t('menu.help') },
  ];
}

/** Hit rectangles for the menu words, left-padded 8px, left at x+6 (right edge first in RTL). */
export function menuWordRects(menu: Rect): Rect[] {
  const out: Rect[] = [];
  const items = menuItems();
  if (isRtl()) {
    let x = menu.x + menu.w - 6;
    for (const item of items) {
      const width = textWidth(item.label, FONT_SIZE.body);
      x -= width;
      out.push({ x, y: menu.y, w: width, h: menu.h });
      x -= 8;
    }
    return out;
  }
  let x = menu.x + 6;
  for (const item of items) {
    const width = textWidth(item.label, FONT_SIZE.body);
    out.push({ x, y: menu.y, w: width, h: menu.h });
    x += width + 8;
  }
  return out;
}

export function menuItemAt(menu: Rect, px: number, py: number): number {
  if (py < menu.y || py >= menu.y + menu.h) return -1;
  return menuWordRects(menu).findIndex((r) => pointInRect(r, px, py));
}

/** The menu name under a point, or null when the point is not on a menu word. */
export function menuNameAt(menu: Rect, px: number, py: number): MenuName | null {
  const i = menuItemAt(menu, px, py);
  return i < 0 ? null : menuItems()[i].name;
}

/** The menu-bar index of a named menu word, for laying its dropdown out under the word. */
export function menuIndex(name: MenuName): number {
  return menuItems().findIndex((item) => item.name === name);
}

function drawArrowIcon(g: Graphics, x: number, y: number): void {
  g.poly([x + 1, y + 1, x + 1, y + 12, x + 4, y + 9, x + 6, y + 14, x + 9, y + 12, x + 6, y + 8, x + 11, y + 8])
    .fill(PAL.titleInverse);
}

function drawControlGlyph(g: Graphics, spr: Sprite, r: Rect, kind: 'help' | 'min' | 'max' | 'close'): void {
  const cx = r.x + Math.floor(r.w / 2);
  const cy = r.y + Math.floor(r.h / 2);
  const name = kind === 'min' ? 'glyph-minimize' : kind === 'max' ? 'glyph-maximize' : kind === 'help' ? 'glyph-help' : 'glyph-close';
  const size = kind === 'min' ? 10 : kind === 'max' ? 12 : 14;
  const tex = getArtTexture(name, size);
  if (tex !== null) {
    spr.texture = tex;
    spr.width = size;
    spr.height = size;
    spr.rotation = 0;
    spr.alpha = 1;
    spr.tint = 0xffffff;
    spr.visible = true;
    spr.position.set(cx, kind === 'min' ? r.y + r.h - 4 : cy);
  } else {
    spr.visible = false;
    if (kind === 'min') {
      g.rect(cx - 3, r.y + r.h - 5, 6, 2).fill(PAL.text);
    } else if (kind === 'max') {
      g.rect(cx - 4, cy - 4, 9, 8).stroke({ width: 1, color: PAL.text });
      g.rect(cx - 4, cy - 4, 9, 2).fill(PAL.text);
    } else if (kind === 'help') {
      drawQuestionMark(g, cx, cy, PAL.text);
    } else {
      g.moveTo(cx - 4, cy - 4).lineTo(cx + 4, cy + 4).stroke({ width: 1, color: PAL.text });
      g.moveTo(cx + 4, cy - 4).lineTo(cx - 4, cy + 4).stroke({ width: 1, color: PAL.text });
    }
  }
}

function drawControlButtons(g: Graphics, sprites: readonly Sprite[], title: Rect, hover?: 'help' | 'min' | 'max' | 'close' | null): void {
  const controls = computeTitleControls(title);
  if (CHROME === 'luna') {
    for (const s of sprites) s.visible = false;
    const boxes: [Rect | null, 'min' | 'max' | 'close'][] = [
      [controls.minimize, 'min'],
      [controls.maximize, 'max'],
      [controls.close, 'close'],
    ];
    for (const [r, kind] of boxes) {
      if (!r) continue;
      drawLunaCaptionButton(g, r, kind, hover === kind ? 'hot' : 'normal');
    }
    return;
  }
  const boxes: [Rect | null, 'help' | 'min' | 'max' | 'close'][] = [
    [controls.minimize, 'min'],
    [controls.maximize, 'max'],
    [controls.close, 'close'],
    [controls.help ?? null, 'help'],
  ];
  for (let i = 0; i < boxes.length; i++) {
    const [r, kind] = boxes[i];
    if (!r) continue;
    bevel(g, r, true);
    drawControlGlyph(g, sprites[i], r, kind);
  }
}

export class ChromeView {
  readonly root = new Container();
  private readonly frame = new Graphics();
  private readonly glyphs = new Container();
  readonly arrowIcon = new Sprite();
  readonly controlGlyphs: Sprite[] = [new Sprite(), new Sprite(), new Sprite(), new Sprite()];
  private readonly titleText: Text;
  private menuTexts: Text[];

  constructor() {
    this.root.addChild(this.frame, this.glyphs);
    this.arrowIcon.anchor.set(0.5, 0.5);
    this.arrowIcon.visible = false;
    for (const s of this.controlGlyphs) {
      s.anchor.set(0.5, 0.5);
      s.visible = false;
    }
    this.glyphs.addChild(this.arrowIcon, ...this.controlGlyphs);
    this.titleText = new Text({
      text: t('window.title'),
      style: { fontFamily: FONT, fontSize: FONT_SIZE.body, fontWeight: 'bold', fill: PAL.titleInverse },
    });
    this.titleText.anchor.set(0, 0.5);
    this.root.addChild(this.titleText);
    this.menuTexts = [];
    this.syncMenuTexts();
  }

  /**
   * Keep one Text per menu word. The Cheats word appears the moment the gate opens (docs/KONAMI-CHEATS.md),
   * so the set is rebuilt only when the count changes rather than every frame.
   */
  private syncMenuTexts(): void {
    const items = menuItems();
    if (items.length === this.menuTexts.length) return;
    for (const t of this.menuTexts) {
      this.root.removeChild(t);
      t.destroy();
    }
    this.menuTexts = items.map(
      (item) => new Text({ text: item.label, style: { fontFamily: FONT, fontSize: FONT_SIZE.body, fill: PAL.text } }),
    );
    for (const t of this.menuTexts) {
      t.anchor.set(0, 0.5);
      this.root.addChild(t);
    }
  }

  draw(l: Layout, hoverMenu: number, hoverTitle: 'help' | 'min' | 'max' | 'close' | null = null): void {
    const g = this.frame;
    g.clear();

    if (CHROME === 'luna') {
      const caption: Rect = { x: l.window.x, y: l.window.y, w: l.window.w, h: TITLE_H };
      lunaWindowFrame(g, l.window);
      lunaCaption(g, l.window);

      const iconX = isRtl() ? caption.x + caption.w - 6 - 16 : caption.x + 6;
      const iconY = caption.y + Math.floor((TITLE_H - 16) / 2);
      const arrowTex = getArtTexture('arrow-left', 16);
      if (arrowTex !== null) {
        this.arrowIcon.texture = arrowTex;
        this.arrowIcon.width = 16;
        this.arrowIcon.height = 16;
        this.arrowIcon.position.set(iconX + 6, iconY + 7.5);
        this.arrowIcon.rotation = 0;
        this.arrowIcon.alpha = 1;
        this.arrowIcon.tint = 0xffffff;
        this.arrowIcon.visible = true;
      } else {
        this.arrowIcon.visible = false;
        drawArrowIcon(g, iconX, iconY);
      }

      this.titleText.style.fill = 0xffffff;
      this.titleText.style.fontFamily = CAPTION_FONT;
      if (CAPTION_SHADOW !== null) {
        this.titleText.style.dropShadow = { color: CAPTION_SHADOW, alpha: 1, angle: Math.PI / 4, distance: Math.SQRT2, blur: 0 };
      } else {
        this.titleText.style.dropShadow = false;
      }
      this.titleText.anchor.x = isRtl() ? 1 : 0;
      this.titleText.position.set(
        isRtl() ? iconX - 2 : iconX + 16 + 2,
        caption.y + Math.floor(TITLE_H / 2),
      );
      drawControlButtons(g, this.controlGlyphs, caption, hoverTitle);
    } else {
      bevel(g, l.window, true, PAL.face);

      // Title bar.
      if (CHROME === 'box') {
        drawBoxTitleBar(g, l.title);
        this.arrowIcon.visible = false;
        this.titleText.style.fill = PAL.text;
        this.titleText.anchor.set(0, 0);
        this.titleText.position.set(l.title.x + 2, l.title.y + 2);
        drawBoxControls(g, l.title);
      } else if (CHROME === 'rule') {
        drawRuleTitleBar(g, l.title);
        this.arrowIcon.visible = false;
        this.titleText.style.fill = PAL.text;
        this.titleText.anchor.set(0, 0.5);
        const pos = drawRuleTitlePlate(g, l.title, this.titleText.text);
        this.titleText.position.set(pos.x, pos.y);
        drawRuleControls(g, l.title);
      } else {
        g.rect(l.title.x, l.title.y, l.title.w, l.title.h).fill(PAL.title);
        const iconX = isRtl() ? l.title.x + l.title.w - 2 - 16 : l.title.x + 2;
        const iconY = l.title.y + 1;
        const arrowTex = getArtTexture('arrow-left', 16);
        if (arrowTex !== null) {
          this.arrowIcon.texture = arrowTex;
          this.arrowIcon.width = 16;
          this.arrowIcon.height = 16;
          this.arrowIcon.position.set(iconX + 6, iconY + 7.5);
          this.arrowIcon.rotation = 0;
          this.arrowIcon.alpha = 1;
          this.arrowIcon.tint = 0xffffff;
          this.arrowIcon.visible = true;
        } else {
          this.arrowIcon.visible = false;
          drawArrowIcon(g, iconX, iconY);
        }
        this.titleText.style.fill = PAL.titleInverse;
        this.titleText.anchor.x = isRtl() ? 1 : 0;
        this.titleText.position.set(
          isRtl() ? iconX - 2 : iconX + 16 + 2,
          l.title.y + Math.floor(l.title.h / 2),
        );
        drawControlButtons(g, this.controlGlyphs, l.title);
      }
    }

    // Menu bar.
    g.rect(l.menu.x, l.menu.y, l.menu.w, l.menu.h).fill(PAL.face);
    this.syncMenuTexts();
    const rects = menuWordRects(l.menu);
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const hovered = i === hoverMenu;
      if (hovered) g.rect(r.x - 3, r.y, r.w + 6, r.h).fill(selColor());
      this.menuTexts[i].style.fill = hovered ? PAL.titleInverse : PAL.text;
      this.menuTexts[i].position.set(r.x, r.y + Math.floor(r.h / 2));
    }

    // Client area: flat build and info panels flanking the sunken board well.
    g.rect(l.leftPanel.x, l.leftPanel.y, l.leftPanel.w, l.leftPanel.h).fill(PAL.face);
    frame(g, l.boardCol, frameKind('board-well'), PAL.face);
    g.rect(l.rightPanel.x, l.rightPanel.y, l.rightPanel.w, l.rightPanel.h).fill(PAL.face);
    vline(g, l.leftPanel.x + l.leftPanel.w + 0.5, l.client.y, l.client.y + l.client.h, PAL.shadow);
    vline(g, l.rightPanel.x - 0.5, l.client.y, l.client.y + l.client.h, PAL.shadow);

    // Status panes (sunken, 2px separators).
    frame(g, l.statusPanes.left, frameKind('status-pane'), PAL.face);
    frame(g, l.statusPanes.middle, frameKind('status-pane'), PAL.face);
    frame(g, l.statusPanes.speed, frameKind('status-pane'), PAL.face);
  }
}

// ---------------------------------------------------------------------------------------------
// Shared window chrome (docs/VISUAL-PASS.md §0)

/** A 1px dotted line: 2px on, 3px off. */
export function dottedLine(g: Graphics, x1: number, y1: number, x2: number, y2: number, color: number): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  for (let d = 0; d < len; d += 5) {
    const t0 = d / len;
    const t1 = Math.min(1, (d + 2) / len);
    g.moveTo(x1 + dx * t0, y1 + dy * t0).lineTo(x1 + dx * t1, y1 + dy * t1);
  }
  g.stroke({ width: 1, color });
}

export interface WindowChromeOpts {
  /** The close box is live (dark glyph); otherwise it is drawn disabled. */
  close?: boolean;
  /** The minimise box is live; otherwise disabled. */
  minimize?: boolean;
  /** The maximise box is live; otherwise disabled. */
  maximize?: boolean;
  /** The context-help box is live; a dimmed box when false, and no box when absent. */
  help?: boolean;
}

export interface WindowChromeGeom {
  titleBar: Rect;
  minimize: Rect | null;
  maximize: Rect | null;
  close: Rect;
  /** The context-help box, left of minimise (bevel only, docs/CONTEXT-HELP.md). */
  help?: Rect;
  /** Anchor for the title text: 3 px indent, vertically centred in the bar. */
  titleX: number;
  titleY: number;
  /** The fill colour for the title text under the active chrome style. */
  titleTextColor: number;
  /** The caption face for the title text (Luna), falling back to the body font when absent. */
  titleFont?: string;
  /** The caption text shadow colour (Luna); absent means no shadow. */
  titleShadow?: number;
}

/** A drawn question mark (the context-help glyph before its art loads). */
function drawQuestionMark(g: Graphics, cx: number, cy: number, color: number): void {
  g.arc(cx, cy - 2, 3, Math.PI * 0.75, Math.PI * 1.85).stroke({ width: 1, color });
  g.moveTo(cx + 2.2, cy - 0.4).lineTo(cx + 1, cy + 2).stroke({ width: 1, color });
  g.circle(cx + 1, cy + 4.5, 1).fill(color);
}

/** The classic title-bar control glyph, drawn into `g` (help, minimise, maximise or close). */
function drawControlBoxGlyph(g: Graphics, r: Rect, kind: 'help' | 'min' | 'max' | 'close', color: number): void {
  const cx = r.x + Math.floor(r.w / 2);
  const cy = r.y + Math.floor(r.h / 2);
  if (kind === 'min') {
    g.rect(cx - 3, r.y + r.h - 5, 6, 2).fill(color);
  } else if (kind === 'max') {
    g.rect(cx - 4, cy - 4, 9, 8).stroke({ width: 1, color });
    g.rect(cx - 4, cy - 4, 9, 2).fill(color);
  } else if (kind === 'help') {
    drawQuestionMark(g, cx, cy, color);
  } else {
    g.moveTo(cx - 4, cy - 4).lineTo(cx + 4, cy + 4).stroke({ width: 1, color });
    g.moveTo(cx + 4, cy - 4).lineTo(cx - 4, cy + 4).stroke({ width: 1, color });
  }
}

/** The title-bar control boxes, derived from one title bar so drawing and hit-testing agree. */
export interface TitleControls {
  /** The context-help box, left of minimise (bevel only; absent in box and rule). */
  help?: Rect;
  minimize: Rect | null;
  maximize: Rect | null;
  close: Rect;
}

/** Compute the title-bar control boxes for the active chrome style (docs/THEMES-2.md). */
export function computeTitleControls(title: Rect): TitleControls {
  if (CHROME === 'box') return computeBoxTitleControls(title);
  if (CHROME === 'rule') return computeRuleTitleControls(title);
  if (CHROME === 'luna') return computeLunaTitleControls(title);
  return computeBevelTitleControls(title);
}

/** Luna: three 21 × 21 caption buttons, 3 px gaps, 4 px from the right edge (docs/THEMES-3.md). */
function computeLunaTitleControls(title: Rect): TitleControls {
  const by = title.y + Math.floor((title.h - CONTROL_BOX_H) / 2);
  const right = title.x + title.w - 4;
  const close: Rect = { x: right - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const maximize: Rect = { x: close.x - 3 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const minimize: Rect = { x: maximize.x - 3 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  if (!isRtl()) return { minimize, maximize, close };
  return {
    minimize: mirrorX(minimize, title),
    maximize: mirrorX(maximize, title),
    close: mirrorX(close, title),
  };
}

/** Windows 95/XP/7: help / minimise / maximise / close along the outer edge, left to right. */
function computeBevelTitleControls(title: Rect): TitleControls {
  const by = title.y + Math.floor((title.h - CONTROL_BOX_H) / 2);
  const right = title.x + title.w - 2;
  const close: Rect = { x: right - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const maximize: Rect = { x: close.x - 2 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const minimize: Rect = { x: maximize.x - 2 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const help: Rect = { x: minimize.x - 2 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  if (!isRtl()) return { help, minimize, maximize, close };
  // RTL: the whole strip flips to the left edge, so the close box stays outermost (docs/RTL.md).
  return {
    help: mirrorX(help, title),
    minimize: mirrorX(minimize, title),
    maximize: mirrorX(maximize, title),
    close: mirrorX(close, title),
  };
}

/** DOS: three glyphs right-aligned with 4 px between them, no help box (docs/THEMES-2.md). */
function computeBoxTitleControls(title: Rect): TitleControls {
  const by = title.y + Math.floor((title.h - CONTROL_BOX_H) / 2);
  const right = title.x + title.w - 2;
  const close: Rect = { x: right - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const maximize: Rect = { x: close.x - 4 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const minimize: Rect = { x: maximize.x - 4 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  if (!isRtl()) return { minimize, maximize, close };
  return {
    minimize: mirrorX(minimize, title),
    maximize: mirrorX(maximize, title),
    close: mirrorX(close, title),
  };
}

/** System 7: a close box on the left and a zoom box on the right; no minimise or help (docs/THEMES-2.md). */
function computeRuleTitleControls(title: Rect): TitleControls {
  const by = title.y + Math.floor((title.h - CONTROL_BOX_H) / 2);
  const close: Rect = { x: title.x + 2, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const maximize: Rect = { x: title.x + title.w - 2 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  return { minimize: null, maximize, close };
}

/** The title text colour for the active chrome style: inverse on a filled bevel bar, text elsewhere. */
function chromeTitleTextColor(): number {
  return CHROME === 'bevel' || CHROME === 'luna' ? PAL.titleInverse : PAL.text;
}

/** The pure geometry `drawWindowChrome` draws from, so the layout can be asserted without a renderer. */
export function computeWindowChromeGeom(rect: Rect): WindowChromeGeom {
  if (CHROME === 'luna') return computeLunaWindowChromeGeom(rect);
  const titleBar: Rect = { x: rect.x + 2, y: rect.y + 2, w: rect.w - 4, h: TITLE_H };
  const controls = computeTitleControls(titleBar);
  return {
    titleBar,
    minimize: controls.minimize,
    maximize: controls.maximize,
    close: controls.close,
    help: controls.help,
    titleX: titleBar.x + 3,
    titleY: titleBar.y + Math.floor(TITLE_H / 2),
    titleTextColor: chromeTitleTextColor(),
  };
}

/** Luna's window geometry: a full-width caption with rounded corners and 21 × 21 caption buttons. */
function computeLunaWindowChromeGeom(rect: Rect): WindowChromeGeom {
  const titleBar: Rect = { x: rect.x, y: rect.y, w: rect.w, h: TITLE_H };
  const controls = computeTitleControls(titleBar);
  return {
    titleBar,
    minimize: controls.minimize,
    maximize: controls.maximize,
    close: controls.close,
    help: controls.help,
    titleX: titleBar.x + 6,
    titleY: titleBar.y + Math.floor(TITLE_H / 2),
    titleTextColor: 0xffffff,
    titleFont: CAPTION_FONT,
    titleShadow: CAPTION_SHADOW ?? undefined,
  };
}

/**
 * The window frame, title bar and control boxes for the active chrome style. The title text itself
 * is the caller's job (a `Graphics` cannot draw text); `titleX` / `titleY` give its anchor.
 */
export function drawWindowChrome(g: Graphics, rect: Rect, opts: WindowChromeOpts = {}): WindowChromeGeom {
  if (CHROME === 'box') return drawBoxWindowChrome(g, rect);
  if (CHROME === 'rule') return drawRuleWindowChrome(g, rect);
  if (CHROME === 'luna') return drawLunaWindowChrome(g, rect, opts);
  return drawBevelWindowChrome(g, rect, opts);
}

/** Luna: a five-pixel frame, a gradient caption with rounded corners, and glossy caption buttons. */
function drawLunaWindowChrome(g: Graphics, rect: Rect, _opts: WindowChromeOpts): WindowChromeGeom {
  const geom = computeLunaWindowChromeGeom(rect);
  lunaWindowFrame(g, rect);
  lunaCaption(g, rect);

  const boxes: [Rect | null, 'min' | 'max' | 'close'][] = [
    [geom.minimize, 'min'],
    [geom.maximize, 'max'],
    [geom.close, 'close'],
  ];
  for (const [r, kind] of boxes) {
    if (!r) continue;
    drawLunaCaptionButton(g, r, kind, 'normal');
  }

  return geom;
}

/** Windows 95/XP/7: a raised face, navy title bar and bevelled control boxes (docs/THEMES-2.md). */
function drawBevelWindowChrome(g: Graphics, rect: Rect, opts: WindowChromeOpts): WindowChromeGeom {
  bevel(g, rect, true, PAL.face);
  const geom = computeWindowChromeGeom(rect);
  g.rect(geom.titleBar.x, geom.titleBar.y, geom.titleBar.w, geom.titleBar.h).fill(PAL.title);
  g.rect(geom.titleBar.x, geom.titleBar.y, geom.titleBar.w, 1).fill(PAL.highlight);

  const boxes: [Rect | null, 'help' | 'min' | 'max' | 'close', boolean | undefined][] = [
    [geom.minimize, 'min', opts.minimize],
    [geom.maximize, 'max', opts.maximize],
    [geom.close, 'close', opts.close],
  ];
  if (opts.help !== undefined && geom.help) boxes.push([geom.help, 'help', opts.help]);
  for (const [r, kind, live] of boxes) {
    if (!r) continue;
    bevel(g, r, true, PAL.face);
    drawControlBoxGlyph(g, r, kind, live ? PAL.text : PAL.shadow);
  }

  return geom;
}

/** DOS: a box frame, no title fill, the title on a light rule, three line glyphs (docs/THEMES-2.md). */
function drawBoxWindowChrome(g: Graphics, rect: Rect): WindowChromeGeom {
  boxFrame(g, rect, true, PAL.face);
  const geom = computeWindowChromeGeom(rect);
  hline(g, geom.titleBar.x, geom.titleBar.x + geom.titleBar.w, geom.titleBar.y + geom.titleBar.h - 0.5, PAL.light);
  drawBoxControls(g, geom.titleBar);
  return geom;
}

/** System 7: a dark frame, pinstriped highlight title bar, close left and zoom right (docs/THEMES-2.md). */
function drawRuleWindowChrome(g: Graphics, rect: Rect): WindowChromeGeom {
  g.rect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1).stroke({ width: 1, color: PAL.dark });
  const geom = computeWindowChromeGeom(rect);
  drawRuleTitleBar(g, geom.titleBar);
  drawRuleControls(g, geom.titleBar);
  return geom;
}

/** DOS title bar: no fill; a single PAL.light rule across the bottom of the bar (docs/THEMES-2.md). */
function drawBoxTitleBar(g: Graphics, title: Rect): void {
  hline(g, title.x, title.x + title.w, title.y + title.h - 0.5, PAL.light);
}

/** System 7 title bar: PAL.highlight fill with a 1 px PAL.dark line every 2 px (docs/THEMES-2.md). */
function drawRuleTitleBar(g: Graphics, title: Rect): void {
  g.rect(title.x, title.y, title.w, title.h).fill(PAL.highlight);
  for (let x = title.x; x < title.x + title.w; x += 2) {
    vline(g, x + 0.5, title.y, title.y + title.h, PAL.dark);
  }
}

/**
 * System 7: fill a PAL.face plate behind the title text (text width + 8 px) so the pinstripes break
 * around it (docs/THEMES-2.md). Returns the left-anchored position for the title text.
 */
export function drawRuleTitlePlate(g: Graphics, title: Rect, titleText: string): { x: number; y: number } {
  const plateX = title.x + 2 + CONTROL_BOX_W + 2;
  const plateW = textWidth(titleText, FONT_SIZE.body) + 8;
  g.rect(plateX, title.y + 2, plateW, title.h - 4).fill(PAL.face);
  return { x: plateX + 4, y: title.y + Math.floor(title.h / 2) };
}

/** DOS control glyphs: `_`, `□`, `×` drawn with lines (docs/THEMES-2.md). */
function drawBoxControls(g: Graphics, title: Rect): void {
  const c = computeTitleControls(title);
  const boxes: [Rect | null, 'min' | 'max' | 'close'][] = [
    [c.minimize, 'min'],
    [c.maximize, 'max'],
    [c.close, 'close'],
  ];
  for (const [r, kind] of boxes) {
    if (!r) continue;
    drawBoxGlyph(g, r, kind);
  }
}

/** System 7 control glyphs: a framed close box and a framed zoom box (docs/THEMES-2.md). */
function drawRuleControls(g: Graphics, title: Rect): void {
  const c = computeTitleControls(title);
  if (c.close) drawRuleGlyph(g, c.close, 'close');
  if (c.maximize) drawRuleGlyph(g, c.maximize, 'zoom');
}

function drawBoxGlyph(g: Graphics, r: Rect, kind: 'min' | 'max' | 'close'): void {
  const cx = r.x + Math.floor(r.w / 2);
  const cy = r.y + Math.floor(r.h / 2);
  if (kind === 'min') {
    hline(g, cx - 2, cx + 3, cy + 0.5, PAL.text);
  } else if (kind === 'max') {
    g.rect(cx - 2, cy - 2, 5, 5).stroke({ width: 1, color: PAL.text });
  } else {
    g.moveTo(cx - 2, cy - 2).lineTo(cx + 2, cy + 2).stroke({ width: 1, color: PAL.text });
    g.moveTo(cx + 2, cy - 2).lineTo(cx - 2, cy + 2).stroke({ width: 1, color: PAL.text });
  }
}

function drawRuleGlyph(g: Graphics, r: Rect, kind: 'close' | 'zoom'): void {
  const cy = r.y + Math.floor(r.h / 2);
  g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: PAL.dark });
  if (kind === 'close') {
    g.rect(r.x + 2, cy - 1.5, r.w - 4, 3).fill(PAL.dark);
  } else {
    g.rect(r.x + r.w - 4, r.y + 1, 3, 3).fill(PAL.dark);
  }
}

/** The height of a property-sheet tab (the active tab is 2 px taller and lifted 2 px). */
export let TAB_H = 18;

export interface TabRect {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  active: boolean;
}

/** The property-sheet tab row laid out left to right; the active tab is lifted and 2 px taller. */
export function computeTabStrip(rect: Rect, labels: readonly string[], active: number): TabRect[] {
  const tabs: TabRect[] = [];
  let x = rect.x + 2;
  for (let i = 0; i < labels.length; i++) {
    const w = textWidth(labels[i], FONT_SIZE.body) + 22;
    const isActive = i === active;
    const y = isActive ? rect.y - 2 : rect.y;
    const h = isActive ? TAB_H + 2 : TAB_H;
    tabs.push({ x, y, w, h, label: labels[i], active: isActive });
    x += w + 2;
  }
  return tabs;
}

/**
 * Draw the property-sheet tab row: raised tabs with a highlight top-left bevel and a shadow
 * bottom-right, the active tab 2 px taller and joined to the sheet below (no bottom bevel).
 */
export function drawTabStrip(g: Graphics, rect: Rect, labels: readonly string[], active: number): TabRect[] {
  const tabs = computeTabStrip(rect, labels, active);
  for (const t of tabs) {
    g.rect(t.x, t.y, t.w, t.h).fill(PAL.face);
    hline(g, t.x, t.x + t.w, t.y + 0.5, PAL.highlight);
    vline(g, t.x + 0.5, t.y, t.y + t.h, PAL.highlight);
    vline(g, t.x + t.w - 0.5, t.y, t.y + t.h, PAL.dark);
    if (!t.active) hline(g, t.x, t.x + t.w, t.y + t.h - 0.5, PAL.dark);
  }
  return tabs;
}

/** The width reserved for a list view's vertical scrollbar. */
export let LIST_SCROLL_W = 12;
/** The height of a list view's raised header band. */
export let LIST_HEADER_H = 18;

export interface ListColumn {
  title: string;
  w: number;
}

export interface ListViewGeom {
  field: Rect;
  header: Rect;
  body: Rect;
  rowH: number;
  /** Left edge of each column, in field coordinates (the first is `body.x`). */
  colX: number[];
  /** Width of each column. */
  colW: number[];
  /** The first visible row (scrolled). */
  firstRow: number;
  /** How many full rows fit in the body. */
  rowsVisible: number;
  /** Maximum scroll offset in rows (0 when the list fits). */
  scrollMax: number;
  /** True when the list overflows and needs a scrollbar. */
  overflow: boolean;
  scrollbar: Rect;
  thumb: Rect;
}

/**
 * The geometry of a list view: a sunken white field, a raised header band, a body of `rowH` rows and
 * an optional right-edge scrollbar. Pure, so hit-testing and drawing share one layout.
 */
export function computeListView(field: Rect, columns: readonly ListColumn[], rowH: number, rowCount: number, scroll: number): ListViewGeom {
  const header: Rect = { x: field.x + 2, y: field.y + 2, w: field.w - 4, h: LIST_HEADER_H };
  const body: Rect = { x: field.x + 2, y: header.y + header.h, w: field.w - 4, h: field.h - 4 - header.h };
  const colX: number[] = [];
  const colW: number[] = columns.map((c) => c.w);
  // RTL lays the columns out from the right edge, so the first column becomes the rightmost and the
  // LTR rightmost column becomes the leftmost (docs/RTL.md).
  let x = isRtl() ? body.x + body.w : body.x;
  for (const c of columns) {
    if (isRtl()) x -= c.w;
    colX.push(x);
    if (!isRtl()) x += c.w;
  }
  const rowsVisible = Math.floor(body.h / rowH);
  const scrollMax = Math.max(0, rowCount - rowsVisible);
  const firstRow = Math.max(0, Math.min(scroll, scrollMax));
  const overflow = scrollMax > 0;
  const scrollbar: Rect = { x: isRtl() ? body.x : body.x + body.w - LIST_SCROLL_W, y: body.y, w: LIST_SCROLL_W, h: body.h };
  const thumbH = overflow ? Math.max(14, Math.round(scrollbar.h * (rowsVisible / rowCount))) : scrollbar.h;
  const thumbY = overflow && scrollMax > 0 ? Math.round((scrollbar.h - thumbH) * (firstRow / scrollMax)) : 0;
  const thumb: Rect = { x: scrollbar.x + 1, y: scrollbar.y + thumbY, w: scrollbar.w - 2, h: thumbH };
  return { field, header, body, rowH, colX, colW, firstRow, rowsVisible, scrollMax, overflow, scrollbar, thumb };
}

/**
 * Draw a list view: the sunken white field, the raised header band with beveled column separators,
 * zebra rows, the navy selected row, and a vertical scrollbar when the list overflows. Column titles
 * and row text are the caller's job (a `Graphics` cannot draw text); `colX` gives their positions.
 */
export function drawListView(g: Graphics, field: Rect, columns: readonly ListColumn[], rowH: number, rowCount: number, selected: number, scroll: number): ListViewGeom {
  const geom = computeListView(field, columns, rowH, rowCount, scroll);
  frame(g, geom.field, frameKind('list-panel'), PAL.highlight);
  bevel(g, geom.header, true, PAL.face);
  const boundaries = [...geom.colX].sort((a, b) => a - b);
  for (let i = 1; i < boundaries.length; i++) {
    const sx = boundaries[i] - 1;
    vline(g, sx - 0.5, geom.header.y + 1, geom.header.y + geom.header.h - 1, PAL.shadow);
    vline(g, sx + 0.5, geom.header.y + 1, geom.header.y + geom.header.h - 1, PAL.highlight);
  }
  const usableW = geom.body.w - (geom.overflow ? LIST_SCROLL_W : 0);
  const rowX = isRtl() ? geom.body.x + LIST_SCROLL_W : geom.body.x;
  for (let i = 0; i < geom.rowsVisible; i++) {
    const rowIdx = geom.firstRow + i;
    if (rowIdx >= rowCount) break;
    const ry = geom.body.y + i * rowH;
    if (rowIdx === selected) g.rect(rowX, ry, usableW, rowH).fill(selColor());
    else if (i % 2 === 1) g.rect(rowX, ry, usableW, rowH).fill(PAL.light);
  }
  if (geom.overflow) drawScrollbar(g, geom.scrollbar, geom.rowsVisible / rowCount, geom.scrollMax > 0 ? geom.firstRow / geom.scrollMax : 0, false);
  return geom;
}

/** A proportional scrollbar for the active chrome style (docs/THEMES-2.md). */
export function drawScrollbar(g: Graphics, rect: Rect, thumbFrac: number, thumbStart: number, hovered: boolean): void {
  if (CHROME === 'box') drawBoxScrollbar(g, rect, thumbFrac, thumbStart);
  else if (CHROME === 'rule') drawRuleScrollbar(g, rect, thumbFrac, thumbStart);
  else drawBevelScrollbar(g, rect, thumbFrac, thumbStart, hovered);
}

/** Windows 95/XP/7: sunken track, raised arrows with triangles, a raised thumb with a 2 px grip. */
function drawBevelScrollbar(g: Graphics, rect: Rect, thumbFrac: number, thumbStart: number, hovered: boolean): void {
  bevel(g, rect, false, PAL.face);
  const arrowH = rect.w;
  const topArrow: Rect = { x: rect.x, y: rect.y, w: rect.w, h: arrowH };
  const bottomArrow: Rect = { x: rect.x, y: rect.y + rect.h - arrowH, w: rect.w, h: arrowH };
  const scrollH = rect.h - arrowH * 2;
  const thumbH = Math.max(14, Math.round(Math.min(1, Math.max(0, thumbFrac)) * scrollH));
  const thumb: Rect = {
    x: rect.x + 1,
    y: rect.y + arrowH + Math.round(Math.min(1, Math.max(0, thumbStart)) * (scrollH - thumbH)),
    w: rect.w - 2,
    h: thumbH,
  };

  bevel(g, topArrow, true, PAL.face);
  const tcx = topArrow.x + Math.floor(topArrow.w / 2);
  const tcy = topArrow.y + Math.floor(topArrow.h / 2);
  g.poly([tcx, tcy - 3, tcx - 4, tcy + 2, tcx + 4, tcy + 2]).fill(PAL.text);

  bevel(g, bottomArrow, true, PAL.face);
  const bcx = bottomArrow.x + Math.floor(bottomArrow.w / 2);
  const bcy = bottomArrow.y + Math.floor(bottomArrow.h / 2);
  g.poly([bcx, bcy + 3, bcx - 4, bcy - 2, bcx + 4, bcy - 2]).fill(PAL.text);

  if (thumbH < scrollH) {
    bevel(g, thumb, true, hovered ? PAL.highlight : PAL.face);
    const gy = thumb.y + Math.floor(thumb.h / 2) - 1;
    g.rect(thumb.x + 2, gy, thumb.w - 4, 2).fill(PAL.shadow);
  }
}

/** The thumb rect shared by the box and rule scrollbars, which have no arrow caps. */
function plainThumb(rect: Rect, thumbFrac: number, thumbStart: number): Rect {
  const f = Math.min(1, Math.max(0, thumbFrac));
  const s = Math.min(1, Math.max(0, thumbStart));
  const thumbH = Math.max(8, Math.round(f * rect.h));
  const travel = Math.max(0, rect.h - thumbH);
  return { x: rect.x + 1, y: rect.y + Math.round(s * travel), w: rect.w - 2, h: thumbH };
}

/** DOS: a 1 px PAL.light track and a solid PAL.light thumb, no bevel and no shadow (docs/THEMES-2.md). */
function drawBoxScrollbar(g: Graphics, rect: Rect, thumbFrac: number, thumbStart: number): void {
  g.rect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1).stroke({ width: 1, color: PAL.light });
  const thumb = plainThumb(rect, thumbFrac, thumbStart);
  g.rect(thumb.x, thumb.y, thumb.w, thumb.h).fill(PAL.light);
}

/** System 7: a 1 px PAL.dark track, a PAL.face thumb outlined and shadowed on its right (docs/THEMES-2.md). */
function drawRuleScrollbar(g: Graphics, rect: Rect, thumbFrac: number, thumbStart: number): void {
  g.rect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1).stroke({ width: 1, color: PAL.dark });
  const thumb = plainThumb(rect, thumbFrac, thumbStart);
  g.rect(thumb.x, thumb.y, thumb.w, thumb.h).fill(PAL.face).stroke({ width: 1, color: PAL.dark });
  vline(g, thumb.x + thumb.w - 0.5, thumb.y, thumb.y + thumb.h, PAL.shadow);
}

/** Options for `drawCheckbox`, covering both the HUD's checked boxes and Restore's owned nodes. */
export interface CheckboxOptions {
  /** Draw the checked state (a check mark or filled square, per chrome style). */
  check?: boolean;
  /** Draw a solid filled box (Restore's "owned" node), per chrome style. */
  filled?: boolean;
  /** A pooled sprite the bevel style sets to the `check` art tinted PAL.text; absent falls back to a vector tick. */
  mark?: Sprite;
}

/** A checkbox for the active chrome style, shared by the HUD and Restore (docs/THEMES-2.md). */
export function drawCheckbox(g: Graphics, r: Rect, opts: CheckboxOptions): void {
  const check = opts.check === true;
  const filled = opts.filled === true;
  const size = CHROME === 'rule' ? 11 : 12;
  const box: Rect = {
    x: isRtl() ? r.x + r.w - size : r.x,
    y: r.y + Math.floor((r.h - size) / 2),
    w: size,
    h: size,
  };

  if (CHROME === 'box') {
    g.rect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1).stroke({ width: 1, color: PAL.light });
    if (check || filled) g.rect(box.x + 3, box.y + 3, box.w - 6, box.h - 6).fill(PAL.highlight);
    return;
  }
  if (CHROME === 'rule') {
    g.rect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1).stroke({ width: 1, color: PAL.dark });
    if (check) {
      g.moveTo(box.x + 2, box.y + 5).lineTo(box.x + 4, box.y + 7).stroke({ width: 1, color: PAL.text });
      g.moveTo(box.x + 4, box.y + 7).lineTo(box.x + 8, box.y + 3).stroke({ width: 1, color: PAL.text });
    } else if (filled) {
      g.rect(box.x + 3, box.y + 3, box.w - 6, box.h - 6).fill(PAL.dark);
    }
    return;
  }

  bevel(g, box, false, PAL.highlight);
  if (filled) {
    g.rect(box.x, box.y, box.w, box.h).fill(PAL.accent);
    g.rect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1).stroke({ width: 1, color: PAL.dark });
    return;
  }
  if (check) {
    const mark = opts.mark;
    if (mark) {
      const tex = getArtTexture('check', 12);
      if (tex !== null) {
        mark.texture = tex;
        mark.width = 12;
        mark.height = 12;
        mark.position.set(box.x + 6, box.y + 6);
        mark.rotation = 0;
        mark.alpha = 1;
        mark.tint = PAL.text;
        mark.visible = true;
      } else {
        mark.visible = false;
        g.moveTo(box.x + 2, box.y + 6).lineTo(box.x + 5, box.y + 9).lineTo(box.x + 10, box.y + 3).stroke({ width: 1, color: PAL.text });
      }
    } else {
      g.moveTo(box.x + 2, box.y + 6).lineTo(box.x + 5, box.y + 9).lineTo(box.x + 10, box.y + 3).stroke({ width: 1, color: PAL.text });
    }
  }
}

export interface StatusPanel {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A two- or three-panel status bar; a width of `0` flexes to fill the remaining rect. */
export function computeStatusBar(rect: Rect, widths: readonly number[]): StatusPanel[] {
  const panels: StatusPanel[] = [];
  const fixed = widths.reduce((a, b) => a + (b > 0 ? b : 0), 0);
  const flexCount = widths.filter((w) => w <= 0).length;
  const flexW = flexCount > 0 ? (rect.w - fixed) / flexCount : 0;
  let x = rect.x;
  for (const w of widths) {
    const pw = w > 0 ? w : flexW;
    panels.push({ x, y: rect.y, w: pw, h: rect.h });
    x += pw;
  }
  return panels;
}

/** Draw the status bar: raised separators, a 1 px sunken groove at the top of each panel. Text is the caller's job. */
export function drawStatusBar(g: Graphics, rect: Rect, widths: readonly number[]): StatusPanel[] {
  const panels = computeStatusBar(rect, widths);
  for (const p of panels) {
    g.rect(p.x, p.y, p.w, p.h).fill(PAL.face);
    g.rect(p.x + 2, p.y + 1, p.w - 4, 1).fill(PAL.shadow);
    g.rect(p.x + 2, p.y + 2, p.w - 4, 1).fill(PAL.highlight);
  }
  for (let i = 1; i < panels.length; i++) {
    const sx = panels[i].x;
    vline(g, sx - 1.5, rect.y + 1, rect.y + rect.h - 1, PAL.highlight);
    vline(g, sx - 0.5, rect.y + 1, rect.y + rect.h - 1, PAL.shadow);
  }
  return panels;
}
