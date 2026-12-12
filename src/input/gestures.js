// Pinch to zoom, as numbers: no DOM, no camera. HitLayer feeds it events
// and passes the factors to useCameraStore.zoomBy. A factor above 1 zooms in.

// A touchpad pinch reaches the page as wheel events with ctrlKey set, whose
// deltaY add up to -100 ln(scale) in Chromium (and so in WebView2), so
// exp(-deltaY / 100) recovers the scale exactly. Each event is a small part
// of the pinch: a quick 1.5x pinch arrived here as -3.3, -32.8 and -4.5. A
// mouse wheel turned with Ctrl held sends 100 a notch, which read as a pinch
// would zoom by e. So a delta of PINCH_MAX or more is taken as a wheel
// notch and zooms as the plain wheel does (null here).
const WHEEL_PER_E = 100;
const PINCH_MAX = 50;

export function pinchFactorFromWheel({ ctrlKey, deltaY }) {
  if (!ctrlKey || Math.abs(deltaY) >= PINCH_MAX) return null;
  return Math.exp(-deltaY / WHEEL_PER_E);
}

// Two fingers on a touchscreen. The factor for each move is the new
// distance between the first two fingers down over the previous one, so
// the factors multiply up to the overall change. Further fingers are
// ignored; lifting one of the two ends the pinch.
export class PinchTracker {
  constructor() {
    this.points = new Map();
    this.last = 0;
  }

  get active() {
    return this.points.size >= 2;
  }

  pair() {
    const [a, b] = [...this.points.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  // Returns whether a pinch is now under way.
  down(id, x, y) {
    if (this.points.size >= 2) return true;
    this.points.set(id, { x, y });
    if (this.active) this.last = this.pair();
    return this.active;
  }

  // Returns the zoom factor since the last move, or null if this finger is
  // not part of a pinch.
  move(id, x, y) {
    const p = this.points.get(id);
    if (!p) return null;
    p.x = x; p.y = y;
    if (!this.active) return null;
    const now = this.pair();
    const factor = this.last > 0 && now > 0 ? now / this.last : 1;
    this.last = now;
    return factor;
  }

  up(id) {
    this.points.delete(id);
  }
}
