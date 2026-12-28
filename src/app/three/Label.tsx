import { useMemo } from 'react';
import * as THREE from 'three';

const cache = new Map<string, { mat: THREE.SpriteMaterial; aspect: number }>();
function label(text: string, dot: boolean) {
  const key = `${dot ? '1' : '0'}${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  let g = c.getContext('2d')!;
  const font = '500 34px Inter, Arial, sans-serif';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 40, h = 56;
  c.width = w; c.height = h;
  g = c.getContext('2d')!;
  g.fillStyle = dot ? 'rgba(10,143,132,.96)' : 'rgba(10,20,26,.8)';
  g.beginPath(); g.roundRect(0, 0, w, h, 13); g.fill();
  g.font = font; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 20, h / 2 + 2);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const v = { mat: new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, toneMapped: false, fog: false }), aspect: w / h };
  cache.set(key, v);
  return v;
}

/** Text tag that always faces the viewer at a constant size on screen. */
export function Label({ children, position = [0, 0, 0], active = false, onClick, size = 0.032 }: { children: string; position?: [number, number, number]; active?: boolean; onClick?: () => void; size?: number }) {
  const { mat, aspect } = useMemo(() => label(children, active), [children, active]);
  return (
    <sprite material={mat} position={position} scale={[size * aspect, size, 1]} renderOrder={20} dispose={null}
      raycast={onClick ? THREE.Sprite.prototype.raycast : () => null}
      onClick={onClick ? (e) => { e.stopPropagation(); onClick(); } : undefined} />
  );
}
