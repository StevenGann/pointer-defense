import { dosColors, dosSkin } from './skins/dos.ts';
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { Renderer } from 'pixi.js';
import { COLS, ROWS } from '../core/grid.ts';
import { cheatsEnabled } from '../core/cheats.ts';
import { getArtTexture, getFaviconTexture } from './art.ts';
import { t } from '../i18n/index.ts';
import { isRtl, mirrorX } from './direction.ts';
import type { Skin } from './skin.ts';

/**
 * The theme model, the active-theme state and the single window model. Every rectangle derives from
 * one outer rect so nothing can drift:
 *
 *   window:     x, y, w, h
 *     frame:    the skin's frame (a 2 px bevel for 95, a 5 px painted frame for Luna)
 *     title:    inset, TITLE_H tall, navy for 95 / a gradient for Luna
 *     menu:     inset, MENU_H tall, face
 *     client:   three columns: a build palette, a sunken board well, and an info panel
 *     status:   inset from the bottom, sunken panes
 *
 * Drawing lives in `src/view/skins/` (docs/THEMES-4.md); this file owns the model, the layout and the
 * active-skin dispatch, and re-exports the shared primitives so the rest of the view layer keeps
 * importing from one place.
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

/** The five chrome vocabularies: the Win95 bevel, DOS box-drawing, System 7's one-bit rules
 *  (docs/THEMES-6.md), Luna (docs/THEMES-3.md) and Aero glass (docs/THEMES-5.md). */
export type ChromeStyle = 'bevel' | 'rule' | 'box' | 'luna' | 'aero';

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
      desktop: 0x1a66b0,
      face: 0xf0f0f0,
      light: 0xffffff,
      slight: 0xfafafa,
      highlight: 0xffffff,
      shadow: 0xa0a0a0,
      dark: 0x696969,
      text: 0x000000,
      textDim: 0x8a8a8a,
      title: 0x4580c4,
      titleInverse: 0xffffff,
      accent: 0x0066cc,
      tooltipFace: 0xf7f7f7,
      ok: 0x1a7f37,
      warn: 0x9a6700,
      danger: 0xb32020,
      amber: 0x8a6d00,
      purple: 0x7a2a7a,
      cursor: 0xffffff,
    },
    font: "'Segoe UI', Tahoma, sans-serif",
    chrome: 'aero',
    metrics: { titleH: 22, menuH: 22, statusH: 22, controlBoxW: 29, controlBoxH: 19, tabH: 20, listScrollW: 16, listHeaderH: 18, windowMargin: 20 },
  },
  dos: {
    id: 'dos',
    colors: dosColors,
    font: "Consolas, 'Liberation Mono', 'Courier New', monospace",
    chrome: 'box',
    metrics: { titleH: 20, menuH: 20, statusH: 20, controlBoxW: 17, controlBoxH: 11, tabH: 18, listScrollW: 12, listHeaderH: 18, windowMargin: 8 },
  },
  macos7: {
    id: 'macos7',
    colors: {
      // One-bit chrome (docs/THEMES-6.md): white, black, and 50% grey where a dither is too fine to draw.
      desktop: 0x808080,
      face: 0xffffff,
      light: 0xffffff,
      slight: 0xffffff,
      highlight: 0xffffff,
      shadow: 0x808080,
      dark: 0x000000,
      text: 0x000000,
      textDim: 0x808080,
      title: 0x000000,
      titleInverse: 0xffffff,
      accent: 0x000000,
      tooltipFace: 0xffffff,
      ok: 0x008000,
      warn: 0x808000,
      danger: 0x800000,
      amber: 0x806000,
      purple: 0x800080,
      cursor: 0x000000,
    },
    // ChicagoFLF ships in public/fonts and loads when the theme is first set (`loadSystem7Font`).
    font: "ChicagoFLF, Chicago, Charcoal, Geneva, 'Helvetica Neue', Helvetica, Arial, sans-serif",
    chrome: 'rule',
    metrics: { titleH: 19, menuH: 20, statusH: 20, controlBoxW: 11, controlBoxH: 11, tabH: 18, listScrollW: 16, listHeaderH: 18, windowMargin: 14 },
  },
};

/** The menu order of the five themes (docs/THEMES.md). */
export const THEME_ORDER: readonly ThemeId[] = ['win95', 'winxp', 'win7', 'dos', 'macos7'];

