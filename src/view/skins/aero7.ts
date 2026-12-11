import type { Graphics } from 'pixi.js';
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
import { isRtl, mirrorX } from '../direction.ts';
import { textWidth } from '../metrics.ts';
import { lunaMix, lunaStops } from './luna.ts';

/**
 * The Aero renderer (docs/THEMES-5.md): translucent glass for the window frame and caption, a white
 * glow behind black caption text, caption buttons that light up blue or red, and client controls that
 * are a two-part vertical ramp split at 45% with a 1 px border and a bright inner line. Nothing is
 * hard black and nothing is bevelled.
 *
 * Values come from 7.css v0.21.1 (https://unpkg.com/7.css/dist/7.css) unless a comment says `fitted`.
 * All lengths are logical px. The glass is see-through but not blurred: Pixi has no backdrop blur.
 */

/** A colour ramp as `[offset, colour]` stops, offsets rising from 0 to 1. A repeated offset is a hard edge. */
type Stops = readonly (readonly [number, number])[];

// --- 7.css variables ------------------------------------------------------------------------------

/** `--w7-w-bg`: the glass base colour. */
const GLASS_BASE = 0x4580c4;
/** `.window.glass:before{opacity:.6}`: the opacity of the whole glass layer. */
const GLASS_OPACITY = 0.6;
/** `--w7-w-bdr`: the window corner radius. */
const WINDOW_RADIUS = 6;
/** `--w7-w-bd` is `#000000b3`: the window and body border, black at this alpha. */
const BORDER_ALPHA = 0.7;
/** `--w7-el-bd`, `-h` (hot), `-a` (pressed), `-d` (disabled): control borders. */
const EL_BORDER = 0x8e8f8f;
const EL_BORDER_HOT = 0x3c7fb1;
const EL_BORDER_PRESSED = 0x6d91ab;
const EL_BORDER_DISABLED = 0xadb2b5;
/** `button.default` border. */
const EL_BORDER_FOCUS = 0x5586a3;
/** `--w7-el-bdr`: the control corner radius. */
const EL_RADIUS = 3;
/** `--w7-el-c-d`: disabled control text. */
const EL_TEXT_DISABLED = 0x838383;
/** `--w7-el-grad`: `#f2f2f2` to 45%, then `#ebebeb` to `#cfcfcf`. */
const EL_FACE: Stops = [[0, 0xf2f2f2], [0.45, 0xf2f2f2], [0.45, 0xebebeb], [1, 0xcfcfcf]];
/** `--w7-el-grad-h`: `#eaf6fd` to 45%, then `#bee6fd` to `#a7d9f5`. */
const EL_FACE_HOT: Stops = [[0, 0xeaf6fd], [0.45, 0xeaf6fd], [0.45, 0xbee6fd], [1, 0xa7d9f5]];
/** `--w7-el-grad-a`: `#e5f4fc`, `#c4e5f6` 30% to 50%, then `#98d1ef` to `#68b3db`. */
const EL_FACE_PRESSED: Stops = [[0, 0xe5f4fc], [0.3, 0xc4e5f6], [0.5, 0xc4e5f6], [0.5, 0x98d1ef], [1, 0x68b3db]];
/** `--w7-el-bg-d`: the disabled face. */
const EL_FACE_DISABLED = 0xf4f4f4;
/** The scroll thumb's hot and pressed ramps (`--w7-sb-grad-h-*`, `--w7-sb-grad-a-*`): two flat halves. */
const THUMB_HOT: Stops = [[0, 0xeaf6fd], [0.45, 0xeaf6fd], [0.45, 0xbee6fd], [1, 0xbee6fd]];
const THUMB_PRESSED: Stops = [[0, 0xc4e5f6], [0.45, 0xc4e5f6], [0.45, 0x98d1ef], [1, 0x98d1ef]];
/** `ul[role=menubar]`: `#fff` 20%, `#f1f4fa` 25% to 43%, `#d4dbee` 48%, `#e6eaf6`. */
const MENU_BAR: Stops = [[0, 0xffffff], [0.2, 0xffffff], [0.25, 0xf1f4fa], [0.43, 0xf1f4fa], [0.48, 0xd4dbee], [1, 0xe6eaf6]];
/** `ul[role=menubar]>[role=menuitem]:hover`: the hot menu word and row. The callers set white text. */
const MENU_HOT = 0x3399ff;
/** `[role=option][aria-selected]`: the selected row. The callers set white text. */
const SELECTION = 0x2a90ff;
/** `input[type=checkbox]:checked+label:after` colour: the tick. */
const TICK = 0x4a5f97;

// --- Shapes and ramps -----------------------------------------------------------------------------

/** How far row `row` (0 at the edge) of a quarter circle of radius `rad` is inset from the side. */
function arcInset(rad: number, row: number): number {
  if (rad <= 0 || row >= rad) return 0;
  const d = rad - 0.5 - row;
  return rad - Math.sqrt(Math.max(0, rad * rad - d * d));
}

/** The four corner radii of a shape: top-left, top-right, bottom-right, bottom-left. */
interface Radii {
  tl: number;
  tr: number;
  br: number;
  bl: number;
}

function radii(tl: number, tr = tl, br = tl, bl = tl): Radii {
  return { tl, tr, br, bl };
}

/** Trace a closed rect whose four corners are rounded independently. A radius of 0 is a square corner. */
function shape(g: Graphics, x: number, y: number, w: number, h: number, r: Radii): Graphics {
  const m = Math.max(0, Math.min(w, h) / 2);
  const tl = Math.min(r.tl, m);
  const tr = Math.min(r.tr, m);
  const br = Math.min(r.br, m);
  const bl = Math.min(r.bl, m);
  g.moveTo(x + tl, y).lineTo(x + w - tr, y);
  if (tr > 0) g.arcTo(x + w, y, x + w, y + tr, tr);
  g.lineTo(x + w, y + h - br);
  if (br > 0) g.arcTo(x + w, y + h, x + w - br, y + h, br);
  g.lineTo(x + bl, y + h);
  if (bl > 0) g.arcTo(x, y + h, x, y + h - bl, bl);
  g.lineTo(x, y + tl);
  if (tl > 0) g.arcTo(x, y, x + tl, y, tl);
  return g.closePath();
}

/**
 * Fill `r` one row at a time. Each row is inset on the left and right to follow the corner arcs, so a
 * ramp does not fill a rounded corner back in. `alpha` below 1 makes the rows translucent.
 */
