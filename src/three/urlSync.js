import { overviewPath, elementPath, isotopePath } from '../routes.js';

// The address follows what is open, through history.replaceState: it only
// repaints the address, so the running React tree, its two WebGL contexts
// and the scene state inside them are left untouched. Reloading the page at
// that address reopens the same view (src/routes.js, useDeepLink.js).

function replace(path) {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === path) return;
  window.history.replaceState(null, '', path);
}

export function setUrlOverview() {
  replace(overviewPath());
}

export function setUrlElement(sym) {
  replace(elementPath(sym));
}

export function setUrlIsotope(sym, mass) {
  replace(isotopePath(sym, mass));
}