/**
 * The active theme's palette. Mutated in place by `setTheme` so every existing `PAL.*` read keeps
 * working without an import change (docs/THEMES.md).
 */
export const PAL: Palette = { ...THEMES.win95.colors };

import { FONT, clearTextWidthCache, setFontStack, textWidth } from './metrics.ts';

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
 * The active theme's chrome vocabulary. Mutated in place by `setTheme`; the DOS (`box`) path still
 * dispatches on it until its skin lands (docs/THEMES-4.md). System 7 (`rule`) has a skin, and
 * dispatches on it for its window model: a menu bar at the top of the screen and a centred title.
 */
export let CHROME: ChromeStyle = 'bevel';

/**
 * True on the two painted styles, Luna and Aero. They share one window model: a caption that spans
 * the full window width, a client that meets the status bar with no gap, a padded menu band and a
 * list drawn as a field with a selection row. How each surface is painted is the skin's job.
 */
export function paintedChrome(): boolean {
  return CHROME === 'luna' || CHROME === 'aero';
}

/** The active caption face, separate from the body font (docs/THEMES-3.md). */
export let CAPTION_FONT = THEMES.win95.font;
/** The active caption gradient stops, or null when the style draws a flat bar. */
export let CAPTION: Theme['caption'] | null = null;
/** The active caption text shadow colour, or null for no shadow. */
export let CAPTION_SHADOW: number | null = null;

export let TITLE_H = 22;
let MENU_H = 22;
const TOUCH_MENU_HEIGHT = 48;

/** Keep inactive labels legible against the button face, including the black DOS surface. */
export function disabledControlInk(): number {
  return SKIN.id === 'dos' ? 0xaaaaaa : 0x424242;
}
let STATUS_H = 22;
let WINDOW_MARGIN = 24;

/** The title-bar control boxes (min/max/close): 16x14, shared by every window at full scale. */
export let CONTROL_BOX_W = 16;
export let CONTROL_BOX_H = 14;

/** The height of a property-sheet tab (the active tab is 2 px taller and lifted 2 px). */
export let TAB_H = 18;
/** The width reserved for a list view's vertical scrollbar. */
export let LIST_SCROLL_W = 12;
/** The height of a list view's raised header band. */
export let LIST_HEADER_H = 18;

import {
  bevel,
  bevel95Skin,
  computeTitleControls,
  computeWindowChromeGeom,
  drawBoxControls,
  drawBoxTitleBar,
  drawCheckbox,
  drawControlButtons,
  drawListView,
  drawScrollbar,
  drawStatusBar,
  drawTabStrip,
  drawWindowChrome,
  frame,
  vline,
} from './skins/bevel95.ts';
import {
  applyCaptionStyle,
  lunaCaptionColor,
  lunaDisabledButton,
  lunaDisabledText,
  lunaHoverRing,
  lunaSkin,
  rebuildLunaAtlas,
  selColor,
  setLunaAtlasRenderer,
} from './skins/luna.ts';
import { aero7Skin, aeroTitleHaze, drawAeroBackdrop, drawAeroMainWindow } from './skins/aero7.ts';
import {
  drawSystem7Controls,
  drawSystem7Desktop,
  drawSystem7ScreenCorners,
  drawSystem7TitleBar,
  drawSystem7TitlePlate,
  drawSystem7Window,
  system7Skin,
} from './skins/system7.ts';

/**
 * The active skin (docs/THEMES-4.md). Swapped in place by `setTheme`.
 */
export let SKIN: Skin = bevel95Skin;
/** The active skin's window inset, read by `computeLayout` so the caption, menu and client stack. */
export let WINDOW_INSET = 2;

let themeFontReady: (() => void) | null = null;

/**
 * Register what to do when a theme's own typeface finishes loading. Text drawn before then used a
 * fallback face, so the caller rebuilds its views. Only System 7 ships a typeface (docs/THEMES-6.md).
 */
export function onThemeFontReady(cb: () => void): void {
  themeFontReady = cb;
}

let system7FontRequested = false;

/**
 * Load ChicagoFLF from `public/fonts` (docs/THEMES-6.md). A canvas draws its fallback face until the
 * file has arrived, so the registered callback runs once the face is usable. The file holds one
 * weight. It is registered as both regular and bold so the browser does not smear a synthetic bold
 * over it.
 */
