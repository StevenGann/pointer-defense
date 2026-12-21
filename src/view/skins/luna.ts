import { Container, Graphics, Rectangle, Text, Texture } from 'pixi.js';
import type { Renderer } from 'pixi.js';
import type { Skin, State } from '../skin.ts';
import {
  CAPTION_FONT,
  CAPTION_SHADOW,
  CHROME,
  CODE_FONT,
  CONTROL_BOX_H,
  CONTROL_BOX_W,
  FONT,
  PAL,
  TITLE_H,
  type Rect,
  type Theme,
  type TitleControls,
  type WindowChromeGeom,
  type WindowChromeOpts,
} from '../chrome.ts';
import { isRtl, mirrorX } from '../direction.ts';

/**
 * The Luna renderer (docs/THEMES-3.md, docs/THEMES-4.md): six banded steps borrowed from a ramp
 * helper, 3 px rounding on every raised thing, a 5 px frame lighter on the left, a three-stop caption,
 * 21 px caption buttons, an amber hover ring with the face unmoved, fields as a single `#7F9DB9` pixel
 * on white, and green check marks. Nothing is pure black; nothing is desaturated.
 */

/** Luna's field border: a single 1 px line on white, no bevel. */
const LUNA_FIELD_BORDER = 0x7f9db9;
/** Luna's checkbox and radio border (XP.css `--radio-border`): darker than a field's. */
const LUNA_MARK_BORDER = 0x1d5281;
/** Luna's group-box border (XP.css `fieldset`). */
const LUNA_GROUP_BORDER = 0xd0d0bf;
/** Luna's push-button border. */
const LUNA_BUTTON_BORDER = 0x003c74;
/** Luna's disabled push-button border. */
const LUNA_DISABLED_BORDER = 0xc9c7ba;
/** Luna's disabled-control text colour (the gap table's A1A192). */
const LUNA_DISABLED_TEXT = 0xa1a192;
/** Luna's shadow chrome grey (docs/THEMES-3.md: nothing pure black). */
const LUNA_SHADOW = 0xaca899;
/** Luna's selection and focus blue. */
const LUNA_ACCENT = 0x316ac5;
/** Luna's affirmative mark green. */
const LUNA_TICK = 0x21a121;

/**
 * The antialiased atlas (docs/THEMES-3.md): Luna's caption buttons, scrollbar arrows and check marks
 * are bitmap art in the original style, so our vector strokes alias. They are drawn once into a
 * supersampled `RenderTexture` per theme switch and blitted from it; a `RenderTexture` needs a
 * renderer, so the atlas is built lazily once one is registered (the headless smoke harness runs with
 * no renderer and simply falls back to the vector path).
 */
let atlasRenderer: Renderer | null = null;
/**
 * The antialiased atlas stays switched off (docs/THEMES-3.md): the RenderTexture bake renders blank
 * cells and a blank blit once took the caption buttons with it. Every caller now draws its vector
 * glyph first and only blits the atlas over it, so re-enabling the atlas can never hide the button —
 * a blank bake simply leaves the vector on screen. The bake is reworked on a 2D canvas before this
 * flips to true.
 */
const ATLAS_ENABLED = false;
let atlas: Texture | null = null;
const atlasCells = new Map<number, Texture>();

/** Atlas cell keys: caption buttons 0–8, arrows 9–16, then the three marks. */
const ATLAS_CHECK_TICK = 17;
const ATLAS_CHECK_FILLED = 18;
const ATLAS_RADIO_DOT = 19;

/** Register the app renderer so `setTheme` can bake the atlas; pass null to drop it (never in the app). */
export function setLunaAtlasRenderer(r: Renderer | null): void {
  atlasRenderer = r;
}

function captionAtlasKey(kind: 'min' | 'max' | 'close', state: 'normal' | 'hot' | 'pressed'): number {
  const k = kind === 'min' ? 0 : kind === 'max' ? 1 : 2;
  const s = state === 'hot' ? 1 : state === 'pressed' ? 2 : 0;
  return k * 3 + s;
}

function arrowAtlasKey(dir: 'up' | 'down' | 'left' | 'right', state: 'normal' | 'hot'): number {
  const d = dir === 'up' ? 0 : dir === 'down' ? 1 : dir === 'left' ? 2 : 3;
  const s = state === 'hot' ? 1 : 0;
  return 9 + d * 2 + s;
}

function blitAtlasCell(g: Graphics, key: number, r: Rect): void {
  if (!ATLAS_ENABLED) return;
  const tex = atlasCells.get(key);
  if (!tex) return;
  g.texture(tex, 0xffffff, r.x, r.y, r.w, r.h);
}

/** Linear mix of two packed RGB colours at `t` in [0,1]. */
export function lunaMix(a: number, b: number, t: number): number {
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

/** Fill `r` with a vertical ramp of 1 px rows, the caller supplying the colour per row fraction. */
function fillRamp(g: Graphics, r: Rect, colorAt: (t: number) => number, insetTop = 0): void {
  const n = Math.max(1, r.h);
  for (let y = 0; y < r.h; y++) {
    const inset = y < insetTop ? insetTop - y : 0;
    const color = colorAt(y / (n - 1));
    g.rect(r.x + inset, r.y + y, r.w - inset * 2, 1).fill(color);
  }
}

/** A colour ramp as `[offset, colour]` stops, offsets rising from 0 to 1. */
type Stops = readonly (readonly [number, number])[];

/** The colour of a stop list at `t` in [0,1], linear in each channel between neighbouring stops. */
export function lunaStops(stops: Stops, t: number): number {
  const f = Math.min(1, Math.max(0, t));
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i];
    if (f <= t1) {
      const [t0, c0] = stops[i - 1];
      return t1 <= t0 ? c1 : lunaMix(c0, c1, (f - t0) / (t1 - t0));
    }
  }
  return stops[stops.length - 1][1];
}

