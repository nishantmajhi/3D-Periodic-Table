// The addresses the app answers to, and what each one opens:
//
//   /                                   the table
//   /element/<symbol>                   that element's isotopes
//   /element/<symbol>/isotope/<mass>    that isotope's atom
//
// parseRoute gives the scene its initialTarget for the address the page was
// loaded at (null for the table); urlSync.js writes the address back as the
// user moves around. Anything else opens the table.

function decode(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

export function parseRoute(pathname) {
  const parts = pathname.split('/').filter(Boolean).map(decode);
  if (parts.includes(null) || parts[0] !== 'element') return null;
  if (parts.length === 2) return { symbol: parts[1] };
  if (parts.length === 4 && parts[2] === 'isotope') {
    const mass = parseInt(parts[3], 10);
    return { symbol: parts[1], mass: Number.isFinite(mass) ? mass : null };
  }
  return null;
}

export const overviewPath = () => '/';
export const elementPath = (sym) => `/element/${sym}`;
export const isotopePath = (sym, mass) => `/element/${sym}/isotope/${mass}`;