function loadSystem7Font(): void {
  if (system7FontRequested || typeof document === 'undefined' || typeof FontFace === 'undefined') return;
  system7FontRequested = true;
  const base = import.meta.env?.BASE_URL ?? '/';
  const src = `url(${base}fonts/ChicagoFLF.ttf)`;
  const faces = [new FontFace('ChicagoFLF', src, { weight: '400' }), new FontFace('ChicagoFLF', src, { weight: '700' })];
  Promise.all(faces.map((f) => f.load()))
    .then((loaded) => {
      for (const f of loaded) document.fonts.add(f);
      clearTextWidthCache();
      themeFontReady?.();
    })
    .catch((err: unknown) => {
      // The stack falls through to the system faces; the theme still works.
      console.warn('System 7: ChicagoFLF did not load', err);
    });
}

export function setTheme(id: ThemeId): void {
  Object.assign(PAL, THEMES[id].colors);
  setFontStack(THEMES[id].font);
  setMetrics(THEMES[id].metrics);
  CHROME = THEMES[id].chrome;
  CAPTION_FONT = THEMES[id].captionFont ?? THEMES[id].font;
  CAPTION = THEMES[id].caption ?? null;
  CAPTION_SHADOW = THEMES[id].captionShadow ?? null;
  SKIN = id === 'winxp' ? lunaSkin : id === 'win7' ? aero7Skin : id === 'macos7' ? system7Skin : id === 'dos' ? dosSkin : bevel95Skin;
  WINDOW_INSET = SKIN.inset;
  rebuildLunaAtlas();
  if (id === 'macos7') loadSystem7Font();
}

/** Register the app renderer so the Luna skin can bake its antialiased atlas (docs/THEMES-3.md). */
export function setSkinRenderer(renderer: Renderer | null): void {
  setLunaAtlasRenderer(renderer);
}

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
  touch?: boolean;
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

export function computeLayout(vw: number, vh: number, touch = false): Layout {
  const inset = WINDOW_INSET;
  // System 7 keeps its menu bar at the top of the screen, not in the window (docs/THEMES-6.md). The
  // window starts below the bar and has no menu band of its own.
  const topMenu = CHROME === 'rule';
  // Reclaim vertical desktop space on touch screens to make room for the taller menu.
  const marginY = touch ? Math.min(8, WINDOW_MARGIN) : WINDOW_MARGIN;
  const menuH = touch ? TOUCH_MENU_HEIGHT : MENU_H;
  const screenMenuH = topMenu ? menuH : 0;
  const windowMenuH = topMenu ? 0 : menuH;
  const win: Rect = {
    x: WINDOW_MARGIN,
    y: marginY + screenMenuH,
    w: vw - WINDOW_MARGIN * 2,
    h: vh - marginY * 2 - screenMenuH,
  };
  const title: Rect = { x: win.x + inset, y: win.y + inset, w: win.w - inset * 2, h: TITLE_H };
  const menu: Rect = topMenu
    ? { x: 0, y: 0, w: vw, h: menuH }
    : { x: win.x + inset, y: win.y + inset + TITLE_H, w: win.w - inset * 2, h: menuH };
  // The client area ends at the top of the status bar. The bevel/box/rule chrome keeps a one-inset
  // gap there because its frame fills that band with the face colour, so the client's bottom edge
  // must stop short of it. The painted styles (Luna, Aero) draw their own body edge, so their client
  // has no such gap and butts directly against the status bar (docs/THEMES-3.md, docs/THEMES-5.md).
  const client: Rect = {
    x: win.x + inset,
    y: win.y + inset + TITLE_H + windowMenuH,
    w: win.w - inset * 2,
    h: win.h - inset * 2 - TITLE_H - windowMenuH - STATUS_H - (paintedChrome() ? 0 : inset),
  };
  const status: Rect = { x: win.x + inset, y: win.y + win.h - inset - STATUS_H, w: win.w - inset * 2, h: STATUS_H };

  // Spend spare width on handheld controls without squeezing a narrow board.
  const PANEL_W = touch ? Math.min(208, 168 + Math.max(0, Math.floor((vw - 1280) / 2))) : 168;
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
    touch,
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

/**
 * Hit rectangles for the menu words. On the bevel/box/rule styles a word is its text, left-padded
 * 8px, left at x+6 (right edge first in RTL). Luna draws a native menu band (docs/THEMES-3.md):
 * each word carries ~7px of horizontal padding inside its rect, the first word drops its left
 * padding so it starts flush at the window's content inset (the menu and the list share a left
 * edge), and there are no separators between words.
 */
export function menuWordRects(menu: Rect): Rect[] {
  const out: Rect[] = [];
  const items = menuItems();
  if (menu.h === TOUCH_MENU_HEIGHT) {
    let x = menu.x + 4;
    return items.map(item => {
      const w = Math.max(84, Math.ceil(textWidth(item.label, FONT_SIZE.body) * 1.25) + 24);
      const rect = { x, y: menu.y, w, h: menu.h };
      x += w;
      return isRtl() ? mirrorX(rect, menu) : rect;
    });
  }
  const luna = paintedChrome();
  // System 7: each word is padded 8 px a side, the words touch, and the first starts 10 px in from
  // the rounded corner of the screen (docs/THEMES-6.md).
  const rule = CHROME === 'rule';
  const pad = luna ? 7 : rule ? 8 : 0;
  const lead = luna ? 0 : rule ? 10 : 6;
  const gap = luna || rule ? 0 : 8;
  if (isRtl()) {
    let x = menu.x + menu.w - lead;
    for (const item of items) {
      const width = textWidth(item.label, FONT_SIZE.body) + pad * 2;
      x -= width;
      out.push({ x, y: menu.y, w: width, h: menu.h });
      x -= gap;
    }
    return out;
  }
  let x = menu.x + lead;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    // The first word drops its left padding so it sits flush at the content inset and the menu and
    // the list share a left edge; every other word keeps 7 px of horizontal padding (docs/THEMES-3.md).
    const width = textWidth(item.label, FONT_SIZE.body) + (luna ? (i === 0 ? pad : pad * 2) : pad * 2);
    out.push({ x, y: menu.y, w: width, h: menu.h });
    x += width + gap;
  }
  return out;
}

