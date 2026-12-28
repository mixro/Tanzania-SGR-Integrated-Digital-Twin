import { useMemo } from 'react';
import * as THREE from 'three';

/** Ground plane geometry with a world-scale texture (36 m per repeat). */
export function GroundPlane({ w = 3000, d = 3000 }: { w?: number; d?: number }) {
  const g = useMemo(() => {
    const p = new THREE.PlaneGeometry(w, d);
    const uv = p.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 36, (uv.getY(i) * d) / 36);
    return p;
  }, [w, d]);
  return <primitive object={g} attach="geometry" />;
}
