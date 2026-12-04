# THEMES — sources, and what each one is good for

A theme is only as good as the reference behind it. This file records where each era's numbers come
from, what the source is actually authoritative for, and where it lies. It exists so that a later
pass does not re-derive a palette from memory.

Read it before writing a skin.

## Tier 0 — the shipped style

- **`luna.msstyles`** (Windows XP SP3, 5.1.2600.5512), via the libwinui Luna catalogue. INI sections
  and 558 lossless bitmaps. Authoritative for the XP caption, its gradients, its SysMetrics and its
  nine-grid geometry. Says nothing about the two-dimensional gloss on the caption buttons — that is
  fitted art, and must be labelled as an approximation.
- **`aero.msstyles`** for Windows 7 where it can be reached; the caption is DWM glass and therefore
  partly compositor behaviour, not paint.
- **System 7.5 / Mac OS 8 Appearance Manager**, via the Apple Human Interface Guidelines of the era
  and the Chicago bitmap font. Authoritative on the one-pixel rule, the pinstripe, the 50%
  checkerboard and the top-of-screen menu bar.
- **MS-DOS / BIOS text mode**: 80×25 cells, code page 437 box-drawing glyphs, 16 colours. Authoritative
  because there is nothing else — the era had no drawing vocabulary beyond the character set.

## Tier 1 — implementations that did the measuring

- **XP.css** (botoxparty, MIT, a fork of 98.css) — good for the client area, useless for the caption.
  Taken from it: the 17 px Luna scrollbar with its `#c8d6fb` thumb, 2 px radius, white border, two
  inset shadows and `#eef4fe` grip; `#919b9c` as the field/group/tab border; the tab panel's
  `#fcfcfe → #f4f3ee` ramp; the selected tab riding one pixel up and two out; dotted focus insets of
  4 px in a button and 2 px in a row.
- **7.css** (khang-nd, MIT) — good across the board for Aero. Its variables, as declared:
  window base `#4580c4`, a three-stop translucent overlay laid over it
  (`#ffffff66 → #0000001a → #ffffff33`, horizontally), border `#000000b3`, **6 px** radius; elements
  `#f2f2f2` on border `#8e8f8f` at 3 px with an `inset 0 0 0 1px #fffc` ring; caption text black with
  a four-times repeated `0 0 10px #fff` glow, which is the single detail that reads as Aero.
- **98.css** / **React95** — good for the Windows 95 skin we already have. Its button is 2 px of
  outer bevel plus 1 px of inner, its focus rect is dotted and inset 4 px, its checkbox well is a
  13 px sunken panel.
- **BOOTSTRA.386** (kristopolous) and **TuiCss** (vinibiavatti1) — the DOS/BIOS text-mode references.
  Both are built out of character cells and terminal semantics rather than boxes and borders, which is
  the point: a DOS skin should be a grid of glyphs, not a rectangle with a different palette.
- **classic.css** (npjg) — System 7 window furniture: pinstripes, the close box on the left, and the
  menu bar at the top of the screen rather than inside the window.

## Tier 2 — inspiration, not measurement

Amiga Workbench reconstructions, C64 demos, NES.css, PSone.css, terminal.css. Useful for tone — the
idea that an era *is* its rendering method — and not for a single value.

## The rule this file exists to enforce

Before writing a skin, name its tier-0 source. If the only source is a tier-2 screenshot, the skin is
decoration and should be described as such, not as a reproduction. Where a tier-1 implementation
disagrees with a tier-0 style, the style wins; where the style is silent, the tier-1 value is used and
marked as fitted.

## Open reference gaps

- A **System 7** source with measurable bitmaps. classic.css covers the furniture; the pinstripe
  period and the checkerboard phase are still eyeballed.
- A **DOS** reference for our own window furniture, since DOS never had overlapping windows. The
  answer has to be invented within the era's grammar (double-line frame for a focused window, single
  for the rest, `▒` shading for disabled) and recorded as an invention.