/** The map gallery has no run menus. Give pointer users the same exit as Escape. */
export function galleryBackRect(l: Layout): Rect {
  const w = l.touch ? 156 : 120;
  return { x: isRtl() ? l.menu.x + l.menu.w - w : l.menu.x, y: l.menu.y, w, h: l.menu.h };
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
  /** When set, `titleShadow` is a glow of this blur radius (px) with no offset (Aero). */
  titleGlow?: number;
  /** The caption text weight, when the style overrides the caller's (Aero is regular weight). */
  titleWeight?: 'normal' | 'bold';
}

/** The title-bar control boxes, derived from one title bar so drawing and hit-testing agree. */
export interface TitleControls {
  /** The context-help box, left of minimise (bevel only; absent in box and rule). */
  help?: Rect;
  minimize: Rect | null;
  maximize: Rect | null;
  close: Rect;
}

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
  const thumb = computeScrollThumb(scrollbar, scrollArrowLen(scrollbar), rowsVisible, rowCount, firstRow, scrollMax);
  return { field, header, body, rowH, colX, colW, firstRow, rowsVisible, scrollMax, overflow, scrollbar, thumb };
}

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

function drawArrowIcon(g: Graphics, x: number, y: number): void {
  g.poly([x + 1, y + 1, x + 1, y + 12, x + 4, y + 9, x + 6, y + 14, x + 9, y + 12, x + 6, y + 8, x + 11, y + 8])
    .fill(PAL.titleInverse);
}

export class ChromeView {
  readonly root = new Container();
  /** The Aero desktop, behind the window. Redrawn only when the viewport size changes. */
  private readonly backdrop = new Graphics();
  private backdropKey = '';
  /** Whether the backdrop is currently baked into a texture (`cacheAsTexture`). */
  private backdropCached = false;
  /** Whether the window chrome is currently baked into a texture. */
  private frameCached = false;
  /** The last chrome cache key, so `draw` can skip the clear/redraw when nothing it reads changed. */
  private chromeKey = '';
  private readonly frame = new Graphics();
  private readonly glyphs = new Container();
  readonly arrowIcon = new Sprite();
  readonly controlGlyphs: Sprite[] = [new Sprite(), new Sprite(), new Sprite(), new Sprite()];
  private readonly titleText: Text;
  private menuTexts: Text[];

