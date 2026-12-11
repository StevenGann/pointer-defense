import { Application, Container, Sprite } from 'pixi.js';
import { artUrl, svgWithIntrinsicSize } from '../view/art.ts';

/** The slice of the view state the readout needs, passed in so this module owns no globals. */
export interface DiagnosticsContext {
  readonly app: Application;
  readonly root: Container;
  readonly boardCell: () => number;
  readonly clientSize: () => { w: number; h: number };
  readonly uiScale: () => number;
}

const STYLE =
  'position:fixed;left:6px;top:6px;z-index:10000;margin:0;padding:6px 8px;background:#000d;' +
  'color:#0f0;font:11px/1.35 monospace;white-space:pre;pointer-events:none';

/**
 * `?diag=1`: an on-screen readout of everything that decides sprite size, for field reports of the
 * form "the sprites look squashed". It also rasterises one asset exactly as the game does and measures
 * how much of the square the ink covers, which separates "the game sized the sprite wrong" from "the
 * browser rasterised the SVG wrong" — the two causes that look identical in a screenshot.
 *
 * Off unless asked for: the query parameter is the only entry point.
 */
export function installDiagnosticsIfRequested(ctx: DiagnosticsContext): void {
  if (new URLSearchParams(location.search).get('diag') !== '1') return;

  const box = document.createElement('pre');
  box.style.cssText = STYLE;
  document.body.appendChild(box);

  const pinSvg = svgWithIntrinsicSize;
  const samples: string[] = [];
  let probe = 'probe pending';

  /**
   * Rasterise an SVG at `size` square and report the ink box. `raw` is the file as served, `pinned` is
   * the same file after `svgWithIntrinsicSize` — the two differ only in a browser that cannot handle an
   * SVG with no intrinsic size, which is exactly the bug this readout exists to catch.
   */
  const measure = async (text: string, size: number): Promise<string> => {
    const img = new Image();
    img.src = `data:image/svg+xml;utf8,${encodeURIComponent(text)}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext('2d');
    if (g === null) return 'no 2d context';
    g.drawImage(img, 0, 0, size, size);
    const px = g.getImageData(0, 0, size, size).data;
    let minx = size;
    let maxx = -1;
    let miny = size;
    let maxy = -1;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (px[(y * size + x) * 4 + 3] <= 8) continue;
        if (x < minx) minx = x;
        if (x > maxx) maxx = x;
        if (y < miny) miny = y;
        if (y > maxy) maxy = y;
      }
    }
    return `nat ${img.naturalWidth}x${img.naturalHeight} ink ${maxx - minx + 1}x${maxy - miny + 1}`;
  };

  void (async () => {
    try {
      const text = await (await fetch(artUrl('board/obstacle.svg'))).text();
      const [raw, pinned] = await Promise.all([measure(text, 128), measure(pinSvg(text), 128)]);
      probe = `probe raw ${raw} | pinned ${pinned} of 128`;
    } catch {
      probe = 'probe failed';
    }
  })();

  const collect = (node: Container, depth: number): void => {
    if (samples.length >= 5 || depth > 14) return;
    if (node instanceof Sprite && node.visible && node.texture.width > 1) {
      const t = node.texture;
      samples.push(
        `spr ${node.width.toFixed(1)}x${node.height.toFixed(1)} tex ${t.width}x${t.height} ` +
          `scale ${node.scale.x.toFixed(2)},${node.scale.y.toFixed(2)}`,
      );
    }
    for (const child of node.children) collect(child as Container, depth + 1);
  };

  const update = (): void => {
    samples.length = 0;
    collect(ctx.root, 0);
    const canvas = ctx.app.canvas;
    const rect = canvas.getBoundingClientRect();
    const client = ctx.clientSize();
    box.textContent = [
      `vp ${window.innerWidth}x${window.innerHeight} dpr ${window.devicePixelRatio}`,
      `canvas ${canvas.width}x${canvas.height} css ${rect.width.toFixed(1)}x${rect.height.toFixed(1)}`,
      `renderer ${ctx.app.renderer.resolution} screen ${ctx.app.screen.width}x${ctx.app.screen.height}`,
      `root scale ${ctx.root.scale.x},${ctx.root.scale.y} ui ${ctx.uiScale()}`,
      `board cell ${ctx.boardCell()} client ${Math.round(client.w)}x${Math.round(client.h)}`,
      probe,
      ...samples,
    ].join('\n');
    requestAnimationFrame(update);
  };
  requestAnimationFrame(update);
}
