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

## Scope and remaining gaps

The default Win95 palette gives black map labels on silver a contrast ratio of 11.54 to 1.
The old gray labels measured 2.17 to 1. Black text on the tooltip background measures 20.64
to 1, and the teal upgrade value measures 4.69 to 1. These are ratios for the specified colors
before rasterization. Small text can still be hard to read on a scaled canvas.

The native reader exposes headings, a topic selector, tables and a Close button to accessibility
APIs. The board and most controls still use canvas rendering. Small menu targets, muted disabled
controls and mouse-dependent hover hints remain concerns. Test with physical devices, assistive
technology and people with color vision deficiencies before drawing conclusions about usability
during crowded waves. Browser emulation alone cannot establish accessibility conformance.
