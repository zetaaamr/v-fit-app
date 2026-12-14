/** Live overlay count (each owns a WebGL context); readable as window.__vfitOverlays. */
let liveOverlays = 0;

export function countOverlay(delta: number) {
  liveOverlays += delta;
  if (typeof window !== 'undefined') (window as Window & { __vfitOverlays?: number }).__vfitOverlays = liveOverlays;
}
