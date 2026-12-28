import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Corridor } from '../../../engine/corridor';
import { feedAt } from '../../../engine/network';
import type { Snapshot, TrainView } from '../../../engine/sim';
import { GroundPlane } from '../../three/Ground';
import { Label } from '../../three/Label';
import { groundMaterial, hash } from '../../three/materials';
import { Part } from '../../three/Part';
import { atSiteSolids, substationSolids } from '../../three/power';
import { acacia, axleCounterSolids, baobab, baliseSolids, BTS_H, btsSolids, bush, markerSolids, neutralBoardSolids } from '../../three/lineside';
import { LOOP, loopZ, StationModel } from '../../three/Station';
import { at, FORMATION, Instances, OverheadLine, StraightTrack, TRACK } from '../../three/Track';
import { carOffsets, TRAIN_LENGTH, TrainModel } from '../train3d/TrainModel';

/**
 * The line drawn around one train. World x is distance along the line from the front of
 * the followed train (positive towards Dodoma), so the scenery moves and the train stays
 * near the origin. Curves and gradients are not drawn: the line is straight and level.
 */
export const corridor = new Corridor();
export const TPS_Z = -48;
const BTS_Z = 26;
const VIEW = 1300; // objects are drawn this far from the train

export type Picked = { kind: 'station' | 'tps' | 'at' | 'bts' | 'neutral' | 'marker' | 'mast' | 'train'; id: string };

/** Trains towards Dar es Salaam use the loop at stations, the others the main track (ASSUMED). */
export const trackZ = (ch: number, dir: 1 | -1) => {
  if (dir === 1) return 0;
  for (const s of corridor.stations) if (Math.abs(s.chainage - ch) < LOOP.end) return loopZ(ch - s.chainage);
  return 0;
};

/** Smooth chainage between simulation snapshots (10 per second), so motion is continuous on screen. */
export function useSmoothChainage(train: TrainView, factor: number) {
  const ch = useRef(train.chainage);
  const last = useRef({ id: train.id, ch: train.chainage, at: 0 });
  useEffect(() => {
    if (last.current.id !== train.id) ch.current = train.chainage;
    last.current = { id: train.id, ch: train.chainage, at: performance.now() };
  }, [train]);
  const live = useRef({ v: 0 });
  live.current.v = train.mode === 'running' ? train.speed * train.direction * factor : 0;
  useFrame((_, dt) => {
    const v = live.current.v, d = Math.min(dt, 0.2);
    const target = last.current.ch + v * Math.min(0.3, (performance.now() - last.current.at) / 1000);
    ch.current += v * d;
    const err = target - ch.current;
    ch.current = Math.abs(err) > Math.max(400, Math.abs(v) * 2) ? target : ch.current + err * Math.min(1, d * 4);
  });
  return ch;
}

const PosRef = ({ x, y = 0, z = 0, line, children }: { x: number; y?: number; z?: number; line: RefObject<number>; children: ReactNode }) => {
  const g = useRef<THREE.Group>(null);
  useFrame(() => { if (g.current) g.current.position.x = x - line.current; });
  return <group ref={g} position={[x - line.current, y, z]}>{children}</group>;
};
/** Pattern that repeats along the line: shifted by less than one period, so it can be drawn once. */
const Repeat = ({ period, line, children }: { period: number; line: RefObject<number>; children: ReactNode }) => {
  const g = useRef<THREE.Group>(null);
  useFrame(() => { if (g.current) g.current.position.x = -(((line.current % period) + period) % period); });
  return <group ref={g}>{children}</group>;
};

function Scenery({ base, line }: { base: number; line: RefObject<number> }) {
  const plants = useMemo(() => {
    const out: THREE.Matrix4[][] = [[], [], []];
    const step = 5, n0 = Math.floor((base - 900) / step);
    for (let i = 0; i < 1800 / step; i++) {
      const n = n0 + i, h = hash(n), side = hash(n + 0.37) < 0.5 ? -1 : 1;
      const z = side * (16 + Math.pow(hash(n + 0.71), 1.7) * 330), x = n * step;
      if (corridor.stations.some((s) => Math.abs(s.chainage - x) < 330 && Math.abs(z) < 60)) continue;
      if (z < 0 && z > -80 && hash(n + 0.9) < 0.5) continue;
      const kind = h < 0.3 ? 0 : h < 0.335 ? 1 : 2;
      out[kind].push(at(x - base, FORMATION - 0.1, kind === 1 ? side * (Math.abs(z) + 30) : z, h * 60, 0.75 + hash(n + 0.13) * 0.7));
    }
    return out;
  }, [base]);
  return <PosRef x={base} line={line}><Instances make={acacia} at={plants[0]} shadow /><Instances make={baobab} at={plants[1]} shadow /><Instances make={bush} at={plants[2]} /></PosRef>;
}