function fillRows(g: Graphics, r: Rect, colorAt: (t: number) => number, rad: Radii = radii(0), alpha = 1): void {
  const h = Math.max(1, Math.round(r.h));
  const last = Math.max(1, h - 1);
  // The ramp is a smooth interpolation, so a few tall bands reproduce it without a 1 px rect per row.
  const step = Math.max(1, Math.round(h / 8));

  const paint = (y0: number, hh: number, t: number): void => {
    const ym = y0 + (hh - 1) / 2;
    const l = Math.max(arcInset(rad.tl, ym), arcInset(rad.bl, h - 1 - ym));
    const rr = Math.max(arcInset(rad.tr, ym), arcInset(rad.br, h - 1 - ym));
    const w = r.w - l - rr;
    if (w <= 0) return;
    g.rect(r.x + l, r.y + y0, w, hh).fill({ color: colorAt(t), alpha });
  };

  // The first and last rows are drawn exactly so the top and bottom edges keep their colour.
  paint(0, 1, 0);
  if (h > 1) paint(h - 1, 1, 1);

  // The middle rows are drawn in step-tall bands, each sampled at its midpoint.
  for (let y = 1; y < h - 1; y += step) {
    const y1 = Math.min(h - 1, y + step);
    paint(y, y1 - y, (y + y1 - 1) / 2 / last);
  }
}

/** Fill `r` one column at a time (a ramp that runs left to right), rounded at all four corners. */
function fillColumns(g: Graphics, r: Rect, colorAt: (t: number) => number, rad: number): void {
  const w = Math.max(1, Math.round(r.w));
  const last = Math.max(1, w - 1);
  for (let x = 0; x < w; x++) {
    const inset = Math.max(arcInset(rad, x), arcInset(rad, w - 1 - x));
    const h = r.h - inset * 2;
    if (h <= 0) continue;
    g.rect(r.x + x, r.y + inset, 1, h).fill(colorAt(x / last));
  }
}

// --- Glass ----------------------------------------------------------------------------------------

/**
 * The glass sheet over `r`: the base tint, then `--w7-w-grad` as vertical bands (white 40% at the left
 * edge, black 10% at the centre, white 20% at the right edge), then a short white fade down from the
 * top edge. The whole layer is at `GLASS_OPACITY`, so whatever is behind the window shows through.
 * The top fade is fitted: 7.css puts its highlight band at 20% to 40% of the window height instead.
 */
function glassSheet(g: Graphics, r: Rect, rad: Radii): void {
  shape(g, r.x, r.y, r.w, r.h, rad).fill({ color: GLASS_BASE, alpha: GLASS_OPACITY });

  // Band edges. The first and last band are exactly one corner radius wide and stop short of the
  // corner arcs, so no band paints outside the rounded outline.
  const top = Math.max(rad.tl, rad.tr);
  const bot = Math.max(rad.bl, rad.br);
  const edge = Math.max(top, bot);
  const inner = r.w - edge * 2;
  // The three-stop ramp is smooth, so a few wide bands reproduce it without up to 96 full-height
  // translucent rects. Bands stay ~64 px wide so a 2560 px window cannot show the steps; the two
  // corner bands are kept by the edge handling below.
  const n = Math.max(10, Math.min(48, Math.round(inner / 64)));
  const edges: number[] = [0];
  if (edge > 0) edges.push(edge);
  for (let i = 1; i <= n; i++) edges.push(edge + Math.round((inner * i) / n));
  if (edge > 0) edges.push(r.w);
  for (let i = 0; i + 1 < edges.length; i++) {
    const x0 = edges[i];
    const x1 = edges[i + 1];
    if (x1 <= x0) continue;
    const corner = edge > 0 && (i === 0 || i === edges.length - 2);
    const y0 = r.y + (corner ? top : 0);
    const y1 = r.y + r.h - (corner ? bot : 0);
    if (y1 <= y0) continue;
    const t = (x0 + x1) / 2 / r.w;
    // CSS interpolates premultiplied colour, so white and black fade independently between stops.
    const white = t < 0.5 ? 0.4 * (1 - t / 0.5) : 0.2 * ((t - 0.5) / 0.5);
    const black = t < 0.5 ? 0.1 * (t / 0.5) : 0.1 * (1 - (t - 0.5) / 0.5);
    if (white > 0.004) g.rect(r.x + x0, y0, x1 - x0, y1 - y0).fill({ color: 0xffffff, alpha: white * GLASS_OPACITY });
    if (black > 0.004) g.rect(r.x + x0, y0, x1 - x0, y1 - y0).fill({ color: 0x000000, alpha: black * GLASS_OPACITY });
  }

  const rows = Math.min(10, Math.floor(r.h / 2));
  for (let y = 1; y < rows; y++) {
    const inset = Math.max(arcInset(rad.tl, y), arcInset(rad.tr, y)) + 1;
    const a = 0.34 * (1 - y / rows);
    g.rect(r.x + inset, r.y + y, r.w - inset * 2, 1).fill({ color: 0xffffff, alpha: a });
  }
}

/** Where each diagonal streak starts and how wide it is, as fractions of the zone width, with its alpha. */
const STREAKS: readonly (readonly [number, number, number])[] = [
  [0.05, 0.05, 0.1],
  [0.13, 0.012, 0.14],
  [0.33, 0.02, 0.07],
  [0.58, 0.07, 0.09],
  [0.69, 0.015, 0.13],
  [0.86, 0.03, 0.07],
];

/**
 * Diagonal light streaks across a glass zone, the detail that makes a tinted bar read as glass. The
 * positions are fitted and are this game's own; they do not copy the 7.css stripe list. Each streak is
 * a parallelogram that stays inside `zone`, so it never crosses the window border.
 */
function glassStreaks(g: Graphics, zone: Rect): void {
  if (zone.w < 90 || zone.h < 6) return;
  const skew = zone.h * 0.9;
  for (const [at, wide, alpha] of STREAKS) {
    const w = Math.max(2, zone.w * wide);
    const x0 = zone.x + zone.w * at;
    if (x0 + skew + w > zone.x + zone.w) continue;
    g.poly([x0 + skew, zone.y, x0 + skew + w, zone.y, x0 + w, zone.y + zone.h, x0, zone.y + zone.h]).fill({ color: 0xffffff, alpha });
  }
}