/** How far row `row` (0 at the edge) of a quarter circle of radius `rad` is inset from the side. */
function arcInset(rad: number, row: number): number {
  if (row >= rad) return 0;
  const d = rad - 0.5 - row;
  return rad - Math.sqrt(Math.max(0, rad * rad - d * d));
}

/**
 * Fill `r` with a vertical ramp, one row at a time, each row inset to follow a corner arc of radius
 * `rad`. A square ramp painted over a rounded base fills the corners back in; this does not. The foot
 * corners stay square when `roundFoot` is false (a tab, a caption).
 */
function fillRoundedRamp(g: Graphics, r: Rect, rad: number, colorAt: (t: number) => number, roundFoot = true): void {
  const h = Math.max(1, r.h);
  const last = Math.max(1, h - 1);
  for (let y = 0; y < h; y++) {
    const inset = Math.max(arcInset(rad, y), roundFoot ? arcInset(rad, h - 1 - y) : 0);
    g.rect(r.x + inset, r.y + y, Math.max(0, r.w - inset * 2), 1).fill(colorAt(y / last));
  }
}

/** Trace the outline of a rect whose top two corners are rounded to `rad`, open along the foot. */
function topRoundedOutline(g: Graphics, x: number, y: number, w: number, h: number, rad: number): Graphics {
  return g
    .moveTo(x, y + h)
    .lineTo(x, y + rad)
    .arcTo(x, y, x + rad, y, rad)
    .lineTo(x + w - rad, y)
    .arcTo(x + w, y, x + w, y + rad, rad)
    .lineTo(x + w, y + h);
}

/** The Luna push-button face (XP.css `button`): white, `#ECEBE5` at 86%, `#D8D0C4` at the foot. */
const LUNA_PUSH_FACE: Stops = [[0, 0xffffff], [0.86, 0xecebe5], [1, 0xd8d0c4]];
/** The pressed face (XP.css `button:active`): dark at the top, light at the foot. */
const LUNA_PUSH_PRESSED: Stops = [[0, 0xcdcac3], [0.08, 0xe3e3db], [0.94, 0xe5e5de], [1, 0xf2f2f1]];

/** A Luna push button: a 3 px-rounded rectangle filled with a vertical face ramp and a 1 px border. */
function lunaPushButton(g: Graphics, r: Rect, face: Stops, border: number): void {
  fillRoundedRamp(g, r, 3, (t) => lunaStops(face, t));
  g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 3).stroke({ width: 1, color: border });
}

/**
 * A 2 px state ring directly inside a button's 1 px border, in XP.css's four inset colours: `a` the
 * top row and right column, `b` the second top row and left column, `c` the second right column, `d`
 * the second left column and the two foot rows. The face inside the ring is not touched.
 */
function lunaInsetRing(g: Graphics, r: Rect, a: number, b: number, c: number, d: number): void {
  const x = r.x + 1;
  const y = r.y + 1;
  const w = r.w - 2;
  const h = r.h - 2;
  if (w < 6 || h < 6) return;
  g.rect(x, y, 2, h).fill(d);
  g.rect(x, y + h - 2, w, 2).fill(d);
  g.rect(x + w - 2, y, 2, h).fill(c);
  g.rect(x, y, w, 2).fill(c);
  g.rect(x, y, 1, h).fill(b);
  g.rect(x, y, w, 2).fill(b);
  g.rect(x + w - 1, y, 1, h).fill(a);
  g.rect(x, y, w, 1).fill(a);
}

/**
 * The amber hover ring (XP.css `button:hover`): `#FFF0CF`, `#FDD889`, `#FBC761`, `#E5A01A`, 2 px
 * thick, directly inside the border, light at the top and dark at the foot.
 */
export function lunaHoverRing(g: Graphics, r: Rect): void {
  lunaInsetRing(g, r, 0xfff0cf, 0xfdd889, 0xfbc761, 0xe5a01a);
}

/** The blue focus ring (XP.css `button:focus`): `#CEE7FF`, `#98B8EA`, `#BCD4F6`, `#89ADE4`. */
export function lunaFocusedRing(g: Graphics, r: Rect): void {
  lunaInsetRing(g, r, 0xcee7ff, 0x98b8ea, 0xbcd4f6, 0x89ade4);
}

/** Luna's disabled push button: `#F5F4EA` with a `#C9C7BA` border (docs/THEMES-3.md). */
export function lunaDisabledButton(g: Graphics, r: Rect): void {
  g.roundRect(r.x, r.y, r.w, r.h, 3).fill(0xf5f4ea);
  g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 3).stroke({ width: 1, color: LUNA_DISABLED_BORDER });
}

/** Luna's disabled-control text colour (docs/THEMES-3.md); `PAL.shadow` on the classic styles. */
export function lunaDisabledText(): number {
  if (CHROME === 'aero') return 0x838383; // 7.css `--w7-el-c-d` (docs/THEMES-5.md)
  return CHROME === 'luna' ? LUNA_DISABLED_TEXT : PAL.shadow;
}

/** The selection fill: Luna's accent blue, or the classic title navy elsewhere (docs/THEMES-3.md). */
export function selColor(): number {
  if (CHROME === 'box') return PAL.accent;
  if (CHROME === 'aero') return 0x2a90ff; // 7.css selected row (docs/THEMES-5.md)
  return CHROME === 'luna' ? PAL.accent : PAL.title;
}

