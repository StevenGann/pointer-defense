import { Graphics, Sprite } from 'pixi.js';
import type { Skin, State } from '../skin.ts';
import {
  CHROME,
  SKIN,
  paintedChrome,
  CODE_FONT,
  CONTROL_BOX_H,
  CONTROL_BOX_W,
  FONT,
  FONT_SIZE,
  LIST_SCROLL_W,
  PAL,
  TITLE_H,
  computeListView,
  computeStatusBar,
  computeTabStrip,
  frameKind,
  type FrameKind,
  type ListColumn,
  type ListViewGeom,
  type Rect,
  type StatusPanel,
  type TabRect,
  type TitleControls,
  type WindowChromeGeom,
  type WindowChromeOpts,
} from '../chrome.ts';
import { getArtTexture } from '../art.ts';
import { textWidth } from '../metrics.ts';
import { isRtl, mirrorX } from '../direction.ts';
import { captionButtonTokens, computeLunaTitleControls, computeLunaWindowChromeGeom, drawLunaScrollbar, drawLunaWindowChrome, lunaSkin, selColor } from './luna.ts';
import { chromeTexture } from '../chromeArt.ts';
import { computeAeroTitleControls, computeAeroWindowChromeGeom, drawAeroControlStrip, drawAeroScrollbar, drawAeroWindowChrome } from './aero7.ts';

/**
 * The Windows 95 renderer (docs/THEMES-4.md): four greys, 2 px, light top-left, dark bottom-right, no
 * rounding, no gradient anywhere. The drawing below is the pre-skin chrome code moved verbatim so the
 * 95 screenshot diff is zero pixels. It also carries the DOS (`box`) and System 7 (`rule`) helpers —
 * those eras keep their drawing here until their own skins land in a later pass — and the thin
 * dispatch wrappers the rest of the view layer still calls.
 */

function hline(g: Graphics, x0: number, x1: number, y: number, color: number): void {
  g.moveTo(x0, y).lineTo(x1, y).stroke({ width: 1, color });
}

function vline(g: Graphics, x: number, y0: number, y1: number, color: number): void {
  g.moveTo(x, y0).lineTo(x, y1).stroke({ width: 1, color });
}

export { hline, vline };

/** The Windows 95/XP/7 2px raised or sunken bevel around `r`, filled with `face`. */
export function classicBevel(g: Graphics, r: Rect, raised: boolean, face: number): void {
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
export function boxFrame(g: Graphics, r: Rect, raised: boolean, face: number): void {
  g.rect(r.x, r.y, r.w, r.h).fill(face);
  g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: raised ? PAL.light : PAL.dark });
}

/** System 7: a fill, a 1 px dark outline and one inner top/left line (docs/THEMES-2.md). */
export function ruleFrame(g: Graphics, r: Rect, raised: boolean, face: number): void {
  g.rect(r.x, r.y, r.w, r.h).fill(face);
  g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: PAL.dark });
  const inner = raised ? PAL.highlight : PAL.shadow;
  hline(g, r.x + 1, r.x + r.w - 1, r.y + 1.5, inner);
  vline(g, r.x + 1.5, r.y + 1, r.y + r.h - 1, inner);
}

/**
 * A frame around `r`, filled with `face`, dispatched on the theme's chrome style. `kind` names the
 * surface: Luna draws a rounded push button for `raised`/`sunken` and a flat field for `field`, while
 * the bevel/box/rule styles ignore `field` and fall back to the sunken well they always drew.
 */
export function frame(g: Graphics, r: Rect, kind: FrameKind, face: number = PAL.face): void {
  if (paintedChrome()) {
    // The active skin is Luna or Aero here; both read `kind`.
    if (kind === 'field') {
      SKIN.field(g, r);
      return;
    }
    const hot = kind === 'raised' && face === PAL.highlight;
    SKIN.surface(g, r, kind, hot ? 'hot' : undefined);
    return;
  }
  const raised = kind === 'raised';
  if (CHROME === 'box') boxFrame(g, r, raised, face);
  else if (CHROME === 'rule') ruleFrame(g, r, raised, face);
  else classicBevel(g, r, raised, face);
}

