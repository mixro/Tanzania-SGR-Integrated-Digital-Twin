import { useMemo } from 'react';
import * as THREE from 'three';
import { box, cyl, plate, rod, sphere, type Solid } from './geo';
import { glass, pavingMaterial } from './materials';
import { Part } from './Part';
import { at, FORMATION, Instances, StraightTrack, OverheadLine } from './Track';

/**
 * Generic station: main track, crossing loop, two side platforms and a footbridge.
 * Layout and dimensions are ASSUMED. x = 0 is the station chainage, y = 0 top of rail.
 */
export const LOOP = { z: 5.6, straight: 300, end: 420 };
/** Sideways position of the loop track at distance x from the station centre. */
export const loopZ = (x: number) => LOOP.z * (1 - THREE.MathUtils.smoothstep(Math.abs(x), LOOP.straight, LOOP.end));

const PF = { h: 1.02, len: 440, edge: 1.72, w: 8 };
const far = LOOP.z + PF.edge;
const canopy = (z: number, dir: number) => (): Solid[] => Array.from({ length: 13 }, (_, i) => (i - 6) * 9).flatMap((x) => [
  cyl(0.13, 3.9, [x, PF.h + 1.95, z], 'y', '#e6e9ea', { finish: 'paint' }), rod([x, PF.h + 3.1, z], [x, PF.h + 4.25, z + dir * 2.3], 0.07, '#e6e9ea'), rod([x, PF.h + 3.1, z], [x, PF.h + 4.05, z - dir * 2.0], 0.07, '#e6e9ea'),
]).concat([plate([[-2.7, 0], [-0.3, -0.3], [2.9, 0.15], [2.9, 0.3], [-0.3, -0.12], [-2.7, 0.16]].map(([a, b]) => [a * dir, b] as [number, number]), 116, [0, PF.h + 4.25, z], '#d9dfe1', { rot: [0, -Math.PI / 2, 0] })]);
const canopyA = canopy(-5.2, 1);
const canopyB = canopy(far + 3.5, -1);
const furniture = (): Solid[] => [-46, -28, -10, 8, 26, 44].flatMap((x) => [-6.4, far + 4.7].flatMap((z) => [box(1.8, 0.07, 0.45, [x, PF.h + 0.45, z], '#8a5a34'), box(1.8, 0.4, 0.06, [x, PF.h + 0.72, z + (z < 0 ? -0.22 : 0.22)], '#8a5a34'), box(0.08, 0.42, 0.4, [x - 0.7, PF.h + 0.21, z], '#555c60'), box(0.08, 0.42, 0.4, [x + 0.7, PF.h + 0.21, z], '#555c60')]));
const lamps = (): Solid[] => [-190, -155, -120, -85, 85, 120, 155, 190].flatMap((x) => [-7.6, far + 5.9].flatMap((z) => [cyl(0.06, 5, [x, PF.h + 2.5, z], 'y', '#8b949a', { finish: 'metal' }), box(0.9, 0.08, 0.25, [x, PF.h + 5, z + (z < 0 ? 0.5 : -0.5)], '#dfe3e4'), box(0.7, 0.03, 0.18, [x, PF.h + 4.95, z + (z < 0 ? 0.5 : -0.5)], '#fff3cf', { finish: 'glow', chamfer: 0 })]));
/** Footbridge over both tracks, clear of the overhead line. */
const bridge = (): Solid[] => {
  const out: Solid[] = [], x = 72, y = 8.2, za = -6.5, zb = far + 4.8;
  out.push(box(3, 0.3, zb - za + 3, [x, y, (za + zb) / 2], '#c9cdcf'), box(3.3, 0.14, zb - za + 3.4, [x, y + 3, (za + zb) / 2], '#ee7a1c'));
  for (const s of [-1, 1]) for (let k = 0; k <= 10; k++) out.push(box(0.07, 2.9, 0.07, [x + s * 1.45, y + 1.5, za - 1.4 + (k / 10) * (zb - za + 2.8)], '#e6e9ea'));
  for (const s of [-1, 1]) out.push(box(0.05, 0.08, zb - za + 3, [x + s * 1.45, y + 1.15, (za + zb) / 2], '#e6e9ea'));
  for (const z of [za, zb]) {
    out.push(box(2.6, y - PF.h, 0.4, [x, PF.h + (y - PF.h) / 2, z], '#d9d4c8', { finish: 'matte' }));
    for (let i = 0; i < 26; i++) out.push(box(0.42, 0.1, 2, [x + 2 + i * 0.42, y - 0.1 - (i + 1) * ((y - PF.h) / 27), z], '#b9b4a8', { finish: 'matte', chamfer: 0.01 }));
    for (const s of [-1, 1]) out.push(rod([x + 1.8, y + 0.95, z + s], [x + 13, PF.h + 1, z + s], 0.04, '#e6e9ea'), rod([x + 1.8, y - 0.25, z + s], [x + 13, PF.h - 0.1, z + s], 0.09, '#8b949a'));
  }
  return out;
};
const buildingSmall = (): Solid[] => [
  box(34, 6, 11, [0, 3 + FORMATION, -17], '#eee7d9', { finish: 'matte', chamfer: 0.05 }), box(38, 0.5, 15, [0, 6.2 + FORMATION, -16.5], '#8a4a35', { finish: 'matte' }), box(12, 8.5, 9, [0, 4.25 + FORMATION, -17.2], '#e2d8c4', { finish: 'matte', chamfer: 0.05 }), box(14, 0.5, 11, [0, 8.7 + FORMATION, -17], '#8a4a35', { finish: 'matte' }),
  ...[-13.5, -10, 10, 13.5].flatMap((x) => [box(2.2, 2.4, 0.1, [x, 2.9, -11.46], '#2b4452', { finish: 'ceramic' }), box(2.2, 2.4, 0.1, [x, 2.9, -22.54], '#2b4452', { finish: 'ceramic' })]), ...[-3.4, 0, 3.4].map((x) => box(2.6, 5.4, 0.1, [x, 3.4, -12.66], '#33505f', { finish: 'ceramic' })),
];
const buildingMajor = (): Solid[] => {
  const out: Solid[] = [box(96, 9, 24, [0, 4.5 + FORMATION, -25], '#e9e6de', { finish: 'matte', chamfer: 0.06 }), plate([[-13.5, 0], [13.5, 0], [15, 1.2], [5, 4.6], [-4, 5.4], [-15, 2.6]], 104, [0, 9 + FORMATION, -25], '#cfd6d9', { rot: [0, Math.PI / 2, 0] })];
  for (let i = 0; i < 30; i++) out.push(box(2.9, 7.2, 0.12, [-46.4 + i * 3.2, 4.2, -12.95], i % 2 ? '#2f4f60' : '#355a6d', { finish: 'ceramic', chamfer: 0.01 }));
  for (let i = 0; i < 11; i++) out.push(box(0.5, 9, 0.9, [-48 + i * 9.6, 4.5 + FORMATION, -12.6], '#f4f2ec', { finish: 'matte' }));
  return out;
};
const passenger = (shirt: string, skin: string) => (): Solid[] => {
  const torso = cyl(0.2, 0.62, [0, 0, 0], 'y', shirt, { r2: 0.23, seg: 12, finish: 'matte' });
  torso.geo.scale(1, 1, 0.62); torso.geo.translate(0, 1.12, 0);
  return [
    torso, sphere(0.115, [0, 1.63, 0], skin), cyl(0.055, 0.14, [0, 1.48, 0], 'y', skin, { seg: 8 }),
    ...[-0.09, 0.09].flatMap((x) => [cyl(0.075, 0.82, [x, 0.42, 0], 'y', '#2f3940', { r2: 0.095, seg: 8, finish: 'matte' }), box(0.1, 0.07, 0.24, [x, 0.035, 0.04], '#1c2225')]),
    ...[-1, 1].flatMap((k) => [rod([k * 0.23, 1.38, 0], [k * 0.29, 1.08, 0.02], 0.05, shirt, { finish: 'matte' }), rod([k * 0.29, 1.08, 0.02], [k * 0.27, 0.82, 0.1], 0.038, skin)]),
  ];
};
const people = [passenger('#c2452f', '#6b442c'), passenger('#2f6f8f', '#4e3222'), passenger('#e2a13a', '#7a5136')];