/** One caption button's colours: five face stops from the lit upper left to the lower right, the
 *  inner line on the top and left (`lip`), the two shaded lines on the right and foot, the glyph. */
interface CaptionPaint {
  f: readonly [number, number, number, number, number];
  lip: number;
  edgeSoft: number;
  edge: number;
  glyph: number;
}

/** Offsets of the five face stops, as a fraction of the 20 px reach from the lit corner. */
const CAPTION_FACE_AT = [0, 0.35, 0.5, 0.7, 1] as const;

/**
 * Caption-button colours read off XP.css's 21 × 21 pixel art (`themes/XP/icon/close*.svg`,
 * `maximize.svg`, `minimize.svg`; docs/THEMES-3.md "Corrected against XP.css"). The face is lit from
 * the upper left and darkens with distance from the pixel at (3,3); it is not a vertical ramp. The
 * blue normal state and all three close states are measured. The blue hot and pressed states were not
 * fetched: they are derived from the blue normal state the way the close states differ from theirs.
 */
const BLUE_NORMAL: CaptionPaint = {
  f: [0x9ab7fa, 0x5c8af7, 0x3b77f5, 0x3069f1, 0x025af0],
  lip: 0x4577f5,
  edgeSoft: 0x1e5ee2,
  edge: 0x0d3fb6,
  glyph: 0xffffff,
};
const CAPTION_PAINT: Record<'blue' | 'close', Record<'normal' | 'hot' | 'pressed', CaptionPaint>> = {
  blue: {
    normal: BLUE_NORMAL,
    hot: {
      f: [
        lunaMix(BLUE_NORMAL.f[0], 0xffffff, 0.25),
        lunaMix(BLUE_NORMAL.f[1], 0xffffff, 0.25),
        lunaMix(BLUE_NORMAL.f[2], 0xffffff, 0.25),
        lunaMix(BLUE_NORMAL.f[3], 0xffffff, 0.25),
        lunaMix(BLUE_NORMAL.f[4], 0xffffff, 0.25),
      ],
      lip: lunaMix(BLUE_NORMAL.lip, 0xffffff, 0.25),
      edgeSoft: lunaMix(BLUE_NORMAL.edgeSoft, 0xffffff, 0.2),
      edge: lunaMix(BLUE_NORMAL.edge, 0xffffff, 0.15),
      glyph: 0xffffff,
    },
    pressed: {
      f: [0x0b2a80, 0x1a3fae, 0x2450cc, 0x2a5ce0, 0x3068ee],
      lip: 0x08205f,
      edgeSoft: 0x2a5ce0,
      edge: 0x2858d8,
      glyph: 0xa9bdf0,
    },
  },
  close: {
    normal: { f: [0xf1ac9a, 0xe8775d, 0xe76a48, 0xe0522e, 0xe03802], lip: 0xe45f3e, edgeSoft: 0xd2451e, edge: 0xa62b0d, glyph: 0xffffff },
    hot: { f: [0xffb8b0, 0xff8e81, 0xff8572, 0xfd7058, 0xfe7650], lip: 0xff6f5f, edgeSoft: 0xf3583a, edge: 0xd04030, glyph: 0xffffff },
    pressed: { f: [0x6a2210, 0x9c3016, 0xb8391a, 0xc4421e, 0xcc4a22], lip: 0x5a1d0d, edgeSoft: 0xc5431f, edge: 0xc3411e, glyph: 0xde9987 },
  },
};

function captionPaint(kind: 'min' | 'max' | 'close', state: State): CaptionPaint {
  const s = state === 'hot' ? 'hot' : state === 'pressed' || state === 'disabled' ? 'pressed' : 'normal';
  return CAPTION_PAINT[kind === 'close' ? 'close' : 'blue'][s];
}

/**
 * One Luna caption button, drawn in code. This is the version that is always on screen; the art file
 * in `public/art/chrome/xp/` is laid over it once it has decoded. A white 1 px rounded outline, a face
 * lit from the upper left, a darker line inside the top and left, two shaded lines inside the right
 * and foot, and the glyph. All sizes scale from the 21 px button the art was measured at.
 */
function drawLunaCaptionButton(g: Graphics, r: Rect, kind: 'min' | 'max' | 'close', state: State): void {
  const p = captionPaint(kind, state);
  const s = r.w / 21;
  const stops: Stops = p.f.map((c, i) => [CAPTION_FACE_AT[i], c] as const);
  g.roundRect(r.x, r.y, r.w, r.h, 3 * s).fill(0xffffff);
  const x = r.x + 1;
  const y = r.y + 1;
  const w = r.w - 2;
  const h = r.h - 2;
  for (let row = 0; row < h; row++) {
    const inset = Math.max(arcInset(2, row), arcInset(2, h - 1 - row));
    for (let x0 = inset; x0 < w - inset; x0 += 3) {
      const seg = Math.min(3, w - inset - x0);
      const d = Math.hypot(x0 + seg / 2 - 2.5 * s, row + 0.5 - 2.5 * s) / (20 * s);
      g.rect(x + x0, y + row, seg, 1).fill(lunaStops(stops, d));
    }
  }
  g.rect(x + 2, y, w - 4, 1).fill(p.lip);
  g.rect(x, y + 2, 1, h - 4).fill(p.lip);
  g.rect(x + w - 2, y + 2, 1, h - 4).fill(p.edgeSoft);
  g.rect(x + 2, y + h - 2, w - 4, 1).fill(p.edgeSoft);
  g.rect(x + w - 1, y + 2, 1, h - 4).fill(p.edge);
  g.rect(x + 2, y + h - 1, w - 4, 1).fill(p.edge);

  // Glyphs, on the art's 21 px grid: a 7 × 3 bar low and left, an 11 × 11 square with a 3 px top bar,
  // an 11 × 11 X.
  const gx = (n: number): number => r.x + n * s;
  const gy = (n: number): number => r.y + n * s;
  if (kind === 'min') {
    g.rect(gx(5), gy(13), 7 * s, 3 * s).fill(p.glyph);
  } else if (kind === 'max') {
    g.rect(gx(5), gy(5), 11 * s, 3 * s).fill(p.glyph);
    g.rect(gx(5), gy(5), s, 11 * s).fill(p.glyph);
    g.rect(gx(15), gy(5), s, 11 * s).fill(p.glyph);
    g.rect(gx(5), gy(15), 11 * s, s).fill(p.glyph);
  } else {
    g.moveTo(gx(6), gy(6)).lineTo(gx(15), gy(15)).stroke({ width: 2.2 * s, color: p.glyph });
    g.moveTo(gx(15), gy(6)).lineTo(gx(6), gy(15)).stroke({ width: 2.2 * s, color: p.glyph });
  }
}

