# THEMES — XP, properly

The Windows XP theme currently recolours a Windows 95 window blue. It does that because phase 1 only
had a palette, and phase 2a gave it a font and a title height. Neither touched the things that make
Luna recognisable: the caption is a *gradient with a specular band*, the window's top corners are
round, the caption buttons are 21 px glossy lozenges in blue and red, and a button's identity is a
rounded rectangle with an amber hover ring rather than a bevel.

This document is the contract for making XP look like XP, and nothing else. One theme at a time.

## Where the numbers come from

The primary source is `luna.msstyles` from Windows XP Professional SP3 (5.1.2600.5512) — its INI
sections and 558 lossless bitmaps, as catalogued by the libwinui Luna reference. The 2001 *Windows XP
Visual Guidelines* corroborate the type and the colour semantics, and WPF's
`PresentationFramework.Luna` corroborates the geometries. Where the shipped style and a later
reconstruction disagree, the style wins; where the style declares nothing (the two-dimensional
gloss on the caption buttons), that is stated as an approximation rather than passed off as a
measurement.

Three facts worth carrying into the implementation because they are the commonly-wrong ones:

- **The hover ring is amber, and the button face does not change.** `#FFF0CF → #FDD98C → #F8B330 →
  #E59700`, 2 px, inset 2. Reproductions that lighten the whole button are wrong.
- **The caption gradient is not two stops.** It rises from `#0055E5` to a peak of `#026AFE` about
  two thirds of the way down, then falls to `#0043CF`. A linear two-stop ramp reads flat and is the
  single biggest tell.
- **Luna's dark shadow is not black.** It is `#716F64`, a warm grey that belongs to the face. Our
  current XP theme uses `#000000` and that alone makes every border read as Windows 95.

## The gap, as it stands

| Role | Our `winxp` today | Luna Blue |
|---|---|---|
| `desktop` | `#3a6ea5` | `#004E98` |
| `face` | `#ece9d8` | `#ECE9D8` |
| `light` | `#ffffff` | `#F1EFE2` |
| `shadow` | `#a0a0a0` | `#ACA899` |
| `dark` | `#000000` | `#716F64` |
| `textDim` | `#7a7a7a` | `#ACA899` (system) / `#A1A192` (disabled control) |
| `title` | `#0054e3` flat | gradient `#0055E5 → #026AFE → #0043CF` |
| `accent` | `#0054e3` | `#316AC5` |
| `titleH` | 24 | 25 |
| caption box | 17 × 15 bevel | 21 × 21 glossy, 4 px inset, 3 px gaps |
| caption font | Tahoma bold | Trebuchet MS Bold 10 pt |
| frame | 2 px bevel | 5 px painted, darker on the right |

## Model changes

Two fields, one new chrome style.

```ts
export interface Theme {
  // ...existing
  /** A second face for the caption. Falls back to `font` when absent. */
  captionFont?: string;
  /** The caption's three stops when the style paints a gradient. */
  caption?: { top: number; peak: number; foot: number; peakAt: number };
  /** 1,1 offset colour behind the caption text. */
  captionShadow?: number;
}

export type ChromeStyle = 'bevel' | 'rule' | 'box' | 'luna';
```

XP keeps `chrome: 'luna'`. Windows 7 will want its own later; Windows 95 stays on `bevel`.

## Drawing the Luna window

**Frame.** *Superseded: the frame is blue, not face-coloured. See "Corrected against XP.css".*
Five pixels of face-coloured frame around the client, drawn as edge strips: the left strip
one step lighter than the right, because Luna's light comes from the upper left. That asymmetry is
most of why a flat rectangle reads wrong.

**Top corners.** Rounded, five rows. Draw the frame and caption inside a clip that removes the corner
pixels — row `y` insets `x` by `5 - y` on both sides for the first five rows. A window of this game's
size sits on a flat desktop colour, so painting the corner pixels with `PAL.desktop` is equivalent
and simpler than a mask.

