import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Small modelling kit. Equipment is described as a list of coloured solids, which
 * are merged into one mesh per surface finish so that detailed parts stay cheap.
 */
export type Finish = 'paint' | 'metal' | 'matte' | 'ceramic' | 'rubber' | 'glow';
export interface Solid { geo: THREE.BufferGeometry; finish: Finish }
type V3 = [number, number, number];
interface Opt { rot?: V3; finish?: Finish }

const place = (g: THREE.BufferGeometry, pos: V3, color: string, o: Opt = {}): Solid => {
  const geo = g.index ? g.toNonIndexed() : g;
  if (o.rot) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o.rot)));
  geo.translate(...pos);
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'color'].includes(name)) geo.deleteAttribute(name);
  geo.morphAttributes = {};
  return { geo, finish: o.finish ?? 'paint' };
};

/** Box with a small chamfer, so edges catch the light like fabricated steel or cast concrete. */
export function box(w: number, h: number, d: number, pos: V3, color: string, o: Opt & { chamfer?: number } = {}): Solid {
  const b = Math.min(o.chamfer ?? Math.min(w, h, d) * 0.12, Math.min(w, h, d) * 0.45);
  if (b < 0.004) return place(new THREE.BoxGeometry(w, h, d), pos, color, o);
  const s = new THREE.Shape();
  const x = w / 2 - b, y = h / 2 - b;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -(d - 2 * b) / 2);
  return place(g, pos, color, o);
}

/** Cylinder or cone along an axis. */
export function cyl(r: number, len: number, pos: V3, axis: 'x' | 'y' | 'z', color: string, o: Opt & { r2?: number; seg?: number } = {}): Solid {
  const g = new THREE.CylinderGeometry(o.r2 ?? r, r, len, o.seg ?? 20);
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  return place(g, pos, color, o);
}

/** Round bar or tube between two points. */
export function rod(a: V3, b: V3, r: number, color: string, o: Opt & { seg?: number } = {}): Solid {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const d = vb.clone().sub(va);
  const g = new THREE.CylinderGeometry(r, r, d.length(), o.seg ?? 8);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const m = va.add(vb).multiplyScalar(0.5);
  return place(g, [m.x, m.y, m.z], color, o);
}

/** Tube through a list of points (cables, pipes, conductors). */
export function tube(pts: V3[], r: number, color: string, o: Opt = {}): Solid {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  return place(new THREE.TubeGeometry(c, pts.length * 8, r, 8), [0, 0, 0], color, o);
}

/** Solid of revolution from [radius, height] pairs, axis up unless rotated. */
export function lathe(profile: [number, number][], pos: V3, color: string, o: Opt & { seg?: number } = {}): Solid {
  return place(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), o.seg ?? 24), pos, color, o);
}

/** Extruded side profile (x, y points) centred on z. */
export function plate(pts: [number, number][], depth: number, pos: V3, color: string, o: Opt & { hole?: { x: number; y: number; r: number }[] } = {}): Solid {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of o.hole ?? []) { const p = new THREE.Path(); p.absarc(h.x, h.y, h.r, 0, Math.PI * 2, true); s.holes.push(p); }
  const b = Math.min(0.02, depth * 0.2);
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1, curveSegments: 16 });
  g.translate(0, 0, -(depth - 2 * b) / 2);
  return place(g, pos, color, o);
}

export function sphere(r: number, pos: V3, color: string, o: Opt = {}): Solid {
  return place(new THREE.SphereGeometry(r, 16, 12), pos, color, o);
}

/** Porcelain or composite insulator: stacked sheds between two metal caps. */
export function insulator(base: V3, len: number, r: number, color = '#6b3a24', dir: V3 = [0, 1, 0]): Solid[] {
  const n = Math.max(4, Math.round(len / (r * 0.7)));
  const prof: [number, number][] = [[0, 0], [r * 0.55, 0]];
  for (let i = 0; i < n; i++) {
    const y = (i / n) * len;
    prof.push([r * 0.5, y + len * 0.02], [r, y + (len / n) * 0.45], [r * 0.5, y + (len / n) * 0.7]);
  }
  prof.push([r * 0.5, len], [0, len]);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize()));
  return [lathe(prof, base, color, { rot: [e.x, e.y, e.z], finish: 'ceramic', seg: 16 })];
}

/** Coil spring. */
export function spring(pos: V3, r: number, h: number, turns: number, wire: number, color: string): Solid {
  const pts: V3[] = [];
  for (let i = 0; i <= turns * 10; i++) { const a = (i / 10) * Math.PI * 2; pts.push([Math.cos(a) * r, (i / (turns * 10)) * h, Math.sin(a) * r]); }
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  return place(new THREE.TubeGeometry(c, turns * 16, wire, 6), pos, color, { finish: 'metal' });
}

/** Railway wheel on a z axle: tread, flange (towards the track centre), web and hub. */
export function wheel(r: number, z: number, color = '#7b8084'): Solid {
  const s = Math.sign(z) || 1;
  // [radius, offset along the axle], flange on the inner side
  const p: [number, number][] = [[0.09, -0.09], [0.16, -0.09], [0.17, -0.03], [r - 0.09, -0.02], [r - 0.07, -0.065], [r + 0.028, -0.065], [r + 0.028, -0.045], [r, -0.03], [r - 0.004, 0.065], [r - 0.07, 0.065], [r - 0.09, 0.02], [0.17, 0.03], [0.16, 0.09], [0.09, 0.09], [0.09, -0.09]];
  const pts = s > 0 ? p : p.map(([a, y]) => [a, -y] as [number, number]).reverse();
  return lathe(pts, [0, 0, z], color, { rot: [Math.PI / 2, 0, 0], finish: 'metal', seg: 48 });
}

/** Lattice tower or gantry leg, square section tapering from a to b. */
export function lattice(pos: V3, h: number, a: number, b: number, color: string, bays = 8, t = 0.05): Solid[] {
  const out: Solid[] = [];
  const at = (i: number, sx: number, sz: number): V3 => {
    const w = (a + (b - a) * (i / bays)) / 2;
    return [pos[0] + sx * w, pos[1] + (h * i) / bays, pos[2] + sz * w];
  };
  const c: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [x, z] of c) out.push(rod(at(0, x, z), at(bays, x, z), t, color, { finish: 'metal', seg: 5 }));
  for (let i = 0; i < bays; i++) for (let k = 0; k < 4; k++) {
    const p = c[k], q = c[(k + 1) % 4];
    out.push(rod(at(i, ...p), at(i + 1, ...q), t * 0.55, color, { finish: 'metal', seg: 4 }), rod(at(i + 1, ...p), at(i + 1, ...q), t * 0.5, color, { finish: 'metal', seg: 4 }));
  }
  return out;
}

export type Built = Partial<Record<Finish, THREE.BufferGeometry>>;

/** Merge solids into one geometry per finish. */
export function build(solids: (Solid | Solid[])[]): Built {
  const by = new Map<Finish, THREE.BufferGeometry[]>();
  for (const s of solids.flat()) by.set(s.finish, [...(by.get(s.finish) ?? []), s.geo]);
  const out: Built = {};
  for (const [f, list] of by) {
    const m = mergeGeometries(list, false);
    if (m) out[f] = m;
    list.forEach((g) => g.dispose());
  }
  return out;
}

const cache = new WeakMap<() => (Solid | Solid[])[], Built>();
/** Build once per recipe and share the geometry between every copy on screen. */
export const buildCached = (make: () => (Solid | Solid[])[]): Built => {
  let b = cache.get(make);
  if (!b) cache.set(make, (b = build(make())));
  return b;
};