/**
 * The colours the caption-button art needs, as CSS hex. The SVG files in `public/art/chrome/xp/` carry
 * these as `{{faceTop}}`, `{{edge}}` and so on, so one file per kind and state serves every palette and the
 * state colours stay here rather than baked into nine copies of a drawing.
 */
export function captionButtonTokens(
  kind: 'min' | 'max' | 'close',
  state: 'normal' | 'hot' | 'pressed' | 'disabled',
): Record<string, string> {
  const p = captionPaint(kind, state);
  const hex = (c: number): string => '#' + c.toString(16).padStart(6, '0');
  return {
    faceTop: hex(p.f[0]),
    faceUpper: hex(p.f[1]),
    faceMid: hex(p.f[2]),
    faceLower: hex(p.f[3]),
    faceFoot: hex(p.f[4]),
    lip: hex(p.lip),
    edgeSoft: hex(p.edgeSoft),
    edge: hex(p.edge),
    rimFoot: hex(0xffffff),
    glyph: hex(p.glyph),
  };
}

/** The radius of a Luna window's two top corners, in px (XP.css `.window`). */
const LUNA_WINDOW_RADIUS = 8;
/** The blue frame's three 1 px rings, outermost first: the lit top and left (XP.css `.window`). */
const LUNA_FRAME_LIT = [0x0831d9, 0x166aee, 0x0855dd];
/** The same three rings on the shaded right and foot. */
const LUNA_FRAME_SHADE = [0x00138c, 0x001ea0, 0x003bda];

/**
 * The Luna window frame (XP.css `.window`): three 1 px blue rings round the whole window, lit on the
 * top and left and shaded on the right and foot, with the two top corners rounded to 8 px. The skin's
 * inset is 5 px, so two pixels of face sit between the blue and the client. The body is filled with
 * face. The frame runs the full height of the
 * rect, so a dialog whose caption is shorter than the main window's still gets a closed edge.
 */
function lunaWindowFrame(g: Graphics, r: Rect): void {
  const rad = LUNA_WINDOW_RADIUS;
  // The band behind the caption's rounded corners. A caption inset from the frame (a dialog) leaves
  // a sliver between its own arc and the frame's; this keeps that sliver blue.
  topRoundedOutline(g, r.x, r.y, r.w, Math.min(rad, r.h), rad).closePath().fill(LUNA_FRAME_LIT[2]);
  // The body is face, like every other skin's frame. Without it a dialog is see-through: whatever is
  // behind it shows between its text and its buttons. It also gives the two pixels of face between
  // the blue and the client, and fills the rows between the caption and the menu bar.
  g.rect(r.x + 3, r.y + rad, r.w - 6, r.h - rad - 3).fill(PAL.face);
  for (let k = 0; k < 3; k++) {
    topRoundedOutline(g, r.x + k + 0.5, r.y + k + 0.5, r.w - k * 2 - 1, r.h - k * 2 - 1, rad - k).stroke({
      width: 1,
      color: LUNA_FRAME_LIT[k],
    });
    g.rect(r.x + r.w - 1 - k, r.y + rad, 1, r.h - rad - k).fill(LUNA_FRAME_SHADE[k]);
    g.rect(r.x + k, r.y + r.h - 1 - k, r.w - k * 2, 1).fill(LUNA_FRAME_SHADE[k]);
  }
}

/**
 * The Luna caption gradient (XP.css `.title-bar`): a bright band on the top rows, a long blue body
 * that lifts toward the foot, and a dark edge on the last rows. The bright top band is the specular
 * that a three-stop ramp does not have.
 */
const LUNA_CAPTION_STOPS: Stops = [
  [0, 0x0997ff],
  [0.08, 0x0053ee],
  [0.4, 0x0050ee],
  [0.88, 0x0066ff],
  [0.93, 0x0066ff],
  [0.95, 0x005bff],
  [0.96, 0x003dd7],
  [1, 0x003dd7],
];

/** The Luna caption: the gradient as one-pixel rows across `r.h`, each of the top rows inset to follow
 *  an 8 px corner arc. The corners are left unpainted, so whatever is behind the caption (the desktop,
 *  or a dialog's own frame) shows through them. */
function lunaCaption(g: Graphics, r: Rect): void {
  const rad = Math.min(LUNA_WINDOW_RADIUS, Math.floor(r.h / 2));
  fillRoundedRamp(g, r, rad, (t) => lunaStops(LUNA_CAPTION_STOPS, t), false);
}

