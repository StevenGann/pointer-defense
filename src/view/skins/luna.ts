import { Container, Graphics, Rectangle, Text, Texture } from 'pixi.js';
import type { Renderer } from 'pixi.js';
import type { Skin, State } from '../skin.ts';
import {
  CAPTION,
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

/** Scale every channel of a packed RGB colour by `f` (1 = unchanged), clamped to the byte range. */
function lunaScale(c: number, f: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((c >> 16) & 0xff) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((c >> 8) & 0xff) * f)));
  const b = Math.min(255, Math.max(0, Math.round((c & 0xff) * f)));
  return (r << 16) | (g << 8) | b;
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

/** A Luna push button: a 3 px-rounded rectangle filled with a vertical face ramp and a 1 px border. */
function lunaPushButton(g: Graphics, r: Rect, top: number, mid: number, bot: number, border: number): void {
  g.roundRect(r.x, r.y, r.w, r.h, 3).fill(bot);
  fillRamp(g, { x: r.x + 1, y: r.y, w: r.w - 2, h: r.h }, (t) => lunaRamp(top, mid, bot, t));
  g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 3).stroke({ width: 1, color: border });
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
 * The measured Luna caption-button face (docs/THEMES-3.md): a 2 px-rounded rectangle filled with a
 * two-stop vertical ramp, a 1 px border whose top edge is lighter than its foot, a short near-white
 * streak and a pale top rim on the upper-left inner edge, and the lower-right inner edge one step
 * darker than the ramp. The border is drawn *inside* the 21 × 21 rect it is handed.
 */
function lunaCaptionFace(
  g: Graphics,
  r: Rect,
  top: number,
  bot: number,
  borderTop: number,
  borderFoot: number,
  streak: number,
): void {
  // Luna's caption buttons are rounded rectangles, not squares: a 3 px arc on all four corners at
  // 21 px (docs/THEMES-3.md, "Caption buttons, measured"). The face is filled one row at a time so
  // each row carries its own inset - a square ramp painted over a rounded base fills the corners
  // back in, which is why the buttons read as square no matter what radius was asked for.
  const rad = Math.min(3, Math.floor(Math.min(r.w, r.h) / 2));
  const insetAt = (row: number): number => {
    const d = rad - 0.5 - row;
    if (d <= 0) return 0;
    return rad - Math.sqrt(Math.max(0, rad * rad - d * d));
  };
  const h = Math.max(1, r.h);
  for (let y = 0; y < h; y++) {
    const fromTop = y;
    const fromFoot = h - 1 - y;
    const inset = Math.max(
      fromTop < rad ? insetAt(fromTop) : 0,
      fromFoot < rad ? insetAt(fromFoot) : 0,
    );
    const t = h === 1 ? 0 : y / (h - 1);
    g.rect(r.x + inset, r.y + y, Math.max(0, r.w - inset * 2), 1).fill(lunaMix(top, bot, t));
  }
  // The outline follows the same arc, and the foot edge is one step darker than the ramp.
  g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, rad).stroke({ width: 1, color: borderFoot });
  g.moveTo(r.x + rad, r.y + 0.5)
    .lineTo(r.x + r.w - rad, r.y + 0.5)
    .stroke({ width: 1, color: borderTop });
  const spec = Math.max(1, Math.floor(r.h / 3));
  g.rect(r.x + rad - 1, r.y + 2, 1, spec).fill(streak);
  g.rect(r.x + r.w - rad, r.y + 2, 1, r.h - 4).fill(lunaScale(bot, 0.82));
}

/** The white Luna caption glyph (docs/THEMES-3.md): an 8 × 2 minimise bar one pixel below centre,
 *  an 8 × 8 hollow maximise square, and a 9 × 9 close X with two-pixel strokes. */
function lunaCaptionGlyph(g: Graphics, r: Rect, kind: 'min' | 'max' | 'close'): void {
  const cx = r.x + Math.floor(r.w / 2);
  const cy = r.y + Math.floor(r.h / 2);
  if (kind === 'min') {
    g.rect(cx - 4, cy + 1, 8, 2).fill(0xffffff);
  } else if (kind === 'max') {
    g.rect(cx - 4, cy - 4, 8, 8).stroke({ width: 1, color: 0xffffff });
  } else {
    g.moveTo(cx - 4, cy - 4).lineTo(cx + 4, cy + 4).stroke({ width: 2, color: 0xffffff });
    g.moveTo(cx + 4, cy - 4).lineTo(cx - 4, cy + 4).stroke({ width: 2, color: 0xffffff });
  }
}