  constructor() {
    this.root.addChild(this.backdrop, this.frame, this.glyphs);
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

  /**
   * A key over every input `draw` reads. When it matches the previous frame's key the whole clear +
   * redraw is skipped: the window chrome, caption, menu bar and status band only change when one of
   * these does. Stored on the view so a missed input means a stale frame, hence the exhaustive list.
   */
  private chromeCacheKey(l: Layout, hoverMenu: number, hoverTitle: 'help' | 'min' | 'max' | 'close' | null, gallery: boolean): string {
    const r = (rect: Rect): string => `${rect.x},${rect.y},${rect.w},${rect.h}`;
    const icon = (): string => {
      if (paintedChrome()) {
        const favicon = getFaviconTexture(16);
        if (favicon !== null) return `f:${favicon.uid}`;
      }
      if (CHROME !== 'box' && CHROME !== 'rule') {
        const arrow = getArtTexture('arrow-left', 16);
        if (arrow !== null) return `a:${arrow.uid}`;
      }
      return 'none';
    };
    return [
      CHROME,
      SKIN.id,
      isRtl() ? '1' : '0',
      gallery ? '1' : '0',
      hoverMenu,
      hoverTitle ?? '',
      this.titleText.text,
      menuItems().map((m) => m.name).join(','),
      icon(),
      r(l.window),
      r(l.title),
      r(l.menu),
      r(l.client),
      r(l.leftPanel),
      r(l.boardCol),
      r(l.rightPanel),
      r(l.status),
      r(l.statusPanes.left),
      r(l.statusPanes.middle),
      r(l.statusPanes.speed),
    ].join('|');
  }

  draw(l: Layout, hoverMenu: number, hoverTitle: 'help' | 'min' | 'max' | 'close' | null = null, gallery = false): void {
    const key = this.chromeCacheKey(l, hoverMenu, hoverTitle, gallery);
    if (key === this.chromeKey) return;
    this.chromeKey = key;

    const g = this.frame;
    if (this.frameCached) this.frame.cacheAsTexture(false);
    g.clear();

    // Aero: the desktop the glass shows through (docs/THEMES-5.md). The window margin is the same on
    // all four sides, so the viewport is the window grown by its own offset.
    // System 7: the dithered desktop (docs/THEMES-6.md). Its window sits below the menu bar, so the
    // viewport height is the window's foot plus one margin.
    const aero = CHROME === 'aero';
    const rule = CHROME === 'rule';
    const viewW = l.window.x * 2 + l.window.w;
    const viewH = l.window.y + l.window.h + l.window.x;
    const backdropKey = aero || rule ? `${CHROME}:${viewW}x${viewH}` : '';
    if (backdropKey !== this.backdropKey) {
      this.backdropKey = backdropKey;
      // The desktop is static once laid out, but its geometry is expensive to rasterise every frame:
      // Aero's glow alone is two dozen full-window translucent discs. Bake it into a texture and blit
      // that; re-bake only when the size or theme changes.
      if (this.backdropCached) this.backdrop.cacheAsTexture(false);
      this.backdrop.clear();
      if (aero) drawAeroBackdrop(this.backdrop, viewW + 2, viewH + 2);
      else if (rule) drawSystem7Desktop(this.backdrop, viewW, viewH);
      this.backdrop.cacheAsTexture({ resolution: 1, antialias: true });
      this.backdropCached = true;
    }

    if (paintedChrome()) {
      // Luna's caption is TITLE_H tall at the window's top edge. Aero's glass runs from the top edge
      // to the top of the body, which is the frame inset plus TITLE_H.
      const caption: Rect = { x: l.window.x, y: l.window.y, w: l.window.w, h: aero ? WINDOW_INSET + TITLE_H : TITLE_H };
      if (aero) {
        drawAeroMainWindow(g, l.window, WINDOW_INSET, caption.h);
      } else {
        SKIN.frame(g, l.window, true);
        SKIN.caption(g, caption, this.titleText.text, true);
      }
      const iconX = isRtl() ? caption.x + caption.w - (aero ? 9 : 6) - 16 : caption.x + (aero ? 9 : 6);
      const iconY = caption.y + Math.floor((caption.h - 16) / 2);
      // The caption icon is the game's own favicon when the loader can reach it; the white arrow is
      // the fallback (docs/THEMES-3.md). The favicon fills its 32x32 viewBox, so it sits flush at
      // iconX/iconY, while the arrow glyph is inset within its box and needs the extra offset.
      const faviconTex = getFaviconTexture(16);
      const arrowTex = faviconTex === null ? getArtTexture('arrow-left', 16) : null;
      if (faviconTex !== null) {
        this.arrowIcon.texture = faviconTex;
        this.arrowIcon.width = 16;
        this.arrowIcon.height = 16;
        this.arrowIcon.anchor.set(0, 0);
        this.arrowIcon.position.set(iconX, iconY);
        this.arrowIcon.rotation = 0;
        this.arrowIcon.alpha = 1;
        this.arrowIcon.tint = 0xffffff;
        this.arrowIcon.visible = true;
      } else if (arrowTex !== null) {
        this.arrowIcon.texture = arrowTex;
        this.arrowIcon.width = 16;
        this.arrowIcon.height = 16;
        this.arrowIcon.anchor.set(0.5, 0.5);
        this.arrowIcon.position.set(iconX + 6, iconY + 7.5);
        this.arrowIcon.rotation = 0;
        this.arrowIcon.alpha = 1;
        this.arrowIcon.tint = 0xffffff;
        this.arrowIcon.visible = true;
      } else {
        this.arrowIcon.visible = false;
        drawArrowIcon(g, iconX, iconY);
      }

      if (aero) {
        applySkinCaptionStyle(this.titleText);
      } else {
        this.titleText.style.fill = 0xffffff;
        this.titleText.style.fontFamily = CAPTION_FONT;
        if (CAPTION_SHADOW !== null) {
          this.titleText.style.dropShadow = { color: CAPTION_SHADOW, alpha: 1, angle: Math.PI / 4, distance: Math.SQRT2, blur: 0 };
        } else {
          this.titleText.style.dropShadow = false;
        }
      }
      this.titleText.anchor.x = isRtl() ? 1 : 0;
      const titleX = isRtl() ? iconX - (aero ? 4 : 2) : iconX + 16 + (aero ? 4 : 2);
      const titleY = caption.y + Math.floor(caption.h / 2);
      this.titleText.position.set(titleX, titleY);
      if (aero) {
        const tw = textWidth(this.titleText.text, FONT_SIZE.body);
        aeroTitleHaze(g, isRtl() ? titleX - tw : titleX, titleY, tw);
      }
      // Aero's strip is placed from the same title bar the pointer code hit-tests against.
      drawControlButtons(g, this.controlGlyphs, aero ? computeWindowChromeGeom(l.window).titleBar : caption, hoverTitle);
    } else {
      if (rule) drawSystem7Window(g, l.window, 1);
      else if (CHROME === 'box') SKIN.frame(g, l.window, true);
      else frame(g, l.window, 'raised', PAL.face);

      // Title bar.
      if (CHROME === 'box') {
        drawBoxTitleBar(g, l.title);
        this.arrowIcon.visible = false;
        this.titleText.style.fill = PAL.text;
        this.titleText.anchor.set(0, 0);
        this.titleText.position.set(l.title.x + 2, l.title.y + 2);
        drawBoxControls(g, l.title, hoverTitle);
      } else if (rule) {
        // Six lines across the bar, the title centred on a white plate, a box at each end.
        drawSystem7TitleBar(g, l.title);
        this.arrowIcon.visible = false;
        this.titleText.style.fill = PAL.text;
        this.titleText.anchor.set(0.5, 0.5);
        const pos = drawSystem7TitlePlate(g, l.title, this.titleText.text);
        this.titleText.position.set(pos.x, pos.y);
        drawSystem7Controls(g, l.title);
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
    SKIN.menuBar(g, l.menu);
    this.syncMenuTexts();
    const words = menuItems();
    const rects = gallery ? [galleryBackRect(l)] : menuWordRects(l.menu);
    for (let i = 0; i < this.menuTexts.length; i++) {
      this.menuTexts[i].visible = i < rects.length;
      this.menuTexts[i].text = gallery ? t('hud.mainMenu') : words[i].label;
    }
    if (gallery) SKIN.push(g, rects[0], 'normal');
    const lunaMenu = paintedChrome();
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const hovered = i === hoverMenu;
      if (hovered) {
        if (lunaMenu) SKIN.menuItem(g, r, 'hot');
        else if (rule) SKIN.menuItem(g, { x: r.x, y: r.y, w: r.w, h: r.h - 1 }, 'hot');
        else SKIN.menuItem(g, { x: r.x - 3, y: r.y, w: r.w + 6, h: r.h }, 'hot');
      }
      this.menuTexts[i].style.fill = hovered ? SKIN.textColor('inverse') : PAL.text;
      const leftPad = lunaMenu ? (i === 0 && !isRtl() ? 0 : 7) : rule ? 8 : 0;
      const label = this.menuTexts[i];
      label.scale.set(l.touch ? 1.25 : 1);
      label.anchor.x = l.touch || gallery ? 0.5 : 0;
      label.position.set(r.x + (l.touch || gallery ? r.w / 2 : leftPad), r.y + Math.floor(r.h / 2));
    }
    // The menu bar spans the screen, so its two top corners are the screen's rounded corners.
    if (rule) drawSystem7ScreenCorners(g, l.menu.w);

    // Client area: flat build and info panels flanking the sunken board well. The map gallery paints
    // its own Luna list on a flat face client (docs/THEMES-3.md), so the run screen's three columns
    // are skipped there.
    if (gallery && paintedChrome()) {
      g.rect(l.client.x, l.client.y, l.client.w, l.client.h).fill(PAL.face);
    } else {
      g.rect(l.leftPanel.x, l.leftPanel.y, l.leftPanel.w, l.leftPanel.h).fill(PAL.face);
      frame(g, l.boardCol, frameKind('board-well'), PAL.face);
      g.rect(l.rightPanel.x, l.rightPanel.y, l.rightPanel.w, l.rightPanel.h).fill(PAL.face);
      // The board well's own black rule divides the columns on System 7; a grey line beside it is noise.
      if (!rule) {
        vline(g, l.leftPanel.x + l.leftPanel.w + 0.5, l.client.y, l.client.y + l.client.h, PAL.shadow);
        vline(g, l.rightPanel.x - 0.5, l.client.y, l.client.y + l.client.h, PAL.shadow);
      }
    }

    // Status panes (sunken, 2px separators).
    if (paintedChrome()) {
      // Luna: a face-coloured band with an etched top rule and etched pane separators, no blue
      // (docs/THEMES-3.md). The panes keep their 2px gaps, so the separator fills the gap.
      SKIN.panel(g, l.status);
      g.rect(l.status.x, l.status.y, l.status.w, 1).fill(PAL.shadow);
      g.rect(l.status.x, l.status.y + 1, l.status.w, 1).fill(PAL.highlight);
      const panes = [l.statusPanes.left, l.statusPanes.middle, l.statusPanes.speed].sort((a, b) => a.x - b.x);
      for (let i = 0; i < panes.length - 1; i++) {
        const sepX = panes[i].x + panes[i].w;
        if (panes[i + 1].x - sepX >= 2) {
          g.rect(sepX, l.status.y + 2, 1, l.status.h - 4).fill(PAL.shadow);
          g.rect(sepX + 1, l.status.y + 2, 1, l.status.h - 4).fill(PAL.highlight);
        }
      }
    } else {
      frame(g, l.statusPanes.left, frameKind('status-pane'), PAL.face);
      frame(g, l.statusPanes.middle, frameKind('status-pane'), PAL.face);
      frame(g, l.statusPanes.speed, frameKind('status-pane'), PAL.face);
    }

    // The chrome is static between key changes, so bake it: each frame then blits one textured quad
    // instead of re-rasterising hundreds of blended fills. Text lives in `glyphs`, outside this cache.
    this.frame.cacheAsTexture({ resolution: 1, antialias: true });
    this.frameCached = true;
  }
}

/**
 * The length of the arrow button at each end of a vertical scroll track, in px. 0 when the active
 * era's plain scroll bars have no arrows, and never more than a third of the track, so a short track
 * still has room for its thumb.
 */
export function scrollArrowLen(track: Rect): number {
  if (track.w <= 0 || track.h <= 0) return 0;
  return Math.max(0, Math.min(SKIN.scrollArrowLen(track.w), Math.floor(track.h / 3)));
}

/** The minimum height of a scrollbar thumb, in px, shared by every scrollbar the game draws. */
export const SCROLL_THUMB_MIN = 14;

/**
 * The thumb rect inside a vertical scroll track, from the five values every scrollbar derives from:
 * the track, the arrow cap length at each end (0 when the era has none), how much is visible, how
 * much there is in total, and the scroll offset (clamped, with its maximum). One source so the drawn
 * thumb, its hit rect and the travel formula can never drift apart again.
 */
export function computeScrollThumb(track: Rect, arrow: number, visible: number, total: number, scroll: number, maxScroll: number): Rect {
  const trackH = track.h - arrow * 2;
  const overflow = total > visible && maxScroll > 0;
  const thumbH = overflow ? Math.max(SCROLL_THUMB_MIN, Math.round(trackH * (visible / Math.max(1, total)))) : trackH;
  const thumbY = overflow ? Math.round((trackH - thumbH) * (scroll / Math.max(1, maxScroll))) : 0;
  return { x: track.x + 1, y: track.y + arrow + thumbY, w: track.w - 2, h: thumbH };
}

/** What part of a scrollbar the pointer is over, or null when it is off the bar. */
export type ScrollbarHit = 'thumb' | 'up' | 'down' | 'track' | null;

/** Hit-test a vertical scrollbar: its thumb, an arrow cap, or the track between them. */
export function scrollbarHitAt(track: Rect, thumb: Rect, arrow: number, x: number, y: number): ScrollbarHit {
  if (track.w <= 0 || track.h <= 0 || !pointInRect(track, x, y)) return null;
  if (pointInRect(thumb, x, y)) return 'thumb';
  if (arrow > 0) {
    if (y < track.y + arrow) return 'up';
    if (y >= track.y + track.h - arrow) return 'down';
  }
  return 'track';
}

/**
 * Map a pointer y to a scroll offset by inverting the thumb's proportional travel, the same way the
 * map gallery does. The result is clamped to `[0, maxScroll]`.
 */
export function scrollFromThumbY(track: Rect, thumb: Rect, arrow: number, maxScroll: number, y: number): number {
  const travel = track.h - arrow * 2 - thumb.h;
  if (travel <= 0) return 0;
  const frac = (y - track.y - arrow - thumb.h / 2) / travel;
  return Math.max(0, Math.min(maxScroll, Math.round(frac * maxScroll)));
}

/** The width of a plain scroll bar the layout would draw `base` px wide: 17 px on Luna, `base` on
 *  the bevel eras. */
export function plainScrollW(base: number): number {
  return SKIN.scrollBarW(base);
}

/** Draw the two arrow buttons of a vertical scroll track, when the active era has them. */
export function drawScrollArrows(g: Graphics, track: Rect): void {
  const a = scrollArrowLen(track);
  if (a <= 0) return;
  SKIN.scrollArrow(g, { x: track.x, y: track.y, w: track.w, h: a }, 'up', 'normal');
  SKIN.scrollArrow(g, { x: track.x, y: track.y + track.h - a, w: track.w, h: a }, 'down', 'normal');
}

/**
 * Apply the active skin's caption type to a title `Text`: the caption font face, the inverse fill and
 * the skin's caption shadow (Luna's 1,1 `#0A1883`, none on the classic styles). Used by every window
 * that paints its own title band through `SKIN.caption` (docs/THEMES-4.md "Migration").
 */
export function applySkinCaptionStyle(text: Text): void {
  text.style.fontFamily = SKIN.font('caption');
  text.style.fill = SKIN.captionTextColor ? SKIN.captionTextColor() : SKIN.textColor('inverse');
  if (SKIN.captionWeight) text.style.fontWeight = SKIN.captionWeight;
  const sh = SKIN.shadow('caption');
  if (sh) {
    // Luna's 1,1 offset gives the same angle and distance as before: atan2(1, 1) and hypot(1, 1).
    text.style.dropShadow = { color: sh.color, alpha: 1, angle: Math.atan2(sh.dy, sh.dx), distance: Math.hypot(sh.dx, sh.dy), blur: sh.blur ?? 0 };
  } else {
    text.style.dropShadow = false;
  }
}

// ---------------------------------------------------------------------------------------------
// Re-exports from the skins (docs/THEMES-4.md). The view layer keeps importing the shared drawing
// primitives from here; their implementations now live behind the skin interface.

export {
  applyCaptionStyle,
  bevel,
  bevel95Skin,
  computeTitleControls,
  computeWindowChromeGeom,
  drawCheckbox,
  drawControlButtons,
  drawListView,
  drawSystem7TitlePlate as drawRuleTitlePlate,
  drawScrollbar,
  drawStatusBar,
  drawTabStrip,
  drawWindowChrome,
  frame,
  lunaCaptionColor,
  lunaDisabledButton,
  lunaDisabledText,
  lunaHoverRing,
  lunaSkin,
  selColor,
  aero7Skin,
  system7Skin,
};