/** The window's 1 px dark border and the 1 px bright line inside it (`inset 0 0 0 1px #fffa`). */
function glassBorders(g: Graphics, r: Rect, rad: Radii): void {
  shape(g, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, rad).stroke({ width: 1, color: 0x000000, alpha: BORDER_ALPHA });
  const inner = radii(Math.max(0, rad.tl - 1), Math.max(0, rad.tr - 1), Math.max(0, rad.br - 1), Math.max(0, rad.bl - 1));
  shape(g, r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3, inner).stroke({ width: 1, color: 0xffffff, alpha: 0.66 });
}

/** The soft shadow outside the window, as four 1 px rings (7.css: `2px 2px 10px 1px`; the ring alphas are fitted). */
function glassShadow(g: Graphics, r: Rect, rad: Radii): void {
  const alphas = [0.2, 0.13, 0.07, 0.03];
  for (let k = 1; k <= alphas.length; k++) {
    const grown = radii(rad.tl + k, rad.tr + k, rad.br + k, rad.bl + k);
    shape(g, r.x - k + 0.5, r.y - k + 1.5, r.w + k * 2 - 1, r.h + k * 2 - 1, grown).stroke({ width: 1, color: 0x000000, alpha: alphas[k - 1] });
  }
}

/** A thin-framed window's corner radii: 6 px at the top, square at the foot, smaller on a tiny window. */
function thinRadii(r: Rect): Radii {
  const top = Math.max(0, Math.min(WINDOW_RADIUS, Math.floor(Math.min(r.w, r.h) / 4)));
  return radii(top, top, 0, 0);
}

/**
 * The frame rect most recently drawn into each `Graphics`. `caption` reads it to learn where the
 * window ends, so it can lay the opaque body below the caption and leave the caption as glass. A
 * window whose caption is never drawn stays a plain glass sheet.
 */
const pendingFrames = new WeakMap<Graphics, Rect>();

/**
 * A soft white haze behind caption text (`.title-bar-text` carries eight stacked `0 0 10px #fff`
 * shadows). `x` is the left edge of the text, `cy` its centre line and `w` its width.
 */
export function aeroTitleHaze(g: Graphics, x: number, cy: number, w: number): void {
  if (w <= 0) return;
  for (let k = 0; k < 5; k++) {
    const pad = 3 + k * 3;
    const h = 12 + pad;
    g.roundRect(x - pad, cy - h / 2, w + pad * 2, h, h / 2).fill({ color: 0xffffff, alpha: 0.07 });
  }
}

/**
 * The main window: a full glass sheet with rounded corners, and an opaque body that starts `captionH`
 * below the top edge and sits `inset` in from the other three edges. The body carries the 7.css
 * `.window-body` edge: a 1 px dark border with a 1 px bright line outside it.
 */
export function drawAeroMainWindow(g: Graphics, win: Rect, inset: number, captionH: number): void {
  const rad = radii(WINDOW_RADIUS);
  glassShadow(g, win, rad);
  glassSheet(g, win, rad);
  glassStreaks(g, { x: win.x + 2, y: win.y + 2, w: win.w - 4, h: captionH - 4 });
  glassBorders(g, win, rad);
  const b: Rect = { x: win.x + inset, y: win.y + captionH, w: win.w - inset * 2, h: win.h - captionH - inset };
  if (b.w <= 0 || b.h <= 0) return;
  g.rect(b.x - 1.5, b.y - 1.5, b.w + 3, b.h + 3).stroke({ width: 1, color: 0xffffff, alpha: 0.6 });
  g.rect(b.x - 0.5, b.y - 0.5, b.w + 1, b.h + 1).stroke({ width: 1, color: 0x000000, alpha: BORDER_ALPHA });
  g.rect(b.x, b.y, b.w, b.h).fill(PAL.face);
}

/**
 * The desktop behind the main window, so the glass has something to show through. This is the game's
 * own drawing: a blue vertical ramp, a soft glow low on the left and three pale ribbons. It is drawn
 * once per window size, not once per frame.
 */
export function drawAeroBackdrop(g: Graphics, w: number, h: number): void {
  const ramp: Stops = [[0, 0x0b3a78], [0.45, 0x1a66b0], [0.8, 0x3f9bd6], [1, 0x6fc0e6]];
  const step = 2;
  for (let y = 0; y < h; y += step) g.rect(0, y, w, step).fill(lunaStops(ramp, y / Math.max(1, h - 1)));
  const cx = w * 0.28;
  const cy = h * 0.74;
  const reach = Math.max(w, h) * 0.55;
  for (let k = 0; k < 24; k++) g.circle(cx, cy, reach * (1 - k / 24)).fill({ color: 0xbfe9ff, alpha: 0.016 });
  const ribbons: readonly (readonly [number, number, number, number, number, number])[] = [
    [0.56, 0.22, 0.78, 0.34, 0.13, 0.06],
    [0.72, 0.4, 0.92, 0.5, 0.1, 0.05],
    [0.3, 0.62, 0.3, 0.12, 0.07, 0.045],
  ];
  for (const [ya, yb, yc, yd, thick, alpha] of ribbons) {
    const d = h * thick;
    g.moveTo(-10, h * ya)
      .bezierCurveTo(w * 0.3, h * yb, w * 0.62, h * yc, w + 10, h * yd)
      .lineTo(w + 10, h * yd + d)
      .bezierCurveTo(w * 0.62, h * yc + d * 1.6, w * 0.3, h * yb + d * 0.5, -10, h * ya + d * 1.2)
      .closePath()
      .fill({ color: 0xffffff, alpha });
  }
}

// --- Caption buttons ------------------------------------------------------------------------------

/** One caption-button state: the opaque face behind the gloss (null for bare glass), and its glows. */
interface CaptionPaint {
  face: Stops | null;
  /** The glow that rises from the foot of the button (7.css `radial-gradient(circle at bottom, …)`). */
  rise: number | null;
  /** The glow outside the button (7.css `box-shadow: 0 0 7px 3px …`). */
  halo: number | null;
}

