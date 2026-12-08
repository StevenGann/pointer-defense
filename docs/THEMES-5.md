# THEMES — Windows 7, Aero glass

Before this pass the Windows 7 theme had no renderer. `setTheme` gave every theme except XP the
Windows 95 skin, so Windows 7 was the 95 bevel with a grey palette and Segoe UI. This document is the
contract for the Aero skin in `src/view/skins/aero7.ts`.

All lengths are logical px. Colours are sRGB hex. An alpha is 0 to 1.

## Source

- **7.css v0.21.1**, the built file: https://unpkg.com/7.css/dist/7.css. `docs/THEMES-SOURCES.md` names
  it as the tier-1 Aero source. It is a reconstruction, not `aero.msstyles`.
- No value was checked against a capture of a real Windows 7 window. No tier-0 source was opened.
- A value marked **fitted** has no source. It was chosen by eye.

## What makes it Aero

1. **The frame and the caption are glass.** You can see what is behind them.
2. **Caption text is black with a white glow**, not white with a shadow.
3. **Caption buttons light up.** Minimise and maximise glow blue under the pointer. Close is red.
4. **A control is a two-part ramp** that splits at 45% of its height, with a 1 px border and a bright
   line inside the border. No control has a bevel. No border is hard black.

## Limits

- **The glass is not blurred.** Pixi has no backdrop blur. The glass is a translucent tint. A real
  blur needs a filter over a capture of the pixels behind each window. That is not built.
- **Only the main window has the 8 px glass border.** See "Two window shapes".
- **The pulse on a default button is not animated.** The focused button shows the first frame.

## Model

| Item | Before | Now |
|---|---|---|
| `ChromeStyle` | `'bevel' \| 'rule' \| 'box' \| 'luna'` | adds `'aero'` |
| `THEMES.win7.chrome` | `'bevel'` | `'aero'` |
| Skin for `win7` | `bevel95Skin` | `aero7Skin`, `inset` 8 |
| `paintedChrome()` | did not exist | true for `luna` and `aero` |
| `Skin.shadow()` result | `{ color, dx, dy }` | adds optional `blur` |
| `Skin.captionTextColor?()` | did not exist | Aero returns `#000000` |
| `Skin.captionWeight?` | did not exist | Aero is `'normal'` |
| `WindowChromeGeom` | | adds optional `titleGlow`, `titleWeight` |

`paintedChrome()` replaces the layout tests that read `CHROME === 'luna'`. Luna and Aero share one
window model: a caption across the full window width, a client that meets the status bar, a padded
menu band, and a list drawn as a field with a selection row. In `bevel95.ts` the painted branches now
call the active `SKIN` and no longer call `lunaSkin` by name. On XP the active skin is `lunaSkin`, so
XP draws the same calls as before.

### Palette (`THEMES.win7.colors`)

| Role | Before | Now | Source |
|---|---|---|---|
| `desktop` | `#0a2a4a` | `#1a66b0` | The middle of the backdrop ramp, fitted |
| `shadow` | `#b0b0b0` | `#a0a0a0` | Fitted. The game uses this role for dim text, so `#cfcfcf` was too pale |
| `dark` | `#000000` | `#696969` | Fitted. Aero has no hard black |
| `title` | `#1f1f1f` | `#4580c4` | 7.css `--w7-w-bg` |
| `accent` | `#1f5f9f` | `#0066cc` | 7.css `--w7-link-c` |

The plan gave `shadow` `#cfcfcf` and `dark` `#8e8f8f`. Both changed for the reason in the table.

### Metrics (`THEMES.win7.metrics`)

| Metric | Before | Now | Reason |
|---|---|---|---|
| `titleH` | 26 | 22 | Main window glass is `inset + titleH` = 30 |
| `controlBoxW` × `controlBoxH` | 18 × 16 | 29 × 19 | 7.css `min-width:29px; min-height:19px` |
| `listScrollW` | 14 | 16 | 7.css `::-webkit-scrollbar{width:16px}` |
| `windowMargin` | 16 | 20 | Room for the shadow and the backdrop |

The plan gave `titleH` 27. That number came from 7.css padding arithmetic for a window with a 1 px
frame. With the 8 px inset it made the caption 35 px tall, so it is 22.

## Glass

One sheet, in this order:

1. The base tint `#4580c4` at alpha 0.6 (`.window.glass:before{opacity:.6}`).
2. `--w7-w-grad` as vertical bands: white 0.4 at the left edge, black 0.1 at the centre, white 0.2 at
   the right edge, each multiplied by 0.6. One band is about 14 px wide, 96 bands at most.
