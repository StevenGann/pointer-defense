import type { Graphics } from 'pixi.js';
import { FONT } from '../metrics.ts';
import type { Rect } from '../chrome.ts';
import type { Skin, State } from '../skin.ts';

// IBM colour adapter text attributes, in hardware order. Keep the board art independent.
export const VGA = [
  0x000000, 0x0000aa, 0x00aa00, 0x00aaaa, 0xaa0000, 0xaa00aa, 0xaa5500, 0xaaaaaa,
  0x555555, 0x5555ff, 0x55ff55, 0x55ffff, 0xff5555, 0xff55ff, 0xffff55, 0xffffff,
] as const;
const [black, , , , , , , silver, grey, , green, cyan, red, magenta, yellow, white] = VGA;
export const dosColors = {
  desktop: black, face: black, light: silver, slight: grey, highlight: grey,
  shadow: silver, dark: grey, text: white, textDim: silver, title: black,
  titleInverse: white, accent: cyan, tooltipFace: black, ok: green,
  warn: yellow, danger: red, amber: yellow, purple: magenta, cursor: white,
};

// Integer fills keep parallel strokes apart even on odd-sized panels.
function rule(g: Graphics, r: Rect, color: number, inset = 0): void {
  const x = Math.round(r.x) + inset, y = Math.round(r.y) + inset;
  const w = Math.round(r.w) - 2 * inset, h = Math.round(r.h) - 2 * inset;
  if (w < 2 || h < 2) return;
  g.rect(x, y, w, 1).rect(x, y + h - 1, w, 1)
    .rect(x, y + 1, 1, h - 2).rect(x + w - 1, y + 1, 1, h - 2).fill(color);
}

function clear(g: Graphics, r: Rect): void {
  g.rect(r.x, r.y, r.w, r.h).fill(black);
}

function ink(state?: State): number {
  if (state === 'disabled') return grey;
  if (state === 'pressed' || state === 'selected') return yellow;
  return state === 'hot' || state === 'focused' ? cyan : silver;
}

// Square brackets occupy the label gutters, with no bevel or simulated depth.
function brackets(g: Graphics, r: Rect, color: number, pad = 0): void {
  const y = Math.round(r.y) + pad, h = Math.round(r.h) - 2 * pad;
  const n = Math.min(4, Math.floor(r.w / 4));
  for (const side of [-1, 1]) {
    const x = Math.round(r.x) + (side < 0 ? pad : Math.round(r.w) - pad - 1);
    const start = side < 0 ? x : x - n + 1;
    g.rect(x, y, 1, h).rect(start, y, n, 1).rect(start, y + h - 1, n, 1).fill(color);
  }
}

function push(g: Graphics, r: Rect, state: State): void {
  clear(g, r);
  brackets(g, r, ink(state), 1);
  if (r.h >= 40 || state === 'hot' || state === 'pressed' || state === 'selected') rule(g, r, ink(state), 1);
}

function selection(g: Graphics, r: Rect): void {
  g.rect(r.x, r.y, r.w, r.h).fill(silver);
}

function separator(g: Graphics, x: number, y: number, length: number, vertical = false): void {
  g.rect(Math.round(x), Math.round(y), vertical ? 1 : length, vertical ? length : 1).fill(grey);
}

function field(g: Graphics, r: Rect, state?: State): void {
  clear(g, r);
  rule(g, r, state ? ink(state) : grey);
}

