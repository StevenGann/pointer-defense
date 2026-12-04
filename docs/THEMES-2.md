# THEMES — phase 2a: the chrome vocabulary

Phase 1 proved the palette can be swapped. A palette is not a theme: five recolours of a Windows 95
window still read as Windows 95 in a different colour. This phase gives each theme its own *shape*
language — bevels, rules or box-drawing — its own typeface, and its own window metrics.

Phase 2b (the Mac menu bar at the top of the screen, a frameless DOS screen, XP's gradients and
rounded corners) is a structural change and stays out. Phase 3 is era mechanics. This document is
2a only.

## What exists today, and what it costs

Four drawing surfaces and three kinds of constant:

- **`bevel(g, r, raised, face)`** in `chrome.ts` — one primitive, drawn as a fill plus four 1 px
  lines in `highlight/light/dark/shadow`. Every panel, button, field and control box in the game goes
  through it.
- **`drawWindowChrome(g, rect, opts)`** — a bevel for the frame, a `PAL.title` title bar, three
  bevelled control boxes, glyphs.
- **`drawScrollbar(g, rect, thumbFrac, thumbStart, hovered)`** — a sunken track and a raised thumb.
- **`drawCheckbox`** — a private method on the HUD class; `restore.ts` draws its own; menus use the
  `check` art. Three implementations of one control.

Constants: `TITLE_H` 22, `MENU_H` 22, `STATUS_H` 22, `WINDOW_MARGIN` 24, `CONTROL_BOX_W/H` 16/14,
`TAB_H` 18, `LIST_SCROLL_W` 12, `LIST_HEADER_H` 18 in `chrome.ts`, and `FONT` in `metrics.ts`.

That is a good shape for this: one primitive per surface and a small set of numbers. The work is
making the primitive a dispatch and the numbers per-theme, not rebuilding the chrome.

## The model

`Theme` gains three fields:

```ts
export type ChromeStyle = 'bevel' | 'rule' | 'box';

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
  /** CSS font stack for every Text in the game. */
  font: string;
  /** Which chrome vocabulary this theme draws. */
  chrome: ChromeStyle;
  metrics: ThemeMetrics;
  era?: EraRules;
}
```

Three families share a drawing strategy:

- **`bevel`** — Windows 95, XP and 7. They differ in palette, typeface, metrics and title-bar
  height; the corner language is the same, deliberately. Rounded corners and gradients are 2b.
- **`box`** — MS-DOS. One-pixel single-line frames, no fills, no shadows, monospace, bracketed
  controls.
- **`rule`** — System 7. One-pixel black rules on platinum, pinstriped title bar, close box on the
  left, no arrows anywhere.

## Per-theme values

| | win95 | winxp | win7 | dos | macos7 |
|---|---|---|---|---|---|
| `chrome` | bevel | bevel | bevel | box | rule |
| `font` | `Tahoma, Verdana, Geneva, sans-serif` | `Tahoma, Verdana, Geneva, sans-serif` | `'Segoe UI', Tahoma, sans-serif` | `'Courier New', 'DejaVu Sans Mono', monospace` | `Geneva, 'Helvetica Neue', Helvetica, Arial, sans-serif` |
| `titleH` | 22 | 24 | 26 | 20 | 19 |
| `menuH` | 22 | 22 | 22 | 20 | 22 |
| `statusH` | 22 | 22 | 22 | 20 | 20 |
| `controlBoxW` | 16 | 17 | 18 | 10 | 11 |
| `controlBoxH` | 14 | 15 | 16 | 10 | 11 |
| `tabH` | 18 | 20 | 20 | 18 | 18 |
| `listScrollW` | 12 | 14 | 14 | 12 | 15 |
| `listHeaderH` | 18 | 18 | 18 | 18 | 18 |
| `windowMargin` | 24 | 20 | 16 | 8 | 14 |

The palette grows by one role, `cursor`, because the pointer is art with a white fill and the tint is
what makes it belong: `#ffffff` on 95/XP/7, `#00ff00` on DOS, `#000000` on System 7.

## Wiring: three mutable bindings, one order

`PAL` already works this way; `FONT` and the metrics follow it.

```ts
// metrics.ts
export let FONT = 'Tahoma, Verdana, Geneva, sans-serif';
export function setFontStack(stack: string): void { FONT = stack; clearTextWidthCache(); }

// chrome.ts
export let TITLE_H = 22;  // and the other eight, unchanged in name
export function setMetrics(m: ThemeMetrics): void { /* assign each */ }

export function setTheme(id: ThemeId): void {
  Object.assign(PAL, THEMES[id].colors);
  setFontStack(THEMES[id].font);
  setMetrics(THEMES[id].metrics);
  CHROME = THEMES[id].chrome;
}
```