3. A white fade over the top 10 rows, alpha 0.34 to 0. **Fitted.**
4. Six diagonal streaks in the caption. **Fitted**, and the positions are this game's own.
5. A 1 px border, black at alpha 0.7 (`--w7-w-bd`), and a 1 px white line inside it at alpha 0.66.
6. A shadow outside the window: four 1 px rings, alpha 0.2, 0.13, 0.07, 0.03. **Fitted** to the 7.css
   `2px 2px 10px 1px`.

Corners are 6 px (`--w7-w-bdr`).

### The desktop

`drawAeroBackdrop` paints the desktop behind the main window: a blue ramp `#0b3a78 → #1a66b0 → #3f9bd6
→ #6fc0e6`, a soft glow low on the left, and three pale ribbons. It is the game's own drawing and it
does not copy a Microsoft wallpaper. `ChromeView` holds it in its own `Graphics` and redraws it only
when the viewport size changes.

## Two window shapes

**The main window** (`drawAeroMainWindow`). Glass covers the full window rect. The opaque body starts
`inset + TITLE_H` = 30 px below the top edge and sits 8 px in from the other three edges. The body has
the `.window-body` edge: a 1 px border at black 0.7 with a 1 px white line outside it at alpha 0.6.

**Every other window** (`Skin.frame` then `Skin.caption`, or `drawWindowChrome`). The game's dialogs
lay themselves out round a 2 px frame. Their content starts 2 px from the window edge. A dialog
therefore gets a 2 px frame: the dark border and the white line. Only its caption is glass. The top
corners are 6 px and the foot corners are square, because content sits in the foot corners.

### The frame and caption contract

A dialog calls `SKIN.frame(g, rect)` and then `SKIN.caption(g, captionRect, title)`. The caption
height is the caller's: 20 px in most dialogs, `TITLE_H` in others. `frame` cannot know it.

- `frame` draws glass over the whole rect and records the rect for that `Graphics` in a `WeakMap`.
- `caption` reads the recorded rect and fills the opaque body from the caption's foot to the frame's
  foot. Then it draws the streaks and the title haze.

A frame with no caption stays a glass sheet. Every current caller draws both.

## Caption buttons

**Main window.** One strip hangs from the top edge, 1 px below it and 6 px from the right edge. There
are no gaps: minimise 29 × 19, maximise 29 × 19, close 48 × 19. The two foot corners are 5 px
(`--w7-wct-bdr`). There is no help box, as on XP.

**Dialogs.** One close box, `CONTROL_BOX_W` × `CONTROL_BOX_H`, 2 px inside the title bar's outer edge,
centred on the caption height. This is the rect the dialogs hit-test, so the box is drawn where it is
clicked. It has 3 px corners and its own outline. A hanging close box in dialogs needs a layout change
in each dialog, and is not done.

| State | Minimise, maximise | Close |
|---|---|---|
| Normal | glass and gloss only | `#e0a197`, `#cf796a` 25 to 50%, `#d54f36` from 50% |
| Hot | `#b6d9ee` to 50%, `#1a6ca1` below, glow `#2aceda`, halo `#5dc4f0` | `#fb9d8b`, `#ee6d56`, `#d42809`, glow `#f4e676`, halo `#e68e75` |
| Pressed | `#86a7bc` to 50%, `#092747` below, glow `#0bfdfa` | `#d1a894`, `#b67562`, `#7d0d01`, glow `#dcc03f` |

Every state carries the gloss `--w7-wct-bg`: white 0.5 at the top, white 0.3 at 45%, black 0.1 from
50% to 75%, white 0.5 at the foot. Glyphs are white with a dark edge. The glyph shapes are **fitted**:
7.css uses bitmaps. 7.css also darkens the left and right ends of the close button with two radial
gradients. That is not drawn.

## Caption text

Black, Segoe UI, regular weight. The `Text` carries a white drop shadow with no offset and a 6 px blur
(**fitted**: 7.css stacks eight 10 px shadows). A soft white haze is drawn behind the text
(`aeroTitleHaze`) where the caller gives the title string. Windows drawn through `drawWindowChrome`
(Help, Restore, Upgrades, the menu window) do not pass a title, so they have the glow and no haze.

## Client controls