export const dosSkin: Skin = {
  id: 'dos', inset: 3,
  frame(g, r, active) {
    clear(g, r);
    rule(g, r, active ? silver : grey);
    rule(g, r, grey, 2);
  },
  caption(g, r) {
    clear(g, r);
    separator(g, r.x, r.y + r.h - 1, r.w);
  },
  captionButton(g, r, kind, state) {
    const x = Math.floor(r.x + r.w / 2), y = Math.floor(r.y + r.h / 2);
    const color = state === 'disabled' ? grey : kind === 'close' ? red : ink(state);
    brackets(g, r, state === 'hot' ? yellow : color);
    if (kind === 'min') g.rect(x - 2, y + 2, 5, 1).fill(color);
    else if (kind === 'max') rule(g, { x: x - 2, y: y - 2, w: 5, h: 5 }, color);
    else {
      for (let i = -2; i <= 2; i++) g.rect(x + i, y + i, 1, 1).rect(x + i, y - i, 1, 1);
      g.fill(color);
    }
  },
  surface(g, r, face, state = 'normal') {
    if (face === 'none') return;
    if (face === 'raised') push(g, r, state);
    else if (face === 'tab') this.tab(g, r, state);
    else if (face === 'header') this.header(g, r, state);
    else if (face === 'flat') clear(g, r);
    else field(g, r, state === 'normal' ? undefined : state);
  },
  push, field, panel: field, group: field, separator,
  header(g, r) {
    clear(g, r);
    separator(g, r.x, r.y + r.h - 1, r.w);
  },
  tab(g, r, state) {
    push(g, r, state);
    if (state === 'selected') g.rect(r.x + 2, r.y + r.h - 2, r.w - 4, 1).fill(yellow);
  },
  checkbox(g, r, { check, filled, state }) {
    clear(g, r);
    brackets(g, r, ink(state));
    if (check || filled) g.rect(r.x + 3, r.y + 3, r.w - 6, r.h - 6).fill(green);
  },
  radio(g, r, on, state) { this.checkbox(g, r, { check: on, state }); },
  focusRing(g, r) { rule(g, r, yellow, 2); },
  selection,
  scrollTrack(g, r) {
    clear(g, r);
    const x = Math.floor(r.x + r.w / 2);
    for (let y = r.y; y < r.y + r.h; y += 4) g.rect(x, y, 1, 1);
    g.fill(silver);
  },
  scrollThumb(g, r, state) { g.rect(r.x + 2, r.y, Math.max(1, r.w - 4), r.h).fill(ink(state)); },
  scrollArrowLen: () => 0,
  scrollBarW: w => w,
  scrollArrow(g, r, dir, state) {
    const x = Math.floor(r.x + r.w / 2), y = Math.floor(r.y + r.h / 2);
    const v = dir === 'up' || dir === 'down';
    const sign = dir === 'up' || dir === 'left' ? -1 : 1;
    for (let i = -2; i <= 2; i++) {
      const d = sign * (1 - Math.abs(i));
      g.rect(x + (v ? i : d), y + (v ? d : i), 1, 1);
    }
    g.fill(ink(state));
  },
  menuBar: clear,
  menuItem(g, r, state) {
    if (state === 'hot' || state === 'selected' || state === 'pressed') selection(g, r);
  },
  menuPanel(g, r) { field(g, r, 'normal'); },
  font: () => FONT,
  textColor: role => ({ body: white, dim: silver, inverse: black, accent: cyan, disabled: silver })[role],
  captionTextColor: () => white,
  shadow: () => null,
  cursor(_kind, g, x, y) { g.rect(x, y, 8, 12).fill(white); },
};

// Mark cell intersections like a text-mode grid. Dense slashes distinguish solid
// walls from the sparse cross marks on passable, unbuildable cells.
export function dosTile(g: Graphics, x: number, y: number, cell: number, kind: 'blocked' | 'buildable' | 'no-build'): void {
  const r = { x, y, w: cell, h: cell };
  clear(g, r);
  if (kind === 'blocked') {
    rule(g, r, silver, 1);
    const end = cell - 4;
    for (let i = 4; i < 2 * end - 4; i += 6) {
      const a = Math.max(4, i - end), b = i - a;
      if (b > a) g.moveTo(x + a, y + b).lineTo(x + b, y + a);
    }
    g.stroke({ width: 1, color: grey });
    return;
  }
  for (const dx of [0, cell - 1]) for (const dy of [0, cell - 1]) {
    g.rect(x + (dx ? cell - 4 : 0), y + dy, 4, 1)
      .rect(x + dx, y + (dy ? cell - 4 : 0), 1, 4);
  }
  g.fill(grey);
  if (kind === 'no-build') {
    const c = Math.floor(cell / 2);
    for (let i = -4; i <= 4; i++) g.rect(x + c + i, y + c + i, 1, 1).rect(x + c + i, y + c - i, 1, 1);
    g.fill(red);
  }
}