**Caption.** Fill with the three-stop gradient across `titleH` (25 px): `#0055E5` at row 0, `#026AFE`
at 66%, `#0043CF` at the last row. In Pixi this is 25 one-pixel rows, which is cheap and exact — do
not build a texture per theme switch.

Caption text: `captionFont` (Trebuchet MS Bold 13 px), white, with a 1,1 shadow in `#0A1883` drawn as
the same string offset by one pixel before the white one.

**Caption buttons.** 21 × 21, 3 px gaps, 4 px from the right edge of the caption, rounded to 3 px.
Glyphs are white, 9 px, centred: a horizontal bar, a square, an X. Close sits rightmost.

The faces are painted art in the style and it does not declare their shading, so these are fitted
values to be corrected against a reference by eye:

| Button | Normal | Hot | Pressed |
|---|---|---|---|
| Minimise, Maximise | `#93BDEA → #2B62C4 → #123E8C` | lighten each stop ~12% | `#1B3E7A → #0F2A5C` |
| Close | `#E0A18C → #C5452B → #9C2B15` | lighten each stop ~12% | `#8E2413 → #6B1A0D` |

Each carries a 1 px border one step darker than its foot, and a 1 px light line along the top third
of its left edge as the specular.

**Push buttons and fields.** A Luna button is a 3 px-rounded rectangle, not a bevel:

- face `#FCFCFB → #F3F3EF → #ECEBE6`, border `#003C74`, radius 3
- hot: face unchanged, plus the amber ring above at 2 px inset 2
- pressed: `#D1CCC1` at the top falling to `#F2F1EE`, no ring
- disabled: `#F5F4EA`, border `#C9C7BA`, text `#A1A192`

Fields (list panels, the map list, text wells) become a single 1 px `#7F9DB9` border on white. Luna
has no sunken bevel on a field at all — that is the difference between 95 and XP in one control.

**Menus.** Bar on `#ECE9D8`; the dropdown is white with a 1 px `#ACA899` border, and the hover row is
`#316AC5` with white text. No bevels.

**Selection.** `#316AC5` everywhere the game marks a selected row, tile or tab.

## What this changes outside the chrome

`bevel()` gains a fourth branch, and the branch is not a frame — it is a rounded rectangle with a
ramp. Callers that pass `face` keep working; callers that rely on a 2 px bevel for a *field* have to
be told apart from callers that want a *button*. Concretely: `board.ts`'s sunken board well, the HUD
status panes and the map-list frame are fields and become 1 px `#7F9DB9`; everything that is a button
becomes the rounded ramp above.

That distinction needs a small API change: `bevel(g, r, raised, face)` becomes
`frame(g, r, kind, face)` with `kind: 'raised' | 'sunken' | 'field'`. Leave `bevel` as a thin wrapper
so phase 2a's three styles keep their call sites, and let `luna` read `kind`.

## Type

`captionFont: "'Trebuchet MS', Tahoma, sans-serif"` at 13 px bold. Body stays Tahoma. Trebuchet MS is
not on every Linux box, so the fallback chain matters and the screenshot pass has to confirm what
actually rendered — if it falls back to Tahoma the caption loses a good part of the era.

## Metrics

`titleH` 25, `controlBoxW/H` 21/21, `menuH` 22, `statusH` 22, `tabH` 20, `listScrollW` 17 (Luna's
scroll bar is 17 px), `listHeaderH` 18, `windowMargin` 20.

## Smoke assertions

1. `THEMES.winxp.chrome === 'luna'`, `caption` has all four fields, `captionFont` is set.
2. `setTheme('winxp')` sets `TITLE_H === 25` and `CONTROL_BOX_W === 21`, and `setTheme('win95')`
   restores 22 and 16.
3. The caption gradient function returns the three declared stops at 0, `peakAt` and 1, and is
   monotone between them.
4. `frameKind` classification: the board well, the status panes and the map list resolve to `field`;
   a HUD tower button resolves to `raised`.