/** A raised or sunken frame around `r`, filled with `face`, dispatched on the theme's chrome style. */
export function bevel(g: Graphics, r: Rect, raised: boolean, face: number = PAL.face): void {
  if (paintedChrome()) {
    const hot = raised && face === PAL.highlight;
    SKIN.surface(g, r, raised ? 'raised' : 'sunken', hot ? 'hot' : undefined);
    return;
  }
  if (CHROME === 'box') boxFrame(g, r, raised, face);
  else if (CHROME === 'rule') ruleFrame(g, r, raised, face);
  else classicBevel(g, r, raised, face);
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

export function drawControlButtons(g: Graphics, sprites: readonly Sprite[], title: Rect, hover?: 'help' | 'min' | 'max' | 'close' | null): void {
  const controls = computeTitleControls(title);
  if (CHROME === 'aero') {
    // Aero's caption buttons are one drawn strip; it has no art files and no help box.
    for (let i = 0; i < sprites.length; i++) sprites[i].visible = false;
    drawAeroControlStrip(g, controls, hover);
    return;
  }
  if (CHROME === 'luna') {
    const boxes: [Rect | null, 'min' | 'max' | 'close'][] = [
      [controls.minimize, 'min'],
      [controls.maximize, 'max'],
      [controls.close, 'close'],
    ];
    for (let i = 0; i < sprites.length; i++) sprites[i].visible = false;
    for (let i = 0; i < boxes.length; i++) {
      const [r, kind] = boxes[i];
      if (!r) continue;
      const state = hover === kind ? 'hot' : 'normal';
      // Drawn every frame; the art file, when it has decoded, is laid over it. A missing or slow
      // asset therefore costs nothing but the artist's polish (src/view/chromeArt.ts).
      lunaSkin.captionButton(g, r, kind, state);
      const tex = chromeTexture('xp', `caption-${kind}-${state}`, r.w, captionButtonTokens(kind, state));
      const spr = sprites[i];
      if (!tex) continue;
      spr.texture = tex;
      spr.anchor.set(0.5, 0.5);
      spr.width = r.w;
      spr.height = r.h;
      spr.position.set(r.x + r.w / 2, r.y + r.h / 2);
      spr.visible = true;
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

/** Windows 95/XP/7: help / minimise / maximise / close along the outer edge, left to right. */
function computeBevelTitleControls(title: Rect): TitleControls {
  const by = title.y + Math.floor((title.h - CONTROL_BOX_H) / 2);
  const right = title.x + title.w - 2;
  const close: Rect = { x: right - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const maximize: Rect = { x: close.x - 2 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const minimize: Rect = { x: maximize.x - 2 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const help: Rect = { x: minimize.x - 2 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  if (!isRtl()) return { help, minimize, maximize, close };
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

/** Compute the title-bar control boxes for the active chrome style (docs/THEMES-2.md). */
export function computeTitleControls(title: Rect): TitleControls {
  if (CHROME === 'box') return computeBoxTitleControls(title);
  if (CHROME === 'rule') return computeRuleTitleControls(title);
  if (CHROME === 'luna') return computeLunaTitleControls(title);
  if (CHROME === 'aero') return computeAeroTitleControls(title);
  return computeBevelTitleControls(title);
}

/** The title text colour for the active chrome style: inverse on a filled bevel bar, text elsewhere. */
function chromeTitleTextColor(): number {
  return CHROME === 'bevel' || CHROME === 'luna' ? PAL.titleInverse : PAL.text;
}

/** The pure geometry `drawWindowChrome` draws from, so the layout can be asserted without a renderer. */
export function computeWindowChromeGeom(rect: Rect): WindowChromeGeom {
  if (CHROME === 'luna') return computeLunaWindowChromeGeom(rect);
  if (CHROME === 'aero') return computeAeroWindowChromeGeom(rect);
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

/** DOS title bar: no fill; a single PAL.light rule across the bottom of the bar (docs/THEMES-2.md). */
export function drawBoxTitleBar(g: Graphics, title: Rect): void {
  hline(g, title.x, title.x + title.w, title.y + title.h - 0.5, PAL.light);
}

/** System 7 title bar: PAL.highlight fill with a 1 px PAL.dark line every 2 px (docs/THEMES-2.md). */
export function drawRuleTitleBar(g: Graphics, title: Rect): void {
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
export function drawBoxControls(g: Graphics, title: Rect): void {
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
export function drawRuleControls(g: Graphics, title: Rect): void {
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

/**
 * The window frame, title bar and control boxes for the active chrome style. The title text itself
 * is the caller's job (a `Graphics` cannot draw text); `titleX` / `titleY` give its anchor.
 */
export function drawWindowChrome(g: Graphics, rect: Rect, opts: WindowChromeOpts = {}): WindowChromeGeom {
  if (CHROME === 'box') return drawBoxWindowChrome(g, rect);
  if (CHROME === 'rule') return drawRuleWindowChrome(g, rect);
  if (CHROME === 'luna') return drawLunaWindowChrome(g, rect, opts);
  if (CHROME === 'aero') return drawAeroWindowChrome(g, rect, opts);
  return drawBevelWindowChrome(g, rect, opts);
}

/**
 * Draw the property-sheet tab row: raised tabs with a highlight top-left bevel and a shadow
 * bottom-right, the active tab 2 px taller and joined to the sheet below (no bottom bevel).
 */
export function drawTabStrip(g: Graphics, rect: Rect, labels: readonly string[], active: number): TabRect[] {
  const tabs = computeTabStrip(rect, labels, active);
  if (paintedChrome()) {
    for (const t of tabs) {
      SKIN.tab(g, t, t.active ? 'selected' : 'normal');
    }
    return tabs;
  }
  for (const t of tabs) {
    g.rect(t.x, t.y, t.w, t.h).fill(PAL.face);
    hline(g, t.x, t.x + t.w, t.y + 0.5, PAL.highlight);
    vline(g, t.x + 0.5, t.y, t.y + t.h, PAL.highlight);
    vline(g, t.x + t.w - 0.5, t.y, t.y + t.h, PAL.dark);
    if (!t.active) hline(g, t.x, t.x + t.w, t.y + t.h - 0.5, PAL.dark);
  }
  return tabs;
}

/**
 * Draw a list view: the sunken white field, the raised header band with beveled column separators,
 * zebra rows, the navy selected row, and a vertical scrollbar when the list overflows. Column titles
 * and row text are the caller's job (a `Graphics` cannot draw text); `colX` gives their positions.
 */
export function drawListView(g: Graphics, field: Rect, columns: readonly ListColumn[], rowH: number, rowCount: number, selected: number, scroll: number): ListViewGeom {
  const geom = computeListView(field, columns, rowH, rowCount, scroll);
  if (paintedChrome()) {
    SKIN.field(g, geom.field);
    SKIN.header(g, geom.header);
    const boundaries = [...geom.colX].sort((a, b) => a - b);
    for (let i = 1; i < boundaries.length; i++) {
      const sx = boundaries[i] - 1;
      SKIN.separator(g, sx, geom.header.y + 1, geom.header.h - 2, true);
    }
    const usableW = geom.body.w - (geom.overflow ? LIST_SCROLL_W : 0);
    const rowX = isRtl() ? geom.body.x + LIST_SCROLL_W : geom.body.x;
    for (let i = 0; i < geom.rowsVisible; i++) {
      const rowIdx = geom.firstRow + i;
      if (rowIdx >= rowCount) break;
      const ry = geom.body.y + i * rowH;
      if (rowIdx === selected) SKIN.selection(g, { x: rowX, y: ry, w: usableW, h: rowH });
      else if (i % 2 === 1) g.rect(rowX, ry, usableW, rowH).fill(PAL.light);
    }
    if (geom.overflow) drawScrollbar(g, geom.scrollbar, geom.rowsVisible / rowCount, geom.scrollMax > 0 ? geom.firstRow / geom.scrollMax : 0, false);
    return geom;
  }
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
  if (CHROME === 'luna') {
    drawLunaScrollbar(g, rect, thumbFrac, thumbStart, hovered);
    return;
  }
  if (CHROME === 'aero') {
    drawAeroScrollbar(g, rect, thumbFrac, thumbStart, hovered);
    return;
  }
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

/** A checkbox for the active chrome style, shared by the HUD and Restore (docs/THEMES-2.md). */
export function drawCheckbox(g: Graphics, r: Rect, opts: { check?: boolean; filled?: boolean; mark?: Sprite }): void {
  const check = opts.check === true;
  const filled = opts.filled === true;
  const size = paintedChrome() ? 13 : CHROME === 'rule' ? 11 : 12;
  const box: Rect = {
    x: isRtl() ? r.x + r.w - size : r.x,
    y: r.y + Math.floor((r.h - size) / 2),
    w: size,
    h: size,
  };

  if (paintedChrome()) {
    if (opts.mark) opts.mark.visible = false;
    SKIN.checkbox(g, box, { check, filled });
    return;
  }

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

/** Draw the status bar: raised separators, a 1 px sunken groove at the top of each panel. Text is the caller's job. */
export function drawStatusBar(g: Graphics, rect: Rect, widths: readonly number[]): StatusPanel[] {
  const panels = computeStatusBar(rect, widths);
  if (paintedChrome()) {
    for (const p of panels) SKIN.panel(g, p);
    for (let i = 1; i < panels.length; i++) {
      const sx = panels[i].x;
      SKIN.separator(g, sx, rect.y + 2, rect.h - 4, true);
    }
    return panels;
  }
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

// ---------------------------------------------------------------------------------------------
// The Windows 95 skin object (docs/THEMES-4.md). Methods mirror the moved code above; `surface` and
// the control primitives route to the same bevel, so 95 output is pixel-identical.

/** Map an interaction `state` to the raised/sunken bevel and face colour the 95 chrome uses. */
function bevelFaceFor(raised: boolean, state: State | undefined, base: number): { raised: boolean; face: number } {
  if (state === 'hot') return { raised: true, face: PAL.highlight };
  if (state === 'pressed' || state === 'selected') return { raised: false, face: base };
  if (state === 'disabled') return { raised: raised, face: base };
  return { raised, face: base };
}

/** A 1px dotted line: 2px on, 3px off (the classic Win95 focus rectangle, docs/THEMES-4.md). */
function dottedLine(g: Graphics, x1: number, y1: number, x2: number, y2: number, color: number): void {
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

/** The Win95 focus rectangle: a 1px dotted dark rect, 3px inside the control (docs/THEMES-4.md). */
function drawBevelFocusRing(g: Graphics, r: Rect): void {
  dottedLine(g, r.x + 3, r.y + 3, r.x + r.w - 3, r.y + 3, PAL.dark);
  dottedLine(g, r.x + r.w - 3, r.y + 3, r.x + r.w - 3, r.y + r.h - 3, PAL.dark);
  dottedLine(g, r.x + r.w - 3, r.y + r.h - 3, r.x + 3, r.y + r.h - 3, PAL.dark);
  dottedLine(g, r.x + 3, r.y + r.h - 3, r.x + 3, r.y + 3, PAL.dark);
}

/** The 95 cursor fallback: the same arrow glyph `main.ts` paints before art loads. */
function drawBevelCursor(kind: 'default' | 'point' | 'help', g: Graphics, x: number, y: number): void {
  g.poly([x, y, x, y + 13, x + 3.5, y + 10, x + 5.5, y + 16, x + 8, y + 14, x + 6.5, y + 10, x + 11, y + 10])
    .fill(PAL.highlight)
    .stroke({ width: 1, color: PAL.dark });
  if (kind === 'help') {
    g.circle(x + 11, y + 11.5, 4.25).fill(PAL.highlight).stroke({ width: 1, color: PAL.dark });
    g.arc(x + 11, y + 10.3, 1.6, Math.PI * 0.8, Math.PI * 1.85).stroke({ width: 1, color: PAL.dark });
    g.moveTo(x + 12.2, y + 10.8).lineTo(x + 11.7, y + 12.1).stroke({ width: 1, color: PAL.dark });
    g.circle(x + 11.7, y + 13.1, 0.7).fill(PAL.dark);
  }
}

export const bevel95Skin: Skin = {
  id: 'win95',
  // The 2 px frame bevel the content already cleared (docs/THEMES-4.md); 0 would move the window.
  inset: 2,

  frame(g, r, _active) {
    classicBevel(g, r, true, PAL.face);
  },
  caption(g, r, _title, _active) {
    g.rect(r.x, r.y, r.w, r.h).fill(PAL.title);
  },
  captionButton(g, r, kind, state) {
    bevel(g, r, true, PAL.face);
    drawControlBoxGlyph(g, r, kind, state === 'disabled' ? PAL.shadow : PAL.text);
  },

  surface(g, r, face, state) {
    if (face === 'none') return;
    if (face === 'field') {
      classicBevel(g, r, false, PAL.highlight);
      return;
    }
    if (face === 'flat') {
      g.rect(r.x, r.y, r.w, r.h).fill(PAL.face);
      return;
    }
    if (face === 'header') {
      classicBevel(g, r, true, PAL.face);
      return;
    }
    if (face === 'tab') {
      g.rect(r.x, r.y, r.w, r.h).fill(PAL.face);
      hline(g, r.x, r.x + r.w, r.y + 0.5, PAL.highlight);
      vline(g, r.x + 0.5, r.y, r.y + r.h, PAL.highlight);
      vline(g, r.x + r.w - 0.5, r.y, r.y + r.h, PAL.dark);
      hline(g, r.x, r.x + r.w, r.y + r.h - 0.5, PAL.dark);
      return;
    }
    const raised = face === 'raised';
    const f = bevelFaceFor(raised, state, PAL.face);
    classicBevel(g, r, f.raised, f.face);
  },

  push(g, r, state) {
    if (state === 'disabled') {
      g.rect(r.x, r.y, r.w, r.h).fill(PAL.face);
      g.rect(r.x, r.y, r.w, r.h).stroke({ width: 1, color: PAL.shadow });
      return;
    }
    const f = bevelFaceFor(true, state, PAL.face);
    classicBevel(g, r, f.raised, f.face);
    if (state === 'hot' || state === 'focused') {
      g.rect(r.x + 2, r.y + 2, r.w - 4, r.h - 4).stroke({ width: 1, color: PAL.dark });
    }
  },
  field(g, r, _state) {
    classicBevel(g, r, false, PAL.highlight);
  },
  panel(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(PAL.face);
  },
  group(g, r) {
    g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: PAL.shadow });
    g.rect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3).stroke({ width: 1, color: PAL.highlight });
  },
  header(g, r, _state) {
    classicBevel(g, r, true, PAL.face);
  },
  tab(g, r, state) {
    g.rect(r.x, r.y, r.w, r.h).fill(PAL.face);
    hline(g, r.x, r.x + r.w, r.y + 0.5, PAL.highlight);
    vline(g, r.x + 0.5, r.y, r.y + r.h, PAL.highlight);
    vline(g, r.x + r.w - 0.5, r.y, r.y + r.h, PAL.dark);
    if (state !== 'selected') hline(g, r.x, r.x + r.w, r.y + r.h - 0.5, PAL.dark);
  },
  separator(g, x, y, w, vertical) {
    if (vertical) vline(g, x + 0.5, y, y + w, PAL.shadow);
    else hline(g, x, x + w, y + 0.5, PAL.shadow);
  },

  checkbox(g, r, opts) {
    const check = opts.check === true;
    const filled = opts.filled === true;
    const box: Rect = {
      x: isRtl() ? r.x + r.w - 12 : r.x,
      y: r.y + Math.floor((r.h - 12) / 2),
      w: 12,
      h: 12,
    };
    bevel(g, box, false, PAL.highlight);
    if (filled) {
      g.rect(box.x, box.y, box.w, box.h).fill(PAL.accent);
      g.rect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1).stroke({ width: 1, color: PAL.dark });
    } else if (check) {
      g.moveTo(box.x + 2, box.y + 6).lineTo(box.x + 5, box.y + 9).lineTo(box.x + 10, box.y + 3).stroke({ width: 1, color: PAL.text });
    }
  },
  radio(g, r, on, _state) {
    const d = 12;
    const cx = isRtl() ? r.x + r.w - d / 2 : r.x + d / 2;
    const cy = r.y + r.h / 2;
    g.circle(cx, cy, d / 2).fill(PAL.highlight).stroke({ width: 1, color: PAL.dark });
    if (on) g.circle(cx, cy, d / 4).fill(PAL.text);
  },
  focusRing: drawBevelFocusRing,
  selection(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(PAL.title);
  },

  scrollTrack(g, r) {
    bevel(g, r, false, PAL.face);
  },
  scrollThumb(g, r, state) {
    bevel(g, r, true, state === 'hot' ? PAL.highlight : PAL.face);
    const gy = r.y + Math.floor(r.h / 2) - 1;
    g.rect(r.x + 2, gy, r.w - 4, 2).fill(PAL.shadow);
  },
  scrollArrow(g, r, dir, state) {
    bevel(g, r, true, state === 'hot' ? PAL.highlight : PAL.face);
    const cx = r.x + Math.floor(r.w / 2);
    const cy = r.y + Math.floor(r.h / 2);
    if (dir === 'up') g.poly([cx, cy - 3, cx - 4, cy + 2, cx + 4, cy + 2]).fill(PAL.text);
    else if (dir === 'down') g.poly([cx, cy + 3, cx - 4, cy - 2, cx + 4, cy - 2]).fill(PAL.text);
    else if (dir === 'left') g.poly([cx - 3, cy, cx + 2, cy - 4, cx + 2, cy + 4]).fill(PAL.text);
    else g.poly([cx + 3, cy, cx - 2, cy - 4, cx - 2, cy + 4]).fill(PAL.text);
  },
  scrollArrowLen(_trackW) {
    return 0;
  },
  scrollBarW(base) {
    return base;
  },

  menuBar(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(PAL.face);
  },
  menuItem(g, r, state) {
    if (state === 'hot' || state === 'selected') g.rect(r.x, r.y, r.w, r.h).fill(PAL.title);
  },
  menuPanel(g, r) {
    bevel(g, r, true);
  },

  font(role) {
    return role === 'mono' ? CODE_FONT : FONT;
  },
  textColor(role) {
    if (role === 'body') return PAL.text;
    if (role === 'dim') return PAL.textDim;
    if (role === 'inverse') return PAL.titleInverse;
    if (role === 'accent') return PAL.title;
    return PAL.shadow;
  },
  shadow() {
    return null;
  },

  cursor: drawBevelCursor,
};