/** 7.css `--w7-wct-bg-h`, `--w7-wct-bg-a`, `--w7-wct_close-bg` and the close button's `:before` layers. */
const CAPTION_PAINT: Record<'blue' | 'close', Record<'normal' | 'hot' | 'pressed', CaptionPaint>> = {
  blue: {
    normal: { face: null, rise: null, halo: null },
    hot: { face: [[0, 0xb6d9ee], [0.5, 0xb6d9ee], [0.5, 0x1a6ca1], [1, 0x1a6ca1]], rise: 0x2aceda, halo: 0x5dc4f0 },
    pressed: { face: [[0, 0x86a7bc], [0.5, 0x86a7bc], [0.5, 0x092747], [1, 0x092747]], rise: 0x0bfdfa, halo: 0x5dc4f0 },
  },
  close: {
    normal: { face: [[0, 0xe0a197], [0.25, 0xcf796a], [0.5, 0xcf796a], [0.5, 0xd54f36], [1, 0xd54f36]], rise: null, halo: null },
    hot: { face: [[0, 0xfb9d8b], [0.25, 0xee6d56], [0.5, 0xee6d56], [0.5, 0xd42809], [1, 0xd42809]], rise: 0xf4e676, halo: 0xe68e75 },
    pressed: { face: [[0, 0xd1a894], [0.25, 0xb67562], [0.5, 0xb67562], [0.5, 0x7d0d01], [1, 0x7d0d01]], rise: 0xdcc03f, halo: 0xe68e75 },
  },
};

/**
 * `--w7-wct-bg`, the gloss every caption button carries, at row fraction `t`: white 50% at the top,
 * white 30% at 45%, black 10% from 50% to 75%, white 50% at the foot. Returns the white and the black
 * alpha, which fade independently because CSS interpolates premultiplied colour.
 */
function captionGloss(t: number): { white: number; black: number } {
  if (t <= 0.45) return { white: 0.5 - 0.2 * (t / 0.45), black: 0 };
  if (t <= 0.5) {
    const f = (t - 0.45) / 0.05;
    return { white: 0.3 * (1 - f), black: 0.1 * f };
  }
  if (t <= 0.75) return { white: 0, black: 0.1 };
  const f = (t - 0.75) / 0.25;
  return { white: 0.5 * f, black: 0.1 * (1 - f) };
}

/** The white glyph of a caption button with a dark edge, centred in `r`. */
function captionGlyph(g: Graphics, r: Rect, kind: 'min' | 'max' | 'close', alpha: number): void {
  const s = Math.min(1, r.h / 19, r.w / 22);
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const dark = { color: 0x1c1c1c, alpha: 0.5 * alpha };
  if (kind === 'min') {
    const by = Math.round(r.y + r.h * 0.58);
    g.rect(cx - 6 * s, by - 1, 12 * s, 3 * s + 2).fill(dark);
    g.rect(cx - 5 * s, by, 10 * s, 3 * s).fill({ color: 0xffffff, alpha });
  } else if (kind === 'max') {
    g.rect(cx - 5 * s, cy - 4 * s, 10 * s, 8 * s).stroke({ width: 4 * s, ...dark });
    g.rect(cx - 5 * s, cy - 4 * s, 10 * s, 8 * s).stroke({ width: 2 * s, color: 0xffffff, alpha });
  } else {
    const dx = 4.5 * s;
    const dy = 4 * s;
    g.moveTo(cx - dx, cy - dy).lineTo(cx + dx, cy + dy).stroke({ width: 4 * s, ...dark });
    g.moveTo(cx + dx, cy - dy).lineTo(cx - dx, cy + dy).stroke({ width: 4 * s, ...dark });
    g.moveTo(cx - dx, cy - dy).lineTo(cx + dx, cy + dy).stroke({ width: 2 * s, color: 0xffffff, alpha });
    g.moveTo(cx + dx, cy - dy).lineTo(cx - dx, cy + dy).stroke({ width: 2 * s, color: 0xffffff, alpha });
  }
}

/**
 * One caption button's face, gloss, glows, inner bright line and glyph. `rad` names which corners are
 * round: all four on a button that stands alone, only the outer foot corners inside the main
 * window's strip. The dark outline is the caller's job, because a strip shares one outline.
 */
function captionButtonFace(g: Graphics, r: Rect, kind: 'min' | 'max' | 'close', state: State, rad: Radii): void {
  const disabled = state === 'disabled';
  const s = state === 'hot' ? 'hot' : state === 'pressed' ? 'pressed' : 'normal';
  const p = CAPTION_PAINT[kind === 'close' ? 'close' : 'blue'][s];

  if (p.halo !== null) {
    const alphas = [0.4, 0.24, 0.1];
    for (let k = 1; k <= alphas.length; k++) {
      const grown = radii(rad.tl + k, rad.tr + k, rad.br + k, rad.bl + k);
      shape(g, r.x - k + 0.5, r.y - k + 0.5, r.w + k * 2 - 1, r.h + k * 2 - 1, grown).stroke({ width: 1, color: p.halo, alpha: alphas[k - 1] });
    }
  }
  if (p.face !== null) {
    const face = p.face;
    // 7.css dims a dead close button with `contrast(.7) brightness(1.1)`; half alpha over the glass is fitted.
    fillRows(g, r, (t) => lunaStops(face, t), rad, disabled ? 0.5 : kind === 'close' && s === 'normal' ? 0.9 : 1);
  }

  const h = Math.max(1, Math.round(r.h));
  const last = Math.max(1, h - 1);
  for (let y = 0; y < h; y++) {
    const l = Math.max(arcInset(rad.tl, y), arcInset(rad.bl, h - 1 - y));
    const rr = Math.max(arcInset(rad.tr, y), arcInset(rad.br, h - 1 - y));
    const w = r.w - l - rr;
    if (w <= 0) continue;
    const gloss = captionGloss(y / last);
    const k = disabled ? 0.6 : 1;
    if (gloss.white > 0.004) g.rect(r.x + l, r.y + y, w, 1).fill({ color: 0xffffff, alpha: gloss.white * k });
    if (gloss.black > 0.004) g.rect(r.x + l, r.y + y, w, 1).fill({ color: 0x000000, alpha: gloss.black * k });
    if (p.rise !== null) {
      const d = (h - 1 - y) / (h * 0.65);
      if (d < 1) {
        const span = Math.min(w, r.w * Math.sqrt(1 - d * d));
        g.rect(r.x + (r.w - span) / 2, r.y + y, span, 1).fill({ color: p.rise, alpha: 0.75 * (1 - d) });
      }
    }
  }

  const inner = radii(Math.max(0, rad.tl - 1), Math.max(0, rad.tr - 1), Math.max(0, rad.br - 1), Math.max(0, rad.bl - 1));
  shape(g, r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3, inner).stroke({ width: 1, color: 0xffffff, alpha: disabled ? 0.3 : 0.5 });
  captionGlyph(g, r, kind, disabled ? 0.4 : 1);
}