/** One Luna caption button (21 × 21): the measured blue/red ramp, lightened ~12% when hot, darkened
 *  when pressed (docs/THEMES-3.md). */
function drawLunaCaptionButton(g: Graphics, r: Rect, kind: 'min' | 'max' | 'close', state: State): void {
  const close = kind === 'close';
  let top = close ? 0xdd9680 : 0x82aee3;
  let bot = close ? 0xa12f18 : 0x113a81;
  if (state === 'hot') {
    top = lunaScale(top, 1.12);
    bot = lunaScale(bot, 1.12);
  } else if (state === 'pressed') {
    top = lunaScale(top, 0.55);
    bot = lunaScale(bot, 0.55);
  }
  lunaCaptionFace(g, r, top, bot, close ? 0x9e4632 : 0x004e9d, close ? 0x7a2822 : 0x0e377f, close ? 0xffd8cc : 0xe8f4ff);
  lunaCaptionGlyph(g, r, kind);
}

/**
 * The colours the caption-button art needs, as CSS hex. The SVG files in `public/art/chrome/xp/` carry
 * these as `{{faceTop}}`, `{{rimFoot}}` and so on, so one file per kind and state serves every palette
 * and the hot/pressed ramps stay computed here rather than baked into nine copies of a drawing.
 */
export function captionButtonTokens(
  kind: 'min' | 'max' | 'close',
  state: 'normal' | 'hot' | 'pressed' | 'disabled',
): Record<string, string> {
  const close = kind === 'close';
  let top = close ? 0xdd9680 : 0x82aee3;
  let bot = close ? 0xa12f18 : 0x113a81;
  if (state === 'hot') {
    top = lunaScale(top, 1.12);
    bot = lunaScale(bot, 1.12);
  } else if (state === 'pressed' || state === 'disabled') {
    top = lunaScale(top, 0.55);
    bot = lunaScale(bot, 0.55);
  }
  const hex = (c: number): string => '#' + c.toString(16).padStart(6, '0');
  return {
    faceTop: hex(top),
    faceMid: hex(lunaMix(top, bot, 0.42)),
    faceFoot: hex(bot),
    rimTop: hex(close ? 0x9e4632 : 0x004e9d),
    rimFoot: hex(close ? 0x7a2822 : 0x0e377f),
    streak: hex(close ? 0xffd8cc : 0xe8f4ff),
    glyph: hex(0xffffff),
  };
}

/** The five-pixel face frame below the caption: lighter on the left, darker right and bottom. */
function lunaWindowFrame(g: Graphics, r: Rect): void {
  g.rect(r.x, r.y + TITLE_H, 5, r.h - TITLE_H - 5).fill(PAL.light);
  g.rect(r.x + r.w - 5, r.y + TITLE_H, 5, r.h - TITLE_H - 5).fill(PAL.shadow);
  g.rect(r.x, r.y + r.h - 5, r.w, 5).fill(PAL.shadow);

  // The outline. Without it the window has no edge at all: the frame colour meets the desktop
  // directly, which is what makes a drawn window read as a rectangle painted on the wallpaper
  // instead of something sitting on top of it. One pixel of warm grey all the way round the client
  // frame, plus a 1px white highlight just inside the top and left - the same etched pair the
  // separators and the status bar use.
  g.rect(r.x, r.y + TITLE_H, 1, r.h - TITLE_H).fill(PAL.shadow);
  g.rect(r.x + r.w - 1, r.y + TITLE_H, 1, r.h - TITLE_H).fill(PAL.shadow);
  g.rect(r.x, r.y + r.h - 1, r.w, 1).fill(PAL.shadow);
  g.rect(r.x + 1, r.y + TITLE_H + 1, 1, r.h - TITLE_H - 3).fill(0xffffff);
  g.rect(r.x + 2, r.y + TITLE_H, r.w - 4, 1).fill(0xffffff);
  // The bottom edge needs a darker line than the five pixels of shadow above it, or the frame ends
  // in the same colour it is made of and the window looks like it stops in mid-air.
  g.rect(r.x, r.y + r.h - 1, r.w, 1).fill(PAL.dark);
}

