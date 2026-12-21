import { Texture, type Graphics } from 'pixi.js';
import { COLS, ROWS, type TileKind } from '../../core/grid.ts';
import { artDpr, getArtTexture, rasterPixelSize } from '../art.ts';
import type { ThemeId } from '../chrome.ts';
import { hatchSegments } from '../wallAppearance.ts';
import { dosTile } from './dos.ts';

// Route ink must contrast with the playing surface, which need not be the window face.
export const fields = {
  win95:  { floor: 0xc0c0c0, wall: 0x606060, ink: 0x286e70, dash: 4, gap: 4, width: 3 },
  winxp:  { floor: 0xf6f5ed, wall: 0x6286c5, ink: 0x4776b7, dash: 5, gap: 4, width: 3 },
  win7:   { floor: 0xe0effa, wall: 0x426a89, ink: 0x3085b7, dash: 6, gap: 4, width: 3 },
  macos7: { floor: 0xffffff, wall: 0x000000, ink: 0x000000, dash: 3, gap: 5, width: 2 },
  dos:    { floor: 0x000000, wall: 0xaaaaaa, ink: 0x555555, dash: 4, gap: 6, width: 2 },
} satisfies Record<ThemeId, {
  floor: number; wall: number; ink: number; dash: number; gap: number; width: number;
}>;

type Painted = 'winxp' | 'win7' | 'macos7';
type Brush = CanvasRenderingContext2D;

function panel(c: Brush, size: number, inset: number, radius: number, fill: string | CanvasGradient): void {
  const side = size - inset * 2;
  if (side <= 0) return;
  c.beginPath();
  c.roundRect(inset, inset, side, side, radius);
  c.fillStyle = fill;
  c.fill();
}

function gradient(c: Brush, size: number, stops: [number, string][]): CanvasGradient {
  const fill = c.createLinearGradient(0, 0, 0, size);
  for (const [at, color] of stops) fill.addColorStop(at, color);
  return fill;
}

// Luna's ivory client area, rounded blue grip plates and paired light/dark ridges.
function luna(c: Brush, s: number, wall: boolean): void {
  c.fillStyle = '#c9c7ba';
  c.fillRect(0, 0, s, s);
  c.fillStyle = gradient(c, s, [[0, '#fffffc'], [0.8, '#f3f2e9'], [1, '#e8e6d8']]);
  c.fillRect(0, 0, s - 1, s - 1);
  if (!wall) return;
  panel(c, s, 0, 4, '#335e9d');
  panel(c, s, 1, 3, '#d9edff');
  panel(c, s, 2, 2, gradient(c, s, [[0, '#b6d6ff'], [0.22, '#8aafe7'], [0.86, '#6088c6'], [1, '#4169a8']]));
  const x = Math.round(s * 0.3);
  for (const dy of [-4, 0, 4]) {
    const y = Math.floor(s / 2) + dy;
    c.fillStyle = '#446aab';
    c.fillRect(x, y - 1, s - 2 * x, 1);
    c.fillStyle = '#c6e0ff';
    c.fillRect(x, y, s - 2 * x, 1);
  }
}

// Aero's fine inner white rim, glass seam and diagonal reflection.
function aero(c: Brush, s: number, wall: boolean): void {
  c.fillStyle = '#aecbdf';
  c.fillRect(0, 0, s, s);
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, s - 1, s - 1);
  c.fillStyle = gradient(c, s, [[0, '#f1f9ff'], [1, '#d9ebf8']]);
  c.fillRect(1, 1, s - 2, s - 2);
  if (!wall) return;
  panel(c, s, 0, 3, '#365770');
  panel(c, s, 1, 2, '#b6d7ed');
  panel(c, s, 2, 1, gradient(c, s, [
    [0, '#adcfe7'], [0.48, '#6e98b9'], [0.49, '#375f80'], [1, '#5f94b8'],
  ]));
  c.beginPath();
  c.moveTo(2, s - 2);
  c.lineTo(s * 0.57, 2);
  c.lineTo(s * 0.8, 2);
  c.lineTo(s * 0.23, s - 2);
  c.fillStyle = '#ffffff29';
  c.fill();
}

// One-bit paper with dotted rules. Keep the dither on whole logical pixels.
function system7(c: Brush, s: number, kind: TileKind): void {
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, s, s);
  c.fillStyle = '#000000';
  if (kind === 'blocked') {
    c.fillRect(0, 0, s, s);
    c.fillStyle = '#ffffff';
    c.fillRect(1, 1, s - 3, s - 3);
    c.fillStyle = '#000000';
    for (let y = 2; y < s - 3; y++) {
      for (let x = 2 + y % 2; x < s - 3; x += 2) c.fillRect(x, y, 1, 1);
    }
    return;
  }
  for (let i = 0; i < s; i += 4) {
    c.fillRect(i, 0, 1, 1);
    c.fillRect(0, i, 1, 1);
  }
  if (kind === 'no-build') {
    for (let y = 3; y < s; y += 4) {
      for (let x = 2 + (y % 8); x < s; x += 8) c.fillRect(x, y, 1, 1);
    }
  }
}

