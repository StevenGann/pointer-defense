/**
 * Screen / device-pixel-ratio helpers, kept Pixi-free so the smoke harness can assert the backing
 * store invariant headlessly.
 *
 * `devicePixelRatio` is not a constant: it changes when the window moves to a display with another
 * scale factor, when the OS scale changes, and when the browser zooms. Use the live ratio up to the renderer pixel budget.
 */

/** The live device pixel ratio, or 1 when unavailable (headless / no window). */
export function liveDevicePixelRatio(): number {
  return (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
}

/** Keep a landscape playfield on rotation-locked phones. */
export function gameViewport(w: number, h: number, touch: boolean) {
  const rotated = touch && h > w;
  return { width: Math.max(1, rotated ? h : w), height: Math.max(1, rotated ? w : h), rotated };
}

export function cssViewportSize() {
  return gameViewport(window.innerWidth, window.innerHeight, navigator.maxTouchPoints > 0);
}

/** Bound high-density MSAA work to a 1440p buffer without downsampling native 1x.
 * Quarter steps avoid invalidating all rasterized art on every pixel of a resize. */
export function renderRatio(width: number, height: number, dpr: number): number {
  return Math.min(dpr, Math.max(1, Math.floor(4 * Math.sqrt(3686400 / (width * height))) / 4));
}

/** Invert the clockwise CSS rotation before applying the stage scale. */
export function canvasOffset(x: number, y: number, width: number, rotated: boolean) {
  return rotated ? { x: y, y: width - x } : { x, y };
}

/** The backing-store size a canvas must have to be crisp at `dpr` for a CSS size. */
export function backingStorePixelSize(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
): { width: number; height: number } {
  return { width: Math.round(cssWidth * dpr), height: Math.round(cssHeight * dpr) };
}
