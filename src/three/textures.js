import * as THREE from 'three';

// All label textures are baked once into a small canvas and then reused as
// a sprite that can end up rendered quite large on screen (a popped isotope
// cube fills a good chunk of the viewport). Canvas text is rasterized at
// the canvas's native pixel size, so if that's too low for how large the
// sprite ends up on screen, fine glyph details -- like IBM Plex Mono's
// numeral "1", which has a small top flag/serif rather than a plain
// vertical bar -- get destroyed by aliasing once magnified, and can end up
// looking like a stray mark instead of a digit. SS supersamples every
// canvas texture (drawn at SS× resolution, then displayed at the original
// world size) so thin glyph features survive magnification cleanly.
const SS = 3;

// Canvas textures don't need mipmapping (they're sprites that get
// magnified far more often than minified), and letting three.js generate
// mipmaps for a non-power-of-two canvas can itself introduce blur/artifacts
// on thin text. Force plain linear filtering with no mip chain instead.
function labelTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  return tex;
}

export function tileLabelTexture(text, num) {
  const w = 160, h = 160;
  const c = document.createElement('canvas');
  c.width = w * SS; c.height = h * SS;
  const ctx = c.getContext('2d');
  ctx.scale(SS, SS);
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  if (num) {
    ctx.fillStyle = 'rgba(235,245,250,0.6)';
    ctx.font = '500 20px "IBM Plex Mono", monospace';
    ctx.fillText(num, 10, 8);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f2f8fc';
  const clean = text.replace('*', '');
  const fsize = clean.length > 3 ? 34 : 60;
  ctx.font = `700 ${fsize}px "Space Grotesk", sans-serif`;
  ctx.fillText(clean, w / 2, h / 2 + (clean.length > 3 ? 2 : 14));
  return labelTexture(c);
}

export function isoLabelTexture(sym, iso) {
  const w = 220, h = 220;
  const c = document.createElement('canvas');
  c.width = w * SS; c.height = h * SS;
  const ctx = c.getContext('2d');
  ctx.scale(SS, SS);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff6e6';
  const fsize = sym.length > 2 ? 56 : 72;
  ctx.font = `700 ${fsize}px "Space Grotesk", sans-serif`;
  ctx.fillText(sym, w / 2, h / 2 - 20);
  // NOTE: this must request a weight that's actually loaded (see the
  // IBM+Plex+Mono @import in globals.css) -- requesting an unloaded weight
  // here previously caused the browser to fall back to a completely
  // different font for this line, silently baked into the texture forever.
  ctx.font = '600 28px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#ffd9a0';
  ctx.fillText('mass ' + iso.mass, w / 2, h / 2 + 32);
  // Note: no separate "Element-Mass" (e.g. "Calcium-40") line here on
  // purpose -- the symbol above plus "mass N" already say exactly that;
  // iso.name is still used elsewhere (e.g. DetailPanel) where the symbol
  // isn't already right there next to it.
  return labelTexture(c);
}

export function captionTexture(text) {
  const w = 280, h = 90;
  const c = document.createElement('canvas');
  c.width = w * SS; c.height = h * SS;
  const ctx = c.getContext('2d');
  ctx.scale(SS, SS);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#cfe7ef';
  ctx.font = '600 32px "IBM Plex Mono", monospace';
  ctx.fillText(text, w / 2, h / 2);
  return labelTexture(c);
}

// The key lies flat on the floor. Its text looks the size of the guide
// panel's (#hud, since removed at the author's request) from the starting
// view, in the author's window, a maximised one on a 1366x768 screen. In
// that view the plaque is 402px across, so the canvas is laid out in those
// screen pixels. The fonts are the panel's faces at 92% of its sizes. Text
// on the key is sampled between screen pixels and spreads over a row or two
// more than the panel's pixel-snapped text. At the panel's own sizes it
// measured 20% heavier and looked larger; at 92% its ink is within 3% of
// the panel's. tests/categoryKey.test.js projects the key through the real
// camera and checks the sizes, so moving the camera or resizing the plaque
// fails it. The canvas is drawn at 4x and mipmapped, which makes its level
// 2 exactly the size the key is on screen there, so the GPU draws the text
// from that level as sharp as the panel's. At 7x it blended in level 3,
// narrower than the key on screen, and the magnified result was blurred and
// looked heavier than the panel. 4x also leaves room to zoom in, and the
// mip chain keeps it smooth when zoomed out.
const KEY_SS = 4;
const KEY_W = 402;
const KEY_TEXT = { label: 11.5, title: 12, titleSpacing: 0.24 };

export function buildKeyTexture(categoryColors, aspect = 9.8 / 2.94) {
  const w = KEY_W, h = Math.round(KEY_W / aspect);
  const c = document.createElement('canvas');
  c.width = w * KEY_SS; c.height = h * KEY_SS;
  const ctx = c.getContext('2d');
  ctx.scale(KEY_SS, KEY_SS);
  // Square corners and no border, like the element tiles. Without a border
  // the plaque is told from the floor by colour, so it is darker than it.
  ctx.fillStyle = 'rgba(2,3,5,0.94)';
  ctx.fillRect(0, 0, w, h);

  const pad = 10, top = 7;
  ctx.fillStyle = '#8fd8ea'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.font = `600 ${KEY_TEXT.title}px "Space Grotesk", sans-serif`;
  ctx.letterSpacing = `${KEY_TEXT.titleSpacing}px`;
  ctx.fillText('ELEMENT CATEGORIES', pad, top);
  ctx.letterSpacing = '0px';

  const rule = top + KEY_TEXT.title + 6;
  ctx.strokeStyle = 'rgba(120,170,200,0.25)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(pad, rule); ctx.lineTo(w - pad, rule); ctx.stroke();

  const items = [
    ['Alkali metal', categoryColors.alkali],
    ['Alkaline earth', categoryColors.alkaline],
    ['Transition metal', categoryColors.transition],
    ['Post-transition', categoryColors.posttrans],
    ['Metalloid', categoryColors.metalloid],
    ['Nonmetal', categoryColors.nonmetal],
    ['Halogen', categoryColors.halogen],
    ['Noble gas', categoryColors.noble],
    ['Lanthanide', categoryColors.lanthanide],
    ['Actinide', categoryColors.actinide],
  ];
  // Three columns, filled downwards: the metals, then the rest, then the
  // f-block. Each cell is a swatch (1.2em), a 0.5em gap and the label.
  const cols = 3, rows = Math.ceil(items.length / cols);
  const cw = (w - 2 * pad) / cols, y0 = rule + 3, ch = (h - 6 - y0) / rows;
  const size = KEY_TEXT.label;
  ctx.font = `400 ${size}px Inter, sans-serif`;
  ctx.textBaseline = 'middle';
  items.forEach((it, i) => {
    const cx = pad + Math.floor(i / rows) * cw;
    const cy = y0 + ((i % rows) + 0.5) * ch;
    const sw = size * 1.2;
    ctx.fillStyle = '#' + it[1].toString(16).padStart(6, '0');
    ctx.fillRect(cx, cy - sw / 2, sw, sw);
    ctx.fillStyle = '#dbe7ef';
    ctx.fillText(it[0], cx + sw + size * 0.5, cy);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { width: w, height: h };
  return tex;
}

// The scene is tone-mapped (ACES filmic, React Three Fiber's default), which
// suits the lit tiles. The key is flat text meant to match the guide panel's
// DOM text, so it skips tone mapping, and with an sRGB texture its pixels
// reach the screen as painted. Tone-mapped, its plaque was crushed to near
// black and the edges of its letters were brightened, which made the text
// look heavier than the panel's.
export function buildKeyMaterial(tex) {
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, toneMapped: false });
}
