# Dev queue

The ordered list of what is being built next, and the only place the order lives. Chat moves on;
this file does not. Each entry says what "done" means, so an item can be closed without re-arguing
its scope, and links the spec that governs it.

Work is taken from the top. An item that needs a decision goes back to Sydney rather than sitting in
`doing` for a week.

**The list is never idle.** While `Next` has an unblocked item, something is in flight: when one merges,
the next is dispatched the same day rather than waiting to be asked. An item blocked on a person does
not count, and the one after it is taken instead.

## Doing

### 1. Themes — Windows XP, properly

- **Why:** the XP theme recolours a 95 window. Luna's caption gradient, rounded corners, glossy
  caption buttons and amber hover ring are the things that make it recognisable, and none of them
  are colours.
- **Spec:** `docs/THEMES-3.md`.
- **Done when:** XP has a 3-stop caption gradient, rounded top corners, 21 px caption buttons,
  Trebuchet MS captions and Luna's push-button/field grammar; the amber hover ring fires with the
  face unchanged; 95 and System 7 are untouched; a screenshot is compared against a reference and
  the differences named; build, smoke and deploy verified.

## Next

### 0. Themes, phase 2b — desktop furniture

- **Why:** 2a gives each theme its own window. The eras that people actually recognise also move the
  furniture: System 7 keeps its menus in a bar at the top of the screen, and a DOS program has no
  window at all.
- **Done when:** the Mac menu bar lives at the top of the screen with its own hit-testing, or that
  change is dropped with the reason recorded; XP's rounded corners and title gradient are decided the
  same way; a scene-wide duotone filter for DOS is measured against the frame budget and adopted or
  dropped with the number that decided it.
- **Blocked on:** Sydney's taste.

### 1. Native review of the six machine-draft catalogues

- **Why:** every non-English catalogue is `draft: true`. Machine translation is worst exactly where
  this UI lives — buttons, jargon, and short labels with no context.
- **Done when:** es, fr, ru, uk, zh-Hans and he have each been read by a speaker, the `draft` flag is
  dropped per locale as it is signed off, and the glossary traps (Hebrew Pointer/Cursor, Russian
  апгрейд on a button) are confirmed or overruled.
- **Known traps to settle first:** Hebrew has the pointer and the Cursor tower sharing a word in
  opposite directions — the clicking pointer is `סמן` while the Cursor tower is `מצביע` in
  `name.tower.cursor` and `tree.cursorLicence.name` but `סמן` in `tooltip.palette.cursor`,
  `tooltip.cursorName` and `ach.cursorFirst`. Pick one word for each concept before reading the rest.
  Ukrainian renders Endless as "Без меж"; confirm that is the name a player expects.
- **Blocked on:** people, not code. Nothing here can be closed by me.

## Housekeeping

Nothing outstanding. The branch and worktree sweep ran on 2026-11-21: 59 stale worktrees removed, 141
merged branches deleted, leaving `main` plus one spare detached checkout.

## Shipped recently

- **Tower identity pass** (`ed43df1`) — the minefield, the lobbed mortar, imperfect aim and the
  airburst flak, all described in `docs/TOWER-REVIEW.md`: mines hit for 60 and detonate 60% of the
  time (always on a boss) with a tier-scaled field that blocks building on its own tiles; Cannon
  shells drop to 8 tiles/s and are drawn on a faked 2.5D arc; Gun/Cannon/AA carry an aim error that
  can miss outright while the Marksman stays exact; Flak splashes 1.6 tiles against flyers only. The
  aim roll is derived from `missileSeed(tick, tower, shotCount)` so combat no longer perturbs the
  spawn RNG.

- **Themes, phase 2a** (`6a6f4de`) — each theme now draws its own chrome: bevel for 95/XP/7, box
  drawing for DOS, one-pixel rules and a pinstriped title bar for System 7. Fonts and the nine chrome
  metrics are theme-mutable, one shared checkbox replaces three, and smoke fails on any module-level
  capture of a theme value. `docs/THEMES-2.md`.

- **Themes, phase 1** (`HEAD`) — five palettes (Windows 95, XP, 7, MS-DOS, System 7) selected from
  Cheats -> Themes, applied instantly and free, mid-run safe, persisted as `Profile.theme`. `PAL` is
  now 18 mutable roles and every module-level capture of it is gone; 129 surface literals resolve to
  roles, entities and masks stay literal. `docs/THEMES.md`.

- **Marksman pays for its reach** (`d13f9cb`) — the Gun's branch-A fire interval now stretches by
  the same factor as its range (x1.6 / x1.9 / x2.2 at tiers 3-5): tier-5 DPS 19.5 -> 8.86 with
  reach and per-shot damage untouched.
- **No-Build tile** (`7e515a4`) — a third `TileKind` that is walkable and unbuildable: a 0.14-alpha
  shadow hatch in the tile pass, a fourth editor paint tool, tile value `3` in the share codec, and a
  darkened floor on thumbnails.
- **Cannon fires shells** (`43444e2`) — a real projectile at 14 tiles/s that leads its target and lands
  damage on impact; measured 0.0% against the old hitscan.