5. Windows 95 and System 7 render exactly as they do today — the existing screenshot diff is the
   test, not an assertion.

## Definition of done

- A screenshot of XP beside a reference Luna window at the same window size, and the differences
  named rather than glossed.
- Windows 95 and System 7 unchanged by the refactor.
- The amber hover ring fires on the caption buttons and on HUD buttons, with the face staying put.
- Build, smoke, deploy verified.

## Out of scope

The taskbar, the Start button, notification area, icons, sounds, and the nine-grid fidelity of the
original bitmaps. XP's *layout* rules (dialog units, 7 DLU margins) are also out: this is a look, and
the game's layout is its own.

## Material: soft plastic, and the courage to mean it

Microsoft's four adjectives for Luna were *fresh, desirable, colorful, simple*. The result was called
plastic, and Fisher-Price, and Playskool, and it was — deliberately. The mistake a modern
reproduction makes is to tidy it up: mute the blue, drop the specular, keep one gradient where the
original had three. A tasteful Luna is not Luna. The target is the version people made fun of.

Concretely, what "plastic" means in the drawing code:

- **Every raised surface carries a specular band, not just a ramp.** A push button runs
  `#FCFCFB → #F3F3EF → #ECEBE6` with the lighter part occupying the top third and a three-pixel
  darkening down the right edge as its inner shadow. A tab runs
  `#FFFFFF → #FAFAF9 (26%) → #F0F0EA (95%) → #ECEBE5`, with the selected tab flattening to `#FCFCFE`.
  A scrollbar thumb, a column header and a check well all get the same treatment: light at the top,
  a hard line at the foot, and never a flat fill.
- **Hue carries state, and the hues are saturated.** Blue `#316AC5` / `#0054E3` / `#026AFE` for
  neutral and focus, green `#21A121` for affirmative marks, red `#C5452B` for close, amber
  `#F8B330` for hot. Nothing is desaturated "for legibility". The 2001 guidelines scope the
  red/amber meaning to navigation buttons; this game's chrome uses the same hues as decoration and
  state, which is what a period application did.
- **Nothing is pure black.** `#716F64` is the darkest chrome grey, `#ACA899` the shadow, `#F1EFE2`
  the light. Pure black anywhere instantly reads as Windows 95 or 3.1.
- **Round every corner that is not a field.** Buttons 3 px, caption buttons 3 px, tab tops 3 px,
  group boxes 4 px. Fields stay square with a single `#7F9DB9` pixel — the one place Luna is austere.
- **Check marks are green.** `#21A121` tick (pressed `#1C861A`), a 5 px green sphere for a radio, and
  the box well is a 45° diagonal `#DCDCD7 → #FFFFFF`. Our current tick uses the text colour, which is
  a Windows 95 habit.
- **Disabled is flat, not embossed.** `#F5F4EA` face, `#C9C7BA` border, `#A1A192` text, one flat
  recolour with no bevel at all.
- **Text shadows only on captions** — the 1,1 `#0A1883` offset behind white caption text, and on the
  Start panel, which this game does not draw.

If a screenshot of the result looks restrained next to a real XP window, it is wrong, and the fix is
more contrast in the ramps rather than less.

## From XP.css, the values worth stealing

XP.css is a fork of 98.css. An earlier version of this section said its title bar was still the
classic one and that it was no reference for the caption. That was wrong: `themes/XP/_window.scss`
on the main branch carries a full Luna caption gradient and the blue window frame, and
`_buttons.scss` carries a Luna push button. See "Corrected against XP.css" at the end of this
document. The client-area numbers below were taken from it verbatim.

**The scrollbar** — the most visible thing still wrong in our XP theme:

- 17 px wide, 17 px arrow buttons, `#dfdfdf` corner block.
- Track `#f4f3ee` with a 1 px `#eeede5` edge down each side — light, not white with a dark bevel.
- Thumb `#c8d6fb`, 1 px white border, **2 px corner radius**, `inset -3px 0 #bad1fc` and
  `inset 1px 1px #b7caf5`, with a grip pattern of `#eef4fe` lines every two pixels down the middle.
  A pale blue rounded thumb with a light grip is the single most recognisable Luna client-area
  detail, and no bevel appears anywhere in it.

**Borders and panels**

- Group box, tab panel and field borders are `#919b9c`, not `#ACA899`. The warm grey is for
  separators and shadow lines only.
- A tab panel's surface is `linear-gradient(180deg, #fcfcfe, #f4f3ee)` — a two-stop vertical ramp,
  lighter at the top, and it sits *inside* the border rather than under it.
- A selected tab takes the face colour `#ECE9D8` and rides one pixel up and two pixels out of the
  strip, which is what makes a tab look attached to its panel rather than pasted on it.

**Controls**

- A push button is 75 × 23 with 12 px of horizontal padding at default size — ours are sized by the
  game's layout, so take the ratio, not the number.
- Focus is a 1 px dotted rectangle inset 4 px inside a button, and inset 2 px inside a list row.
- A radio is a 12 px ring with a 5 px dot; a checkbox well is 13 px square with the mark inset 1 px.

If these disagree with anything earlier in this document, these win: they are measured off a
working implementation rather than fitted by eye.

## Caption buttons, measured

Measured against a 2.1× crop of a pixel-accurate Luna window (44 px buttons ⇒ 21 px native), and
against our own render, which is where the difference shows.

**Our buttons are square in code and squashed in pixels.** `metrics.controlBoxW/H` is 21 in the theme
and the drawn box is 21 × 17 — the caption's inner height clamps it. That single fact is why they read
as rectangles rather than buttons, and it is the first thing to fix: 21 × 21, vertically centred in
the 25 px caption, two pixels of blue above and below.

**The box**

- 21 × 21 including a 1 px border; **2 px corner radius**, not 3.
- Blue buttons: top edge `#004E9D`, ramp `#82AEE3 → #113A81` over the interior, bottom edge `#0E377F`.
- Close: top edge `#9E4632`, ramp `#DD9680 → #A12F18`, bottom edge `#7A2822`.
- Two pixels of caption blue between adjacent buttons, and four pixels from the caption's right edge.
- No centred gloss. The highlight is a **short near-white streak on the upper-left inner edge**
  (`#E8F4FF` blue, `#FFD8CC` close), three or four pixels long, plus a one-pixel pale top rim. The
  lower-right inner edge is one step darker than the ramp at that height.

**The glyphs**, white, centred, on the button's own centre line:

- Minimise: a solid bar **8 × 2**, sitting one pixel below centre.
- Maximise: a hollow square **8 × 8**, one-pixel stroke, button colour showing through the middle.
- Close: an X **9 × 9**, **two-pixel** strokes. Our current X is drawn at one pixel and reads thin
  next to the reference.

**What this means for the skin API.** `captionButton(g, r, kind, state)` receives a rect that is
already 21 × 21 with the whole button inside it; the skin draws the border inside that rect and knows
nothing about the caption height. The clamp belongs in layout, where it can be fixed once.

## Why the glyphs were aliased, and what it was not

Three passes tried to antialias the caption buttons by baking them into a texture: a `RenderTexture`
filled with `renderer.render({container, target})`, then a `Texture.from(canvas)` over a 2D canvas, then
`renderer.generateTexture` over a supersampled `Graphics`. Two of the three baked blank cells, and
because the buttons had been routed through the texture they disappeared from the window entirely while
build and smoke stayed green.

The actual cause was one line in `app.init`: **`antialias: false`**. Every vector edge in the game -
Luna's 2 px button corners, the 3 px push-button radius, the caption's rounded top, the close X's
diagonals, the checkbox tick, the scroll arrows - was rasterised without multisampling, and no amount of
texture work was ever going to fix a renderer that had been told not to blend.