| Surface | Values |
|---|---|
| Push button | `#f2f2f2` to 45%, then `#ebebeb → #cfcfcf`. Border `#8e8f8f`, 3 px corners, inner white line at 0.8 |
| Hot | `#eaf6fd` to 45%, then `#bee6fd → #a7d9f5`. Border `#3c7fb1` |
| Pressed, selected | `#e5f4fc`, `#c4e5f6` 30 to 50%, `#98d1ef → #68b3db`. Border `#6d91ab`, dark inner line on the top and left |
| Focused | The hot ramp, border `#5586a3`, cyan inner line `#34deff` at 0.87 |
| Disabled | `#f4f4f4`, border `#adb2b5`, text `#838383` |
| Field | White. Border top `#abadb3`, right `#dbdfe6`, bottom `#e3e9ef`, left `#e2e3ea` |
| Group box | White, border `#cdd7db`, 3 px corners, white inner line |
| Checkbox | 13 px (7.css is 14; the game's rows are laid out for 13). `#f6f6f6`, border `#8e8f8f`, tick `#4a5f97` |
| Radio | `#f6f6f6`, border `#8e8f8f`, dot `#7cd3eb` with a `#27506d` edge |
| Tab | The button ramp with square corners. Selected: white, open at the foot |
| Scroll bar | 16 px. Track `#e5e5e5 → #f0f0f0` over 20%. Thumb is the button ramp, left to right |
| Menu bar | `#fff` 20%, `#f1f4fa` 25 to 43%, `#d4dbee` 48%, `#e6eaf6` |
| Menu panel | `#f0f0f0`, border black at 0.4, a 2 px shadow down and right |
| Hot menu word or row | `#3399ff`, white text |
| Selected row | `#2a90ff`, white text |
| List header | **Fitted**: white to `#f2f3f5`, foot line `#d5d5d5`. 7.css has no header rule |

Two choices follow the callers, not Explorer. The callers set white text on a hot menu row and on a
selected row. 7.css gives a dropdown row a pale blue highlight with dark text; that needs dark text
from the callers, so the dropdown uses the menu bar's solid `#3399ff`.

## Verification

Done on 2026-12-07:

- `npx tsc --noEmit`: no errors.
- `npm run smoke`: PASS. 14 new checks, `themes 5: …`.
- Screenshots in headless Edge at 1100 × 700: map gallery, run screen, hot button, Help menu, File
  menu, Help window, a desktop ad, Achievements, the Restore window, the main menu.
- Windows 95 and XP: four screens each (maps, run, open menu, Help), new code against the code before
  this pass. Zero pixels differ outside one status-bar strip (x 757 to 844, y 657 to 670). The same
  strip also differs between two captures of the same code, so it is not caused by this pass.

Not checked:

- Records, Upgrades, the confirm dialog, the map library, the editor, pop-up enemies.
- Right-to-left layout.
- The DOS and System 7 themes in a browser. Smoke covers their metrics.
- Frame time. The glass is rebuilt each frame as about 200 rectangles for the main window.
- A side-by-side comparison with a real Windows 7 window.

## Change log

All changes are uncommitted edits in the working tree. `git diff` shows the full diff.

| File | Change | Reason |
|---|---|---|
| `src/view/skins/aero7.ts` | New file | The Aero renderer |
| `src/view/skin.ts` | `shadow().blur`, `captionTextColor?`, `captionWeight?` | Caption glow, black caption text, regular weight |
| `src/view/chrome.ts` | `'aero'`, `paintedChrome()`, win7 palette and metrics, skin dispatch, backdrop, the Aero caption branch in `ChromeView`, `applySkinCaptionStyle` | Wire the skin in |
| `src/view/skins/bevel95.ts` | Painted branches call `SKIN`; Aero branches for title controls, window chrome, scroll bar | Dispatch |
| `src/view/skins/luna.ts` | `applyCaptionStyle` glow and weight; `lunaDisabledText` and `selColor` Aero values | Shared helpers |
| `src/view/mapSelect.ts`, `src/view/mapsScreen.ts` | `CHROME === 'luna'` becomes `paintedChrome()` | Aero uses the same list layout |
| `scripts/smoke.mjs` | `'aero'` in the chrome list, `aero7Skin` in the skin table, the `themes 5` block | Tests |
| `docs/THEMES-5.md` | New file | This record |
| `REQUESTS.md` | One row | Request log |

To undo everything, run this from the repo root:

```
cd C:\Users\steve\Documents\GitHub\pointer-defense
git checkout -- src/view/skin.ts src/view/chrome.ts src/view/skins/bevel95.ts src/view/skins/luna.ts src/view/mapSelect.ts src/view/mapsScreen.ts scripts/smoke.mjs REQUESTS.md
del src\view\skins\aero7.ts docs\THEMES-5.md
```