/** Hill height for scenery at each station (ASSUMED, follows the general relief: Uluguru and Mkondoa valley). */
const RELIEF: Record<string, number> = { DAR: 15, PUG: 50, SOG: 30, RUV: 25, NGE: 130, MOR: 420, MKA: 150, KIL: 340, KID: 400, GUL: 300, IGA: 170, DOD: 120 };
const relief = (ch: number) => {
  const s = corridor.stations;
  const i = Math.max(0, Math.min(s.length - 2, s.findIndex((x) => x.chainage > ch) - 1));
  const k = THREE.MathUtils.clamp((ch - s[i].chainage) / (s[i + 1].chainage - s[i].chainage), 0, 1);
  return RELIEF[s[i].id] * (1 - k) + RELIEF[s[i + 1].id] * k;
};
const PERIOD = 6000;
const hillGeometry = (() => {
  let g: THREE.BufferGeometry | null = null;
  return () => {
    if (g) return g;
    g = new THREE.PlaneGeometry(PERIOD * 2, 3200, 200, 26);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), w = (2 * Math.PI) / PERIOD;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i) + 1600; // 0 next to the line
      const ridge = 0.5 + 0.5 * Math.sin(x * w * 3 + z * 0.0016) * Math.cos(x * w * 2 - z * 0.002) + 0.22 * Math.sin(x * w * 11 + z * 0.006) + 0.1 * Math.sin(x * w * 23 + z * 0.013);
      const y = Math.max(0, ridge) * THREE.MathUtils.smoothstep(z, 150, 2300);
      p.setY(i, y);
      c.set('#8f8650').lerp(new THREE.Color('#4c6238'), Math.min(1, y * 1.5));
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  };
})();
const hillMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
function Hills({ line }: { line: RefObject<number> }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => { if (g.current) g.current.scale.y = relief(line.current); });
  return (
    <Repeat period={PERIOD} line={line}>
      <group ref={g} position={[0, FORMATION - 0.3, 0]}>
        {[1, -1].map((s) => <group key={s} scale={[1, 1, s]}><mesh geometry={hillGeometry()} material={hillMat} position={[PERIOD / 2, 0, 1980]} dispose={null} /></group>)}
      </group>
    </Repeat>
  );
}