ESM live bindings mean the ~120 existing reads of `TITLE_H` and the ~50 reads of `FONT` keep working
with no import change. The catch is the same one phase 1 had: **a module-level `const X = TITLE_H` or
`= FONT` captures the value at import and never follows the switch.** Every such capture must be
deleted, and smoke enforces it (assertion 5).

`applyTheme` in `main.ts` gains two steps and a fixed order:

```ts
function applyTheme(id: ThemeId): void {
  if (profile.theme === id) return;
  profile.theme = id;
  saveProfile(profile);
  setTheme(id);                                    // palette, font, metrics first
  layout = computeLayout(app.screen.width / applied, app.screen.height / applied);  // then geometry
  root.scale.set(applied);
  syncViewport();
  helpSession.reclamp(layout);
  rebuildChromeAndView();                          // then draw, with the new numbers
  hud.showNotice(themeLabel(id));
}
```

Without the layout recompute a theme that changes `titleH` draws a title bar over the top of the
board. `applyUiScale` already has exactly this sequence; this is the same one with the scale left
alone.

`textWidth` needs no change: its cache key already includes the family. But the headless estimate
ignores the family, so smoke cannot prove a font took effect by measuring — it must assert the stack
string.
## Drawing rules

### `bevel()` becomes a dispatch

```ts
export function bevel(g: Graphics, r: Rect, raised: boolean, face: number = PAL.face): void {
  if (CHROME === 'box') boxFrame(g, r, raised, face);
  else if (CHROME === 'rule') ruleFrame(g, r, raised, face);
  else classicBevel(g, r, raised, face);   // today's body, moved unchanged
}
```

- **`classicBevel`** is today's function, moved, not edited. Windows 95 must not shift by a pixel.
- **`boxFrame`** — fill `face`, then a 1 px line all the way round: `PAL.light` when raised, `PAL.dark`
  when sunken. No inner line pair, no highlight. On black, raised and sunken differ by brightness
  alone, which is exactly how a DOS program distinguishes a button from a field.
- **`ruleFrame`** — fill `face`, a 1 px outline in `PAL.dark`, and one extra 1 px line: inside the
  top and left when raised (`PAL.highlight`), inside the top and left when sunken (`PAL.shadow`).
  That is System 7's button: an outlined rectangle with a single inner shadow line, no bevel pair.

### `drawWindowChrome`

Switch on `CHROME` after the body is drawn:

- **bevel** — unchanged.
- **box** — frame from `boxFrame`, no title fill. The title is drawn in the top-left in `PAL.text`,
  with a single `PAL.light` rule across the bar under it. Controls are three 8×8 glyphs drawn with
  lines inside the theme's 10×10 hit rects, right-aligned with 4 px between them: `_` a 5 px horizontal line (minimise), `□` a 5×5
  rectangle outline (maximise), `×` two diagonals (close). No boxes around them.
- **rule** — a 1 px `PAL.dark` frame round the window. The title bar is `PAL.highlight` with a 1 px
  `PAL.dark` line every 2 px across the full width; the title sits on a `PAL.face` plate (text width
  + 8 px) so the pinstripes break around it. Close box 11×11 at the **left** with a 1 px frame and a
  3 px horizontal bar inside; zoom box 11×11 at the right with a 1 px frame and a 3×3 square in the
  corner. There is no minimise box.

`computeTitleControls` follows: its return type becomes
`{ minimize: Rect | null; maximize: Rect | null; close: Rect; help?: Rect }`, and every hit test
that reads those fields null-checks. A theme without a minimise control must not have one that can
be clicked.

### Controls

Extract one implementation to `chrome.ts` and make all three callers use it:

```ts
export function drawCheckbox(g: Graphics, r: Rect, checked: boolean, hovered: boolean): void;
```

- **bevel** — 12×12 sunken bevel, the `check` art tinted `PAL.text` when checked.
- **box** — 12×12 one-pixel frame in `PAL.light`; when checked, a solid 6×6 `PAL.highlight` square
  centred inside it (`[■]`, which is what the character grid would give you).
- **rule** — 11×11 one-pixel frame in `PAL.dark`; when checked, a tick drawn as two lines.

Callers: `hud.ts`'s private `drawCheckbox` delegates, `restore.ts` replaces its inline drawing, and
the menus keep the `check` texture with its tint set to `PAL.text`.

### Scrollbars

`drawScrollbar` switches the same way: **bevel** unchanged; **box** a 1 px `PAL.light` track with a
solid `PAL.light` thumb, no bevel and no shadow; **rule** a 1 px `PAL.dark` track with a `PAL.face`
thumb outlined in `PAL.dark` and a 1 px shadow on its right edge.

