# THEMES — palettes now, eras later

The game looks like Windows 95 because every colour in the view was chosen for Windows 95 and several
hundred of them are written where they are used. This document is the contract for making that a
choice instead of a fact.

Phase 1 is the visuals: a set of themes, switchable instantly and free from a submenu under Cheats,
with no gameplay effect. Era mechanics — a DOS theme that changes how waves spawn — are phase 3 and
this document only reserves the shape for them.

## Why it is not a small change

`PAL` in `src/view/chrome.ts` is a 16-role palette and the view layer reads it 592 times, so there is
already a seam. Two things stop it being a theme switch:

- **134 hex-shaped literals** in `src/view/*.ts` bypass the palette entirely, scattered across board,
  wall appearance, dialogs, effects, boss bars and the editor — five of the 134 are hash constants
  and about 129 are colours. Until they resolve to a role,
  a theme repaints the window frame and leaves the contents in Windows 95 colours.
- **Two module-level captures** — `const PANEL_FACE = PAL.face` in `bossBars.ts` and
  `const NO_BUILD_FLOOR = darken8(PAL.face)` in `mapsScreen.ts` — take their value at import time and
  would keep the old colour forever.

## The model

One table, one active id, one function that applies it.

```ts
export type ThemeId = 'win95' | 'winxp' | 'win7' | 'dos' | 'macos7';

export interface Palette { /* the roles below */ }
export interface Theme {
  id: ThemeId;
  /** i18n key, so the menu label is translated like everything else. */
  labelKey: string;
  colors: Palette;
  /**
   * Phase 3. Reserved now so a theme and an era are the same selection rather than two
   * settings that can disagree. Empty for every theme this branch ships.
   */
  era?: EraRules;
}
```

`PAL` stops being a constant and becomes the active theme's palette, mutated in place:

```ts
export const PAL: Palette = { ...THEMES.win95.colors };
export function setTheme(id: ThemeId): void { Object.assign(PAL, THEMES[id].colors); }
```

Mutating in place, rather than reassigning, is what keeps 592 existing reads working without an
import change anywhere. It also means every module-level capture has to be deleted, because a
capture is a snapshot of a mutable object and will not follow the switch.

## Roles

The current 16 roles conflate two ideas: `dark` is both "ink on a light surface" and "the deepest
bevel", and `title` is both "title bar" and "accent". A green-on-black theme cannot satisfy both
readings of either. Phase 1 splits them.

| Role | Meaning | Today |
|---|---|---|
| `desktop` | the area outside the window | `0x008080` |
| `face` | window, panel and dialog background | `0xc0c0c0` |
| `light`, `slight` | bevel: upper-left, and the hover variant | `0xdfdfdf`, `0xe0e0e0` |
| `highlight` | bevel: brightest edge, and selected-row fill | `0xffffff` |
| `shadow`, `dark` | bevel: lower-right, and the deepest edge | `0x808080`, `0x000000` |
| `text` | body ink | `0x000000` |
| `textDim` | **new** — disabled text, secondary labels | derived from `shadow` today |
| `title`, `titleInverse` | title bar fill and its text | `0x000080`, `0xffffff` |
| `accent` | **new** — replaces `navy` for links, focus and selection | `0x000080` |
| `tooltipFace` | **new** — the tooltip and dialog bubble fill | hardcoded cream `0xffffe1` |
| `ok`, `warn`, `danger` | **new** — the semantic accents currently named `teal`, `olive`, `maroon` | as named |
| `amber`, `purple` | kept for the cheats chip and boss bars | `0x806000`, `0x800080` |

Every raw literal maps to one of these. A literal that genuinely does not belong to a role — an enemy
body, a projectile, a damage flash — stays a literal in phase 1 and is listed in the follow-up at the
bottom of this document. The rule for the implementer: **if a colour changes when the window frame
changes, it is a role; if it describes a game entity, it is not.**

## The five themes

Starting values; they are a designer's to tune and a one-line change each.