function signTexture(name: string) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#123a55'; g.fillRect(0, 0, 1024, 160); g.fillStyle = '#ee7a1c'; g.fillRect(0, 142, 1024, 18);
  g.fillStyle = '#fff'; g.font = '600 88px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 512, 74, 960);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function StationModel({ name, major, crowd = 40, tracks = true }: { name: string; major: boolean; crowd?: number; tracks?: boolean }) {
  const sign = useMemo(() => new THREE.MeshStandardMaterial({ map: signTexture(name), roughness: 0.6 }), [name]);
  const pave = useMemo(() => {
    const g = new THREE.PlaneGeometry(PF.len, PF.w), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * PF.len) / 1.8, (uv.getY(i) * PF.w) / 1.8);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const groups = useMemo(() => people.map((_, k) => Array.from({ length: Math.ceil(crowd / 3) }, (_x, i) => {
    const s = i * 3 + k, side = s % 2, r = (n: number) => { const v = Math.sin(s * 12.9 + n * 78.2) * 43758.5; return v - Math.floor(v); };
    return at((r(1) - 0.5) * 104, PF.h, side ? far + 1.4 + r(2) * 2.6 : -PF.edge - 1.4 - r(2) * 2.6, r(3) * 6.28, 0.94 + r(4) * 0.14);
  })), [crowd]);
  const zA = -PF.edge - PF.w / 2, zB = far + PF.w / 2;
  return (
    <group>
      {tracks && <><StraightTrack length={860} sleeperLength={860} clipLength={0} lateral={loopZ} /><group position={[0, 0, LOOP.z]}><OverheadLine from={-300} units={6} farSide /></group></>}
      {[zA, zB].map((z, i) => {
        const edge = i ? z - PF.w / 2 : z + PF.w / 2, s = i ? 1 : -1;
        return (
          <group key={z}>
            <mesh geometry={pave} material={pavingMaterial()} position={[0, PF.h, z]} receiveShadow />
            <mesh position={[0, (PF.h + FORMATION) / 2 - 0.01, z]} receiveShadow castShadow><boxGeometry args={[PF.len, PF.h - FORMATION, PF.w]} /><meshStandardMaterial color="#aaa599" roughness={0.95} /></mesh>
            <mesh position={[0, PF.h + 0.006, edge + s * 0.18]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[PF.len, 0.3]} /><meshStandardMaterial color="#f3f3ee" roughness={0.8} /></mesh>
            <mesh position={[0, PF.h + 0.006, edge + s * 0.85]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[PF.len, 0.4]} /><meshStandardMaterial color="#e8b30c" roughness={0.8} /></mesh>
          </group>
        );
      })}
      <Part make={canopyA} /><Part make={canopyB} /><Part make={furniture} /><Part make={lamps} /><Part make={bridge} />
      {[69.95, 74.05].map((x) => <mesh key={x} position={[x > 72 ? 73.47 : 70.53, 9.4, (LOOP.z) / 2 - 0.1]} rotation={[0, Math.PI / 2, 0]} material={glass()}><planeGeometry args={[LOOP.z + 13, 2]} /></mesh>)}
      <Part make={major ? buildingMajor : buildingSmall} />
      {[-34, 0, 34].map((x) => <mesh key={x} position={[x, PF.h + 3.45, -4.4]} material={sign}><boxGeometry args={[5, 0.78, 0.08]} /></mesh>)}
      <mesh position={[0, major ? 7.6 : 7.1, major ? -12.05 : -12.55]} material={sign}><boxGeometry args={[major ? 14 : 9, major ? 2.1 : 1.35, 0.15]} /></mesh>
      {people.map((p, i) => <Instances key={i} make={p} at={groups[i]} shadow />)}
    </group>
  );
}
