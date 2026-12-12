import { lazy, Suspense, useEffect, useState } from 'react';
import { LABEL_FONTS } from '@/three/labelFonts';

const CanvasStack = lazy(() => import('./CanvasStack'));

function LoadingScreen() {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#93a1b0',
        background: '#090c11',
        fontFamily: "'Inter', sans-serif",
        fontSize: 13,
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
      }}
    >
      Loading 3D periodic table…
    </div>
  );
}

// All tile/isotope labels are canvas-drawn text baked once into a
// CanvasTexture (see textures.js) using the custom webfonts loaded via the
// imports at the top of globals.css. Canvas text rasterizes with whatever font is
// *actually available at the moment fillText() runs* -- if a custom
// webfont hasn't finished downloading yet, the browser silently swaps in a
// fallback font for that draw call, and since a CanvasTexture is a static
// snapshot, it never gets redrawn once the real font arrives. A web font is
// only fetched once something asks for it, and `document.fonts.ready` only
// waits for fonts already asked for; nothing on the page asks for the label
// faces before the scene first draws. So the faces in LABEL_FONTS are loaded
// explicitly, and the scene mounts once they and anything else pending have
// arrived, so every label texture is drawn in its own font from its very
// first frame. A short timeout keeps a slow/failed font load from stalling
// the app indefinitely.
function useFontsReady(timeoutMs = 2500) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts?.ready) {
      setReady(true);
      return;
    }
    let settled = false;
    const markReady = () => {
      if (!settled) {
        settled = true;
        setReady(true);
      }
    };
    Promise.all(LABEL_FONTS.map((font) => document.fonts.load(font)))
      .catch(() => {})
      .then(() => document.fonts.ready)
      .then(markReady);
    const timer = setTimeout(markReady, timeoutMs);
    return () => clearTimeout(timer);
  }, []);
  return ready;
}

export default function CanvasStackLazy(props) {
  const fontsReady = useFontsReady();
  if (!fontsReady) return <LoadingScreen />;
  return (
    <Suspense fallback={<LoadingScreen />}>
      <CanvasStack {...props} />
    </Suspense>
  );
}
