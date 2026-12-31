import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CAMERA_DISTANCE, MIN_CAMERA_DISTANCE, MAX_CAMERA_DISTANCE, wheelZoomDistance } from '../src/scene/camera-controls.ts';

test('the camera starts closer, allows close detail and limits zooming out', () => {
  assert.ok(DEFAULT_CAMERA_DISTANCE < 16.5);
  assert.ok(MAX_CAMERA_DISTANCE < 21);
  assert.ok(MIN_CAMERA_DISTANCE < 13);
  let close = DEFAULT_CAMERA_DISTANCE, far = DEFAULT_CAMERA_DISTANCE;
  for (let i = 0; i < 100; i++) {
    close = wheelZoomDistance(close, -120);
    far = wheelZoomDistance(far, 120);
  }
  assert.equal(close, MIN_CAMERA_DISTANCE);
  assert.equal(far, MAX_CAMERA_DISTANCE);
});

test('zoom input is gentle, normalizes line deltas and ignores invalid values', () => {
  assert.ok(wheelZoomDistance(12.5, 100) - 12.5 < 0.8);
  assert.equal(wheelZoomDistance(12.5, 1, 1), wheelZoomDistance(12.5, 16, 0));
  assert.equal(wheelZoomDistance(12.5, Infinity), 12.5);
  assert.ok(Number.isFinite(wheelZoomDistance(NaN, 1)));
});
