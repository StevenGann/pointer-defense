# The editor keeps your work

The editor keeps a working draft and a library of playable maps in local browser storage.
An asterisk beside the name means the drawing has changes outside its saved library entry.

The editor always uses Win95. Test runs and the main menu use the player's chosen theme.
Returning from a test switches the editor back to Win95.

## Drawing and testing

- Press **1–7** to select the corresponding tool. Drag to draw, or hold **Shift** as you
  start a stroke to lock it to a row or column. **Ctrl+Z** undoes a whole stroke.
  **Ctrl+Y** or **Ctrl+Shift+Z** restores it.
- Right-drag to clear terrain while preserving the start and exit. Use the eraser tool
  to remove markers too. Place markers and shutters with single clicks.
- Select an existing shutter with the shutter tool to edit its timing. Each click changes
  a value by one second. Hold **Shift** for a single simulation tick (1/60 second).
- The dashed line shows the current preview route. Its tile count includes both endpoints.
  Click **View at start** to close every shutter that can close. Click again to return to
  the starting state. Previewing leaves the timings unchanged. A playable drawing must
  have a route in every allowed combination of shutter states.
- **Enter** tests from the initial state. **Esc** returns to the drawing once any open
  dialogs and selections are cleared. Test runs leave the suspended campaign save intact.

## The draft

Edits are written to `pd.editor.draft.v1` at most once a second during drawing.
Leaving the editor or starting a test flushes the draft immediately. Reopening the
editor restores the last successful write. Storage errors appear in the status bar.

**Clear** empties the board and retains its name and undo history. **New** starts an
unnamed draft with fresh history. **Open…** asks before discarding unsaved edits.

## The library

`pd.editor.lib.v1` holds an array of saved maps, newest first:

```json
{ "v": 1, "maps": [ { "id": "m3", "name": "The Corridor II", "savedAt": "2026-11-20T21:04:11Z", "level": { ... } } ] }
```

- At most 50 maps; saving the 51st asks which to replace, or refuses if the player cancels.
- `id` is a small monotonic string, unique within the library.
- A map that fails `validateLevel` on load is dropped from the list, not shown.
- Local names support up to 24 printable characters, including non-Latin text.
  A blank name uses the localized equivalent of “Untitled”. Share codes retain their
  existing printable ASCII name format.

## Saving and sharing

| Control | Action |
|---|---|
| **Open…** · Ctrl+O | Load a saved map or confirm its deletion. Deleting the active entry leaves the drawing open as an independent draft. |
| **Save** · Ctrl+S | Name a new map or update the current library entry. |
| **Save as…** · Ctrl+Shift+S | Create a separate entry and continue editing the copy. |
| **Copy code** | Copy the playable map. If clipboard access fails, a prompt provides the code for manual copying. |

The shortcuts also accept Command in place of Ctrl. The eight toolbar buttons have
reserved space below the grid at both 1024 × 640 and 1280 × 720.

## Tests

1. An edit writes the draft, and a fresh editor model restores exactly that drawing.
2. Save creates a library entry; a second Save updates it rather than adding a second.
3. Open lists saved maps newest first, and loading one replaces the draft and its name.
4. Delete removes an entry and does not touch the draft.
5. A library entry with an invalid level is dropped from the list and never loaded.
6. The 51st save is refused or replaces a chosen map; the count never exceeds 50.
7. New writes an empty draft, and asks before discarding a non-empty one.
8. A corrupt draft is ignored, the editor opens blank, and the game still boots.
9. Toolbar hit-testing at 1024 × 640 and 1280 × 720 finds every button with no overlap.