/** A caption button that stands alone (a dialog's close box, a pop-up's): 3 px corners, its own outline. */
function drawAeroCaptionButton(g: Graphics, r: Rect, kind: 'min' | 'max' | 'close', state: State): void {
  const rad = radii(Math.min(EL_RADIUS, Math.floor(Math.min(r.w, r.h) / 4)));
  captionButtonFace(g, r, kind, state, rad);
  shape(g, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, rad).stroke({ width: 1, color: 0x000000, alpha: 0.55 });
}

/** The width of the main window's close button (7.css `min-width:48px`); the other two are `CONTROL_BOX_W`. */
const STRIP_CLOSE_W = 48;
/** `--w7-wct-bdr`: the radius of the strip's two foot corners. */
const STRIP_RADIUS = 5;

/**
 * The main window's caption buttons: one strip that hangs from the top edge of the window, minimise
 * and maximise 29 px wide and close 48 px wide, with no gap between them. `title` is the title bar
 * `computeWindowChromeGeom` returns for the main window, so drawing and hit-testing share one source.
 */
export function computeAeroTitleControls(title: Rect): TitleControls {
  const y = title.y - 1;
  const right = title.x + title.w - 4;
  const close: Rect = { x: right - STRIP_CLOSE_W, y, w: STRIP_CLOSE_W, h: CONTROL_BOX_H };
  const maximize: Rect = { x: close.x - CONTROL_BOX_W, y, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const minimize: Rect = { x: maximize.x - CONTROL_BOX_W, y, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  if (!isRtl()) return { minimize, maximize, close };
  return { minimize: mirrorX(minimize, title), maximize: mirrorX(maximize, title), close: mirrorX(close, title) };
}

/** Draw the main window's caption strip, with the button under the pointer lit. */
export function drawAeroControlStrip(g: Graphics, controls: TitleControls, hover: 'help' | 'min' | 'max' | 'close' | null | undefined): void {
  const all: [Rect | null, 'min' | 'max' | 'close'][] = [
    [controls.minimize, 'min'],
    [controls.maximize, 'max'],
    [controls.close, 'close'],
  ];
  const boxes = all.filter((b): b is [Rect, 'min' | 'max' | 'close'] => b[0] !== null).sort((a, b) => a[0].x - b[0].x);
  if (boxes.length === 0) return;
  const first = boxes[0][0];
  const lastBox = boxes[boxes.length - 1][0];
  const strip: Rect = { x: first.x, y: first.y, w: lastBox.x + lastBox.w - first.x, h: first.h };
  const stripRad = radii(0, 0, STRIP_RADIUS, STRIP_RADIUS);
  shape(g, strip.x - 0.5, strip.y - 0.5, strip.w + 1, strip.h + 1, radii(0, 0, STRIP_RADIUS + 1, STRIP_RADIUS + 1)).stroke({ width: 1, color: 0xffffff, alpha: 0.5 });
  for (let i = 0; i < boxes.length; i++) {
    const [r, kind] = boxes[i];
    const rad = radii(0, 0, i === boxes.length - 1 ? STRIP_RADIUS : 0, i === 0 ? STRIP_RADIUS : 0);
    captionButtonFace(g, r, kind, hover === kind ? 'hot' : 'normal', rad);
  }
  for (let i = 1; i < boxes.length; i++) {
    g.rect(boxes[i][0].x, strip.y + 1, 1, strip.h - 2).fill({ color: 0x000000, alpha: 0.45 });
  }
  shape(g, strip.x + 0.5, strip.y + 0.5, strip.w - 1, strip.h - 1, stripRad).stroke({ width: 1, color: 0x000000, alpha: 0.6 });
}

/**
 * A dialog's window geometry. The game's dialogs lay themselves out round a 2 px frame and a title
 * bar `TITLE_H` tall, and they hit-test a close box `CONTROL_BOX_W` wide, 2 px from the title bar's
 * outer edge. The geometry here is the same, so the close box is drawn where it is clicked.
 */
export function computeAeroWindowChromeGeom(rect: Rect): WindowChromeGeom {
  const titleBar: Rect = { x: rect.x + 2, y: rect.y + 2, w: rect.w - 4, h: TITLE_H };
  const by = titleBar.y + Math.floor((TITLE_H - CONTROL_BOX_H) / 2);
  const right = titleBar.x + titleBar.w - 2;
  let close: Rect = { x: right - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  let maximize: Rect = { x: close.x - 2 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  let minimize: Rect = { x: maximize.x - 2 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  if (isRtl()) {
    close = mirrorX(close, titleBar);
    maximize = mirrorX(maximize, titleBar);
    minimize = mirrorX(minimize, titleBar);
  }
  return {
    titleBar,
    minimize,
    maximize,
    close,
    titleX: titleBar.x + 4,
    titleY: titleBar.y + Math.floor(TITLE_H / 2),
    titleTextColor: 0x000000,
    titleFont: FONT,
    titleShadow: 0xffffff,
    titleGlow: CAPTION_GLOW,
    titleWeight: 'normal',
  };
}

/** A dialog window: the thin glass frame, the glass caption and the caption buttons its options allow. */
export function drawAeroWindowChrome(g: Graphics, rect: Rect, opts: WindowChromeOpts): WindowChromeGeom {
  const geom = computeAeroWindowChromeGeom(rect);
  aero7Skin.frame(g, rect, true);
  aero7Skin.caption(g, geom.titleBar, '', true);
  const boxes: [Rect | null, 'min' | 'max' | 'close'][] = [
    [geom.minimize, 'min'],
    [geom.maximize, 'max'],
    [geom.close, 'close'],
  ];
  // A window that can neither minimise nor maximise shows only Close, as a Windows 7 dialog does.
  const pair = opts.minimize === true || opts.maximize === true;
  for (const [r, kind] of boxes) {
    if (!r) continue;
    if (kind !== 'close' && !pair) continue;
    const live = kind === 'close' ? opts.close !== false : kind === 'min' ? opts.minimize === true : opts.maximize === true;
    drawAeroCaptionButton(g, r, kind, live ? 'normal' : 'disabled');
  }
  return geom;
}

// --- Client controls ------------------------------------------------------------------------------

/** The blur radius of the white glow behind caption text, px (fitted; 7.css stacks eight 10 px shadows). */
const CAPTION_GLOW = 6;

/** A control face: a vertical ramp, a 1 px border, 3 px corners and the bright inner line (`--w7-el-sd`). */
function aeroFace(g: Graphics, r: Rect, face: Stops, border: number, rad: Radii = radii(EL_RADIUS)): void {
  fillRows(g, r, (t) => lunaStops(face, t), rad);
  const inner = radii(Math.max(0, rad.tl - 1), Math.max(0, rad.tr - 1), Math.max(0, rad.br - 1), Math.max(0, rad.bl - 1));
  shape(g, r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3, inner).stroke({ width: 1, color: 0xffffff, alpha: 0.8 });
  shape(g, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, rad).stroke({ width: 1, color: border });
}

function aeroPush(g: Graphics, r: Rect, state: State): void {
  if (state === 'disabled') {
    g.roundRect(r.x, r.y, r.w, r.h, EL_RADIUS).fill(EL_FACE_DISABLED);
    g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, EL_RADIUS).stroke({ width: 1, color: EL_BORDER_DISABLED });
    return;
  }
  if (state === 'pressed' || state === 'selected') {
    fillRows(g, r, (t) => lunaStops(EL_FACE_PRESSED, t), radii(EL_RADIUS));
    // `--w7-el-sd-a`: a dark line inside the top and the left edge instead of the bright ring.
    g.rect(r.x + 2, r.y + 1, r.w - 4, 1).fill({ color: 0x000000, alpha: 0.2 });
    g.rect(r.x + 1, r.y + 2, 1, r.h - 4).fill({ color: 0x000000, alpha: 0.2 });
    g.rect(r.x + r.w - 2, r.y + 2, 1, r.h - 4).fill({ color: 0x000000, alpha: 0.07 });
    g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, EL_RADIUS).stroke({ width: 1, color: EL_BORDER_PRESSED });
    return;
  }
  if (state === 'hot') {
    aeroFace(g, r, EL_FACE_HOT, EL_BORDER_HOT);
    return;
  }
  if (state === 'focused') {
    // `button.default`: the hot ramp, a `#5586a3` border and a cyan inner line (the pulse is not animated).
    aeroFace(g, r, EL_FACE_HOT, EL_BORDER_FOCUS);
    g.roundRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3, EL_RADIUS - 1).stroke({ width: 1, color: 0x34deff, alpha: 0.87 });
    return;
  }
  aeroFace(g, r, EL_FACE, EL_BORDER);
}

/** A field: white, with the four per-side border colours of a Windows 7 text box. */
function aeroField(g: Graphics, r: Rect, state?: State): void {
  // top, right, bottom, left
  const c =
    state === 'focused' ? [0x3d7bad, 0xa4c9e3, 0xb7d9ed, 0xb5cfe7]
    : state === 'hot' ? [0x5794bf, 0xb7d5ea, 0xc7e2f1, 0xc5daed]
    : state === 'disabled' ? [0xafafaf, 0xafafaf, 0xafafaf, 0xafafaf]
    : [0xabadb3, 0xdbdfe6, 0xe3e9ef, 0xe2e3ea];
  g.rect(r.x, r.y, r.w, r.h).fill(state === 'disabled' ? PAL.face : 0xffffff);
  g.rect(r.x, r.y + r.h - 1, r.w, 1).fill(c[2]);
  g.rect(r.x, r.y, 1, r.h).fill(c[3]);
  g.rect(r.x + r.w - 1, r.y, 1, r.h).fill(c[1]);
  g.rect(r.x, r.y, r.w, 1).fill(c[0]);
}

/**
 * A list column header. 7.css has no header rule, so this is fitted: white falling to a pale grey,
 * a `#d5d5d5` foot line, and the hot control ramp under the pointer.
 */
function aeroHeader(g: Graphics, r: Rect, state?: State): void {
  if (state === 'hot') fillRows(g, r, (t) => lunaStops(EL_FACE_HOT, t));
  else fillRows(g, r, (t) => lunaMix(0xffffff, 0xf2f3f5, t));
  g.rect(r.x, r.y + r.h - 1, r.w, 1).fill(0xd5d5d5);
}

/** A tab: the control ramp with square corners; the selected tab is white and open at the foot. */
function aeroTab(g: Graphics, r: Rect, state: State): void {
  if (state === 'selected') {
    g.rect(r.x, r.y, r.w, r.h).fill(0xffffff);
    g.rect(r.x, r.y, r.w, 1).fill(EL_BORDER);
    g.rect(r.x, r.y, 1, r.h).fill(EL_BORDER);
    g.rect(r.x + r.w - 1, r.y, 1, r.h).fill(EL_BORDER);
    return;
  }
  const hot = state === 'hot';
  fillRows(g, r, (t) => lunaStops(hot ? EL_FACE_HOT : EL_FACE, t));
  g.rect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3).stroke({ width: 1, color: 0xffffff, alpha: 0.8 });
  g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: hot ? EL_BORDER_HOT : EL_BORDER });
}

