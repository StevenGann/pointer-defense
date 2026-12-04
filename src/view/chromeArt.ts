import { Texture } from 'pixi.js';
import { rasterPixelSize } from './art.ts';

/**
 * Era furniture that is art rather than arithmetic: the caption buttons today, the rest of the window
 * chrome as later eras need it. Files live in `public/art/chrome/<era>/` and carry `{{token}}` placeholders
 * for every colour a palette owns, so one file serves every palette (five palettes x three kinds x
 * three states would otherwise be forty-five hand-tinted files).
 *
 * The caller always draws its procedural version first. A texture is only ever overlaid when one has
 * decoded, so a missing, broken or slow asset costs decoration and never the control itself - the
 * rule the caption atlas earned the hard way (docs/THEMES-3.md).
 */

type Tokens = Readonly<Record<string, string>>;

const images = new Map<string, HTMLImageElement>();
const textures = new Map<string, Texture>();
const pending = new Set<string>();

function chromeUrl(era: string, name: string): string {
  const base = import.meta.env?.BASE_URL ?? '/';
  return `${base}art/chrome/${era}/${name}.svg`;
}

function substitute(svg: string, tokens: Tokens): string {
  return svg.replace(/\{\{(\w+)\}\}/g, (_whole, key: string) => tokens[key] ?? '#000000');
}

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function tokenKeyOf(tokens: Tokens): string {
  return Object.keys(tokens)
    .sort()
    .map((k) => `${k}=${tokens[k]}`)
    .join('&');
}

/**
 * The chrome art as a texture at `logicalPx`, or null while it loads (or if the file is absent).
 * Callers draw their procedural version every frame regardless, so a null here is invisible.
 */
export function chromeTexture(
  era: string,
  name: string,
  logicalPx: number,
  tokens: Tokens,
): Texture | null {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const id = `${era}/${name}`;
  const imageKey = `${id}#${tokenKeyOf(tokens)}`;
  const texKey = `${imageKey}@${logicalPx}`;

  const cached = textures.get(texKey);
  if (cached) return cached;

  const image = images.get(imageKey);
  if (!image) {
    if (!pending.has(imageKey)) {
      pending.add(imageKey);
      fetch(chromeUrl(era, name))
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.text();
        })
        .then((svg) => {
          const img = new Image();
          img.src = svgDataUrl(substitute(svg, tokens));
          return img.decode().then(() => img);
        })
        .then((img) => {
          images.set(imageKey, img);
        })
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err);
          console.warn(`[chrome-art] ${id} unavailable (${msg}); the drawn version stands`);
        })
        .finally(() => pending.delete(imageKey));
    }
    return null;
  }

  const px = rasterPixelSize(logicalPx, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, px, px);
  const tex = Texture.from(canvas);
  textures.set(texKey, tex);
  return tex;
}
