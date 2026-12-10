import { Texture, type Graphics } from 'pixi.js';
import type { Skin, State } from '../skin.ts';
import {
  CODE_FONT,
  CONTROL_BOX_H,
  CONTROL_BOX_W,
  FONT,
  FONT_SIZE,
  PAL,
  TITLE_H,
  type Rect,
  type TitleControls,
  type WindowChromeGeom,
  type WindowChromeOpts,
} from '../chrome.ts';
import { textWidth } from '../metrics.ts';

/**
 * The System 7 renderer (docs/THEMES-6.md): one-bit chrome. Every surface is white, every line is a
 * 1 px black rule, grey is a dither of black and white pixels, and a selected thing is inverted. There
 * is no bevel, no gradient and no hover colour.
 *
 * The grammar comes from system.css (https://raw.githubusercontent.com/sakofchit/system.css/main/style.css):
 * the striped title bar with the title on a white plate, the black selected menu item, the dotted menu
 * separator, the 2 px hard shadow, the rounded push button and the dithered scroll track. Pixel sizes
 * are `fitted` unless a comment names that file. All lengths are logical px.
 *
 * One limit shapes the controls. The view layer draws a control's label as its own black `Text`, so a
 * hot or held button cannot invert the way a Macintosh button does. A button shows its state by the
 * weight of its outline: 1 px at rest, 2 px under the pointer, 3 px held or selected.
 */

const BLACK = 0x000000;
const WHITE = 0xffffff;
/** The stand-in for a dither on marks too thin to dither: a disabled outline, a disabled glyph. */
const GREY = 0x808080;

/** The corner radius of a push button (fitted; system.css rounds a held button by 6 px at 18 px type). */
const BUTTON_RADIUS = 4;
/** The six title-bar lines: 1 px each on a 2 px period, 11 px in all (fitted). */
const STRIPE_COUNT = 6;
const STRIPE_BLOCK_H = STRIPE_COUNT * 2 - 1;
/** White space between the title text and the stripes on each side (fitted). */
const TITLE_PAD = 7;
/** The distance of the close box from the left end of the title bar, and the zoom box from the right. */
const BOX_MARGIN = 8;
/** The radius of the rounded screen corners (fitted). */
const SCREEN_RADIUS = 5;

// --- Dither ---------------------------------------------------------------------------------------

type Tone = 'half' | 'quarter';
const ditherCache = new Map<Tone, Texture | null>();

/**
 * A 2 × 2 tile of black and white pixels that repeats: `half` is the 50% checkerboard of the desktop,
 * `quarter` has one black pixel in four and fills a scroll track. Null where there is no canvas (the
 * smoke harness), and the caller then fills with a flat grey.
 */
function ditherTexture(tone: Tone): Texture | null {
  const hit = ditherCache.get(tone);
  if (hit !== undefined) return hit;
  let tex: Texture | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 2, 2);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 1, 1);
      if (tone === 'half') ctx.fillRect(1, 1, 1, 1);
      tex = Texture.from(canvas);
      tex.source.scaleMode = 'nearest';
      tex.source.addressMode = 'repeat';
    }
  }
  ditherCache.set(tone, tex);
  return tex;
}

/** Fill `r` with a dither. The tile is anchored to the drawing origin, so adjoining fills line up. */
function ditherFill(g: Graphics, r: Rect, tone: Tone): void {
  const tex = ditherTexture(tone);
  if (tex) g.rect(r.x, r.y, r.w, r.h).fill({ texture: tex, textureSpace: 'global' });
  else g.rect(r.x, r.y, r.w, r.h).fill(tone === 'half' ? GREY : 0xc0c0c0);
}

// --- Window ---------------------------------------------------------------------------------------

/** A window body: a hard black shadow `shadow` px down and right, a white sheet, a 1 px black edge. */
export function drawSystem7Window(g: Graphics, r: Rect, shadow: number): void {
  if (shadow > 0) {
    g.rect(r.x + shadow, r.y + r.h, r.w, shadow).fill(BLACK);
    g.rect(r.x + r.w, r.y + shadow, shadow, r.h).fill(BLACK);
  }
  g.rect(r.x, r.y, r.w, r.h).fill(WHITE);
  g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: BLACK });
}

/** The first of the six title lines: the block is centred in the bar above its 1 px foot line. */
function stripeTop(title: Rect): number {
  return title.y + Math.max(0, Math.floor((title.h - 1 - STRIPE_BLOCK_H) / 2));
}