Turning it on is the whole fix. The lesson is the one the atlas work kept obscuring: when a shape looks
wrong, check how the renderer is configured before changing how the shape is drawn.

Cost: Windows 95 now differs from the pre-MSAA build by 642 pixels of 921,600, every one of them inside
the map thumbnails' dotted route lines. The chrome is unchanged, which is what the pixel-identical
guard existed to protect.

### Why the bakes were blank

Worth recording, because two passes died on it: `renderer.generateTexture` **overrides the root
transform of the object it bakes**. A `Graphics` drawn at 84 × 84 is rendered at 21 × 21 when its own
scale carries the supersampling factor, so the cell comes out blank at the target resolution. The scale
has to sit on a child node with the target as the root. With that corrected, a per-cell bake returns
real pixels and `extract.pixels()` can prove it before anything is blitted.

None of this was needed in the end - `antialias: false` was the real fault - but the transform rule is
the reason the atlas looked like a haunted texture rather than a code bug.

## Corrected against XP.css

Source: XP.css main branch, `themes/XP/_window.scss`, `_buttons.scss`, `_forms.scss`, `_tabs.scss`,
`_groupbox.scss` and `themes/XP/icon/*.svg` (https://github.com/botoxparty/XP.css/tree/main/themes/XP).
XP.css is a reconstruction, not `luna.msstyles`. Where this section disagrees with an earlier one,
this section is what the code in `src/view/skins/luna.ts` now does. All lengths are px.

| Surface | Before | Now |
|---|---|---|
| Window frame | Cream left, grey right and foot, grey outline | Three 1 px blue rings. Top and left `#0831D9`, `#166AEE`, `#0855DD`. Right and foot `#00138C`, `#001EA0`, `#003BDA`. Two px of face between the blue and the client |
| Caption gradient | `#0055E5`, `#026AFE` at 66%, `#0043CF` | `#0997FF` 0%, `#0053EE` 8%, `#0050EE` 40%, `#0066FF` 88-93%, `#005BFF` 95%, `#003DD7` 96-100% |
| Top corners | 45° chamfer over 5 rows, painted in the desktop colour | 8 px arc, corners left unpainted |
| Push button face | `#FCFCFB`, `#F3F3EF`, `#ECEBE6` | `#FFFFFF`, `#ECEBE5` at 86%, `#D8D0C4` at 100% |
| Push button pressed | `#D1CCC1` to `#F2F1EE` | `#CDCAC3`, `#E3E3DB` at 8%, `#E5E5DE` at 94%, `#F2F2F1` |
| Hover ring | Four strokes at insets 2 to 5 | 2 px directly inside the border: `#FFF0CF`, `#FDD889`, `#FBC761`, `#E5A01A` |
| Focus ring on a button | Amber | Blue: `#CEE7FF`, `#98B8EA`, `#BCD4F6`, `#89ADE4` |
| Checkbox and radio border | `#7F9DB9` | `#1D5281`. Hot checkbox: 2 px inset, `#FEDF9C` top-left, `#F8B636` bottom-right |
| Check mark | 2 px stroke, `#21A121` | The 11 × 11 pixel mark from `checkmark.svg`, `#22A122` |
| Tab | Border `#ACA899`, selected flat | Border `#91A7B4`, selected `#919B9C`. Selected and hot: `#E68B2C` top edge over 2 rows of `#FFC73C` |
| Group box border | `#ACA899` | `#D0D0BF` |
| Scroll arrow | Cream push button, black triangle | Pale blue button, white edge, `#4D6185` chevron. The face colour `#C8D6FB` is taken from the thumb, not read from the arrow file |

The `caption` field of the `winxp` theme and `lunaCaptionColor` are still present and still tested.
The caption is no longer drawn from them: it is drawn from `LUNA_CAPTION_STOPS`.

### Caption buttons

`close.svg`, `maximize.svg` and `minimize.svg` are 21 × 21 pixel drawings. They differ from the
section "Caption buttons, measured" above, and the code and the nine files in
`public/art/chrome/xp/` now follow them:

- The outline is **white**, 1 px, with each corner pixel removed. It is not a dark rim.
- The face is lit from the **upper left** and darkens with distance from the pixel at (3,3). It is
  not a vertical ramp. Blue: `#9AB7FA` at (3,3), `#3B77F5` at (10,10), `#025AF0` at (17,17).
  Close: `#F1AC9A` at (3,3), `#E7653D` near the centre, `#E03802` at (17,17).
- One darker line runs inside the top and left of the outline. Two shaded lines run inside the right
  and foot (`#0D3FB6` blue, `#A62B0D` close for the outer one).
- Hot close is lighter and pinker (`#FFB8B0` to `#FE7650`). Pressed close is dark at the top
  (`#5A1D0D`) and lighter at the foot (`#CC4A22`), with a pink glyph, `#DE9987`.
- Glyphs. Close: an X 11 × 11. Maximise: an 11 × 11 square, 1 px sides and foot, a 3 px top bar.
  Minimise: a bar 7 × 3 at x 5 to 11, y 13 to 15, left of centre and low.

Limits. The pixel values were transcribed by hand from the fetched files and were not checked by a
script. The hot and pressed files for the **blue** buttons were not fetched: those two states are
derived from the blue normal state in `CAPTION_PAINT`, and are a guess.

### The frame fills its body

The Luna frame used to paint only its edge strips. A dialog was therefore see-through: the board
showed between its text and its buttons. The same gap showed the desktop colour in the rows between
the main window's caption and its menu bar. `lunaWindowFrame` now fills its body with the face
colour, as the other skins' frames do.

### Wells, scroll arrows and dialog hover

- **A sunken surface with no state is a well, not a held-down button.** Luna used to draw it as a
  pressed push button, so the readouts on the run screen and the Records list looked like large
  pressed buttons with a `#003C74` border. It is now a field: white with a 1 px `#7F9DB9` edge.
- **`group` is a new `Face`** for a titled box of related rows: the four info panels on the run
  screen and the editor's shutter panel. Luna draws it as an XP.css `fieldset`: white, a 1 px
  `#D0D0BF` edge, 4 px corners. The bevel eras draw `group` exactly as they draw `sunken`.
- **Plain scroll bars have arrow buttons on Luna.** `Skin.scrollArrowLen(trackW)` gives the length
  of the button at each end: the track width on Luna, 0 on the bevel eras. `scrollArrowLen` and
  `drawScrollArrows` in `chrome.ts` are used by the map gallery, Help, Records, Achievements and the
  map library. The thumb travels between the buttons. In the map gallery an arrow click steps one
  row. The other four screens have no pointer handling for their scroll bars, so their arrows are
  drawn but do nothing, like their tracks.
- **Dialog buttons go hot under the pointer.** The confirm dialog, the Achievements filter and Close
  buttons, and the game-over and victory buttons receive the pointer position. This also applies to
  the bevel eras, where a hot button shows the same dark inner rectangle that the game's other
  hover buttons already show.

### Scroll bar width, the disabled stepper, dead caption buttons

- **Plain scroll bars are 17 px on Luna.** `Skin.scrollBarW(base)` returns 17 on Luna and `base` on
  the bevel eras; `plainScrollW` in `chrome.ts` wraps it. Help, Records, Achievements and the map
  library were 8 px. Their text and columns give up the 9 px.
- **A disabled stepper is a disabled button.** The Restore window passes the `disabled` state with
  its sunken surface. The bevel eras ignore that state for a sunken surface, so they do not change.
- **A window that can neither minimise nor maximise has no such buttons.** `drawLunaWindowChrome`
  now reads its options. Help, Restore, Upgrades and the main menu window show only Close, as an XP
  dialog does. If a window can do one of the two, both are drawn and the dead one is dimmed.
