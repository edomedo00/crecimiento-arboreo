/** Camera distances in scene units. Framing remains independent of the growth timeline. */
export const DEFAULT_CAMERA_DISTANCE = 12.5;
export const MIN_CAMERA_DISTANCE = 4.8;
export const MAX_CAMERA_DISTANCE = 15;

export function wheelZoomDistance(distance: number, delta: number, mode = 0, pageHeight = 800): number {
  const start = Number.isFinite(distance) ? distance : DEFAULT_CAMERA_DISTANCE;
  const pixels = Number.isFinite(delta) ? delta * (mode === 1 ? 16 : mode === 2 ? pageHeight : 1) : 0;
  const limitedDelta = Math.max(-240, Math.min(240, pixels));
  return Math.max(MIN_CAMERA_DISTANCE, Math.min(MAX_CAMERA_DISTANCE, start + limitedDelta * 0.0025));
}