/** The striped title bar: white, six black lines across it, and a black line along its foot. */
export function drawSystem7TitleBar(g: Graphics, title: Rect): void {
  g.rect(title.x, title.y, title.w, title.h).fill(WHITE);
  const top = stripeTop(title);
  for (let i = 0; i < STRIPE_COUNT; i++) {
    const y = top + i * 2;
    if (y >= title.y + title.h - 1) break;
    g.rect(title.x, y, title.w, 1).fill(BLACK);
  }
  // The foot line runs one pixel past each end to meet the window edge across the 1 px white margin.
  g.rect(title.x - 1, title.y + title.h - 1, title.w + 2, 1).fill(BLACK);
}

/**
 * The white plate that breaks the stripes behind a centred title. Returns the centre of the title
 * text; the caller sets the text's x anchor to 0.5.
 */
export function drawSystem7TitlePlate(g: Graphics, title: Rect, titleText: string): { x: number; y: number } {
  const cx = Math.round(title.x + title.w / 2);
  const tw = textWidth(titleText, FONT_SIZE.body, { bold: true });
  const plateW = Math.min(title.w - 2 * (BOX_MARGIN + CONTROL_BOX_W + 4), tw + TITLE_PAD * 2);
  if (titleText.length > 0 && plateW > 0) {
    g.rect(Math.round(cx - plateW / 2), title.y, Math.round(plateW), title.h - 1).fill(WHITE);
  }
  return { x: cx, y: title.y + Math.floor((title.h - 1) / 2) };
}

/** A title-bar box: a white gap that breaks the stripes, then a square 1 px outline. */
function titleBox(g: Graphics, r: Rect, kind: 'close' | 'zoom' | 'shade', state: State): void {
  const side = Math.min(r.w, r.h);
  const x = r.x + Math.floor((r.w - side) / 2);
  const y = r.y + Math.floor((r.h - side) / 2);
  g.rect(x - 1, y, side + 2, side).fill(WHITE);
  const ink = state === 'disabled' ? GREY : BLACK;
  g.rect(x + 0.5, y + 0.5, side - 1, side - 1).stroke({ width: 1, color: ink });
  if (kind === 'zoom') {
    // The zoom box holds a smaller square in its upper left corner.
    const inner = Math.floor(side * 0.6);
    g.rect(x + 0.5, y + 0.5, inner, inner).stroke({ width: 1, color: ink });
  } else if (kind === 'shade') {
    g.rect(x + 2, y + Math.floor(side / 2), side - 4, 1).fill(ink);
  }
  if (state === 'pressed' && kind === 'close') {
    // A held close box shows a burst of eight short rays.
    const c = side / 2;
    const cx = x + c;
    const cy = y + c;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.moveTo(cx + Math.cos(a) * 1.5, cy + Math.sin(a) * 1.5)
        .lineTo(cx + Math.cos(a) * (c - 1.5), cy + Math.sin(a) * (c - 1.5))
        .stroke({ width: 1, color: BLACK });
    }
  }
}