/**
 * Apply the active chrome style's caption face, fill and (Luna) 1,1 shadow to a title `Text`. The
 * caption font falls back to the body font when the style has none, so a bevel/box/rule title keeps
 * its existing type (docs/THEMES-3.md).
 */
export function applyCaptionStyle(text: Text, geom: WindowChromeGeom): void {
  text.style.fill = geom.titleTextColor;
  text.style.fontFamily = geom.titleFont ?? FONT;
  if (geom.titleWeight !== undefined) text.style.fontWeight = geom.titleWeight;
  if (geom.titleShadow !== undefined && geom.titleGlow !== undefined) {
    // Aero: a glow with no offset (docs/THEMES-5.md).
    text.style.dropShadow = { color: geom.titleShadow, alpha: 1, angle: 0, distance: 0, blur: geom.titleGlow };
  } else if (geom.titleShadow !== undefined) {
    text.style.dropShadow = { color: geom.titleShadow, alpha: 1, angle: Math.PI / 4, distance: Math.SQRT2, blur: 0 };
  } else {
    text.style.dropShadow = false;
  }
}

/** Luna: three 21 × 21 caption buttons, 2 px gaps, 4 px from the right edge (docs/THEMES-3.md). */
export function computeLunaTitleControls(title: Rect): TitleControls {
  const by = title.y + Math.floor((title.h - CONTROL_BOX_H) / 2);
  const right = title.x + title.w - 4;
  const close: Rect = { x: right - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const maximize: Rect = { x: close.x - 2 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  const minimize: Rect = { x: maximize.x - 2 - CONTROL_BOX_W, y: by, w: CONTROL_BOX_W, h: CONTROL_BOX_H };
  if (!isRtl()) return { minimize, maximize, close };
  return {
    minimize: mirrorX(minimize, title),
    maximize: mirrorX(maximize, title),
    close: mirrorX(close, title),
  };
}

/** Luna's window geometry: a full-width caption with rounded corners and 21 × 21 caption buttons. */
export function computeLunaWindowChromeGeom(rect: Rect): WindowChromeGeom {
  const titleBar: Rect = { x: rect.x, y: rect.y, w: rect.w, h: TITLE_H };
  const controls = computeLunaTitleControls(titleBar);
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

/** Luna: the blue frame, a gradient caption with rounded corners, and the caption buttons the
 *  window's options allow. */
export function drawLunaWindowChrome(g: Graphics, rect: Rect, opts: WindowChromeOpts): WindowChromeGeom {
  const geom = computeLunaWindowChromeGeom(rect);
  lunaWindowFrame(g, rect);
  lunaCaption(g, { x: rect.x, y: rect.y, w: rect.w, h: TITLE_H });

  const boxes: [Rect | null, 'min' | 'max' | 'close'][] = [
    [geom.minimize, 'min'],
    [geom.maximize, 'max'],
    [geom.close, 'close'],
  ];
  // A window that can do neither has no minimise or maximise button at all, as an XP dialog does.
  // When it can do one of the two, both are drawn and the dead one is dimmed.
  const pair = opts.minimize === true || opts.maximize === true;
  for (const [r, kind] of boxes) {
    if (!r) continue;
    if (kind !== 'close' && !pair) continue;
    const live = kind === 'close' ? opts.close !== false : kind === 'min' ? opts.minimize === true : opts.maximize === true;
    lunaSkin.captionButton(g, r, kind, live ? 'normal' : 'disabled');
  }

  return geom;
}

// ---------------------------------------------------------------------------------------------
// Scrollbars (docs/THEMES-4.md): 17 px track, a ramped thumb with a hot state, arrow buttons that
// are Luna push buttons with glyphs.

/** Fill `r` with a 45° diagonal ramp from `c0` (top-left) to `c1` (bottom-right). */
function lunaDiagonal(g: Graphics, r: Rect, c0: number, c1: number): void {
  const max = Math.max(1, r.w + r.h - 2);
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      g.rect(r.x + x, r.y + y, 1, 1).fill(lunaMix(c0, c1, (x + y) / max));
    }
  }
}

/** A vertical Luna scrollbar: a flat track, two arrow push buttons and a ramped thumb (17 px). */
export function drawLunaScrollbar(g: Graphics, rect: Rect, thumbFrac: number, thumbStart: number, hovered: boolean): void {
  lunaSkin.scrollTrack(g, rect);
  const arrowH = rect.w;
  const topArrow: Rect = { x: rect.x, y: rect.y, w: rect.w, h: arrowH };
  const bottomArrow: Rect = { x: rect.x, y: rect.y + rect.h - arrowH, w: rect.w, h: arrowH };
  lunaSkin.scrollArrow(g, topArrow, 'up', 'normal');
  lunaSkin.scrollArrow(g, bottomArrow, 'down', 'normal');
  const scrollH = rect.h - arrowH * 2;
  const thumbH = Math.max(14, Math.round(Math.min(1, Math.max(0, thumbFrac)) * scrollH));
  const thumb: Rect = {
    x: rect.x + 1,
    y: rect.y + arrowH + Math.round(Math.min(1, Math.max(0, thumbStart)) * (scrollH - thumbH)),
    w: rect.w - 2,
    h: thumbH,
  };
  if (thumbH < scrollH) lunaSkin.scrollThumb(g, thumb, hovered ? 'hot' : 'normal');
}

// ---------------------------------------------------------------------------------------------
// The Luna skin object (docs/THEMES-4.md).

/** The Luna tab ramp: `#FFFFFF → #FAFAF9 (26%) → #F0F0EA (95%) → #ECEBE5` (docs/THEMES-3.md). */
function lunaTabColor(t: number): number {
  if (t <= 0.26) return lunaMix(0xffffff, 0xfafaf9, t / 0.26);
  if (t <= 0.95) return lunaMix(0xfafaf9, 0xf0f0ea, (t - 0.26) / (0.95 - 0.26));
  return lunaMix(0xf0f0ea, 0xecebe5, (t - 0.95) / 0.05);
}

/**
 * A Luna tab (XP.css `menu[role=tablist] button`): the top two corners rounded to 3 px, the foot
 * square. The selected tab is flat `#FCFCFE` with no foot line, so it joins the panel below it. The
 * selected tab and the hot tab carry the orange cap: a `#E68B2C` top edge over two rows of `#FFC73C`.
 */
function drawLunaTab(g: Graphics, r: Rect, state: State): void {
  const selected = state === 'selected';
  fillRoundedRamp(g, r, 3, selected ? () => 0xfcfcfe : lunaTabColor, false);
  topRoundedOutline(g, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 0.5, 3).stroke({ width: 1, color: selected ? 0x919b9c : 0x91a7b4 });
  if (!selected) g.rect(r.x, r.y + r.h - 1, r.w, 1).fill(0x919b9c);
  if (selected || state === 'hot') {
    g.rect(r.x + 3, r.y, r.w - 6, 1).fill(0xe68b2c);
    g.rect(r.x + 2, r.y + 1, r.w - 4, 1).fill(0xffc73c);
    g.rect(r.x + 1, r.y + 2, r.w - 2, 1).fill(0xffc73c);
  }
}

function drawLunaHeader(g: Graphics, r: Rect): void {
  const top = 0xfcfcfb;
  const mid = 0xf3f3ef;
  const bot = 0xecebe6;
  g.rect(r.x, r.y, r.w, r.h).fill(bot);
  fillRamp(g, { x: r.x, y: r.y, w: r.w, h: r.h }, (t) => lunaRamp(top, mid, bot, t));
  g.rect(r.x, r.y, r.w, 1).fill(0xffffff);
  g.rect(r.x, r.y + r.h - 1, r.w, 1).fill(LUNA_SHADOW);
  g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: LUNA_SHADOW });
}

