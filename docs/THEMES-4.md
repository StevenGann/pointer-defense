# THEMES — the skin layer

An era is not a palette and not a handful of chrome branches. It is a **renderer**: it decides how
every non-SVG pixel of the interface comes out. Windows 95 bevels four greys against the light; XP
paints a specular band over a saturated ramp and rounds the corners; System 7 lays a one-pixel rule
and dithers its grey to 50%; DOS has no pixels at all, it has characters in a cell grid.

Phase 2a and the XP pass both failed in the same way: they changed the *window* and left the
scrollbars, checkboxes, text wells and half the dialogs on the Windows 95 path. That is not a bug in
those passes, it is a bug in the architecture — there is no single place that every surface goes
through, so "convert the theme" means "find every drawing call", and nobody finds every call.

This document fixes the architecture first and the XP theme second.

## The rule

**Every code-drawn surface in `src/view/` calls a `Skin` primitive. No view file draws chrome, a
border, a bevel, a field, a glyph or a focus ring itself.**

`public/art/` is untouched. Board tiles, walls, enemies, towers, projectiles and icons are SVG: colour
and pixels belong to the file. The rule is about the things code draws, which is precisely the set of
things an era has an opinion about.

## The interface

```ts
// src/view/skin.ts
export type State = 'normal' | 'hot' | 'pressed' | 'disabled' | 'selected' | 'focused';
export type Face  = 'raised' | 'sunken' | 'field' | 'flat' | 'header' | 'tab' | 'none';

export interface Skin {
  readonly id: ThemeId;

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

  // menus
  menuBar(g: Graphics, r: Rect): void;
  menuItem(g: Graphics, r: Rect, state: State): void;

  // type
  font(role: 'body' | 'caption' | 'title' | 'mono' | 'small'): string;
  textColor(role: 'body' | 'dim' | 'inverse' | 'accent' | 'disabled'): number;
  shadow(role: 'caption' | 'body'): { color: number; dx: number; dy: number } | null;

  // pointer
  cursor(kind: 'default' | 'point' | 'help', g: Graphics, x: number, y: number): void;
}
```

Colour stays in `PAL` — a skin reads it, it does not own it. The *method* is the skin's job.

## The five renderers, by method

- **`bevel95`** — four greys, 2 px, light top-left, dark bottom-right, no rounding, no gradient
  anywhere. The existing drawing code, moved. Must be pixel-identical to today.
- **`luna`** — six banded steps borrowed from a ramp helper, 3 px rounding on every raised thing, 5 px
  frame lighter on the left, three-stop caption, 21 px caption buttons, amber hover ring with the
  face unmoved, fields as a single `#7F9DB9` pixel on white, green check marks.
- **`aero7`** — one-pixel borders with a bright inner line, a glass band across the top 40% of every
  raised surface, a soft shadow under the caption, no hard black. Rounder (6 px).
- **`dos`** — a character grid, not geometry: `┌─┐│└┘`, `█` fills, `▒` for disabled, double lines for
  a focused window, inverse video for selection, 80×25 proportions, a block cursor. Nothing is
  anti-aliased and nothing is rounded.
- **`rule`** (System 7) — one-pixel rules, a pinstriped caption, a 50% checkerboard for grey, a close
  box on the left, and the menu bar at the top of the screen rather than inside the window.

Two of these are not "the same drawing with different numbers". DOS is a text renderer; System 7 is a
1-bit renderer. That is the point of the interface: the calling code says *what* a thing is, and the
era decides *how a thing can be drawn at all*.

## Migration

1. Write `skin.ts` and `bevel95.ts` by moving the current code, verbatim, so Windows 95 does not move
   by a pixel. Prove it with the screenshot diff before going further.
2. Move `luna` behind the interface, and finish it: scrollbars, checkboxes, wells, and **every window
   that paints its own title band** — records, achievements, the confirm dialog, the map library, the
   editor, the ad popup. There is exactly one right answer for a caption and it lives in the skin.
3. Convert `rule` and `box` to the interface. System 7 keeps its top-of-screen menu bar; that move
   needs hit-testing to follow, and it is part of this pass, not a later one.
4. Delete the old branch points in the view files. A `CHROME === 'luna'` outside `src/view/skins/` is
   a failed migration.

## Layout

The skin may declare a window inset — XP's 5 px frame, DOS's single character cell, System 7's one
pixel. `computeLayout` reads it, so the caption, menu bar and client area stack correctly instead of
the menu bar overlapping the frame as it does now.

## Smoke assertions

1. Every `Skin` member is implemented by every skin (a runtime table, not a type check alone).
2. Source scan: no file under `src/view/` outside `src/view/skins/` contains `roundRect`, `bevel(`,
   `fillRoundedRect`, or a raw border-colour literal. This is the assertion that keeps the migration
   from rotting the way phase 1 and 2a did.
3. Windows 95 screenshot diff is zero pixels on map and run screens.
4. `setTheme` swaps the skin object and the layout inset together, and the nine metric constants
   follow.

## Definition of done

Five themes, five screens (menu, map, run, help, a dialog) — twenty-five screenshots with no Windows
95 artifact surviving in any non-95 theme, and no era's characteristic method missing. Windows 95
unchanged. Build, smoke, deploy.