| Role | Windows 95 | Windows XP | Windows 7 | MS-DOS | System 7 |
|---|---|---|---|---|---|
| `desktop` | `#008080` | `#3a6ea5` | `#0a2a4a` | `#000000` | `#aaaaaa` |
| `face` | `#c0c0c0` | `#ece9d8` | `#f0f0f0` | `#000000` | `#dddddd` |
| `light` | `#dfdfdf` | `#ffffff` | `#ffffff` | `#00aa00` | `#ffffff` |
| `slight` | `#e0e0e0` | `#f5f2e8` | `#fafafa` | `#00aa00` | `#eeeeee` |
| `highlight` | `#ffffff` | `#ffffff` | `#ffffff` | `#00ff00` | `#ffffff` |
| `shadow` | `#808080` | `#a0a0a0` | `#b0b0b0` | `#005500` | `#808080` |
| `dark` | `#000000` | `#000000` | `#000000` | `#00aa00` | `#000000` |
| `text` | `#000000` | `#000000` | `#000000` | `#00ff00` | `#000000` |
| `textDim` | `#808080` | `#7a7a7a` | `#8a8a8a` | `#008800` | `#808080` |
| `title` | `#000080` | `#0054e3` | `#1f1f1f` | `#000000` | `#000000` |
| `titleInverse` | `#ffffff` | `#ffffff` | `#ffffff` | `#00ff00` | `#ffffff` |
| `accent` | `#000080` | `#0054e3` | `#1f5f9f` | `#00ff00` | `#000080` |
| `tooltipFace` | `#ffffe1` | `#ffffe1` | `#f7f7f7` | `#000000` | `#ffffcc` |
| `ok` | `#008080` | `#1a7f37` | `#1a7f37` | `#00ff00` | `#008000` |
| `warn` | `#808000` | `#9a6700` | `#9a6700` | `#aaaa00` | `#808000` |
| `danger` | `#800000` | `#b32020` | `#b32020` | `#ff5555` | `#800000` |
| `amber` | `#806000` | `#8a6d00` | `#8a6d00` | `#ffb000` | `#806000` |
| `purple` | `#800080` | `#7a2a7a` | `#7a2a7a` | `#aa00aa` | `#800080` |

MS-DOS is the hard one and it is worth being explicit about why: the window face, the desktop and
the title bar are all black, so the window stops being a panel with a frame and becomes a bounded
region of text. That is the correct look and it will read as *broken* to anyone who has not seen a
DOS program. Phase 2 adds its box-drawing borders; in phase 1 the bevels carry it.

## Switching

```ts
function applyTheme(id: ThemeId): void {
  if (profile.theme === id) return;
  profile.theme = id;
  saveProfile(profile);
  setTheme(id);
  rebuildChromeAndView();   // no stale colour anywhere, including cached textures
  hud.showNotice(themeLabel(id));
}
```

Requirements:

- **Instant.** No reload, no restart, no confirmation dialog.
- **Free.** Not a purchase, not an unlock, no RP, no effect on a run. It is available on the menu the
  moment Cheats is open and it is not gated behind `cheatsUsed`.
- **Complete.** After the switch there is no pixel left in the previous palette. This is the part
  that fails quietly: `Text` and `Graphics` bake their fill at construction, so the chrome, HUD,
  board, dialogs and any cached textures are rebuilt rather than recoloured.
- **Harmless.** Switching mid-run does not pause, reset or perturb the simulation. The run's RNG and
  tick count are untouched.

## Menu

Cheats gains a `themes` submenu, after the Spawn flyout:

```ts
{
  id: 'themes',
  label: t('menu.cheats.themes'),
  submenu: THEME_ORDER.map((id) => ({
    id: 'theme:' + id,
    label: t(THEMES[id].labelKey),
    checked: id === profile.theme,
  })),
}
```

Dispatch mirrors `textSizeScale(id)`: an id starting `theme:` that resolves to a known theme is
applied, anything else falls through. The submenu uses the existing radio pattern — check mark, no
chevron, flyout to the side, RTL-mirrored.

## Persistence

`Profile.theme: ThemeId` in `src/core/save.ts`, default `'win95'`, sanitised on read the way
`uiScale` is: an unknown or missing value becomes `'win95'` rather than failing the load. Adding the
field must not bump `SAVE_VERSION` — it is additive and every existing save simply has no opinion.

## What phase 1 does not touch

**Art.** `public/art/README.md` is explicit: *"Colour belongs to the file. The game does not tint art
by default; a designer's palette wins."* A DOS window containing Windows 95 art is a deliberate
intermediate state, not a bug. Recolouring the art is phase 2 and it is a decision for the artist,
not something the engine should do behind their back.

Also out: per-theme fonts and chrome geometry (phase 2), era mechanics (phase 3), new art, and any
theme that changes gameplay balance.

## Files

- `src/view/chrome.ts` — `PAL` becomes mutable, the role table, `THEMES`, `setTheme`.
- `src/view/*.ts` — surface literals resolved to roles; every module-level `PAL` capture removed.
- `src/view/menu.ts` — `themeId(id)` helper beside `textSizeScale`.
- `src/main.ts` — the `themes` submenu in `buildMenu('cheats')`, the `theme:` dispatch, `applyTheme`.
- `src/core/save.ts` — the profile field and its sanitiser.
- `src/i18n/en/*` — `menu.cheats.themes` and five theme names; the other six catalogues get the same
  keys in English with `draft` still set, which is the existing convention.
