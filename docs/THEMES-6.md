# THEMES 6 — System 7

The System 7 theme (`macos7`) has its own skin. Before this pass it used the Windows 95 skin with a
grey palette and seven `CHROME === 'rule'` branches.

All lengths are logical px at UI scale 1. Colours are `0xRRGGBB`.

## Source, and its limits

- **system.css** (https://raw.githubusercontent.com/sakofchit/system.css/main/style.css). It gives
  the grammar: a striped title bar with the title on a white plate, a black selected menu item with
  white text, a dotted menu separator, a 2 px hard shadow, a rounded push button, a dithered scroll
  track. The file names no OS version and shows no licence text. It sizes things in `rem` for the
  web, so its pixel sizes are not used.
- **classic.css** (https://github.com/npjg/classic.css) is not a System 7 source. Its README says it
  copies Mac OS 8.1. Its `base.css` has no stripes, menus or scroll bars.
- No measured System 7 bitmap was found. Every pixel size below is **fitted**: chosen by eye to match
  the grammar. This skin is a reconstruction of the one-bit look, not a copy of a ROM.
- The colour System 7 look (grey stripes, lavender tints) was not built. No source was found for it.

## The model

One-bit chrome. Every surface is white. Every line is a 1 px black rule. Grey is a dither of black
and white pixels. A selected thing is inverted. There is no bevel, no gradient and no hover colour.

| Item | Old | New |
|---|---|---|
| Skin | `bevel95Skin` | `system7Skin` in `src/view/skins/system7.ts` |
| Menu bar | In the window, under the title | Across the top of the screen, 20 px, rounded screen corners (radius 5) |
| Window | 1 px black edge | 1 px black edge, 1 px hard shadow right and below. Dialogs and menus: 2 px |
| Title bar | 19 px, vertical lines every 2 px | 19 px, six horizontal 1 px lines on a 2 px period, black foot line |
| Title text | Left, on a grey plate | Centred, on a white plate with 7 px padding |
| Close box | 11 × 11, 2 px from the left, filled bar | 11 × 11, 8 px from the left, empty |
| Zoom box | 11 × 11, 2 px from the right, corner block | 11 × 11, 8 px from the right, inner square |
| Button | Square, 1 px outline, inner line | White, 4 px radius. Outline 1 px at rest, 2 px hot, 3 px held or selected |
| Field | Outline and inner shadow line | White, 1 px black. 2 px with focus |
| Check box | 11 px, tick | 12 px, crossed corner to corner |
| Scroll bar | 15 px, no arrows | 16 px, arrow box at each end, 25% dither track, white thumb |
| Menu | Grey face | White, black bar on the hot row, white text on it, 2 px hard shadow |
| Desktop | Flat `0xaaaaaa` | 50% dither (1 px checkerboard) over `0x808080` |
| Font | `Geneva, 'Helvetica Neue', Helvetica, Arial` | `ChicagoFLF, Chicago, Charcoal, Geneva, ...` |

### Palette

| Role | Old | New |
|---|---|---|
| `desktop` | `0xaaaaaa` | `0x808080` |
| `face` | `0xdddddd` | `0xffffff` |
| `slight` | `0xeeeeee` | `0xffffff` |
| `accent` | `0x000080` | `0x000000` |
| `tooltipFace` | `0xffffcc` | `0xffffff` |

`shadow` and `textDim` stay `0x808080`. The view layer uses them for dim text and thin dividers,
which are too fine to dither. The game's own colours (`ok`, `warn`, `danger`, `amber`, `purple`) and
the board art are unchanged.

### Metrics

| Metric | Old | New |
|---|---|---|
| `menuH` | 22 | 20 |
| `listScrollW` | 15 | 16 |

The other seven metrics are unchanged.

## Decisions taken with the owner (2026-12-08)

- Black and white, not colour System 7.
- Menu bar at the top of the screen.
- ChicagoFLF bundled in `public/fonts`.

## One limit that shapes the controls

The view layer draws each control's label as its own black `Text`. The skin cannot turn that text
white, so a held button cannot invert as a Macintosh button does. A button shows its state by the
weight of its outline. Menu rows and list rows do invert, because their callers already switch the
text to the `inverse` colour.

## The typeface

- File: `public/fonts/ChicagoFLF.ttf`, 48,580 bytes, copied from
  https://github.com/bryanbraun/after-dark-css (branch `gh-pages`).
- Licence: public domain. The font's own licence field reads "Public Domain". Author: Robin Casady.
- `setTheme('macos7')` loads it once with the `FontFace` API. It is registered as weight 400 and 700
  from the same file, so bold text does not get a synthetic bold.
- A canvas draws a fallback face until the file arrives. `onThemeFontReady` lets `main.ts` rebuild
  the views when it does.
- The font has Latin glyphs only. Russian, Ukrainian, Hebrew and Chinese text uses the fallback faces,
  and a word can mix the two.

## Dither

`ditherFill` fills with a 2 × 2 canvas texture that repeats (`textureSpace: 'global'`, nearest
sampling). Where there is no canvas (the smoke harness) it fills with a flat grey. At a UI scale
that is not a whole number the pattern can show moire. That was not tested.

## Two window shapes

- **Windows drawn by `drawWindowChrome`** (main window, Help, System Properties, Global Upgrades,
  main menu): centred title, close box on the left.
- **Windows drawn by `SKIN.frame` and `SKIN.caption`** (Records, Achievements, confirm dialogs, ads,
  map library): these callers place their own title at the start of the bar and their own close box.
  The plate sits behind the title at the start, and the stripes run to the far end.

## Verification

Done:

- `npx tsc --noEmit`: no errors.
- `npm run smoke`: PASS, with 23 new `themes 6` checks.
- `npm run i18n:check`: OK.
- `npx vite build` to a scratch folder: built, and `fonts/ChicagoFLF.ttf` is in the output.
- Headless Edge, 1100 × 700 px, System 7: map gallery, run screen, armed and hot buttons, File, View
  and Help menus, Help window, Records, Achievements, System Properties, Global Upgrades, the New Run
  dialog, main menu. `document.fonts.check('13px ChicagoFLF')` returned true.
- Windows 95, XP, Windows 7 and DOS: map gallery and run screen each, captured before and after the
  change. 0 pixels differ on all 8 pairs.

Not checked:

- Map library, editor, pop-up enemies, desktop ads, game-over and victory windows in this skin.
- Right-to-left layout.
- UI scales other than 1.
- Frame time.
- A side-by-side with a real System 7 screen.

Fixed on 2026-12-09, after the first review:

- Run screen: the "MAP <name>" label ran under the Next button. `hud.ts` now cuts the name to the
  space left of the button and ends it with an ellipsis. This applies to every theme. In Chicago the
  space holds about five letters of the name.
- Help window: the Contents, Index and Search tabs were wider than the nav pane and their labels sat
  on thirds of the pane, not on the tabs. When the tabs do not fit, `help.ts` now lays them out to
  fit and uses one rect for the drawn tab, the label and the hit test. When they fit (the other
  themes), nothing changes.
- System Properties: the "Progress to the next point" label was centred on the foot of the Restart
  Windows button. `restore.ts` moves it down 8 px. This applies to every theme.
- Dropdown menus drew their separator as a solid grey line. `menu.ts` now calls the skin's dotted
  separator on System 7 only.

After these fixes the run screen of Windows 95, XP, Windows 7 and DOS differs from before only at
the map label, which is now cut where it used to run under the button, and in the status-bar strip
that also differs between two captures of the same code. The Help and System Properties windows of
those four themes were not captured again.

## Change log

| File | Change | Reason |
|---|---|---|
| `src/view/skins/system7.ts` | New. The skin, the title bar, the boxes, the desktop, the scroll bar | The theme needs its own renderer |
| `src/view/chrome.ts` | `macos7` palette, font and metrics. `SKIN` selects `system7Skin`. `computeLayout` puts the menu at the top of the screen for `rule`. `menuWordRects` pads words 8 px and leads 10 px for `rule`. `ChromeView.draw` draws the desktop, window, title and screen corners. `loadSystem7Font`, `onThemeFontReady` | Wire the skin in |
| `src/view/skins/bevel95.ts` | `rule` branches call the skin. Old `rule*` helpers removed. `skinDrawn()` routes tabs, lists, check boxes and status bars to the skin for `rule` | One home for System 7 drawing |
| `src/view/help.ts`, `menuScreen.ts`, `restore.ts`, `upgrades.ts` | Title `anchor.x` 0 to 0.5 in the `rule` branch | Centred titles |
| `src/view/hud.ts`, `src/view/menu.ts`, `src/view/help.ts`, `src/view/restore.ts` | The four fixes listed under "Fixed on 2026-12-09" | Text overlaps and the menu separator |
| `src/main.ts` | Registers `onThemeFontReady` before `setTheme` | Text drawn before the font loads must be redrawn |
| `public/fonts/ChicagoFLF.ttf`, `public/fonts/README.md` | New | The typeface and its licence note |
| `scripts/smoke.mjs` | "Themes, phase 6" block. Also restored: the phase 5 block and the `'aero'` entry, which merge `8c17840` had dropped | Tests |
| `docs/THEMES-6.md`, `docs/THEMES-SOURCES.md`, `REQUESTS.md`, `GOTCHAS.md` | Records | |

## Undo

Run from the repo root, before the change is committed. After the commit, use
`git revert <commit>` with the hash of the System 7 commit:

```
cd C:\Users\steve\Documents\GitHub\pointer-defense
git checkout -- src/main.ts src/view/hud.ts src/view/menu.ts src/view/chrome.ts src/view/help.ts src/view/menuScreen.ts src/view/restore.ts src/view/upgrades.ts src/view/skins/bevel95.ts scripts/smoke.mjs docs/THEMES-SOURCES.md REQUESTS.md GOTCHAS.md
del src\view\skins\system7.ts docs\THEMES-6.md
rmdir /s /q public\fonts
```

The `git checkout` of `scripts/smoke.mjs` also removes the restored phase 5 checks, and
`themes 2a` then fails again as it does on commit `8c17840`.
