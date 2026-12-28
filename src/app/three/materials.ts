import * as THREE from 'three';
import type { Finish } from './geo';

/** Shared physically based finishes. Colours come from the vertex colours of each solid. */
const finish = (roughness: number, metalness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, ...extra });

export const FINISH: Record<Finish, THREE.MeshStandardMaterial> = {
  paint: finish(0.5, 0.15),
  metal: finish(0.36, 0.85),
  matte: finish(0.95, 0),
  ceramic: finish(0.18, 0.05),
  rubber: finish(0.85, 0),
  glow: finish(0.5, 0, { emissive: '#ffffff', emissiveIntensity: 0.4 }),
};
/** Same finishes with the selection glow. */
const hot = (m: THREE.MeshStandardMaterial, intensity: number) => {
  const c = m.clone();
  c.emissive = new THREE.Color('#1fd1be');
  c.emissiveIntensity = intensity;
  return c;
};
const all = (f: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial) =>
  Object.fromEntries(Object.entries(FINISH).map(([k, m]) => [k, f(m)])) as Record<Finish, THREE.MeshStandardMaterial>;
export const FINISH_HOVER = all((m) => hot(m, 0.12));
export const FINISH_SELECTED = all((m) => hot(m, 0.24));
/** Faded finish for the parts around a selected component. */
export const FINISH_GHOST = all((m) => { const c = m.clone(); c.transparent = true; c.opacity = 0.14; c.depthWrite = false; return c; });

/** Repeatable pseudo-random numbers, so textures and scenery look the same on every visit. */
export const rand = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
/** Stable random value for an integer position (scenery along the line). */
export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D, r: () => number) => void, seed = 7, srgb = true) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!, rand(seed));
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const memo = <T,>(f: () => T) => { let v: T | undefined; return () => (v ??= f()); };

/** Crushed stone: `tint` gives the colour map, otherwise the matching height map. */
const stones = (tint: boolean) => canvasTexture(512, 512, (c, r) => {
  c.fillStyle = tint ? '#5b5650' : '#222'; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5200; i++) {
    const x = r() * 512, y = r() * 512, s = 4 + r() * 7, l = 0.45 + r() * 0.5, a = r() * 6.28, warm = r();
    c.fillStyle = tint ? `rgb(${l * (178 + warm * 14)},${l * 172},${l * (166 - warm * 16)})` : `rgb(${l * 255},${l * 255},${l * 255})`;
    for (const ox of [0, x < 12 ? 512 : x > 500 ? -512 : 0]) for (const oy of [0, y < 12 ? 512 : y > 500 ? -512 : 0]) {
      c.beginPath();
      for (let k = 0; k < 6; k++) { const q = a + (k / 6) * 6.28, e = s * (0.7 + 0.3 * Math.sin(i + k * 2.3)); c.lineTo(x + ox + Math.cos(q) * e, y + oy + Math.sin(q) * e); }
      c.fill();
    }
  }
}, 11, tint);

export const ballastMaterial = memo(() => new THREE.MeshStandardMaterial({ map: stones(true), bumpMap: stones(false), bumpScale: 6, roughness: 1 }));

/** Savanna ground: dry grass over red laterite soil. */
export const groundMaterial = memo(() => new THREE.MeshStandardMaterial({
  roughness: 1,
  map: canvasTexture(1024, 1024, (c, r) => {
    c.fillStyle = '#8d8455'; c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 260; i++) {
      const x = r() * 1024, y = r() * 1024, s = 20 + r() * 80, soil = r() < 0.12;
      for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) {
        if (x + ox < -s || x + ox > 1024 + s || y + oy < -s || y + oy > 1024 + s) continue;
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, s);
        const col = soil ? '156,98,62' : r() < 0.5 ? '108,118,62' : '158,146,92';
        g.addColorStop(0, `rgba(${col},.32)`); g.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = g; c.fillRect(x + ox - s, y + oy - s, 2 * s, 2 * s);
      }
    }
    for (let i = 0; i < 26000; i++) {
      const l = r();
      c.fillStyle = l < 0.45 ? 'rgba(74,84,40,.4)' : l < 0.8 ? 'rgba(196,182,122,.35)' : 'rgba(110,66,42,.35)';
      c.fillRect(r() * 1024, r() * 1024, 1 + r() * 2, 2 + r() * 4);
    }
  }, 23),
}));

/** Cast concrete with fine speckle and faint stains. */
const concreteMap = memo(() => canvasTexture(512, 512, (c, r) => {
  c.fillStyle = '#e4e2dc'; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) {
    const x = 60 + r() * 392, y = 60 + r() * 392, s = 20 + r() * 40, g = c.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, 'rgba(140,134,122,.16)'); g.addColorStop(1, 'rgba(140,134,122,0)');
    c.fillStyle = g; c.fillRect(x - s, y - s, 2 * s, 2 * s);
  }
  for (let i = 0; i < 9000; i++) { c.fillStyle = r() < 0.5 ? 'rgba(90,86,78,.18)' : 'rgba(255,255,255,.25)'; c.fillRect(r() * 512, r() * 512, 1.5, 1.5); }
}, 5));
export const concreteMaterial = memo(() => new THREE.MeshStandardMaterial({ map: concreteMap(), color: '#b9b6ae', roughness: 0.92 }));

/** Platform paving with a joint grid. */
export const pavingMaterial = memo(() => {
  const map = canvasTexture(256, 256, (c, r) => {
    c.fillStyle = '#c9c5bb'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const v = 196 + r() * 14; c.fillStyle = `rgb(${v},${v - 4},${v - 13})`; c.fillRect(i * 85.3 + 1.5, j * 85.3 + 1.5, 82, 82); }
    for (let i = 0; i < 1800; i++) { c.fillStyle = 'rgba(80,76,66,.14)'; c.fillRect(r() * 256, r() * 256, 1.4, 1.4); }
  }, 31);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.85 });
});

export const railSteel = memo(() => new THREE.MeshStandardMaterial({ color: '#7a6a5c', roughness: 0.62, metalness: 0.7 }));
export const railHead = memo(() => new THREE.MeshStandardMaterial({ color: '#d5dade', roughness: 0.16, metalness: 1 }));
export const glass = memo(() => new THREE.MeshPhysicalMaterial({ color: '#9fc0cc', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false }));