/** The scroll arrow glyph: a small dark triangle (fitted size; 7.css draws it from a 16 × 17 file). */
function aeroArrowGlyph(g: Graphics, r: Rect, dir: 'up' | 'down' | 'left' | 'right'): void {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const k = Math.min(1, r.w / 16);
  const a = 3.5 * k;
  const b = 2 * k;
  const color = 0x444444;
  if (dir === 'up') g.poly([cx, cy - b, cx - a, cy + b, cx + a, cy + b]).fill(color);
  else if (dir === 'down') g.poly([cx, cy + b, cx - a, cy - b, cx + a, cy - b]).fill(color);
  else if (dir === 'left') g.poly([cx - b, cy, cx + b, cy - a, cx + b, cy + a]).fill(color);
  else g.poly([cx + b, cy, cx - b, cy - a, cx - b, cy + a]).fill(color);
}

/** A vertical Aero scroll bar: the track, an arrow at each end and a thumb with three grip lines. */
export function drawAeroScrollbar(g: Graphics, rect: Rect, thumbFrac: number, thumbStart: number, hovered: boolean): void {
  aero7Skin.scrollTrack(g, rect);
  const arrowH = rect.w;
  aero7Skin.scrollArrow(g, { x: rect.x, y: rect.y, w: rect.w, h: arrowH }, 'up', 'normal');
  aero7Skin.scrollArrow(g, { x: rect.x, y: rect.y + rect.h - arrowH, w: rect.w, h: arrowH }, 'down', 'normal');
  const scrollH = rect.h - arrowH * 2;
  const thumbH = Math.max(14, Math.round(Math.min(1, Math.max(0, thumbFrac)) * scrollH));
  const thumb: Rect = {
    x: rect.x + 1,
    y: rect.y + arrowH + Math.round(Math.min(1, Math.max(0, thumbStart)) * (scrollH - thumbH)),
    w: rect.w - 2,
    h: thumbH,
  };
  if (thumbH < scrollH) aero7Skin.scrollThumb(g, thumb, hovered ? 'hot' : 'normal');
}

