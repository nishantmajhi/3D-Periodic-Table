// The category key: a plaque lying on the floor in the empty groups 3-12 of
// periods 1-3, with its text baked into a texture. From the starting view
// its text looks the size, and has the weight, of the (since removed)
// guide panel's text, and its labels must not run into each other.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { CATEGORY_KEY_LAYOUT, CATEGORY_COLORS, tableLayout, TILE } from '../src/data/elements.js';
import { overviewCamera } from './scene.js';

// Advance widths at 100px, measured in the app with the bundled fonts:
// Inter 400 for the labels, Space Grotesk 600 for the title.
const AT_100PX = {
  'Alkali metal': 540, 'Alkaline earth': 645, 'Transition metal': 752, 'Post-transition': 691,
  Metalloid: 432, Nonmetal: 454, Halogen: 393, 'Noble gas': 477, Lanthanide: 523, Actinide: 386,
  'ELEMENT CATEGORIES': 1033,
};
const TITLE = 'ELEMENT CATEGORIES';

// The author's window: maximised on a 1366x768 screen.
const AUTHOR = [1366, 696];

const drawn = [], rects = [];
let arcs = 0;
before(() => {
  const state = { font: '', letterSpacing: '0px' };
  const ctx = new Proxy(state, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === 'measureText') return (s) => ({ width: (AT_100PX[s] ?? 60 * s.length) * (px(t.font) / 100) });
      if (k === 'fillText') return (s, x, y) => drawn.push({ s, x, y, font: t.font, letterSpacing: t.letterSpacing });
      if (k === 'fillRect') return (x, y, w, h) => rects.push({ x, y, w, h, fill: t.fillStyle });
      if (k === 'arcTo') return () => { arcs++; };
      return () => {};
    },
    set: (t, k, v) => { t[k] = v; return true; },
  });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
});

const px = (font) => parseFloat(/(\d+(\.\d+)?)px/.exec(font)[1]);
const weight = (font) => /^(\d+) /.exec(font)[1];
const width = (d) => (AT_100PX[d.s] ?? 60 * d.s.length) * px(d.font) / 100;

// The type of the guide panel (#hud) the key was matched to, as its CSS
// declared it: Inter 400 at 12.5px for the text, Space Grotesk 600 at 13px
// with .02em letter-spacing for the title. The author later removed the
// panel; the key keeps the look it was matched to.
function hudCss() {
  return {
    text: { size: 12.5, weight: '400' },
    title: { size: 13, weight: '600', spacing: 0.02 * 13 },
  };
}

async function build() {
  drawn.length = 0; rects.length = 0; arcs = 0;
  const { buildKeyTexture } = await import('../src/three/textures.js');
  const { w, h } = CATEGORY_KEY_LAYOUT;
  return buildKeyTexture(CATEGORY_COLORS, w / h);
}

const labelsOf = () => drawn.filter((d) => d.s in AT_100PX && d.s !== TITLE);

// Screen pixels per canvas pixel of the key, from the starting view, across
// its middle.
function screenScale(tex, [width, height]) {
  const cam = overviewCamera(width, height);
  const { x, z, w } = CATEGORY_KEY_LAYOUT;
  const a = new THREE.Vector3(x - w / 2, 0.05, z).project(cam);
  const b = new THREE.Vector3(x + w / 2, 0.05, z).project(cam);
  return ((b.x - a.x) / 2) * width / tex.userData.width;
}

test('the key fills most of the gap it sits in', () => {
  const k = CATEGORY_KEY_LAYOUT;
  const cells = tableLayout();
  const at = (sym) => cells.find((c) => c.el.sym === sym).position;
  const gapW = (at('B')[0] - TILE / 2) - (at('Be')[0] + TILE / 2);
  const gapH = (at('Sc')[2] - TILE / 2) - (at('H')[2] - TILE / 2);
  assert.ok(k.w >= 0.9 * gapW, `width ${k.w} of ${gapW.toFixed(2)}`);
  assert.ok(k.h >= 0.85 * gapH, `height ${k.h} of ${gapH.toFixed(2)}`);
});

// Text on the key is sampled between screen pixels, so each line spreads
// over a row or two more than the panel's pixel-snapped DOM text and
// carries more ink. Set at the panel's own sizes it measured 20% (labels)
// and 16% (title) heavier than a DOM copy beside it, and the author saw it
// as larger. At 92% of the panel's sizes the ink is within 3% of the
// panel's: that is the size that looks equal.
const LOOKS_EQUAL = 0.92;

test("from the starting view, the key's text looks the guide panel's size, in its weight", async () => {
  const tex = await build();
  const hud = hudCss();
  const s = screenScale(tex, AUTHOR);
  const labels = labelsOf();
  assert.equal(labels.length, 10);
  for (const d of labels) {
    const want = hud.text.size * LOOKS_EQUAL;
    assert.ok(Math.abs(px(d.font) * s - want) <= 0.2, `"${d.s}" is ${(px(d.font) * s).toFixed(2)}px on screen, want ${want.toFixed(2)}px`);
    assert.equal(weight(d.font), hud.text.weight, `"${d.s}" weight`);
  }
  const title = drawn.find((d) => d.s === TITLE);
  const want = hud.title.size * LOOKS_EQUAL;
  assert.ok(Math.abs(px(title.font) * s - want) <= 0.2, `title is ${(px(title.font) * s).toFixed(2)}px on screen, want ${want.toFixed(2)}px`);
  assert.equal(weight(title.font), hud.title.weight, 'title weight');
  assert.ok(Math.abs(parseFloat(title.letterSpacing) * s - hud.title.spacing * LOOKS_EQUAL) <= 0.03, `title letter-spacing ${title.letterSpacing}`);
});

