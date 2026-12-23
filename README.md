# Pointer Defense

**Play: <https://stevengann.com/pointer-defense/>** — runs in the browser, nothing to install.

A hybrid tower defense and clicking game: towers build a maze that holds the lane, and your mouse
is the weapon that turns every kill into salvage.

## How to play

Enemies stream from the left edge to the right edge along the shortest open route. Placing towers
blocks and bends that route, so a good maze keeps enemies inside your tower ranges for longer.
You have 20 integrity; every enemy that leaks off the right edge costs some. At zero, the run ends.

You are not just building — you are also shooting. Click enemies to deal damage directly. Every kill
pays salvage, the currency for towers, upgrades and pointer upgrades, and a kill pays more when you
land the finishing blow yourself (1.5x). Aim for an enemy's **weak spot** — the leading edge of its
heading — for double damage and a growing combo multiplier.

Between waves, spend your salvage. Desktop ads appear during waves and offer free salvage, a
free tower, or a buff — but they expire if you ignore them. Clearing waves builds lifetime salvage;
choose **Restart Windows** from the File menu to bank it as **specs**, permanent upgrades that carry
into every future run.

## Controls

| Key | Action |
| --- | --- |
| Mouse | Click to place towers and shoot enemies; right-click cancels a selection |
| Auto checkbox | Start the next wave 1.5 s after the board clears (holds while a tower repairs) |
| `1`–`9` | Select a tower kind, in palette order (also works during a wave) |
| `Esc` | Clear the current selection and close any open menu; from a run it returns to the main menu |
| `Enter` | On the main menu: Continue the saved run (primary when one exists), else Play |
| `P`, `E`, `D`, `L` | On the main menu: Play, open the Editor, start the Daily, or Load code |
| `F1` | Open Help during a run and select the current topic in Contents |
| `U` | Upgrade the selected tower |
| `X` | Sell the selected tower |
| `Enter` | Start the next wave (in the build phase) |
| `P` | Pause / resume |
| `Space` | Cycle the simulation speed |

Towers unlock as the run progresses, so the palette starts small. Gun and Wall are available from the
start; Cannon unlocks at wave 4, AA at 5, Frost at 6, Beacon at 8, Laser at 11, Taser at 14, Repair at
18 and Cursor at 24. A locked tower stays visible in the palette, greyed out, and its tooltip (or a
keypress on its number) tells you which wave it arrives in.

The map editor keeps your work: it auto-saves the drawing as a draft that survives a reload, and its
**Save** / **Open…** toolbar buttons keep a small local library of up to 50 maps to reuse and re-edit.

Every finished run is remembered. The main menu's **Records** button — or the **View** menu's
**Records** item during a run — opens a window listing your last 50 runs (outcome, wave and map), the
top five ranked by wave, and a best wave per map.

The main menu's **Daily** button (or `D`) starts one seeded run for today: a fixed map and a fixed
seed derived from the local date, thirty waves long, with no cheats, map cycling or mid-run saving.
You get one attempt per day — once it ends (victory, defeat, or `Esc`) the button reads
`Daily done — wave 22` until the next date, and the result is recorded alongside your other runs.

## Reading Help

During a run, open **Help → Show Help** or press **F1**. Use the arrow keys to explore
Contents, Enter to open a topic, and Page Up or Page Down to scroll. Use the **?** in the title
bar and select a game element to look up its topic.

For larger text, select **Aa** in the Help toolbar. The reader pauses the simulation while open.
Choose an unlocked topic from the list and scroll the article. Close the reader with **Close**
or **Esc** to return to the original Help window. Press **Esc** again to close Help.

## Development

Requires Node 22.18 or later (TypeScript types are stripped natively, no build step for the scripts).

```
npm install
npm run dev                     # local dev server
npm run build                   # type-check and bundle to dist/
npm run smoke                   # headless simulation checks
npm run balance -- --to 100     # headless balance harness
npm run balance -- --call-sweep # early-call trade curve at 25%, 50% and 75%
npm run balance -- --clicker    # pointer clicker (2 clicks/s + pointer levels) vs. no-click
npm run balance -- --cursor     # standard plan + two cursors vs. the standard plan
```

Flags after `--` are passed through to the script, because `npm` would swallow them otherwise.

## Technical notes

Browser game built with TypeScript, Vite and PixiJS. Everything is drawn as vectors at runtime —
there are no sprite sheets. The simulation core in `src/core` is deterministic and side-effect free,
so `scripts/smoke.mjs` and `scripts/balance.mjs` run it headlessly on Node. See
[`docs/design.md`](docs/design.md) and [`docs/architecture.md`](docs/architecture.md).

## Licence

MIT. See [LICENSE](LICENSE).
