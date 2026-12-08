import type { Graphics } from 'pixi.js';
import type { Rect, ThemeId } from './chrome.ts';

/**
 * The skin layer (docs/THEMES-4.md).
 *
 * An era is a renderer, not a palette and not a handful of chrome branches. Every code-drawn surface
 * in `src/view/` calls a `Skin` primitive. No view file draws chrome, a border, a bevel, a field, a
 * glyph or a focus ring itself; the calling code says *what* a thing is and the era decides *how a
 * thing can be drawn at all*.
 *
 * Colour stays in `PAL` — a skin reads it, it does not own it. The *method* is the skin's job.
 */

/** Interaction state, shared by every control the skin draws. */
export type State = 'normal' | 'hot' | 'pressed' | 'disabled' | 'selected' | 'focused';

/** The kind of surface a `surface` call names. `sunken` with no state is a readout well; `group`
 *  is a titled box of related rows. The bevel eras draw both as the same sunken well. */
export type Face = 'raised' | 'sunken' | 'group' | 'field' | 'flat' | 'header' | 'tab' | 'none';

export interface Skin {
  readonly id: ThemeId;

  /**
   * The window inset in pixels: how far inside the window rect the caption, menu bar and client area
   * stack (docs/THEMES-4.md "Layout"). Luna paints a 5 px frame, the classic bevel draws on the
   * window edge itself, so it is 0.
   */
  readonly inset: number;

  /** The weight of caption text. Absent means the weight the caller gave its `Text` (bold). Aero
   *  captions are regular weight (docs/THEMES-5.md). */
  readonly captionWeight?: 'normal' | 'bold';

  // window
  frame(g: Graphics, r: Rect, active: boolean): void;
  caption(g: Graphics, r: Rect, title: string, active: boolean): void;
  captionButton(g: Graphics, r: Rect, kind: 'min' | 'max' | 'close', state: State): void;

  // surfaces
  surface(g: Graphics, r: Rect, face: Face, state?: State): void;

  // controls
  push(g: Graphics, r: Rect, state: State): void;
  field(g: Graphics, r: Rect, state?: State): void;
  panel(g: Graphics, r: Rect): void;
  group(g: Graphics, r: Rect): void;
  header(g: Graphics, r: Rect, state?: State): void;
  tab(g: Graphics, r: Rect, state: State): void;
  separator(g: Graphics, x: number, y: number, w: number, vertical?: boolean): void;

  // marks
  checkbox(g: Graphics, r: Rect, opts: { check?: boolean; filled?: boolean; state?: State }): void;
  radio(g: Graphics, r: Rect, on: boolean, state?: State): void;
  focusRing(g: Graphics, r: Rect): void;
  selection(g: Graphics, r: Rect): void;

  // scrolling
  scrollTrack(g: Graphics, r: Rect): void;
  scrollThumb(g: Graphics, r: Rect, state: State): void;
  scrollArrow(g: Graphics, r: Rect, dir: 'up' | 'down' | 'left' | 'right', state: State): void;
  /** The length of the arrow button at each end of a scroll track `trackW` wide; 0 when the era's
   *  plain scroll bars have none. Layout and hit-testing read it, so the thumb travels between them. */
  scrollArrowLen(trackW: number): number;
  /** The width of a plain scroll bar that the layout drew `base` px wide. Luna's is always 17 px;
   *  the bevel eras keep the width they were given. */
  scrollBarW(base: number): number;

  // menus
  menuBar(g: Graphics, r: Rect): void;
  menuItem(g: Graphics, r: Rect, state: State): void;
  /** The dropdown panel itself. Luna draws a white plate inside a 1 px #ACA899 rule; the bevel
   *  styles raise a surface. It is not a field: a field's blue #7F9DB9 border belongs to editable
   *  text, and a menu is not editable (docs/THEMES-3.md). */
  menuPanel(g: Graphics, r: Rect): void;

  // type
  font(role: 'body' | 'caption' | 'title' | 'mono' | 'small'): string;
  textColor(role: 'body' | 'dim' | 'inverse' | 'accent' | 'disabled'): number;
  /** The colour of caption text, when it is not the `inverse` text colour. Aero's caption is black on
   *  glass while its selected rows and hot menu words are white (docs/THEMES-5.md). */
  captionTextColor?(): number;
  /** The shadow behind text. `blur` is the blur radius in px; absent means a hard offset copy. A zero
   *  offset with a blur is a glow. */
  shadow(role: 'caption' | 'body'): { color: number; dx: number; dy: number; blur?: number } | null;

  // pointer
  cursor(kind: 'default' | 'point' | 'help', g: Graphics, x: number, y: number): void;
}