const pulseGeo = new THREE.SphereGeometry(0.21, 10, 8);
const pulse = (c: string) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
const DRAW = pulse('#ffb400'), REGEN = pulse('#36f07c'), RETURN = pulse('#53b4ff'), RADIO = pulse('#7fd8ff'), MA = new THREE.MeshBasicMaterial({ color: '#25d366', transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
const chevron = (() => { const s = new THREE.Shape([[-0.9, -1.1], [0.1, -1.1], [1.1, 0], [0.1, 1.1], [-0.9, 1.1], [0.1, 0]].map(([a, b]) => new THREE.Vector2(a, b))); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g; })();

/** Moving dots along a path given by `place(k)`, k in 0..1. Negative rate runs backwards. */
function Flow({ n, rate, material, geometry = pulseGeo, place }: { n: number; rate: number; material: THREE.Material; geometry?: THREE.BufferGeometry; place: (k: number, m: THREE.Matrix4) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const phase = useRef(0);
  const m = useMemo(() => new THREE.Matrix4(), []);
  useFrame((_, dt) => {
    phase.current = (((phase.current + (rate * Math.min(dt, 0.1)) / n) % (1 / n)) + 1 / n) % (1 / n);
    if (!ref.current) return;
    for (let i = 0; i < n; i++) { place(i / n + phase.current, m); ref.current.setMatrixAt(i, m); }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geometry, material, n]} frustumCulled={false} dispose={null} />;
}

/** Current from the feeding substation to the raised pantograph and back through the rails. Colour shows direction. */
function PowerFlow({ snap, train, line }: { snap: Snapshot; train: TrainView; line: RefObject<number> }) {
  const feed = feedAt(snap.network, train.chainage);
  const up = train.pantographs.find((p) => p.raised);
  if (!feed || !up || train.inNeutralSection || train.mode === 'finished' || Math.abs(train.powerMW) < 0.02) return null;
  const car = carOffsets().find((c) => c.def.index === up.car)!;
  const px = -train.direction * (TRAIN_LENGTH / 2 - car.x - (car.def.lengthM / 2 - 6.5));
  const src = () => THREE.MathUtils.clamp(feed.tps.chainage - line.current, -900, 900);
  const mw = Math.abs(train.powerMW), size = 0.7 + Math.min(1.6, mw / 3.5), regen = train.powerMW < 0;
  const N = 46;
  const z = (x: number) => trackZ(line.current + x, train.direction);
  const s = new THREE.Vector3(size, size, size), q = new THREE.Quaternion(), v = new THREE.Vector3();
  return (
    <group>
      <Flow n={N} rate={regen ? -3 : 3} material={regen ? REGEN : DRAW} place={(k, m) => { const a = src(), x = a + (px - a) * k; m.compose(v.set(x, TRACK.wireH + 0.02, z(x)), q, s); }} />
      <Flow n={N} rate={regen ? 3 : -3} material={RETURN} place={(k, m) => { const a = src(), x = a + (px - a) * k; m.compose(v.set(x, 0.05, z(x) + 0.75), q, s); }} />
    </group>
  );
}

/** Green carpet: the part of the line the train is allowed to use, up to its end of authority. */
function Authority({ train, line }: { train: TrainView; line: RefObject<number> }) {
  const eoa = train.etcs.eoa;
  const dist = eoa === null ? 0 : Math.abs(eoa - train.chainage);
  if (eoa === null || dist < 15 || train.mode === 'finished') return null;
  const reach = Math.min(dist, 900), n = Math.max(2, Math.round(reach / 14));
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, train.direction === 1 ? 0 : Math.PI, 0)), one = new THREE.Vector3(1.1, 1, 1), v = new THREE.Vector3();
  return (
    <>
      <Flow n={n} rate={0.9} material={MA} geometry={chevron} place={(k, m) => { const x = train.direction * (4 + k * (reach - 4)); m.compose(v.set(x, 0.06, trackZ(line.current + x, train.direction)), q, one); }} />
      {dist < 1200 && (
        <PosRef x={eoa} z={trackZ(eoa, train.direction)} line={line}>
          <mesh position={[0, 2.6, 0]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[4, 5.2]} /><meshBasicMaterial color="#ff3b2f" transparent opacity={0.35} side={THREE.DoubleSide} depthWrite={false} /></mesh>
          <Label position={[0, 6, 0]}>{`End of movement authority`}</Label>
        </PosRef>
      )}
    </>
  );
}

function RadioLink({ snap, train, line }: { snap: Snapshot; train: TrainView; line: RefObject<number> }) {
  const site = snap.signalling.bts.find((b) => b.id === train.etcs.radio);
  if (!site || train.mode === 'finished') return null;
  const s = new THREE.Vector3(1.6, 1.6, 1.6), q = new THREE.Quaternion(), v = new THREE.Vector3(), x0 = -train.direction * 9;
  return <Flow n={26} rate={3.5} material={RADIO} place={(k, m) => { const bx = THREE.MathUtils.clamp(site.chainage - line.current, -1400, 1400); m.compose(v.set(x0 + (bx - x0) * k, 4.2 + (BTS_H - 4) * k + Math.sin(k * Math.PI) * 14, BTS_Z * k), q, s); }} />;
}

function OtherTrain({ train, line, factor, lights }: { train: TrainView; line: RefObject<number>; factor: number; lights: number }) {
  const ch = useSmoothChainage(train, factor);
  const g = useRef<THREE.Group>(null);
  useFrame(() => { if (g.current) g.current.position.x = ch.current - line.current - (train.direction * TRAIN_LENGTH) / 2; });
  return <group ref={g}><Oriented train={train} ch={ch} factor={factor} lights={lights} /><Label position={[0, 7.5, 0]}>{`${train.id}`}</Label></group>;
}

/** Train facing its direction of travel, following the loop track through stations. */
export function Oriented({ train, ch, factor, lights }: { train: TrainView; ch: RefObject<number>; factor: number; lights: number }) {
  const dir = train.direction;
  const lateral = useMemo(() => (x: number) => dir * trackZ(ch.current + dir * (x - TRAIN_LENGTH / 2), dir), [dir, ch]);
  return <group rotation={[0, dir === 1 ? 0 : Math.PI, 0]}><TrainModel train={train} lateral={lateral} speedFactor={factor} lights={lights} /></group>;
}

export interface Layers { power: boolean; signalling: boolean; labels: boolean }

export function World({ snap, train, line, factor, layers, lights, onPick }: {
  snap: Snapshot; train: TrainView; line: RefObject<number>; factor: number; layers: Layers; lights: number; onPick: (p: Picked) => void;
}) {
  const [base, setBase] = useState(Math.round(train.chainage / 200) * 200);
  useFrame(() => { const b = Math.round(line.current / 200) * 200; if (b !== base) setBase(b); });
  const near = (ch: number, r = VIEW) => Math.abs(ch - base) < r;
  const thing = (kind: Picked['kind'], id: string) => ({
    onClick: (e: { stopPropagation: () => void; delta: number }) => { e.stopPropagation(); if (e.delta < 6) onPick({ kind, id }); },
    onPointerOver: (e: { stopPropagation: () => void }) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; },
    onPointerOut: () => { document.body.style.cursor = ''; },
  });
  const boundaries = snap.signalling.blocks.filter((b) => near(b.fromCh, 900));
  const centre = useRef<THREE.Group>(null);
  useFrame(() => { if (centre.current) centre.current.position.x = (-train.direction * TRAIN_LENGTH) / 2; });

  return (
    <group>
      <Repeat period={36} line={line}><mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FORMATION - 0.02, 0]} material={groundMaterial()} receiveShadow dispose={null}><GroundPlane w={9000} d={2400} /></mesh></Repeat>
      <Hills line={line} />
      <Scenery base={base} line={line} />
      <Repeat period={1.8} line={line}><StraightTrack length={2600} sleeperLength={800} clipLength={60} /></Repeat>
      <group {...thing('mast', 'mast')}><Repeat period={100} line={line}><OverheadLine from={-700} units={15} /></Repeat></group>

      {corridor.stations.filter((s) => near(s.chainage)).map((s) => (
        <PosRef key={s.id} x={s.chainage} line={line}>
          <group {...thing('station', s.id)}><StationModel name={s.name} major={s.major} crowd={s.major ? 90 : 36} /></group>
          {layers.labels && <Label position={[0, 13, 0]}>{`${s.name} station`}</Label>}
        </PosRef>
      ))}
      {snap.network.tps.filter((t) => near(t.chainage)).map((t) => (
        <PosRef key={t.id} x={t.chainage} y={FORMATION} z={TPS_Z} line={line}>
          <group {...thing('tps', t.id)}><Part make={substationSolids} /></group>
          {layers.labels && <Label position={[0, 15, 0]}>{`${t.id} traction substation${t.available ? '' : ' (out of service)'}`}</Label>}
        </PosRef>
      ))}
      {snap.network.ats.filter((a) => near(a.chainage)).map((a) => (
        <PosRef key={a.id} x={a.chainage} y={FORMATION} z={-11} line={line}>
          <group {...thing('at', a.id)}><Part make={atSiteSolids} /></group>
          {layers.labels && <Label position={[0, 5, 0]}>{`${a.id} autotransformer`}</Label>}
        </PosRef>
      ))}
      {snap.network.neutral.filter((n) => near(n.chainage)).map((n) => (
        <PosRef key={n.id} x={n.chainage} line={line}>
          <group {...thing('neutral', n.id)}>
            <group position={[-200, 0, 3.4]}><Part make={neutralBoardSolids} /></group>
            <group position={[200, 0, -4]} rotation={[0, Math.PI, 0]}><Part make={neutralBoardSolids} /></group>
          </group>
          {layers.labels && <Label position={[0, 7.5, 0]}>{`${n.id} neutral section`}</Label>}
        </PosRef>
      ))}
      {snap.signalling.bts.filter((b) => near(b.chainage, 1600)).map((b) => (
        <PosRef key={b.id} x={b.chainage} y={FORMATION} z={BTS_Z} line={line}>
          <group {...thing('bts', b.id)}><Part make={btsSolids} /></group>
          {layers.labels && <Label position={[0, BTS_H + 4, 0]}>{`${b.id} GSM-R${b.up ? '' : ' (down)'}`}</Label>}
        </PosRef>
      ))}
      {boundaries.map((b) => (
        <PosRef key={b.id} x={b.fromCh} line={line}>
          <group {...thing('marker', b.id)}>
            <group position={[0, 0, 2.9]}><Part make={markerSolids} /></group>
            <group position={[0, 0, -2.6]} rotation={[0, Math.PI, 0]}><Part make={markerSolids} /></group>
            <group position={[-0.9, 0, 0]}><Part make={axleCounterSolids} /></group>
            {[-9, -6, 6, 9].map((x) => <group key={x} position={[x, 0, 0]}><Part make={baliseSolids} /></group>)}
          </group>
          {layers.labels && <Label position={[0, 4, 0]}>{`Block ${b.id}${b.failed ? ' (axle counter failed)' : ''}`}</Label>}
        </PosRef>
      ))}

      <group ref={centre} {...thing('train', train.id)}><Oriented train={train} ch={line} factor={factor} lights={lights} /></group>
      {snap.trains.filter((t) => t.id !== train.id && near(t.chainage, 1600)).map((t) => <OtherTrain key={t.id} train={t} line={line} factor={factor} lights={lights} />)}
      {layers.power && <PowerFlow snap={snap} train={train} line={line} />}
      {layers.signalling && <><Authority train={train} line={line} /><RadioLink snap={snap} train={train} line={line} /></>}
    </group>
  );
}