function drawLunaFocusRing(g: Graphics, r: Rect): void {
  g.roundRect(r.x + 2.5, r.y + 2.5, r.w - 5, r.h - 5, 2).stroke({ width: 1, color: LUNA_ACCENT });
}

/** The Luna cursor fallback: the same arrow glyph `main.ts` paints, in the theme's light/dark. */
function drawLunaCursor(kind: 'default' | 'point' | 'help', g: Graphics, x: number, y: number): void {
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

/**
 * A Luna scrollbar arrow: a pale blue button like the thumb, with a white 1 px edge and a `#4D6185`
 * chevron (XP.css `::-webkit-scrollbar-button`; the arrow colour is from the file, the face colour is
 * taken from the thumb). It is not a push button: no cream face and no `#003C74` border.
 */
function drawLunaArrowButton(g: Graphics, r: Rect, dir: 'up' | 'down' | 'left' | 'right', state: State): void {
  const b: Rect = { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 };
  g.roundRect(b.x, b.y, b.w, b.h, 2).fill(state === 'hot' ? 0xd5e0fc : 0xc8d6fb);
  g.roundRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, 2).stroke({ width: 1, color: 0xffffff });
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  // The chevron is sized for the 17 px bar and shrinks with a narrower one.
  const k = Math.min(1, r.w / 17);
  const ca = 3.5 * k;
  const cb = 1.5 * k;
  const cc = 2 * k;
  if (dir === 'up') g.moveTo(cx - ca, cy + cb).lineTo(cx, cy - cc).lineTo(cx + ca, cy + cb);
  else if (dir === 'down') g.moveTo(cx - ca, cy - cb).lineTo(cx, cy + cc).lineTo(cx + ca, cy - cb);
  else if (dir === 'left') g.moveTo(cx + cb, cy - ca).lineTo(cx - cc, cy).lineTo(cx + cb, cy + ca);
  else g.moveTo(cx - cb, cy - ca).lineTo(cx + cc, cy).lineTo(cx - cb, cy + ca);
  g.stroke({ width: Math.max(1.2, 2 * k), color: 0x4d6185 });
}

/** The Luna check mark as pixel runs `[x, y, length]` on its 11 × 11 grid (XP.css `checkmark.svg`). */
const LUNA_TICK_RUNS: readonly (readonly [number, number, number])[] = [
  [8, 2, 1],
  [7, 3, 2],
  [2, 4, 1],
  [6, 4, 3],
  [2, 5, 2],
  [5, 5, 3],
  [2, 6, 5],
  [3, 7, 3],
  [4, 8, 1],
];

/** The green check tick, `#22A122`, centred in its well: the 11 × 11 pixel mark, not a stroke. */
function drawLunaTick(g: Graphics, r: Rect): void {
  const ox = r.x + Math.floor((r.w - 11) / 2);
  const oy = r.y + Math.floor((r.h - 11) / 2);
  for (const [x, y, n] of LUNA_TICK_RUNS) g.rect(ox + x, oy + y, n, 1).fill(0x22a122);
}

/** The green filled checkbox mark (the restore tree's "owned" state), 13 × 13. */
function drawLunaFilled(g: Graphics, r: Rect): void {
  g.rect(r.x + 3, r.y + 3, r.w - 6, r.h - 6).fill(LUNA_TICK);
}

/**
 * Bake the antialiased atlas (docs/THEMES-3.md). Destroyed and rebuilt on every theme switch; a no-op
 * when no renderer has been registered (the headless smoke harness) or the active chrome is not Luna.
 */
