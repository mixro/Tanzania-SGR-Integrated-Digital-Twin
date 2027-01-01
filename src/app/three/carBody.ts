import * as THREE from 'three';
import { rand } from './materials';

/** Car body dimensions (m, above top of rail). ASSUMED, typical of a 160 km/h single-deck EMU. */
export const BODY = { w: 3.1, floor: 1.15, sill: 0.95, roof: 3.86, nose: 5.6 };

const profile = (): THREE.Vector2[] => {
  const h = BODY.w / 2;
  const half: [number, number][] = [[-h + 0.2, BODY.sill], [-h + 0.06, BODY.sill + 0.06], [-h + 0.01, 1.4], [-h, 1.9], [-h + 0.01, 2.5], [-h + 0.07, 3.0], [-h + 0.2, 3.35], [-h + 0.48, 3.66], [-0.7, 3.81], [0, BODY.roof]];
  const pts = [...half, ...half.slice(0, -1).reverse().map(([z, y]) => [-z, y] as [number, number])].map(([z, y]) => new THREE.Vector3(z, y, 0));
  return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.3).getSpacedPoints(56).map((p) => new THREE.Vector2(p.x, p.y));
};
const PROFILE = profile();
/** Position around the body section (0..1) at a height on the -z side. */
const vAt = (y: number) => {
  for (let i = 1; i < PROFILE.length; i++) if (PROFILE[i].y >= y) return (i - 1 + (y - PROFILE[i - 1].y) / (PROFILE[i].y - PROFILE[i - 1].y)) / (PROFILE.length - 1);
  return 0.5;
};

