# Help and tooltip accessibility checks

## Repeating the browser check

Use Chromium with touch emulation and a fresh profile. Start with The Corridor and open
Help → Show Help. Test both a fresh load and resizing with Help open. The viewport sizes
below are in CSS pixels.

| Viewport | What to check |
| --- | --- |
| 667×375 | Read a topic in the large-text reader. Scroll vertically and change topics. |
| 800×360, 844×390, 915×412 | Check that the article and navigation are visible at the same scale. |
| 1280×800 | Check the Steam Deck layout, including the touch controls, Help menu and Search field. |

1. Click the first Contents chapter by its label. Switch to Index and open the first row.
   Switch to Search and enter a query longer than the field. The caret should remain visible.
2. Hide the navigation pane and use Locate to restore it. The article should reflow and the
   previous splitter width should return.
3. Open Help with F1. Use Tab to focus the large-text button and Enter to open the reader.
   Check that the game stays still until the reader closes. Escape should close one layer at a time.
4. With a mouse, hover over Gun, Auto and the pointer upgrade. Check that each tooltip stays
   inside the viewport. Check a licensed tower and a discounted purchase against the palette.
5. In Chromium's Rendering panel, emulate protanopia, deuteranopia, tritanopia and achromatopsia.
   Check that the dashed route remains visible and that costs and shortages are expressed in text.

## Handheld controls

At each viewport above, open Play and use Main Menu to return without a keyboard.
Reopen Play, choose The Corridor, place a Gun and tap it to inspect the tower. Close the
details, start a wave, pause and change speed. Check that a disabled purchase stays inert
and that the last language in View remains reachable.

Repeat at 1280×800 with touch detection disabled and `?touch=1` in the URL. The Electron
launcher supplies this flag when `SteamDeck=1` because Steam Input can report a mouse.
This checks the layout only. Verify controller mapping and touch behavior on hardware.

The smoke suite measures the shorter side of primary menu, tower, wave and upgrade
targets after scaling. The minimum for the tested landscape sizes is 24 CSS pixels.
This is a lower bound. On short screens the tower palette uses two columns to make
room for the wave controls. Check the right panel with a long wave preview, an active
combo and a buff, since these rows compete for space.

## Scope and remaining gaps

The default Win95 palette gives black map labels on silver a contrast ratio of 11.54 to 1.
The old gray labels measured 2.17 to 1. Black text on the tooltip background measures 20.64
to 1, and the teal upgrade value measures 4.69 to 1. These are ratios for the specified colors
before rasterization. Small text can still be hard to read on a scaled canvas.

Disabled Win95 labels in the tower palette use #424242 on #C0C0C0 (5.52 to 1).
A broken underline also marks unavailable purchases. Smoke tests check the disabled
ink against the panel face in every theme at a minimum ratio of 4.5 to 1.

The native reader exposes headings, a topic selector, tables and a Close button to accessibility
APIs. The board and most controls still use canvas rendering. Small title-bar icons, dense Help
navigation and mouse-dependent hover hints remain concerns. Test with physical devices, assistive
technology and people with color vision deficiencies before drawing conclusions about usability
during crowded waves. Browser emulation alone cannot establish accessibility conformance.