export function rebuildLunaAtlas(): void {
  for (const tex of atlasCells.values()) tex.destroy(false);
  atlasCells.clear();
  if (atlas) {
    atlas.destroy(true);
    atlas = null;
  }
  if (!ATLAS_ENABLED || !atlasRenderer || CHROME !== 'luna') return;
  const renderer = atlasRenderer;
  const CAP = 21;
  const ARR = 17;
  const CHK = 13;
  const RAD = 12;

  const cells: { key: number; x: number; y: number; w: number; h: number; draw: (g: Graphics) => void }[] = [];
  let y = 0;
  let x = 0;
  for (const kind of ['min', 'max', 'close'] as const) {
    for (const state of ['normal', 'hot', 'pressed'] as const) {
      cells.push({ key: captionAtlasKey(kind, state), x, y, w: CAP, h: CAP, draw: (g) => drawLunaCaptionButton(g, { x: 0, y: 0, w: CAP, h: CAP }, kind, state) });
      x += CAP;
    }
  }
  const atlasW = x;
  y += CAP;
  x = 0;
  for (const dir of ['up', 'down', 'left', 'right'] as const) {
    for (const state of ['normal', 'hot'] as const) {
      cells.push({ key: arrowAtlasKey(dir, state), x, y, w: ARR, h: ARR, draw: (g) => drawLunaArrowButton(g, { x: 0, y: 0, w: ARR, h: ARR }, dir, state) });
      x += ARR;
    }
  }
  y += ARR;
  x = 0;
  cells.push({ key: ATLAS_CHECK_TICK, x, y, w: CHK, h: CHK, draw: (g) => drawLunaTick(g, { x: 0, y: 0, w: CHK, h: CHK }) });
  x += CHK;
  cells.push({ key: ATLAS_CHECK_FILLED, x, y, w: CHK, h: CHK, draw: (g) => drawLunaFilled(g, { x: 0, y: 0, w: CHK, h: CHK }) });
  x += CHK;
  cells.push({ key: ATLAS_RADIO_DOT, x, y, w: RAD, h: RAD, draw: (g) => g.circle(RAD / 2, RAD / 2, 2.5).fill(LUNA_TICK) });
  x += RAD;
  const atlasH = y + Math.max(CHK, RAD);

  const container = new Container();
  for (const c of cells) {
    const g = new Graphics();
    g.position.set(c.x, c.y);
    c.draw(g);
    container.addChild(g);
  }
  const tex = renderer.generateTexture({
    target: container,
    frame: new Rectangle(0, 0, Math.max(atlasW, x), atlasH),
    resolution: 4,
    antialias: true,
    textureSourceOptions: { scaleMode: 'linear' },
  });
  container.destroy({ children: true, texture: false });
  atlas = tex;
  for (const c of cells) {
    atlasCells.set(c.key, new Texture({ source: tex.source, frame: new Rectangle(c.x, c.y, c.w, c.h) }));
  }
}