/** Lofted shell along x, optionally drawn into a streamlined nose at +x. v runs around the section, u along the car. */
export function bodyGeometry(length: number, cab: boolean): THREE.BufferGeometry {
  const xs: number[] = [];
  const x1 = length / 2, x0 = -length / 2, nose = BODY.nose;
  if (cab) {
    for (let i = 0; i <= 10; i++) xs.push(x0 + ((length - nose) * i) / 10);
    for (let i = 1; i <= 34; i++) xs.push(x1 - nose + nose * Math.sin((i / 34) * Math.PI / 2));
  } else for (let i = 0; i <= 12; i++) xs.push(x0 + (length * i) / 12);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const N = PROFILE.length;
  for (const x of xs) {
    const t = cab ? Math.max(0, (x - (x1 - nose)) / nose) : 0;
    const top = Math.pow(1 - Math.pow(t, 1.85), 0.72);
    const wid = Math.pow(1 - Math.pow(t, 2.7), 0.5);
    const low = Math.pow(1 - Math.pow(t, 9), 0.5);
    const yc = 1.55;
    PROFILE.forEach((p, i) => {
      pos.push(x, p.y > yc ? yc + (p.y - yc) * top : yc + (p.y - yc) * low, p.x * wid);
      uv.push((x - x0) / length, i / (N - 1));
    });
  }
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < N - 1; j++) {
    const a = i * N + j, b = a + N;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Flat end wall closing the body section. */
export function endGeometry() {
  const g = new THREE.ShapeGeometry(new THREE.Shape(PROFILE));
  g.rotateY(Math.PI / 2);
  return g;
}

export const DOOR = { offset: 4.4, w: 1.35, y0: BODY.floor + 0.02, y1: 3.12 };

export interface Skin { map: THREE.Texture; rough: THREE.Texture; glow: THREE.Texture }
const cache = new Map<string, Skin>();

/**
 * Painted side: window band, door recesses, panel joints and colour stripes, drawn once per car type.
 * The white and orange scheme follows the published description of the SGR fleet; no logos or operator marks.
 */
export function carSkin(length: number, cab: boolean, business: boolean, label: string): Skin {
  const key = `${length}-${cab}-${business}-${label}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 2048, H = 1024, r = rand(3);
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const cm = make(), cr = make(), cg = make();
  const m = cm.getContext('2d')!, q = cr.getContext('2d')!, g = cg.getContext('2d')!;
  const X = (x: number) => ((x + length / 2) / length) * W;
  const V = (y: number) => vAt(y) * H;
  /** Fill a rectangle between two heights on both sides of the car. */
  const both = (c: CanvasRenderingContext2D, xa: number, xb: number, ya: number, yb: number, col: string, rad = 0) => {
    const x = X(xa), w = X(xb) - X(xa), a = V(ya), b = V(yb);
    c.fillStyle = col;
    for (const y of [a, H - b]) { c.beginPath(); c.roundRect(x, y, w, b - a, rad); c.fill(); }
  };
  const L = length / 2, bodyEnd = cab ? L - BODY.nose + 0.9 : L;
  m.fillStyle = '#f1f2f0'; m.fillRect(0, 0, W, H);
  q.fillStyle = '#5a5a5a'; q.fillRect(0, 0, W, H);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  // roof
  const roof = V(3.5);
  m.fillStyle = '#a9afb2'; m.fillRect(0, roof, W * (cab ? (length - BODY.nose * 0.75) / length : 1), H - 2 * roof);
  q.fillStyle = '#b0b0b0'; q.fillRect(0, roof, W, H - 2 * roof);
  for (let x = -L + 0.8; x < bodyEnd - 1; x += 0.8) { m.fillStyle = 'rgba(70,78,82,.35)'; m.fillRect(X(x), roof, 2, H - 2 * roof); }
  // lower body: dark skirt, orange band and thin line
  both(m, -L, L, BODY.sill, 1.2, '#3b4247');
  both(m, -L, L, 1.34, 1.62, '#ee7a1c');
  both(m, -L, L, 1.68, 1.72, '#ee7a1c');
  // continuous window band
  const wy0 = 2.02, wy1 = 2.92;
  both(m, -L + 0.25, bodyEnd, wy0 - 0.06, wy1 + 0.06, '#1b2024', 10);
  both(q, -L + 0.25, bodyEnd, wy0 - 0.06, wy1 + 0.06, '#383838', 10);
  const doors = cab ? [-L + DOOR.offset] : [-L + DOOR.offset, L - DOOR.offset];
  const clear = (x: number) => doors.every((d) => Math.abs(x - d) > DOOR.w / 2 + 0.95);
  const pitch = business ? 1.95 : 1.72;
  for (let x = -L + 1.1; x < bodyEnd - 0.9; x += pitch) {
    if (!clear(x)) continue;
    both(m, x - pitch / 2 + 0.1, x + pitch / 2 - 0.1, wy0, wy1, '#2f4450', 9);
    both(m, x - pitch / 2 + 0.1, x + pitch / 2 - 0.1, wy1 - 0.26, wy1, '#4d6a78', 9);
    both(q, x - pitch / 2 + 0.1, x + pitch / 2 - 0.1, wy0, wy1, '#0c0c0c', 9);
    both(g, x - pitch / 2 + 0.1, x + pitch / 2 - 0.1, wy0, wy1, '#ffe3b0', 9);
  }
  // door recesses
  for (const d of doors) {
    both(m, d - DOOR.w / 2 - 0.06, d + DOOR.w / 2 + 0.06, DOOR.y0 - 0.03, DOOR.y1 + 0.05, '#14181a', 6);
    both(g, d - DOOR.w / 2, d + DOOR.w / 2, DOOR.y0, DOOR.y1, '#ffd9a0', 6);
  }
  // panel joints and light weathering
  for (let x = -L + 3; x < bodyEnd; x += 3.1) both(m, x, x + 0.012, 1.2, 3.45, 'rgba(40,50,56,.35)');
  for (let i = 0; i < 900; i++) { m.fillStyle = `rgba(96,72,48,${r() * 0.09})`; const y = r() < 0.5 ? r() * V(1.5) : H - r() * V(1.5); m.fillRect(r() * W, y, 6 + r() * 40, 2); }
  if (cab) {
    // Nose: orange sweep, black mask with windscreen, lights in the mask
    const n0 = L - BODY.nose;
    const wedge = (c: CanvasRenderingContext2D, col: string, pts: [number, number][]) => {
      c.fillStyle = col;
      for (const f of [(v: number) => v, (v: number) => H - v]) { c.beginPath(); pts.forEach(([x, v]) => c.lineTo(X(x), f(v))); c.closePath(); c.fill(); }
    };
    wedge(m, '#ee7a1c', [[n0 - 2.2, V(1.62)], [n0 + 2.6, V(2.3)], [L, V(2.62)], [L, V(1.34)], [n0 - 2.2, V(1.34)]]);
    const mask: [number, number][] = [[n0 + 1.5, H / 2], [n0 + 1.55, V(3.36)], [n0 + 2.5, V(2.75)], [n0 + 4.6, V(2.78)], [n0 + 5.35, V(3.1)], [n0 + 5.45, H / 2]];
    wedge(m, '#15191c', mask); wedge(q, '#303030', mask);
    const screen: [number, number][] = [[n0 + 1.85, H / 2], [n0 + 1.9, V(3.44)], [n0 + 2.75, V(3.0)], [n0 + 4.0, V(3.12)], [n0 + 4.15, H / 2]];
    wedge(m, '#27404d', screen); wedge(q, '#080808', screen);
    m.fillStyle = '#15191c'; m.fillRect(X(n0 + 1.85), H / 2 - 5, X(n0 + 4.15) - X(n0 + 1.85), 10);
  }
  // Car number, readable from both sides
  m.font = '600 26px Inter, Arial, sans-serif'; m.fillStyle = '#2b3338'; m.textBaseline = 'middle';
  const tx = -L + DOOR.offset + 1.6, ty = H - V(1.87);
  m.fillText(label, X(tx), ty);
  m.save(); m.translate(X(tx) + m.measureText(label).width, H - ty); m.rotate(Math.PI); m.fillText(label, 0, 0); m.restore();
  const tex = (c: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const skin = { map: tex(cm, true), rough: tex(cr, false), glow: tex(cg, true) };
  cache.set(key, skin);
  return skin;
}
