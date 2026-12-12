// The label textures bake text into a canvas once, in whatever font is
// loaded at that moment. CanvasStackLazy loads LABEL_FONTS before the scene
// mounts; every face textures.js draws with has to be in that list.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { LABEL_FONTS } from '../src/three/labelFonts.js';

const fonts = new Set();
before(() => {
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : () => ({ width: 10 })),
    set: (t, k, v) => { if (k === 'font') fonts.add(v); t[k] = v; return true; },
  });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
});

// "700 60px "Space Grotesk", sans-serif" -> "700 Space Grotesk"
const face = (font) => {
  const m = /^(\d+) [\d.]+px ("?)([^",]+)\2/.exec(font);
  assert.ok(m, `unreadable font ${font}`);
  return `${m[1]} ${m[3]}`;
};

test('every face the labels are drawn in is loaded before the scene mounts', async () => {
  const { tileLabelTexture, isoLabelTexture, captionTexture, buildKeyTexture } = await import('../src/three/textures.js');
  const { CATEGORY_COLORS } = await import('../src/data/elements.js');
  tileLabelTexture('Fe', 26);
  tileLabelTexture('57-71*', null);
  isoLabelTexture('Fe', { mass: 56 });
  captionTexture('26p · 30n');
  buildKeyTexture(CATEGORY_COLORS);
  const drawn = [...new Set([...fonts].map(face))].sort();
  assert.ok(drawn.length >= 4, `only saw ${drawn}`);
  const loaded = new Set(LABEL_FONTS.map(face));
  assert.deepEqual(drawn.filter((f) => !loaded.has(f)), []);
});

test('nothing is loaded that no label uses', async () => {
  const drawn = new Set([...fonts].map(face));
  assert.deepEqual(LABEL_FONTS.map(face).filter((f) => !drawn.has(f)), []);
});