export const lunaSkin: Skin = {
  id: 'winxp',
  inset: 5,

  frame(g, r, _active) {
    lunaWindowFrame(g, r);
  },
  caption(g, r, _title, _active) {
    // The full-width caption gradient with rounded top corners over five rows.
    lunaCaption(g, r);
  },
  captionButton(g, r, kind, state) {
    const s = state === 'hot' ? 'hot' : state === 'pressed' ? 'pressed' : 'normal';
    drawLunaCaptionButton(g, r, kind, state);
    blitAtlasCell(g, captionAtlasKey(kind, s), r);
  },

  surface(g, r, face, state) {
    if (face === 'none') return;
    if (face === 'field') {
      lunaSkin.field(g, r, state);
      return;
    }
    if (face === 'flat') {
      lunaSkin.panel(g, r);
      return;
    }
    if (face === 'header') {
      drawLunaHeader(g, r);
      return;
    }
    if (face === 'tab') {
      drawLunaTab(g, r, state ?? 'normal');
      return;
    }
    if (face === 'group') {
      // A titled box of related rows (XP.css `fieldset`): white, a 1 px `#D0D0BF` edge, 4 px corners.
      g.roundRect(r.x, r.y, r.w, r.h, 4).fill(0xffffff);
      lunaSkin.group(g, r);
      return;
    }
    if (face === 'sunken' && state === undefined) {
      // A sunken surface with no state is a readout well, not a button that is held down. Luna has
      // no sunken bevel: a well is a field.
      lunaSkin.field(g, r);
      return;
    }
    lunaSkin.push(g, r, state === undefined ? 'normal' : state);
  },

  push(g, r, state) {
    if (state === 'disabled') {
      lunaDisabledButton(g, r);
      return;
    }
    const pressed = state === 'pressed' || state === 'selected';
    lunaPushButton(g, r, pressed ? LUNA_PUSH_PRESSED : LUNA_PUSH_FACE, LUNA_BUTTON_BORDER);
    if (state !== 'hot' && state !== 'focused') return;
    if (state === 'hot') lunaHoverRing(g, r);
    else lunaFocusedRing(g, r);
    // The ring's square corners run under the border's 3 px arc, so the border goes back on top.
    g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 3).stroke({ width: 1, color: LUNA_BUTTON_BORDER });
  },
  field(g, r, _state) {
    g.rect(r.x, r.y, r.w, r.h).fill(0xffffff);
    g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: LUNA_FIELD_BORDER });
  },
  panel(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(PAL.face);
  },
  menuPanel(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(0xffffff);
    g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: LUNA_SHADOW });
  },
  group(g, r) {
    g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 4).stroke({ width: 1, color: LUNA_GROUP_BORDER });
  },
  header: drawLunaHeader,
  tab(g, r, state) {
    drawLunaTab(g, r, state);
  },
  separator(g, x, y, w, vertical) {
    if (vertical) {
      g.rect(x + 0.5, y, 1, w).fill(LUNA_SHADOW);
      g.rect(x + 1.5, y, 1, w).fill(0xffffff);
    } else {
      g.rect(x, y + 0.5, w, 1).fill(LUNA_SHADOW);
      g.rect(x, y + 1.5, w, 1).fill(0xffffff);
    }
  },

  checkbox(g, r, opts) {
    const disabled = opts.state === 'disabled';
    if (disabled) {
      g.rect(r.x, r.y, r.w, r.h).fill(0xf5f4ea);
      g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: LUNA_DISABLED_BORDER });
      return;
    }
    lunaDiagonal(g, r, 0xdcdcd7, 0xffffff);
    if (opts.state === 'hot' && r.w >= 9 && r.h >= 9) {
      // XP.css `--radio-inner-shadow-hover`: 2 px of amber inside the border, light top-left.
      g.rect(r.x + 1, r.y + 1, r.w - 2, r.h - 2).fill(0xf8b636);
      g.rect(r.x + 1, r.y + 1, r.w - 4, r.h - 4).fill(0xfedf9c);
      lunaDiagonal(g, { x: r.x + 3, y: r.y + 3, w: r.w - 6, h: r.h - 6 }, 0xdcdcd7, 0xffffff);
    }
    g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: LUNA_MARK_BORDER });
    if (opts.filled) {
      drawLunaFilled(g, r);
      blitAtlasCell(g, ATLAS_CHECK_FILLED, r);
      return;
    }
    if (opts.check) {
      drawLunaTick(g, r);
      blitAtlasCell(g, ATLAS_CHECK_TICK, r);
    }
  },
  radio(g, r, on, state) {
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const radius = Math.min(r.w, r.h) / 2;
    const disabled = state === 'disabled';
    if (disabled) {
      g.circle(cx, cy, radius).fill(0xf5f4ea).stroke({ width: 1, color: LUNA_DISABLED_BORDER });
      return;
    }
    // A 45° diagonal well clipped to the disc, then the 1 px border and (when on) a 5 px green dot.
    const span = Math.max(1, radius * 2);
    for (let y = -Math.floor(radius); y <= Math.floor(radius); y++) {
      for (let x = -Math.floor(radius); x <= Math.floor(radius); x++) {
        if (x * x + y * y > (radius - 0.5) * (radius - 0.5)) continue;
        g.rect(Math.round(cx + x), Math.round(cy + y), 1, 1).fill(lunaMix(0xdcdcd7, 0xffffff, (x + y + span) / (span * 2)));
      }
    }
    g.circle(cx, cy, radius).stroke({ width: 1, color: LUNA_MARK_BORDER });
    if (on) {
      g.circle(cx, cy, 2.5).fill(LUNA_TICK);
      blitAtlasCell(g, ATLAS_RADIO_DOT, r);
    }
  },
  focusRing: drawLunaFocusRing,
  selection(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(LUNA_ACCENT);
  },

  scrollTrack(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(0xf4f3ee);
    g.rect(r.x, r.y, 1, r.h).fill(0xeeede5);
    g.rect(r.x + r.w - 1, r.y, 1, r.h).fill(0xeeede5);
  },
  scrollThumb(g, r, state) {
    const hot = state === 'hot';
    g.roundRect(r.x, r.y, r.w, r.h, 2).fill(hot ? 0xd5e0fc : 0xc8d6fb);
    g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 2).stroke({ width: 1, color: 0xffffff });
    g.rect(r.x + 1, r.y + 1, 1, r.h - 2).fill(0xb7caf5);
    g.rect(r.x + r.w - 2, r.y + 1, 1, r.h - 2).fill(0xbad1fc);
    const gx = r.x + Math.floor(r.w / 2) - 2;
    for (let gy = r.y + 4; gy + 1 < r.y + r.h - 3; gy += 2) {
      g.rect(gx, gy, 5, 1).fill(0xeef4fe);
    }
  },
  scrollArrow(g, r, dir, state) {
    const s = state === 'hot' ? 'hot' : 'normal';
    drawLunaArrowButton(g, r, dir, state);
    blitAtlasCell(g, arrowAtlasKey(dir, s), r);
  },
  scrollArrowLen(trackW) {
    // A Luna scroll bar always has a square arrow button at each end.
    return trackW;
  },
  scrollBarW(_base) {
    return 17;
  },

  menuBar(g, r) {
    g.rect(r.x, r.y, r.w, r.h).fill(PAL.face);
  },
  menuItem(g, r, state) {
    if (state === 'hot' || state === 'selected') g.rect(r.x, r.y, r.w, r.h).fill(LUNA_ACCENT);
  },

  font(role) {
    if (role === 'caption' || role === 'title') return CAPTION_FONT;
    if (role === 'mono') return CODE_FONT;
    return FONT;
  },
  textColor(role) {
    if (role === 'body') return PAL.text;
    if (role === 'dim') return PAL.textDim;
    if (role === 'inverse') return PAL.titleInverse;
    if (role === 'accent') return LUNA_ACCENT;
    return LUNA_DISABLED_TEXT;
  },
  shadow(role) {
    if (role === 'caption') return { color: CAPTION_SHADOW ?? 0x0a1883, dx: 1, dy: 1 };
    return null;
  },

  cursor: drawLunaCursor,
};