test('the key has square corners, and so do its swatches, like the element tiles', async () => {
  await build();
  assert.equal(arcs, 0, 'something on the key is drawn with rounded corners');
  assert.equal(rects.length, 11, 'the plaque and ten swatches');
});

// Without a border, the plaque is told apart from the floor by its colour
// alone. It is painted darker than the scene's background (--bg).
test('the plaque is clearly darker than the floor around it', async () => {
  const tex = await build();
  const css = fs.readFileSync(new URL('../src/globals.css', import.meta.url), 'utf8');
  const bg = /--bg:\s*#([0-9a-f]{6})/i.exec(css)[1].match(/../g).map((h) => parseInt(h, 16));
  const plaque = rects.find((r) => r.x === 0 && r.y === 0 && r.w === tex.userData.width);
  assert.ok(plaque, 'a plaque covering the whole key');
  const [r, g, b, a] = /rgba?\(([^)]+)\)/.exec(plaque.fill)[1].split(',').map(Number);
  const seen = [r, g, b].map((v, i) => v * (a ?? 1) + bg[i] * (1 - (a ?? 1)));
  const lum = ([x, y, z]) => 0.2126 * x + 0.7152 * y + 0.0722 * z;
  assert.ok(lum(seen) <= lum(bg) - 7, `plaque ${lum(seen).toFixed(1)} against the floor's ${lum(bg).toFixed(1)}`);
});

test('the labels stay at least 10px tall in the default window too', async () => {
  const tex = await build();
  const onScreen = Math.min(...labelsOf().map((d) => px(d.font))) * screenScale(tex, [1264, 761]);
  assert.ok(onScreen >= 10, `${onScreen.toFixed(1)}px`);
});

test('no label runs into the next swatch or off the plaque', async () => {
  const tex = await build();
  const edge = tex.userData.width - 6;
  const rows = Object.values(Object.groupBy(labelsOf(), (d) => d.y));
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    for (let i = 0; i < row.length; i++) {
      const end = row[i].x + width(row[i]);
      const limit = i + 1 < row.length ? row[i + 1].x - px(row[i + 1].font) * 2 : edge;
      assert.ok(end <= limit, `"${row[i].s}" ends at ${end.toFixed(1)}, past ${limit.toFixed(1)}`);
    }
  }
  const title = drawn.find((d) => d.s === TITLE);
  assert.ok(title.x + width(title) <= edge, 'the title fits');
});

test('the key is mipmapped, since it is mostly shown smaller than drawn', async () => {
  const tex = await build();
  assert.equal(tex.generateMipmaps, true);
  assert.equal(tex.minFilter, THREE.LinearMipmapLinearFilter);
});

// The GPU picks a mip level from how many texels fall on a screen pixel. If
// that is 7, it blends level 2 with level 3, which is narrower than the key
// is on screen. That level is magnified back up, so the text comes out
// blurred and visibly heavier than the guide panel's. When the ratio is a
// power of two, one level is the on-screen size, and the text is drawn from
// it as sharp as the panel's.
test('from the starting view, one mip level of the key is its size on screen', async () => {
  const tex = await build();
  const cam = overviewCamera(...AUTHOR);
  const { x, z, w, h } = CATEGORY_KEY_LAYOUT;
  const scr = (px_, pz) => new THREE.Vector3(px_, 0.05, pz).project(cam);
  const across = ((scr(x + w / 2, z).x - scr(x - w / 2, z).x) / 2) * AUTHOR[0];
  const down = ((scr(x, z - h / 2).y - scr(x, z + h / 2).y) / 2) * AUTHOR[1];
  for (const [name, texels, pixels] of [['across', tex.image.width, across], ['down', tex.image.height, down]]) {
    const ratio = texels / pixels, level = Math.round(Math.log2(ratio));
    assert.ok(Math.abs(ratio / 2 ** level - 1) <= 0.03, `${name}: ${ratio.toFixed(2)} texels per pixel, not a power of two`);
  }
});

// React Three Fiber renders with ACES filmic tone mapping and treats a
// texture with no colour space as linear. Through that, the key's dark
// plaque was crushed to near black, and the half-covered pixels at the
// edges of its letters were brightened, so its text looked heavier than the
// panel's DOM text at the same size. The key's pixels must reach the screen
// as they were drawn.
test('the key is drawn as painted: an sRGB texture, not tone-mapped', async () => {
  const { buildKeyTexture, buildKeyMaterial } = await import('../src/three/textures.js');
  assert.equal(typeof buildKeyMaterial, 'function', 'textures.js builds the key material');
  const tex = buildKeyTexture(CATEGORY_COLORS);
  assert.equal(tex.colorSpace, THREE.SRGBColorSpace);
  const mat = buildKeyMaterial(tex);
  assert.equal(mat.map, tex);
  assert.equal(mat.toneMapped, false);
  assert.equal(mat.transparent, true);
});
