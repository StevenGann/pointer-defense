# Era chrome art

Window furniture for a theme era. These are **not** game sprites: the rules in the parent
[`README.md`](../README.md) (32 × 32 viewBox, the 28 px silhouette, the enemy and tower naming table)
do not apply here. What applies is below.

## Why these are files

A caption button is a shape with lighting on it: an arc, a gradient, a specular streak, a glyph with a
particular weight. Expressed as code that is a hundred lines of `Graphics` calls that only a programmer
can revise; expressed as an SVG it is a drawing an artist can open, adjust and hand back. The code keeps
the geometry that depends on state — where the button sits, how big it is, what it does when you click
it — and draws its own version underneath at all times.

## The contract

- **Author at 3×.** A 21 px caption button is a **63 × 63** file with `viewBox="0 0 63 63"`. The engine
  downsamples once, which is where the smooth edges come from.
- **Colour is tokens, never baked.** Any fill or stroke the palette owns is written `{{faceTop}}`,
  `{{rimFoot}}`, `{{glyph}}` and so on. The loader substitutes them from the live skin before
  rasterising, so five palettes need one file each, not sixty. A file must always render standalone
  with plain values filled in, so you can look at it.
- **Never the only drawing path.** The procedural button is drawn every frame; the texture is laid over
  it only once it has decoded. A missing, broken or slow file costs polish and never the control.
- **Geometry is not yours.** Position and hit box come from `computeLunaTitleControls`. The file fills a
  rect; it does not choose one.

## Files

`<era>/caption-<kind>-<state>.svg`

- kind: `min`, `max`, `close`
- state: `normal`, `hot`, `pressed`

## Tokens currently supplied

| Token | Meaning |
|---|---|
| `faceTop`, `faceUpper`, `faceMid`, `faceLower`, `faceFoot` | the face, five stops of a radial ramp from the lit upper-left corner outward |
| `lip` | the 1 px line inside the top and left of the outline |
| `edgeSoft` | the second line in from the right and foot |
| `edge` | the darkest line, directly inside the right and foot of the outline |
| `rimFoot` | the 1 px outline (white on Luna) |
| `glyph` | the minimise bar / maximise square / close X |

Windows XP's values are in [`docs/THEMES-3.md`](../../../docs/THEMES-3.md), section
"Corrected against XP.css". The token values come from `captionButtonTokens` in
`src/view/skins/luna.ts`.
