import { useMemo } from 'react';
import * as THREE from 'three';
import { CATEGORY_KEY_LAYOUT, CATEGORY_COLORS } from '@/data/elements';
import { buildKeyTexture, buildKeyMaterial } from '@/three/textures';

export default function CategoryKey() {
  const { w, h, x, z } = CATEGORY_KEY_LAYOUT;
  const tex = useMemo(() => buildKeyTexture(CATEGORY_COLORS, w / h), []);
  const geo = useMemo(() => new THREE.PlaneGeometry(w, h), []);
  const mat = useMemo(() => buildKeyMaterial(tex), [tex]);

  return (
    <mesh geometry={geo} material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.05, z]} />
  );
}