### Cursor

`drawCursorArrow` and `drawCursorHelp` set `cursor.tint = PAL.cursor`. The art is white, so the tint
multiplies cleanly to black on System 7.

### Titles and the menu bar

The menu bar stays inside the window for all five themes in 2a. A Mac menu bar at the top of the
screen is 2b: it moves where hit-testing happens, and it is not a chrome style.

## Smoke assertions

Above the summary line, in the existing style:

1. Every theme defines `font`, `chrome`, `metrics` and a `cursor` colour; every metric is a positive
   integer and `controlBoxW >= 10`.
2. `setTheme('dos')` makes `TITLE_H === 20` and `FONT` contain `Courier`; `setTheme('win95')` puts
   them back to `22` and `Tahoma`.
3. `computeLayout(1280, 720)` gives the DOS body a different height from the Windows 95 body —
   layout follows the metrics, not just the drawing.
4. `computeTitleControls` for `macos7` puts the close box in the left half of the title bar and has
   no minimise; for `win95` the close box is in the right half.
5. **No module-level capture of a theme value.** Read every file under `src/`, and fail on a line
   matching `^(export )?(const|let) [A-Z_]+ *= *(PAL\.|FONT\b|TITLE_H\b|MENU_H\b|STATUS_H\b|WINDOW_MARGIN\b|CONTROL_BOX_[WH]\b|TAB_H\b|LIST_SCROLL_W\b|LIST_HEADER_H\b)`. The word boundaries matter: `FONT_SIZE` is a fixed type scale, not a theme value, and an unanchored `FONT` prefix flags every use of it. This is the phase-1 bug turned into a test; the rule is worth more than the instances it catches.
6. A theme switch, mid-run, leaves the tick count and the RNG seed unchanged (keep the phase-1
   assertion).

## Definition of done

- All five themes have their own chrome vocabulary, visible at a glance without reading a label.
- Windows 95 is unchanged: a screenshot of the phase-1 build and the 2a build at the same moment of
  the same map differ nowhere.
- Switching mid-run leaves a correctly laid out window — no title bar over the board, no panel
  clipped by a changed status height.
- `npm run build` and `npm run smoke` pass; deploy verified by bundle hash and by a string only 2a
  emits.
- Five screenshots, same run, same moment, plus one of Windows 95 against phase 1.

## What shipped

Two defects were found in review of the first implementation and fixed before it landed. Both are
worth recording because both passed the gate and both were invisible until looked at:

- **System 7 drew white title text on its own white pinstriped bar.** The four secondary windows
  call `drawWindowChrome`, which under `rule` paints a `PAL.highlight` bar with dark pinstripes, and
  then each set its own title text to `PAL.titleInverse` — white under macOS 7. `drawWindowChrome`
  now returns `titleTextColor` with the geometry (the style's answer, not the caller's assumption),
  and the callers take it. The other windows that draw a flat `PAL.title` bar are unaffected,
  because under `rule` that bar is black and white text on it is correct.
- **The shared checkbox quietly changed Windows 95.** The HUD had always drawn the `check` art
  tinted to the text colour inside a sunken bevel; the shared primitive only had a `Graphics`, so it
  substituted a 1 px vector tick, and Restore's "owned" box — a solid accent fill — became a tick as
  well. `CheckboxOptions` carries `check`, `filled` and an optional `mark: Sprite`, and the HUD's
  sprite pool supplies the mark. The vector tick survives only as the fallback for a missing
  texture.

The lesson from phase 1 repeated in a different shape: a shared primitive that cannot express what
its callers used to do will silently redefine one of them.

## Files

- `src/view/chrome.ts` — the dispatch, `boxFrame`/`ruleFrame`, `drawWindowChrome` variants,
  `drawCheckbox`, `drawScrollbar` variants, mutable metrics, `CHROME`.
- `src/view/metrics.ts` — mutable `FONT`, `setFontStack`.
- `src/view/hud.ts`, `src/view/restore.ts`, `src/view/menu.ts` — the shared checkbox.
- `src/main.ts` — `setTheme` order, the layout recompute, `drawCursor*` tint.
- `src/core/save.ts` — nothing; the theme id is already persisted.
- `src/i18n/*` — nothing; the theme names already exist.
- `docs/QUEUE.md` — this item moves to Doing.

## Out of scope, deliberately

Mac menu bar at the top of the screen, XP gradients and rounded corners, a frameless DOS screen, an
80×25 character grid, per-theme sound, per-theme art, and every era mechanic. Each is a real idea and
none is a chrome style.
