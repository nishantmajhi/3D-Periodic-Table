// Pinch to zoom: two fingers on a touchscreen, or a pinch on a touchpad,
// which the browser delivers as a wheel event with ctrlKey set.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { pinchFactorFromWheel, PinchTracker } from '../src/input/gestures.js';
import { useCameraStore } from '../src/store/cameraStore.js';

const initial = useCameraStore.getState();
beforeEach(() => useCameraStore.setState({ radius: initial.radius }));
const close = (a, b, msg, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} vs ${b}`);

test('a plain wheel is not a pinch', () => {
  assert.equal(pinchFactorFromWheel({ ctrlKey: false, deltaY: -40 }), null);
});

test('a touchpad pinch reports exactly the scale the fingers made', () => {
  // Chromium turns a touchpad pinch of scale s into ctrl+wheel events whose
  // deltaY add up to -100 ln s: spreading the fingers is negative.
  let factor = 1;
  for (let i = 0; i < 10; i++) factor *= pinchFactorFromWheel({ ctrlKey: true, deltaY: (-100 * Math.log(1.5)) / 10 });
  close(factor, 1.5, 'spread to 1.5x');
  factor = 1;
  for (let i = 0; i < 10; i++) factor *= pinchFactorFromWheel({ ctrlKey: true, deltaY: (100 * Math.log(1.5)) / 10 });
  close(factor, 1 / 1.5, 'pinched to 1/1.5');
});

test('a quick pinch is followed exactly, however large its events', () => {
  // A 1.5x pinch as Chrome delivered it: one event carried most of it.
  let factor = 1;
  for (const deltaY of [-3.279, -32.771, -4.497]) factor *= pinchFactorFromWheel({ ctrlKey: true, deltaY });
  close(factor, Math.exp(40.547 / 100), 'all three events count in full');
});

test('a ctrl + mouse wheel notch zooms as the plain wheel does, not by e', () => {
  assert.equal(pinchFactorFromWheel({ ctrlKey: true, deltaY: -100 }), null);
  assert.equal(pinchFactorFromWheel({ ctrlKey: true, deltaY: 100 }), null);
});

test('two fingers moving apart zoom in by the ratio of their distances', () => {
  const p = new PinchTracker();
  assert.equal(p.down(1, 100, 100), false, 'one finger is not a pinch');
  assert.equal(p.move(1, 110, 100), null);
  assert.equal(p.down(2, 210, 100), true, 'the second finger starts one');
  close(p.move(2, 310, 100), 2, 'apart 100 -> 200');
  close(p.move(1, 160, 100), 0.75, 'together 200 -> 150');
});

test('pinch factors multiply up to the overall change in finger distance', () => {
  const p = new PinchTracker();
  p.down(1, 0, 0); p.down(2, 100, 0);
  let total = 1;
  for (const x of [120, 150, 90, 60]) total *= p.move(2, x, 0);
  close(total, 0.6, 'from 100 apart to 60 apart');
  p.up(2);
  assert.equal(p.move(1, 5, 5), null, 'one finger left: no pinch');
  assert.equal(p.active, false);
});

test('a third finger is ignored rather than wrecking the pinch', () => {
  const p = new PinchTracker();
  p.down(1, 0, 0); p.down(2, 100, 0); p.down(3, 50, 50);
  assert.equal(p.move(3, 80, 80), null);
  close(p.move(2, 200, 0), 2, 'still the first two');
});

test('zoomBy moves the camera in by the factor, inside the same limits as the wheel', () => {
  const { zoomBy } = useCameraStore.getState();
  zoomBy(2);
  close(useCameraStore.getState().radius, initial.radius / 2, 'twice as close');
  zoomBy(0.5);
  close(useCameraStore.getState().radius, initial.radius, 'and back');
  zoomBy(100);
  assert.equal(useCameraStore.getState().radius, 6);
  zoomBy(0.001);
  assert.equal(useCameraStore.getState().radius, 26);
});