- **Loss returns to the menu** (`5ef44e8`) — the Game Over button is Main Menu and calls `exitRun`;
  `ctx.restart` and `hud.restart` are gone.
- **Synergy names in the tower tooltip** (`ccabc5e`) — one `Synergy:` line per row held, and
  `aa-sync` finally has a name: Synchronized Fire.
- **Ad progress bar** (`94cf196`) — 3 px along the bottom, dialog 220×98.
- **Seventeen maps** (`index-D-IrjDir`) — batch 3: Comb, Shelves, Pinwheel, Twin Halls, Ziggurat,
  Gauntlet, Quarry.
- **No enemy facing tick** (`51ac996`) — the weak-point notch is gone and the Help line that pointed at
  it now describes the mechanic instead.
- **No Cannon tracer** (`f922c58`) — the muzzle flash stays, the line to the target's old position goes.
- **Pathing tie-break** (`3339b01`) — momentum then tile parity: 33 direction changes against 28, the
  Corridor split improving from 26/14 to 22/18, and the drawn route smoothing with it.


- **Help, all three phases** — content audit with every number bound to its constant and six new
  topics (`docs/HELP-REVIEW.md`); the CHM chrome (print, Options, Locate, tree keys, context menu,
  topic count, all-words search, tooltips); all six catalogues translated.
- **Menu submenus** (`60d8616`) — Spawn is a real nested flyout with hover, flip, clamp, keyboard and
  RTL mirroring; `secondColumn` is gone.
- **Synergies batch 2** (`9790aa3`) — Chill, Interlock, Shatter and Buttress, with marks drawn in
  `Graphics` rather than new art.
- **Branch and worktree sweep** — 65 worktrees down to 2, 142 branches down to 1.
- **Per-locale chrome fit** (`3abbb26`) — 771 fit checks over seven locales, plus real overflow fixes in
  the catalogues. Restart Windows, Endless and the Global Upgrades title keep their meaning.
- **Tower licences** (`241fd58`) — eight RP-priced prestige unlocks; Early Access removed and its
  owners migrated to all eight licences.
- **Four more maps** (`58a0604`) — Moat, Hourglass, Trident, Switchyard, appended to `LEVELS`; ten
  maps, four rows, and the gallery's scrollbar reaches the last one.
- **Scrolling map gallery** (`4cd002e`) — three fixed columns, vertical scroll with a proportional
  scrollbar, wheel/thumb/track/PageUp/PageDown input, focus-follows-scroll and clipped cards, so any
  number of maps fits. 39 smoke checks at six and at twenty-six maps.
- **The Ladder is playable** (`4b42644`) — the `box(1, 16, 3, 8)` fill left the map with zero buildable
  tiles; the centre is hollow now and each band keeps a 2×2 balcony island.

- **Map selection gallery** (`30390ee`) — Play opens a six-card gallery; thumbnails are drawn at
  runtime from each level's walls and route, cached per level id; `pd.map.v1` remembers the last map.
- **Spotter synergy** (`ecabd19`) — a Marksman (Gun branch A) lends its range, capped at 5.5 tiles, to
  orthogonally adjacent AA and Cannon towers; max never sum, Minesweeper excluded, a downed Marksman
  spots nothing. Spec is `docs/SYNERGIES.md` §9.
- **Per-row synergy art** (`bf9a4c1`) — the spotter row draws its own chevroned link, so the two rows
  differ by shape as well as colour.
- **Tower Synergies** (`4e1703b`) — adjacent AAs hold their fire for a leader and land one volley;
  amber dashed edges below the tower bases, View → Synergy lines, a Help page, all seven locales.
- **Ad tips, ads localized** (`a891c44`) — the ad dialog carries a verified gameplay tip under the
  reward line; the six ad titles and messages finally live in the catalogue instead of in core.
Kept short on purpose — the last few things that landed, so "did we do that?" has an answer here
instead of in chat. Older history is `git log`.

- **Help text measured, not guessed** (`0e9b180`) — the `length × 13 × 0.6` ruler made Help pages
  look stretched with wide gaps between words; prose now measures with the real font metrics and RTL
  prose is flush right.
- **Menu bar measured per locale** (`e37c696`) — CJK words collided because layout assumed 7 px a
  letter; words are measured, and every locale must fit the bar without overlap.
- **No phantom turrets** (`71b4a0a`) — per-tower sprite pools are indexed by slot, so a wall that
  inherited a gun's slot kept drawing the gun's turret. Slots are cleared before redraw.
- **Help prose in all seven languages** (`5e7f438`, `24286db`) — 910/910 keys, still `draft`.
- **Victory message no longer under the title bar** (`df60c77`) — the block was centre-anchored and
  grew upward into the 20 px title bar.

## Deferred by request — not in the queue

Kept here so these do not get re-proposed as new work:

- **Steam packaging.** `electron/`, the preload bridge and the `pack:*` scripts exist and degrade to
  the plain web build; no AppID, no depot upload.
- **Music.** `src/audio/sfx.ts` only.
- **Art.** The artist fills in quality animations later; the SVGs are placeholders by design. The
  files whose current drawing is still mine are listed in `docs/ART-TODO.md`.
- **Touch input, difficulty selection, co-op.** See `docs/design.md`,
  "What is not built".