- `docs/QUEUE.md` — this item moves to Doing.

## Smoke assertions

Above the summary line, in the existing style:

1. Every `ThemeId` in `THEME_ORDER` resolves in `THEMES`, and every palette has every role — a
   missing role is a `undefined` colour that Pixi renders black.
2. `setTheme('dos')` changes `PAL.text` to the DOS value and `setTheme('win95')` restores it.
3. `themeId('theme:winxp') === 'winxp'`, `themeId('theme:nope') === null`, `themeId('god-mode') === null`.
4. A profile with an unknown theme loads as `win95`; a profile with no theme field loads as `win95`.
5. The menu's themes entries carry exactly one `checked`, and it is the active theme.
6. A full theme round trip leaves the run's tick count and RNG seed unchanged.

## Definition of done

- Five themes selectable from Cheats → Themes, checked correctly, applied instantly.
- No raw `0xRRGGBB` literal remains in `src/view/*.ts` except the entity colours listed below.
- A screenshot of each theme at the same moment of a run, compared against the previous theme to
  confirm the whole window changed and no panel kept the old face.
- Switching mid-run, then finishing the run, records the same result as finishing without switching.
- `npm run build` and `npm run smoke` pass; the deploy is verified by bundle hash and by a string
  that only the new theme code emits.

## Entity colours left alone in phase 1

Tracked here so the follow-up is a list rather than an investigation: enemy bodies and their
damage flash, tower turret tints, projectile and shell colours, the pointer's own cursor art,
damage numbers, and the boss bars' health ramp. Each of these reads as *the game*, not as the
window, and recolouring them is a design decision per theme rather than a mechanical substitution.

Three more kinds of literal are exempt by category rather than by being an entity:

- **The wall tower's button shades** (`WALL_FACE`, `WALL_FACE_DISABLED`, `WALL_FACE_PRESSED`,
  `WALL_OUTLINE`, the raised/disabled/pressed bevel pairs). The wall is a tower with a Windows-button
  look, and mapping its six bespoke greys onto `face`/`slight`/`shadow` changed the shipped win95
  appearance — the pressed face went from `#b0b0b0` to `#808080`. It stays literal, which also means
  a wall in the DOS theme is a grey Windows button on a black board. That is the same deliberate
  intermediate state as the art.
- **Masks and no-tint whites.** A colour that exists to mask, silhouette or explicitly *not* tint a
  sprite is not a surface: `0xffffff` as a mask, `0x000000` and `0x4d4d4d` as dim tints. Routing
  them through a role would make a DOS highlight green and break the mask.
- **Numbers that look like colours.** `0x9e3779b9` and friends are hash constants. A grep for
  `0xRRGGBB` finds them; they are not colours.

Small surfaces that are neither entity nor mask were themed rather than exempted: the tooltip and
dialog bubble fill became `tooltipFace`, because a cream tooltip in the DOS theme is a stale-colour
bug that a player sees on the first hover.

## What shipped

Phase 1 as built differs from the draft above in two ways worth recording, because both were
mistakes the first implementation made and the second had to undo:

- **The palette is 18 roles, not 21.** `boardFloor`, `boardWall`, `boardRoute` and `info` were
  specified and never read: the board is art (`tile.svg`, `obstacle.svg`) and the route is drawn in
  `PAL.light`. A role nothing reads is a promise nothing keeps, so they were deleted rather than
  wired.
- **A module-level `const X = PAL.y` is the whole bug, in miniature.** The first pass left ten of
  them in `wallAppearance.ts` and two more in `tooltipText.ts` and `dialog.ts`. Every one of them
  compiles, passes the gate, and silently pins the win95 colour while the rest of the window
  changes. The rule is mechanical: **`PAL` may only be read inside a function or at draw time, never
  in a module-level initialiser.** A grep for `^export const [A-Z_]* *= *PAL\.` is the check, and it
  should return nothing.

## Phase 2 and 3, sketched

- **Phase 2 — era chrome.** DOS gets single-line box borders and a monospace face; System 7 gets a
  one-pixel rule and its striped title bar; XP gets rounded corners where the bevels are today. Fonts
  join the theme table. Optional: a scene-wide duotone filter for DOS, measured against the frame
  budget before it is adopted.
- **Phase 3 — era mechanics.** The `era` field on `Theme` becomes live: narrower spawn windows in
  DOS, a longer build phase in System 7, whatever the design lands on. It arrives with its own
  document, its own smoke assertions, and a rule that an era may never make a run unwinnable.
