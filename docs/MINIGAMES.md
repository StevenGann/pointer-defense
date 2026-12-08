# Easter egg minigames

Status: design, not built. Owner: Guppy. Written 2026-12-08. Embryonic: the shape is decided, the
contents are not.

Small games live inside the desktop as movable windows, in the tradition of the games that shipped
with the operating systems this one imitates. They run *while Pointer Defense is running*, and they
feed it. The Help window already proves the pattern: a panel that exists inside the game, drawn with
the active skin, that the player can put where they like.

## The window layer

The Help window is a one-off. It becomes a window manager:

- **Open, drag, focus, close.** A window has a title bar, a body and the skin's frame. Dragging moves
  it, a press inside brings it to the front, close removes it.
- **Input goes where the pointer is.** A press inside a window's rect belongs to the window; a press
  anywhere else belongs to the board. No window ever captures input outside itself and no window
  pauses the game.
- **Only the focused window ticks.** Two open windows cost one window's worth of work. The game runs
  on a fixed tick and the window layer shares it rather than starting timers of its own.
- **Positions are remembered** per window in the save, so a player who parks Minesweeper in the
  corner finds it there next session. Positions are not part of a *run*; they are a preference.

## The reward contract

A minigame may pay the main game salvage, through one narrow function with a hard ceiling. The rules
exist because the alternative is a game where the optimal play is to ignore the tower defence:

- **Capped per wave.** A window can contribute at most a fixed share of a wave's salvage — proposed
  **10%** — no matter how well it is played.
- **Scaled to progress.** Rewards scale with the wave the player has reached, so a minigame cannot be
  farmed on wave 1 before the first spawn.
- **Nothing structural.** No minigame awards integrity, tower licences, map unlocks or prestige
  currency. Salvage only, and only inside the cap.
- **Attention is optional.** A player who never opens a window loses 10% of their potential income,
  not the game. The tower defence stays the game.

If a minigame cannot be made to fit inside those caps, it pays nothing and is decoration, which is a
perfectly good outcome — a joke does not have to pay.

## Candidates

| Idea | Nod to | Reward |
|---|---|---|
| Minesweeper | Windows 3.1 / 95 Minesweeper | salvage trickle, per-clear |
| Pinball | 3D Pinball: Space Cadet | one-off bonus on a high score |
| Solitaire | Windows 95 Solitaire | salvage trickle |
| A corridor shooter | Wolfenstein / DOOM | none — pure joke |
| A text editor | Notepad | none, but it holds a note the vault does not |

The corridor shooter is the one to be careful with: see "Names and art" below.

## Names and art

The nods are mechanical and stylistic. They are **not** a licence to use another company's assets,
names, logos or characters. Mechanics and genres are not ownable; the names `DOOM`, `Wolfenstein`,
`Minesweeper` as a product identity, and every sprite and sound in them are. Each minigame needs its
own name, its own art and its own audio, made in this game's style. A player should recognise the
joke without the game ever having to explain it, and a lawyer should not be able to find a copy.

## Open questions and the default answer

- **How do they open?** From a menu (proposed: a "Games" submenu under Cheats, alongside the theme
  selector) and from an icon in the tray.
- **Do they pause the game?** No. Pausing on focus would make them free to exploit, and the whole
  point is juggling.
- **Can a minigame be played at defeat and victory screens?** Yes, on the menu, outside a run.
- **How many at once?** Two open, one ticking.
- **Do they respect the era?** The chrome follows the active skin like every other window. The game
  inside does not.
