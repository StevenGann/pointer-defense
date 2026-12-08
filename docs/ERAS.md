# Eras

Status: design, not built. Owner: Guppy. Written 2026-12-08.

An era is a skin, a map collection and a set of rules that only apply inside that collection. The
rendering contract — palettes, chrome styles, metrics, the antialiased atlas — is
`docs/THEMES.md` and `THEMES-2.md` through `THEMES-5.md`. This document decides what an era *means*
to the game.

The five eras are Windows 95, XP, 7, Mac OS and MS-DOS. Win95 is the game's home and is free. DOS
ships hidden.

## What an era owns

| | Owned by the era | Not owned by the era |
|---|---|---|
| Look | skin, chrome style, metrics, fonts | — |
| Maps | its collection | — |
| Rules | mechanics active on its maps only | — |

A run's rules come from the map's home era, never from the skin being worn. This is the one
structural decision the whole design rests on, and the reason is in "Bonuses" below.

## Unlocking

1. **Win95** is available from the first launch, with map 1 of its collection and nothing else.
2. **Each era unlocks when every map in the previous collection has been completed.** Completing a
   map means finishing its final wave. The eight-map Win95 core therefore has to be played through
   before XP opens.
3. **DOS is hidden.** It does not appear in the era list at all until it is discovered, and it is
   discovered by entering the existing Konami code while the era selector is open
   (`docs/KONAMI-CHEATS.md`). Once discovered it unlocks by the same completion rule as the rest.

An earlier draft had prestige currency buying the era collections. That is withdrawn: a player who
has completed the previous era has already paid, and charging again makes the prestige economy
compete with progression for the same achievement. Prestige buys exactly one thing in this design —
the Theme Selector.

## Bonuses and mechanics

Each era has a mechanical identity, not a stat multiplier:

- **Win95** — the plain core. No modifiers. It is the game as designed, and it must stay complete
  and satisfying on its own.
- **XP** — abundance. Open fields, long routes, generous salvage, more build slots. The era where
  the player has enough and the question is what to do with it.
- **7** — state change. Shutters, routes that move, structures that come back online; the map stops
  being finished when it is built.
- **Mac** — symmetry and precision. Mirrored geometry, few decisive placements, high-value chokepoints.
- **DOS** — scarcity and sharpness. Tight corridors, thin salvage, cheap towers, no forgiveness. The
  old game the others are descended from.

**Bonuses bind to the map set, not to the skin.** Once the Theme Selector is unlocked a player can
wear any skin on any map, and if an era's bonus followed the skin, the selector would become a
numbers choice with one correct answer. Binding the rules to the map keeps the selector cosmetic,
which is what makes it safe to give away.

**Distinct rather than ranked.** The four mechanical identities should be comparable in strength and
different in kind. An endgame player is *meant* to feel overpowered — that feeling is the reward for
finishing the game — but no era should be the one you pick because it is simply bigger.

## The Theme Selector

An endgame prestige unlock. It offers every skin for every map, including DOS once discovered.
It changes appearance only. It is the single prestige purchase tied to eras; licences, tree nodes
and specs are unaffected (`docs/PRESTIGE.md`).

## Size of a collection

Proposed, not fixed:

- Win95 core: **8 maps**, the curriculum in `docs/PROGRESSION.md`.
- XP, 7, Mac: **6 maps** each, opened one at a time as the previous is completed.
- DOS: **5 maps**, deliberately the hardest, and hidden.

Total at 1.0 if all ship: 31 maps. Any era can ship later than launch without breaking the chain,
because the chain is a completion rule rather than a fixed list.

## Open questions and the default answer

- **Does completing a map mean reaching the final wave, or clearing it without losing integrity?**
  Default: reaching the final wave and surviving it — a win is a win, and integrity is already a
  scoring axis elsewhere.
- **Can a player who has unlocked XP still play Win95 maps?** Default: yes, forever. Unlocking adds,
  it never replaces.
- **Do dailies use era rules?** Default: the daily runs on the player's highest unlocked era's rules,
  because a daily that silently reverted to Win95 would make every daily the same map pool.
- **Does the Theme Selector include DOS before it is discovered?** Default: no. A hidden era that the
  selector advertises is not hidden.