/** The close box at the left of the title bar and the zoom box at the right. No minimise, no help. */
export function computeSystem7TitleControls(title: Rect): TitleControls {
  const by = stripeTop(title) + Math.floor((STRIPE_BLOCK_H - CONTROL_BOX_H) / 2);
  const close: Rect = { x: title.x + BOX_MARGIN, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const maximize: Rect = { x: title.x + title.w - BOX_MARGIN - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  return { minimize: null, maximize, close };
}

/** Draw the title-bar boxes of the main window. */
export function drawSystem7Controls(g: Graphics, title: Rect): void {
  const c = computeSystem7TitleControls(title);
  titleBox(g, c.close, 'close', 'normal');
  if (c.maximize) titleBox(g, c.maximize, 'zoom', 'normal');
}

/** The geometry of a secondary window: its title bar starts 2 px inside the window rect. */
export function computeSystem7WindowChromeGeom(rect: Rect): WindowChromeGeom {
  const titleBar: Rect = { x: rect.x + 2, y: rect.y + 2, w: rect.w - 4, h: TITLE_H };
  const controls = computeSystem7TitleControls(titleBar);
  return {
    titleBar,
    minimize: null,
    maximize: controls.maximize,
    close: controls.close,
    titleX: Math.round(titleBar.x + titleBar.w / 2),
    titleY: titleBar.y + Math.floor((TITLE_H - 1) / 2),
    titleTextColor: BLACK,
    titleFont: FONT,
  };
}

/** A secondary window: the sheet with a 2 px shadow, the striped title bar and the boxes it allows. */
export function drawSystem7WindowChrome(g: Graphics, rect: Rect, opts: WindowChromeOpts): WindowChromeGeom {
  drawSystem7Window(g, rect, 2);
  const geom = computeSystem7WindowChromeGeom(rect);
  drawSystem7TitleBar(g, geom.titleBar);
  titleBox(g, geom.close, 'close', opts.close === false ? 'disabled' : 'normal');
  if (opts.maximize === true && geom.maximize) titleBox(g, geom.maximize, 'zoom', 'normal');
  return geom;
}

/**
 * The desktop behind the window: the 50% dither, with the two bottom corners of the screen rounded
 * off in black. The top corners belong to the menu bar (`drawSystem7ScreenCorners`).
 */
export function drawSystem7Desktop(g: Graphics, vw: number, vh: number): void {
  ditherFill(g, { x: 0, y: 0, w: vw, h: vh }, 'half');
  screenCorner(g, 0, vh, 1, -1);
  screenCorner(g, vw, vh, -1, -1);
}

/** Round the two top corners of the screen in black, over the menu bar. */
export function drawSystem7ScreenCorners(g: Graphics, vw: number): void {
  screenCorner(g, 0, 0, 1, 1);
  screenCorner(g, vw, 0, -1, 1);
}

/** One rounded screen corner at `(x, y)`: black rows that leave a quarter circle of the screen. */
function screenCorner(g: Graphics, x: number, y: number, dx: 1 | -1, dy: 1 | -1): void {
  const R = SCREEN_RADIUS;
  for (let i = 0; i < R; i++) {
    const d = R - i - 0.5;
    const w = Math.round(R - Math.sqrt(R * R - d * d));
    if (w <= 0) continue;
    g.rect(dx > 0 ? x : x - w, dy > 0 ? y + i : y - i - 1, w, 1).fill(BLACK);
  }
}

// --- Controls -------------------------------------------------------------------------------------

/** A rounded outline `weight` px thick, drawn inside `r`. */
function outline(g: Graphics, r: Rect, weight: number, color: number, radius: number): void {
  const h = weight / 2;
  g.roundRect(r.x + h, r.y + h, r.w - weight, r.h - weight, Math.max(0, radius - h)).stroke({ width: weight, color });
}

/** A push button: white, rounded, and outlined by its state (see the note at the top of this file). */
function system7Push(g: Graphics, r: Rect, state: State): void {
  const radius = Math.min(BUTTON_RADIUS, Math.floor(Math.min(r.w, r.h) / 2));
  g.roundRect(r.x, r.y, r.w, r.h, radius).fill(WHITE);
  if (state === 'disabled') outline(g, r, 1, GREY, radius);
  else if (state === 'pressed' || state === 'selected') outline(g, r, 3, BLACK, radius);
  else if (state === 'hot' || state === 'focused') outline(g, r, 2, BLACK, radius);
  else outline(g, r, 1, BLACK, radius);
}

/** A field: a white rectangle inside a 1 px black rule (system.css `input`), 2 px when it has focus. */
function system7Field(g: Graphics, r: Rect, state?: State): void {
  g.rect(r.x, r.y, r.w, r.h).fill(WHITE);
  if (state === 'disabled') outline(g, r, 1, GREY, 0);
  else outline(g, r, state === 'focused' ? 2 : 1, BLACK, 0);
}

/** A list header: white with a black line along its foot (fitted; the era's lists had no header). */
function system7Header(g: Graphics, r: Rect): void {
  g.rect(r.x, r.y, r.w, r.h).fill(WHITE);
  g.rect(r.x, r.y + r.h - 1, r.w, 1).fill(BLACK);
}

/**
 * A tab. System 7 had no tabs, so this is an invention in its grammar: a white box with rounded top
 * corners. The selected tab is open at the foot and has a 2 px top line.
 */
function system7Tab(g: Graphics, r: Rect, state: State): void {
  const selected = state === 'selected';
  g.roundRect(r.x, r.y, r.w, r.h + 3, 3).fill(WHITE).stroke({ width: 1, color: BLACK, alignment: 1 });
  // Square off the foot: the rounded bottom corners sit below the tab and are covered here.
  g.rect(r.x, r.y + r.h, r.w, 3).fill(WHITE);
  if (selected) g.rect(r.x + 2, r.y + 1, r.w - 4, 1).fill(BLACK);
  else g.rect(r.x, r.y + r.h - 1, r.w, 1).fill(BLACK);
}

/** A scroll arrow: an outlined arrow with a stem, in a white box. Black when held. */
function arrowGlyph(g: Graphics, r: Rect, dir: 'up' | 'down' | 'left' | 'right', held: boolean): void {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const k = Math.min(r.w, r.h) / 16;
  // The up arrow about its centre: tip, wings, stem.
  const shape: readonly (readonly [number, number])[] = [[0, -5], [5, 0], [2, 0], [2, 4], [-2, 4], [-2, 0], [-5, 0]];
  const pts: number[] = [];
  for (const [px, py] of shape) {
    const x = dir === 'left' ? py : dir === 'right' ? -py : px;
    const y = dir === 'up' ? py : dir === 'down' ? -py : px;
    pts.push(Math.round(cx + x * k) + 0.5, Math.round(cy + y * k) + 0.5);
  }
  g.poly(pts).fill(held ? BLACK : WHITE).stroke({ width: 1, color: BLACK });
}

/** A vertical scroll bar: the dithered track, an arrow box at each end, and a white thumb. */
export function drawSystem7Scrollbar(g: Graphics, rect: Rect, thumbFrac: number, thumbStart: number): void {
  system7Skin.scrollTrack(g, rect);
  const arrowH = Math.min(rect.w, Math.floor(rect.h / 3));
  system7Skin.scrollArrow(g, { x: rect.x, y: rect.y, w: rect.w, h: arrowH }, 'up', 'normal');
  system7Skin.scrollArrow(g, { x: rect.x, y: rect.y + rect.h - arrowH, w: rect.w, h: arrowH }, 'down', 'normal');
  const scrollH = rect.h - arrowH * 2;
  const thumbH = Math.max(14, Math.round(Math.min(1, Math.max(0, thumbFrac)) * scrollH));
  const thumb: Rect = {
    x: rect.x + 1,
    y: rect.y + arrowH + Math.round(Math.min(1, Math.max(0, thumbStart)) * (scrollH - thumbH)),
    w: rect.w - 2,
    h: thumbH,
  };
  if (thumbH < scrollH) system7Skin.scrollThumb(g, thumb, 'normal');
}

/** The pointer fallback: the black Macintosh arrow with a white edge. */
function drawSystem7Cursor(kind: 'default' | 'point' | 'help', g: Graphics, x: number, y: number): void {
  g.poly([x, y, x, y + 13, x + 3.5, y + 10, x + 5.5, y + 16, x + 8, y + 14, x + 6.5, y + 10, x + 11, y + 10])
    .fill(BLACK)
    .stroke({ width: 1, color: WHITE });
  if (kind === 'help') {
    g.circle(x + 11, y + 11.5, 4.25).fill(WHITE).stroke({ width: 1, color: BLACK });
    g.arc(x + 11, y + 10.3, 1.6, Math.PI * 0.8, Math.PI * 1.85).stroke({ width: 1, color: BLACK });
    g.moveTo(x + 12.2, y + 10.8).lineTo(x + 11.7, y + 12.1).stroke({ width: 1, color: BLACK });
    g.circle(x + 11.7, y + 13.1, 0.7).fill(BLACK);
  }
}

// --- The skin object ------------------------------------------------------------------------------

export const system7Skin: Skin = {
  id: 'macos7',
  // The 1 px window edge and the 1 px white margin inside it.
  inset: 2,

  frame(g, r, _active) {
    drawSystem7Window(g, r, 2);
  },
  caption(g, r, title, _active) {
    // These callers place their own title at the start of the bar, so the plate sits there and the
    // stripes run on to the far end. Only the windows drawn by `drawWindowChrome` centre the title.
    drawSystem7TitleBar(g, r);
    if (title.length > 0) {
      const tw = textWidth(title, FONT_SIZE.body, { bold: true });
      g.rect(r.x, r.y, Math.min(r.w, tw + 4 + TITLE_PAD), r.h - 1).fill(WHITE);
    }
  },
  captionButton(g, r, kind, state) {
    titleBox(g, r, kind === 'close' ? 'close' : kind === 'max' ? 'zoom' : 'shade', state);
  },

  surface(g, r, face, state) {
    if (face === 'none') return;
    if (face === 'field' || (face === 'sunken' && state === undefined)) {
      system7Field(g, r, state);
      return;
    }
    if (face === 'flat') {
      system7Skin.panel(g, r);
      return;
    }
    if (face === 'header') {
      system7Header(g, r);
      return;
    }
    if (face === 'tab') {
      system7Tab(g, r, state ?? 'normal');
      return;
    }
    if (face === 'group') {
      g.rect(r.x, r.y, r.w, r.h).fill(WHITE);
      system7Skin.group(g, r);
      return;
    }
    if (face === 'raised' && state === undefined && r.h > 40) {
      // A tall raised surface is a floating box, not a button: a small window without a title.
      drawSystem7Window(g, r, 1);
      return;
    }
    system7Push(g, r, state ?? 'normal');
  },

  push: system7Push,
  field: system7Field,
  panel(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(WHITE);
  },
  group(g, r) {
    g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: BLACK });
  },
  header: system7Header,
  tab: system7Tab,
  separator(g, x, y, w, vertical) {
    if (vertical) {
      g.rect(x, y, 1, w).fill(BLACK);
      return;
    }
    // system.css `.divider`: a dotted black line.
    for (let i = 0; i < w; i += 2) g.rect(x + i, y, 1, 1).fill(BLACK);
  },

  checkbox(g, r, opts) {
    const ink = opts.state === 'disabled' ? GREY : BLACK;
    g.rect(r.x, r.y, r.w, r.h).fill(WHITE);
    g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: opts.state === 'hot' ? 2 : 1, color: ink });
    if (opts.filled) {
      g.rect(r.x + 3, r.y + 3, r.w - 6, r.h - 6).fill(ink);
    } else if (opts.check) {
      // A Macintosh check box is crossed, corner to corner, not ticked.
      g.moveTo(r.x + 1, r.y + 1).lineTo(r.x + r.w - 1, r.y + r.h - 1).stroke({ width: 1, color: ink });
      g.moveTo(r.x + r.w - 1, r.y + 1).lineTo(r.x + 1, r.y + r.h - 1).stroke({ width: 1, color: ink });
    }
  },
  radio(g, r, on, state) {
    const ink = state === 'disabled' ? GREY : BLACK;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const radius = Math.min(r.w, r.h) / 2;
    g.circle(cx, cy, radius - 0.5).fill(WHITE).stroke({ width: state === 'hot' ? 2 : 1, color: ink });
    if (on) g.circle(cx, cy, radius * 0.45).fill(ink);
  },
  focusRing(g, r) {
    g.roundRect(r.x + 2.5, r.y + 2.5, r.w - 5, r.h - 5, 2).stroke({ width: 1, color: BLACK });
  },
  selection(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(BLACK);
  },

  scrollTrack(g, r) {
    ditherFill(g, r, 'quarter');
    g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: BLACK });
  },
  scrollThumb(g, r, _state) {
    // The callers inset the thumb 1 px inside the track. It is drawn at the full track width so its
    // edge is the track's edge.
    g.rect(r.x - 1, r.y, r.w + 2, r.h).fill(WHITE);
    g.rect(r.x - 0.5, r.y + 0.5, r.w + 1, r.h - 1).stroke({ width: 1, color: BLACK });
  },
  scrollArrow(g, r, dir, state) {
    g.rect(r.x, r.y, r.w, r.h).fill(WHITE);
    g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: BLACK });
    arrowGlyph(g, r, dir, state === 'pressed');
  },
  scrollArrowLen(trackW) {
    return trackW;
  },
  scrollBarW(_base) {
    return 16;
  },

  menuBar(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(WHITE);
    g.rect(r.x, r.y + r.h - 1, r.w, 1).fill(BLACK);
  },
  menuItem(g, r, state) {
    // system.css: the selected item is black, and its text is white.
    if (state === 'hot' || state === 'selected') g.rect(r.x, r.y, r.w, r.h).fill(BLACK);
  },
  menuPanel(g, r) {
    // system.css `ul[role=menu]`: white, a 1 px black border and a 2 px hard shadow.
    drawSystem7Window(g, r, 2);
  },

  font(role) {
    return role === 'mono' ? CODE_FONT : FONT;
  },
  textColor(role) {
    if (role === 'body') return PAL.text;
    if (role === 'dim') return PAL.textDim;
    if (role === 'inverse') return WHITE;
    if (role === 'accent') return PAL.accent;
    return GREY;
  },
  captionTextColor() {
    return BLACK;
  },
  shadow() {
    return null;
  },

  cursor: drawSystem7Cursor,
};
