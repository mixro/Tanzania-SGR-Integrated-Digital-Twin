import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/** Moving dots that show energy, data or authority. Unlit so they stay readable in any light. */
const pulse = (c: string) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
export const FLOW = {
  draw: pulse('#ffb400'), regen: pulse('#36f07c'), ret: pulse('#53b4ff'), radio: pulse('#7fd8ff'),
  authority: new THREE.MeshBasicMaterial({ color: '#25d366', transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
};
const dot = new THREE.SphereGeometry(0.21, 10, 8);
export const chevron = (() => {
  const s = new THREE.Shape([[-0.9, -1.1], [0.1, -1.1], [1.1, 0], [0.1, 1.1], [-0.9, 1.1], [0.1, 0]].map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
})();

/** `place(k, m)` puts a dot at k in 0..1 along the path. `rate` is dots per second; negative runs backwards. */
export function Flow({ n, rate, material, geometry = dot, place }: { n: number; rate: number; material: THREE.Material; geometry?: THREE.BufferGeometry; place: (k: number, m: THREE.Matrix4) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const phase = useRef(0);
  const m = useMemo(() => new THREE.Matrix4(), []);
  useFrame((_, dt) => {
    phase.current = (((phase.current + (rate * Math.min(dt, 0.1)) / n) % (1 / n)) + 1 / n) % (1 / n);
    if (!ref.current) return;
    for (let i = 0; i < n; i++) { place(i / n + phase.current, m); ref.current.setMatrixAt(i, m); }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh key={n} ref={ref} args={[geometry, material, n]} frustumCulled={false} dispose={null} />;
}

/** Dots along a fixed route of points. `points` must be stable (module level or memoised). */
export function PathFlow({ points, gap = 1.6, rate, material, size = 0.6 }: { points: [number, number, number][]; gap?: number; rate: number; material: THREE.Material; size?: number }) {
  const { curve, n } = useMemo(() => {
    const c = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < points.length; i++) c.add(new THREE.LineCurve3(new THREE.Vector3(...points[i - 1]), new THREE.Vector3(...points[i])));
    return { curve: c, n: Math.max(2, Math.round(c.getLength() / gap)) };
  }, [points, gap]);
  return <Flow n={n} rate={rate} material={material} place={(k, m) => { const p = curve.getPointAt(Math.min(1, k)); m.makeScale(size, size, size).setPosition(p); }} />;
}
