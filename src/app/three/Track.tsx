import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { box, buildCached, cyl, insulator, plate, rod, type Finish, type Solid } from './geo';
import { ballastMaterial, concreteMaterial, FINISH, railHead, railSteel } from './materials';

/** Heights are measured from the top of the rail (y = 0). Track dimensions are ASSUMED, typical of a 1,435 mm heavy-rail main line. */
export const TRACK = { gauge: 1.435, railH: 0.172, sleeperSpacing: 0.6, sleeperL: 2.6, sleeperH: 0.22, ballast: 0.35, wireH: 5.5, spanM: 50, mastZ: -3.2 };
export const RAIL_Z = TRACK.gauge / 2 + 0.036;
const SLEEPER_TOP = -TRACK.railH - 0.01;
export const BALLAST_TOP = SLEEPER_TOP - 0.05;
export const FORMATION = SLEEPER_TOP - TRACK.sleeperH - TRACK.ballast;

/** 60 kg/m flat-bottom rail section: foot, web and head. */
function railShape(headOnly = false) {
  const s = new THREE.Shape();
  if (headOnly) {
    s.moveTo(-0.034, -0.008); s.lineTo(0.034, -0.008); s.quadraticCurveTo(0.034, 0.0012, 0.02, 0.0016); s.lineTo(-0.02, 0.0016); s.quadraticCurveTo(-0.034, 0.0012, -0.034, -0.008);
    return s;
  }
  const h = -TRACK.railH;
  s.moveTo(-0.075, h); s.lineTo(0.075, h); s.lineTo(0.075, h + 0.012); s.quadraticCurveTo(0.012, h + 0.03, 0.0085, h + 0.06);
  s.lineTo(0.0085, -0.052); s.quadraticCurveTo(0.012, -0.042, 0.036, -0.036); s.lineTo(0.036, -0.012); s.quadraticCurveTo(0.035, 0, 0.02, 0);
  s.lineTo(-0.02, 0); s.quadraticCurveTo(-0.035, 0, -0.036, -0.012); s.lineTo(-0.036, -0.036); s.quadraticCurveTo(-0.012, -0.042, -0.0085, -0.052);
  s.lineTo(-0.0085, h + 0.06); s.quadraticCurveTo(-0.012, h + 0.03, -0.075, h + 0.012); s.closePath();
  return s;
}
export type Lateral = (x: number) => number;
/** Bend a straight strip sideways so that it follows z = lateral(x). */
const bend = (g: THREE.BufferGeometry, lateral?: Lateral) => {
  if (!lateral) return g;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + lateral(p.getX(i)));
  return g;
};
const stepsFor = (length: number, lateral?: Lateral) => (lateral ? Math.ceil(length / 5) : 1);
export function railGeometry(length: number, headOnly = false, lateral?: Lateral) {
  const g = new THREE.ExtrudeGeometry(railShape(headOnly), { depth: length, steps: stepsFor(length, lateral), bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -length / 2);
  g.rotateY(Math.PI / 2);
  return bend(g, lateral);
}

/** One prestressed concrete sleeper with its rail seats, clips and insulated pads. */
export const sleeperConcrete = (): Solid[] => {
  const h = TRACK.sleeperH, l = TRACK.sleeperL / 2, y = SLEEPER_TOP - h;
  return [plate([[-l, 0], [l, 0], [l, h * 0.86], [l - 0.12, h], [0.42, h], [0.25, h * 0.8], [-0.25, h * 0.8], [-0.42, h], [-l + 0.12, h], [-l, h * 0.86]], 0.27, [0, y, 0], '#c4c0b6', { rot: [0, Math.PI / 2, 0], finish: 'matte' })];
};
export const sleeperClips = (): Solid[] => [-1, 1].flatMap((s) => [
  box(0.18, 0.012, 0.16, [0, SLEEPER_TOP + 0.004, s * RAIL_Z], '#23272a', { finish: 'rubber' }),
  ...[-1, 1].flatMap((k) => [
    box(0.12, 0.05, 0.05, [0, SLEEPER_TOP + 0.02, s * RAIL_Z + k * 0.125], '#3a4044', { finish: 'metal' }),
    cyl(0.011, 0.11, [0, SLEEPER_TOP + 0.05, s * RAIL_Z + k * 0.09], 'x', '#5d4a3b', { finish: 'metal', seg: 8 }),
    rod([0.04, SLEEPER_TOP + 0.05, s * RAIL_Z + k * 0.09], [0.04, SLEEPER_TOP + 0.03, s * RAIL_Z + k * 0.055], 0.011, '#5d4a3b', { finish: 'metal' }),
  ]),
]);

/** Many copies of a merged part, drawn in one call per finish. */
export function Instances({ make, at, shadow = false }: { make: () => (Solid | Solid[])[]; at: THREE.Matrix4[]; shadow?: boolean }) {
  const built = buildCached(make);
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  useLayoutEffect(() => {
    for (const m of refs.current) {
      if (!m) continue;
      at.forEach((x, i) => m.setMatrixAt(i, x));
      m.count = at.length;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [at, built]);
  return (
    <>
      {(Object.keys(built) as Finish[]).map((f, i) => (
        <instancedMesh dispose={null} key={`${f}-${at.length}`} ref={(m) => { refs.current[i] = m; }} args={[built[f], FINISH[f], Math.max(1, at.length)]} castShadow={shadow} receiveShadow />
      ))}
    </>
  );
}

export const at = (x: number, y = 0, z = 0, ry = 0, s = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));

function ballastGeometry(length: number, lateral?: Lateral) {
  const top = TRACK.sleeperL / 2 + 0.35, d = BALLAST_TOP - FORMATION, foot = top + d * 1.5;
  const s = new THREE.Shape([[-foot, FORMATION], [foot, FORMATION], [top, BALLAST_TOP], [-top, BALLAST_TOP]].map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ExtrudeGeometry(s, { depth: length, steps: stepsFor(length, lateral), bevelEnabled: false });
  g.translate(0, 0, -length / 2);
  g.rotateY(Math.PI / 2);
  // World-scale texture: 1.8 m per repeat
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.abs(n.getX(i)) > 0.9 ? p.getY(i) : p.getX(i)) / 1.8, (Math.abs(n.getX(i)) > 0.9 ? p.getZ(i) : p.getZ(i) - Math.sign(p.getZ(i)) * p.getY(i)) / 1.8);
  return bend(g, lateral);
}

/** Ballasted track along x, centred on the origin; straight unless `lateral` bends it. */
export function StraightTrack({ length, sleeperLength = length, clipLength = 100, lateral }: { length: number; sleeperLength?: number; clipLength?: number; lateral?: Lateral }) {
  const rail = useMemo(() => railGeometry(length, false, lateral), [length, lateral]);
  const head = useMemo(() => railGeometry(length, true, lateral), [length, lateral]);
  const ballast = useMemo(() => ballastGeometry(length, lateral), [length, lateral]);
  const places = useMemo(() => {
    const n = 2 * Math.floor(sleeperLength / 2 / TRACK.sleeperSpacing);
    return Array.from({ length: n }, (_, i) => {
      const x = (i - n / 2) * TRACK.sleeperSpacing;
      return lateral ? at(x, 0, lateral(x), -Math.atan2(lateral(x + 1) - lateral(x - 1), 2)) : at(x);
    });
  }, [sleeperLength, lateral]);
  const near = useMemo(() => places.filter((m) => Math.abs(m.elements[12]) < clipLength / 2), [places, clipLength]);
  return (
    <group>
      <mesh geometry={ballast} material={ballastMaterial()} receiveShadow />
      {[-RAIL_Z, RAIL_Z].map((z) => (
        <group key={z} position={[0, 0, z]}>
          <mesh geometry={rail} material={railSteel()} castShadow receiveShadow />
          <mesh geometry={head} material={railHead()} receiveShadow />
        </group>
      ))}
      <Instances make={sleeperConcrete} at={places} />
      <Instances make={sleeperClips} at={near} />
    </group>
  );
}

const STEEL = '#9aa3a8';
/**
 * Overhead line in separate recipes so the parts can be taught one by one. `stagger` moves
 * the contact wire off centre so that it wears the pantograph strip evenly.
 */
export function mastPost(x: number, mastZ = TRACK.mastZ): Solid[] {
  const z0 = mastZ;
  return [
    box(0.75, 0.9, 0.75, [x, FORMATION + 0.1, z0], '#bdb9af', { finish: 'matte' }),
    box(0.02, 8.3, 0.24, [x, 3.6, z0], STEEL, { finish: 'metal', chamfer: 0 }),
    box(0.24, 8.3, 0.02, [x, 3.6, z0 - 0.12], STEEL, { finish: 'metal', chamfer: 0 }),
    box(0.24, 8.3, 0.02, [x, 3.6, z0 + 0.12], STEEL, { finish: 'metal', chamfer: 0 }),
    box(0.02, 0.3, 0.42, [x + 0.15, 2.1, z0], '#e8b30c', { chamfer: 0 }),
  ];
}
/** Hinged cantilever: top tie, diagonal tube and registration arm behind two insulators. */
export function cantilever(x: number, stagger: number, mastZ = TRACK.mastZ): Solid[] {
  const s = Math.sign(mastZ), W = TRACK.wireH, M = W + 1.25, z1 = mastZ - s * 0.55, c = '#c2c8cb';
  return [
    rod([x, M + 0.1, z1], [x, M + 0.02, 0.02], 0.028, c, { finish: 'metal' }),
    rod([x, W - 0.35, z1], [x, M, stagger * 0.3], 0.036, c, { finish: 'metal' }),
    rod([x, W + 0.32, z1 * 0.62], [x, W + 0.34, -s * 0.55], 0.024, c, { finish: 'metal' }),
    rod([x, W + 0.32, s * 0.25 + stagger], [x, W + 0.02, stagger], 0.014, c, { finish: 'metal' }),
  ];
}
export function lineInsulators(x: number, mastZ = TRACK.mastZ): Solid[] {
  const s = Math.sign(mastZ), W = TRACK.wireH, c = '#7a3f28';
  return [
    ...insulator([x, W + 1.35, mastZ - s * 0.14], 0.42, 0.075, c, [0, 0, -s]),
    ...insulator([x, W - 0.35, mastZ - s * 0.14], 0.42, 0.075, c, [0, 0, -s]),
    ...insulator([x, 7.5, mastZ + s * 0.9], 0.4, 0.075, c, [0, -1, 0]),
  ];
}
export const feederArm = (x: number, mastZ = TRACK.mastZ): Solid[] => [rod([x, 7.55, mastZ], [x, 7.55, mastZ + Math.sign(mastZ) * 0.95], 0.045, STEEL, { finish: 'metal' })];
export const mastSolids = (x: number, stagger: number, mastZ = TRACK.mastZ): Solid[] => [...mastPost(x, mastZ), ...cantilever(x, stagger, mastZ), ...lineInsulators(x, mastZ), ...feederArm(x, mastZ)];

const CU = '#c07a45', AL = '#8d959a', SEG = 10;
const messY = (k: number) => TRACK.wireH + 1.25 - 0.75 * 4 * k * (1 - k);
const wire = (x0: number, y: (k: number) => number, z: (k: number) => number, r: number, c: string, span: number): Solid[] =>
  Array.from({ length: SEG }, (_, i) => rod([x0 + (i / SEG) * span, y(i / SEG), z(i / SEG)], [x0 + ((i + 1) / SEG) * span, y((i + 1) / SEG), z((i + 1) / SEG)], r, c, { finish: 'metal', seg: 5 }));
const sag = (k: number) => 0.55 * 4 * k * (1 - k);
/** Wires of one span from x0. The contact wire runs from stagger st0 to st1. */
export const contactWire = (x0: number, st0: number, st1: number, span = TRACK.spanM): Solid[] => [rod([x0, TRACK.wireH, st0], [x0 + span, TRACK.wireH, st1], 0.012, CU, { finish: 'metal', seg: 6 })];
export const messengerWire = (x0: number, st0: number, st1: number, span = TRACK.spanM): Solid[] => wire(x0, messY, (k) => (st0 + (st1 - st0) * k) * 0.4, 0.012, CU, span);
export const droppers = (x0: number, st0: number, st1: number, span = TRACK.spanM): Solid[] => Array.from({ length: 7 }, (_, j) => { const k = (j + 1) / 8, z = st0 + (st1 - st0) * k; return rod([x0 + k * span, TRACK.wireH, z], [x0 + k * span, messY(k), z * 0.4], 0.006, CU, { finish: 'metal', seg: 4 }); });
export const negativeFeeder = (x0: number, mastZ = TRACK.mastZ, span = TRACK.spanM): Solid[] => wire(x0, (k) => 7.08 - sag(k), () => mastZ + Math.sign(mastZ) * 0.9, 0.014, AL, span);
export const earthWire = (x0: number, mastZ = TRACK.mastZ, span = TRACK.spanM): Solid[] => wire(x0, (k) => 6.6 - sag(k), () => mastZ + Math.sign(mastZ) * 0.13, 0.01, AL, span);
export const spanSolids = (x0: number, st0: number, st1: number, mastZ = TRACK.mastZ): Solid[] => [...contactWire(x0, st0, st1), ...messengerWire(x0, st0, st1), ...droppers(x0, st0, st1), ...negativeFeeder(x0, mastZ), ...earthWire(x0, mastZ)];

const unit = () => [mastSolids(0, 0.2), mastSolids(50, -0.2), spanSolids(0, 0.2, -0.2), spanSolids(50, -0.2, 0.2)];
const unitFar = () => [mastSolids(0, 0.2, -TRACK.mastZ), mastSolids(50, -0.2, -TRACK.mastZ), spanSolids(0, 0.2, -0.2, -TRACK.mastZ), spanSolids(50, -0.2, 0.2, -TRACK.mastZ)];
/** Overhead line in repeating 100 m units from x = from. */
export function OverheadLine({ from, units, farSide }: { from: number; units: number; farSide?: boolean }) {
  const places = useMemo(() => Array.from({ length: units }, (_, i) => at(from + i * 100)), [from, units]);
  return <Instances make={farSide ? unitFar : unit} at={places} shadow />;
}

export function Slab({ size, pos, material }: { size: [number, number, number]; pos: [number, number, number]; material?: THREE.Material }) {
  return <mesh position={pos} material={material ?? concreteMaterial()} castShadow receiveShadow><boxGeometry args={size} /></mesh>;
}