/** The Luna caption: the three-stop gradient as one-pixel rows across `r.h`, with the top corners
 *  rounded over five rows by painting the clipped corner pixels with `PAL.desktop` (docs/THEMES-3.md). */
function lunaCaption(g: Graphics, r: Rect): void {
  const cap = CAPTION ?? { top: 0x0055e5, peak: 0x026afe, foot: 0x0043cf, peakAt: 0.66 };
  const h = Math.max(1, r.h);
  const last = Math.max(1, h - 1);
  for (let y = 0; y < h; y++) {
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

/** Luna: a five-pixel frame, a gradient caption with rounded corners, and glossy caption buttons. */
export function drawLunaWindowChrome(g: Graphics, rect: Rect, _opts: WindowChromeOpts): WindowChromeGeom {
  const geom = computeLunaWindowChromeGeom(rect);
  lunaWindowFrame(g, rect);
  lunaCaption(g, { x: rect.x, y: rect.y, w: rect.w, h: TITLE_H });

  const boxes: [Rect | null, 'min' | 'max' | 'close'][] = [
    [geom.minimize, 'min'],
    [geom.maximize, 'max'],
    [geom.close, 'close'],
  ];
  for (const [r, kind] of boxes) {
    if (!r) continue;
    lunaSkin.captionButton(g, r, kind, 'normal');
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

function drawLunaTab(g: Graphics, r: Rect, selected: boolean): void {
  if (selected) {
    g.roundRect(r.x, r.y, r.w, r.h, 3).fill(0xfcfcfe);
  } else {
    g.roundRect(r.x, r.y, r.w, r.h, 3).fill(0xecebe5);
    fillRamp(g, { x: r.x + 1, y: r.y, w: r.w - 2, h: r.h }, lunaTabColor, 3);
  }
  g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 3).stroke({ width: 1, color: LUNA_SHADOW });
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

/** A Luna scrollbar arrow: the push-button face with a dark triangle glyph (docs/THEMES-3.md). */
function drawLunaArrowButton(g: Graphics, r: Rect, dir: 'up' | 'down' | 'left' | 'right', state: State): void {
  lunaSkin.push(g, r, state);
  const cx = r.x + Math.floor(r.w / 2);
  const cy = r.y + Math.floor(r.h / 2);
  const color = PAL.text;
  if (dir === 'up') g.poly([cx, cy - 3, cx - 4, cy + 2, cx + 4, cy + 2]).fill(color);
  else if (dir === 'down') g.poly([cx, cy + 3, cx - 4, cy - 2, cx + 4, cy - 2]).fill(color);
  else if (dir === 'left') g.poly([cx - 3, cy, cx + 2, cy - 4, cx + 2, cy + 4]).fill(color);
  else g.poly([cx + 3, cy, cx - 2, cy - 4, cx - 2, cy + 4]).fill(color);
}

/** The green check tick, drawn into a 13 × 13 well (docs/THEMES-3.md). */
function drawLunaTick(g: Graphics, r: Rect): void {
  g.moveTo(r.x + 2, r.y + 6).lineTo(r.x + 5, r.y + 9).lineTo(r.x + 10, r.y + 3).stroke({ width: 2, color: LUNA_TICK });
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
      drawLunaTab(g, r, state === 'selected');
      return;
    }
    lunaSkin.push(g, r, state === undefined ? (face === 'sunken' ? 'pressed' : 'normal') : state);
  },

  push(g, r, state) {
    if (state === 'disabled') {
      lunaDisabledButton(g, r);
      return;
    }
    const pressed = state === 'pressed' || state === 'selected';
    const top = pressed ? 0xd1ccc1 : 0xfcfcfb;
    const bot = pressed ? 0xf2f1ee : 0xecebe6;
    const mid = pressed ? lunaMix(top, bot, 0.5) : 0xf3f3ef;
    lunaPushButton(g, r, top, mid, bot, LUNA_BUTTON_BORDER);
    if (state === 'hot' || state === 'focused') lunaHoverRing(g, r);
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
    g.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 4).stroke({ width: 1, color: LUNA_SHADOW });
  },
  header: drawLunaHeader,
  tab(g, r, state) {
    drawLunaTab(g, r, state === 'selected');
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
    g.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1).stroke({ width: 1, color: LUNA_FIELD_BORDER });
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
    g.circle(cx, cy, radius).stroke({ width: 1, color: LUNA_FIELD_BORDER });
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
