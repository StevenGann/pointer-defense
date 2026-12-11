import type { Application, Container } from 'pixi.js';
import { Sprite } from 'pixi.js';

/**
 * The in-game performance readout, toggled from the Cheats menu.
 *
 * The point is to answer "why does this build feel slow?" without a profiler attached, so the
 * numbers are chosen to separate the four costs that can each look like "lag":
 *
 *   - FPS and frame interval: is the compositor actually holding the refresh rate?
 *   - `js`: time the tick callback spent in JavaScript this frame.
 *   - `sim`: the slice of that spent inside `step()`.
 *   - `draw`: the slice spent in the Pixi draw calls.
 *
 * If `js` is small and the frame interval is large, the time is going somewhere outside the tick —
 * GPU, compositing, or a display running at an unexpected rate. If `js` is close to the interval,
 * the game itself is the cost and the per-stage numbers say which stage.
 *
 * It renders into the DOM rather than the Pixi stage on purpose: a sprite-based readout would be
 * part of the cost it is trying to measure.
 *
 * It sits in the bottom-left rather than the top-left because the window's menu bar is along the
 * top, and the only way to turn the readout off is that menu. Click-through (`pointer-events: none`)
 * keeps the menu usable even if the two overlap, but a readout you cannot see past is a trap.
 */

export interface PerfHudContext {
  readonly app: Application;
  readonly root: Container;
  readonly quality: () => string;
  readonly boardCell: () => number;
  readonly clientSize: () => { w: number; h: number };
  readonly uiScale: () => number;
}

export interface PerfHud {
  /** Show or hide the readout without rebuilding it. */
  setVisible(on: boolean): void;
  /** Record one frame. All values are milliseconds. */
  frame(jsMs: number, simMs: number, frameMs: number): void;
}

/** How many frames the rolling statistics remember (about two seconds at 60 fps). */
const WINDOW = 120;

/** How often the text is rewritten. Rewriting it every frame would measure the readout too. */
const REDRAW_MS = 250;

const STYLE =
  'position:fixed;left:6px;bottom:6px;z-index:9999;margin:0;padding:6px 8px;background:#000c;' +
  'color:#0f0;font:11px/1.35 monospace;white-space:pre;pointer-events:none;' +
  'text-shadow:0 0 2px #000';

interface Sample {
  frame: number;
  js: number;
  sim: number;
}

export function createPerfHud(ctx: PerfHudContext): PerfHud {
  const box = document.createElement('pre');
  box.style.cssText = STYLE;
  box.style.display = 'none';
  box.textContent = 'perf: warming up';
  document.body.appendChild(box);

  const samples: Sample[] = [];
  let lastRedraw = 0;
  let visible = false;

  // Static facts about the renderer are read once: they cannot change without a reload, and asking
  // the GL context for them every frame is exactly the kind of thing that makes a HUD lie.
  let gpu = 'unknown';
  let rendererName = 'unknown';
  try {
    const r = ctx.app.renderer as unknown as {
      name?: string;
      gl?: WebGL2RenderingContext & { getExtension(name: string): unknown };
    };
    rendererName = r.name ?? 'unknown';
    const gl = r.gl;
    const info = gl?.getExtension('WEBGL_debug_renderer_info') as
      | { UNMASKED_RENDERER_WEBGL: number }
      | undefined;
    if (gl !== undefined && info !== undefined) {
      gpu = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    }
  } catch {
    // A canvas fallback has no GL context; the readout still works without it.
  }

  const countSprites = (node: Container, depth: number, acc: { n: number }): void => {
    if (depth > 12) return;
    if (node instanceof Sprite) acc.n += 1;
    for (const child of node.children) countSprites(child as Container, depth + 1, acc);
  };

  const percentiles = (values: number[]): { avg: number; p95: number; max: number } => {
    if (values.length === 0) return { avg: 0, p95: 0, max: 0 };
    const sorted = [...values].sort((a, b) => a - b);
    const sum = sorted.reduce((a, b) => a + b, 0);
    return {
      avg: sum / sorted.length,
      p95: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))],
      max: sorted[sorted.length - 1],
    };
  };

  const redraw = (): void => {
    const frames = samples.map((s) => s.frame);
    const js = samples.map((s) => s.js);
    const sim = samples.map((s) => s.sim);
    const f = percentiles(frames);
    const j = percentiles(js);
    const s = percentiles(sim);
    const fps = f.avg > 0 ? 1000 / f.avg : 0;

    const sprites = { n: 0 };
    countSprites(ctx.root, 0, sprites);

    const textures = (ctx.app.renderer as unknown as { texture?: { managedTextures?: unknown[] } })
      .texture?.managedTextures?.length;
    const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const client = ctx.clientSize();

    box.textContent = [
      `fps ${fps.toFixed(1)}  frame ${f.avg.toFixed(1)}ms  p95 ${f.p95.toFixed(1)}  max ${f.max.toFixed(1)}`,
      `js ${j.avg.toFixed(2)}ms  sim ${s.avg.toFixed(2)}  draw ${Math.max(0, j.avg - s.avg).toFixed(2)}`,
      `renderer ${rendererName}  ${gpu}`,
      `screen ${Math.round(client.w)}x${Math.round(client.h)}  dpr ${window.devicePixelRatio.toFixed(2)}  ui ${ctx.uiScale()}  cell ${ctx.boardCell()}`,
      `quality ${ctx.quality()}  sprites ${sprites.n}  textures ${textures ?? '?'}  heap ${
        heap === undefined ? '?' : `${Math.round(heap.usedJSHeapSize / 1048576)} MB`
      }`,
      `frames ${samples.length}/${WINDOW}`,
    ].join('\n');
  };

  return {
    setVisible(on: boolean): void {
      visible = on;
      box.style.display = on ? 'block' : 'none';
      if (on) redraw();
    },
    frame(jsMs: number, simMs: number, frameMs: number): void {
      if (!visible) return;
      samples.push({ js: jsMs, sim: simMs, frame: frameMs });
      if (samples.length > WINDOW) samples.shift();
      const now = performance.now();
      if (now - lastRedraw < REDRAW_MS) return;
      lastRedraw = now;
      redraw();
    },
  };
}