/** The cursor fallback: the same arrow glyph `main.ts` paints before the art loads. */
function drawAeroCursor(kind: 'default' | 'point' | 'help', g: Graphics, x: number, y: number): void {
  g.poly([x, y, x, y + 13, x + 3.5, y + 10, x + 5.5, y + 16, x + 8, y + 14, x + 6.5, y + 10, x + 11, y + 10])
    .fill(PAL.highlight)
    .stroke({ width: 1, color: 0x000000 });
  if (kind === 'help') {
    g.circle(x + 11, y + 11.5, 4.25).fill(PAL.highlight).stroke({ width: 1, color: 0x000000 });
    g.arc(x + 11, y + 10.3, 1.6, Math.PI * 0.8, Math.PI * 1.85).stroke({ width: 1, color: 0x000000 });
    g.moveTo(x + 12.2, y + 10.8).lineTo(x + 11.7, y + 12.1).stroke({ width: 1, color: 0x000000 });
    g.circle(x + 11.7, y + 13.1, 0.7).fill(0x000000);
  }
}

// --- The skin object ------------------------------------------------------------------------------

export const aero7Skin: Skin = {
  id: 'win7',
  // 1 px border, 1 px bright line, 4 px of glass, then the body's own bright line and border.
  inset: 8,
  captionWeight: 'normal',

  frame(g, r, _active) {
    const rad = thinRadii(r);
    glassShadow(g, r, rad);
    glassSheet(g, r, rad);
    glassBorders(g, r, rad);
    pendingFrames.set(g, { x: r.x, y: r.y, w: r.w, h: r.h });
  },
  caption(g, r, title, _active) {
    // The frame drew glass over the whole window. The opaque body goes below the caption, so the
    // caption stays glass whatever height the caller gave it.
    const f = pendingFrames.get(g);
    if (f && r.x >= f.x && r.x + r.w <= f.x + f.w && r.y >= f.y && r.y < f.y + f.h) {
      pendingFrames.delete(g);
      const top = r.y + r.h;
      const body: Rect = { x: f.x + 2, y: top, w: f.w - 4, h: f.y + f.h - 2 - top };
      if (body.w > 0 && body.h > 0) {
        g.rect(body.x, body.y, body.w, body.h).fill(PAL.face);
        g.rect(body.x, top - 1, body.w, 1).fill({ color: 0x000000, alpha: 0.4 });
      }
    }
    glassStreaks(g, { x: r.x, y: r.y, w: r.w, h: r.h - 2 });
    if (title.length > 0) {
      const tw = textWidth(title, FONT_SIZE.body);
      aeroTitleHaze(g, isRtl() ? r.x + r.w - 4 - tw : r.x + 4, r.y + r.h / 2, tw);
    }
  },
  captionButton(g, r, kind, state) {
    drawAeroCaptionButton(g, r, kind, state);
  },

  surface(g, r, face, state) {
    if (face === 'none') return;
    if (face === 'field') {
      aeroField(g, r, state);
      return;
    }
    if (face === 'flat') {
      aero7Skin.panel(g, r);
      return;
    }
    if (face === 'header') {
      aeroHeader(g, r, state);
      return;
    }
    if (face === 'tab') {
      aeroTab(g, r, state ?? 'normal');
      return;
    }
    if (face === 'group') {
      g.roundRect(r.x, r.y, r.w, r.h, EL_RADIUS).fill(0xffffff);
      aero7Skin.group(g, r);
      return;
    }
    if (face === 'sunken' && state === undefined) {
      // A sunken surface with no state is a readout well, not a held-down button: Aero draws a field.
      aeroField(g, r);
      return;
    }
    aeroPush(g, r, state === undefined ? 'normal' : state);
  },

  push: aeroPush,
  field: aeroField,
  panel(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(PAL.face);
  },
  menuPanel(g, r) {
    // `ul[role=menu]`: the surface colour, a 1 px border at black 40%, and a short shadow down and right.
    g.rect(r.x + 3, r.y + r.h, r.w - 1, 2).fill({ color: 0x000000, alpha: 0.18 });
    g.rect(r.x + r.w, r.y + 3, 2, r.h - 3).fill({ color: 0x000000, alpha: 0.18 });
    g.rect(r.x, r.y, r.w, r.h).fill(PAL.face);
    g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: 0x000000, alpha: 0.4 });
  },
  group(g, r) {
    // `fieldset`: a 1 px `#cdd7db` border, 3 px corners, a white line inside it.
    g.roundRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3, EL_RADIUS - 1).stroke({ width: 1, color: 0xffffff });
    g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, EL_RADIUS).stroke({ width: 1, color: 0xcdd7db });
  },
  header: aeroHeader,
  tab: aeroTab,
  separator(g, x, y, w, vertical) {
    // 7.css divider: a line at black 15% with a white line beside it.
    if (vertical) {
      g.rect(x, y, 1, w).fill({ color: 0x000000, alpha: 0.15 });
      g.rect(x + 1, y, 1, w).fill(0xffffff);
    } else {
      g.rect(x, y, w, 1).fill({ color: 0x000000, alpha: 0.15 });
      g.rect(x, y + 1, w, 1).fill(0xffffff);
    }
  },

  checkbox(g, r, opts) {
    if (opts.state === 'disabled') {
      g.rect(r.x, r.y, r.w, r.h).fill(0xf5f5f5);
      g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: 0xb1b1b1 });
    } else {
      const hot = opts.state === 'hot';
      g.rect(r.x, r.y, r.w, r.h).fill(hot ? 0xe9f7fe : 0xf6f6f6);
      // The inset shading: a pale ring, then a darker line on the top and left and a lighter one opposite.
      g.rect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3).stroke({ width: 1, color: hot ? 0xdef9fa : 0xf4f4f4 });
      g.rect(r.x + 2, r.y + r.h - 3, r.w - 4, 1).fill(hot ? 0xc6e9fc : 0xdddddd);
      g.rect(r.x + r.w - 3, r.y + 2, 1, r.h - 4).fill(hot ? 0xc6e9fc : 0xdddddd);
      g.rect(r.x + 2, r.y + 2, r.w - 4, 1).fill(hot ? 0x79c6f9 : 0xaeaeae);
      g.rect(r.x + 2, r.y + 2, 1, r.h - 4).fill(hot ? 0x79c6f9 : 0xaeaeae);
      g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: hot ? EL_BORDER_HOT : EL_BORDER });
    }
    const mark = opts.state === 'disabled' ? 0xbfbfbf : TICK;
    if (opts.filled) {
      g.rect(r.x + 3, r.y + 3, r.w - 6, r.h - 6).fill(mark);
      return;
    }
    if (opts.check) {
      const k = r.w / 13;
      g.moveTo(r.x + 3 * k, r.y + 6.5 * k)
        .lineTo(r.x + 5.5 * k, r.y + 9.5 * k)
        .lineTo(r.x + 10.5 * k, r.y + 3 * k)
        .stroke({ width: 2 * k, color: mark });
    }
  },
  radio(g, r, on, state) {
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const radius = Math.min(r.w, r.h) / 2;
    if (state === 'disabled') {
      g.circle(cx, cy, radius).fill(0xf5f5f5).stroke({ width: 1, color: 0xb1b1b1 });
      if (on) g.circle(cx, cy, radius * 0.5).fill(0xbfbfbf);
      return;
    }
    const hot = state === 'hot';
    g.circle(cx, cy, radius).fill(hot ? 0xe9f7fe : 0xf6f6f6);
    g.circle(cx, cy, radius - 2).stroke({ width: 1, color: hot ? 0x79c6f9 : 0xcccccc });
    g.circle(cx, cy, radius - 0.5).stroke({ width: 1, color: hot ? EL_BORDER_HOT : EL_BORDER });
    // `input[type=radio]:checked+label:after`: an 8 px dot, `#7cd3eb` inside a `#27506d` edge.
    if (on) g.circle(cx, cy, radius * 0.5).fill(0x7cd3eb).stroke({ width: 1, color: 0x27506d });
  },
  focusRing(g, r) {
    // `button:focus-visible`: `inset 0 0 0 2px #98d1ef`.
    g.roundRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, EL_RADIUS - 1).stroke({ width: 2, color: 0x98d1ef });
  },
  selection(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(SELECTION);
  },

  scrollTrack(g, r) {
    // `--w7-sb-y`: `#e5e5e5` at the left edge reaching the surface colour at 20% of the width.
    g.rect(r.x, r.y, r.w, r.h).fill(PAL.face);
    const n = Math.max(1, Math.round(r.w * 0.2));
    for (let x = 0; x < n; x++) g.rect(r.x + x, r.y, 1, r.h).fill(lunaMix(0xe5e5e5, PAL.face, x / n));
  },
  scrollThumb(g, r, state) {
    const stops = state === 'hot' ? THUMB_HOT : state === 'pressed' ? THUMB_PRESSED : EL_FACE;
    const border = state === 'hot' ? EL_BORDER_HOT : state === 'pressed' ? EL_BORDER_PRESSED : EL_BORDER;
    fillColumns(g, r, (t) => lunaStops(stops, t), EL_RADIUS);
    g.roundRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3, EL_RADIUS - 1).stroke({ width: 1, color: 0xffffff, alpha: 0.8 });
    g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, EL_RADIUS).stroke({ width: 1, color: border });
    // Three grip lines across the middle (fitted; 7.css uses a 10 × 9 bitmap).
    if (r.h >= 16 && r.w >= 9) {
      const gy = r.y + Math.floor(r.h / 2) - 3;
      for (let i = 0; i < 3; i++) {
        g.rect(r.x + 3, gy + i * 3, r.w - 6, 1).fill({ color: 0x000000, alpha: 0.45 });
        g.rect(r.x + 3, gy + i * 3 + 1, r.w - 6, 1).fill({ color: 0xffffff, alpha: 0.7 });
      }
    }
  },
  scrollArrow(g, r, dir, state) {
    // At rest an arrow is only its glyph on the track. Under the pointer it becomes a small button.
    if (state === 'hot' || state === 'pressed') {
      const b: Rect = { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 };
      fillColumns(g, b, (t) => lunaStops(state === 'hot' ? THUMB_HOT : THUMB_PRESSED, t), EL_RADIUS);
      g.roundRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, EL_RADIUS).stroke({ width: 1, color: state === 'hot' ? EL_BORDER_HOT : EL_BORDER_PRESSED });
    }
    aeroArrowGlyph(g, r, dir);
  },
  scrollArrowLen(trackW) {
    return trackW;
  },
  scrollBarW(_base) {
    return 16;
  },

  menuBar(g, r) {
    fillRows(g, r, (t) => lunaStops(MENU_BAR, t));
  },
  menuItem(g, r, state) {
    if (state === 'hot' || state === 'selected') g.rect(r.x, r.y, r.w, r.h).fill(MENU_HOT);
  },

  font(role) {
    return role === 'mono' ? CODE_FONT : FONT;
  },
  textColor(role) {
    if (role === 'body') return PAL.text;
    if (role === 'dim') return PAL.textDim;
    if (role === 'inverse') return 0xffffff;
    if (role === 'accent') return PAL.accent;
    return EL_TEXT_DISABLED;
  },
  captionTextColor() {
    return 0x000000;
  },
  shadow(role) {
    if (role === 'caption') return { color: 0xffffff, dx: 0, dy: 0, blur: CAPTION_GLOW };
    return null;
  },

  cursor: drawAeroCursor,
};

/** Aero's disabled-control text colour (`--w7-el-c-d`). */
export const AERO_DISABLED_TEXT = EL_TEXT_DISABLED;
/** Aero's selected-row fill. */
export const AERO_SELECTION = SELECTION;