function paint(id: Painted, kind: TileKind, cell: number, pixels: number): Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = pixels;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.scale(pixels / cell, pixels / cell);
  if (id === 'macos7') system7(c, cell, kind);
  else {
    (id === 'winxp' ? luna : aero)(c, cell, kind === 'blocked');
    if (kind === 'no-build') {
      c.beginPath();
      for (const p of hatchSegments(1, 1, cell - 2, 6)) {
        c.moveTo(p.x1, p.y1);
        c.lineTo(p.x2, p.y2);
      }
      c.strokeStyle = id === 'winxp' ? '#88631952' : '#2a61914a';
      c.stroke();
    }
  }
  const texture = Texture.from(canvas);
  if (id === 'macos7') texture.source.scaleMode = 'nearest';
  return texture;
}

// One set per view, shared by all cells. Only generated textures belong to this cache.
// The classic 95 bevel and riveted steel plate are supplied by the SVG loader.
export class FieldTiles {
  private key = '';
  private readonly cache = new Map<TileKind, Texture | null>();

  texture(id: ThemeId, kind: TileKind, cell: number): Texture | null {
    if (id === 'dos') return null;
    if (id === 'win95') return getArtTexture(kind === 'blocked' ? 'obstacle' : 'tile', cell);
    const pixels = id === 'macos7' ? cell : rasterPixelSize(cell, artDpr());
    const key = id + '/' + cell + '/' + pixels;
    if (this.key !== key) {
      for (const tex of this.cache.values()) tex?.destroy(true);
      this.cache.clear();
      this.key = key;
    }
    if (!this.cache.has(kind)) this.cache.set(kind, paint(id, kind, cell, pixels));
    return this.cache.get(kind) ?? null;
  }
}

// Draw the fallback or any marks that sit on top of a loaded tile.
export function fieldMarks(g: Graphics, id: ThemeId, kind: TileKind, x: number, y: number, s: number, textured: boolean): void {
  if (id === 'dos') return dosTile(g, x, y, s, kind);
  if (!textured) {
    const style = fields[id];
    g.rect(x, y, s, s).fill(kind === 'blocked' ? style.wall : style.floor);
    g.rect(x, y, s, 1).rect(x, y, 1, s).fill({ color: style.wall, alpha: 0.45 });
  }
  if (id === 'win95' && kind === 'blocked') {
    // Cover the SVG's sunken rim with the raised Win95 button bevel. Scale
    // the highlight and shadow with the plate so the old rim cannot peek through.
    const depth = Math.max(1, Math.round(s / 16));
    for (let i = 0; i < depth; i++) {
      const side = s - 2 * i;
      const right = x + s - i - 1, bottom = y + s - i - 1;
      g.rect(x + i, y + i, side, 1).rect(x + i, y + i, 1, side).fill(i === 0 ? 0xffffff : 0xdfdfdf);
      g.rect(x + i + 1, bottom, side - 1, 1).rect(right, y + i + 1, 1, side - 1).fill(i === 0 ? 0x000000 : 0x808080);
    }
  }
  if (kind === 'no-build' && (!textured || id === 'win95')) {
    for (const p of hatchSegments(x + 1, y + 1, s - 2, 5)) {
      g.moveTo(p.x1, p.y1).lineTo(p.x2, p.y2);
    }
    g.stroke({ width: 1, color: fields[id].wall, alpha: 0.32 });
  }
}

// Close the outside edge of the grid where it meets the unused part of the well.
export function fieldBorder(g: Graphics, id: ThemeId, board: { x: number; y: number; cell: number }): void {
  if (id === 'dos') return;
  const { x, y, cell } = board;
  const w = COLS * cell, h = ROWS * cell;
  if (id === 'win95') {
    g.rect(x - 1, y - 1, w + 2, 1).rect(x - 1, y, 1, h).fill(0x808080);
    g.rect(x - 1, y + h, w + 2, 1).rect(x + w, y, 1, h).fill(0xffffff);
    return;
  }
  const edge = id === 'macos7' ? 0x000000 : id === 'winxp' ? 0x7f9db9 : 0x91afc5;
  g.rect(x - 0.5, y - 0.5, w + 1, h + 1).stroke({ width: 1, color: edge });
}
