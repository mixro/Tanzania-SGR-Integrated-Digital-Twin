import { useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { EMU8_CONSIST, MECH, type CarDef } from '../../../data/consist';
import type { TrainView } from '../../../engine/sim';
import { BODY, bodyGeometry, carSkin, DOOR, endGeometry } from '../../three/carBody';
import { box, cyl, sphere, tube, type Solid } from '../../three/geo';
import { Part, type Look } from '../../three/Part';
import * as gear from '../../three/runningGear';
import { at, Instances, TRACK } from '../../three/Track';

/**
 * Procedural 8-car 25 kV EMU. Dimensions and layout are ASSUMED; the white and orange
 * colours follow published descriptions of the fleet. No operator or manufacturer marks.
 */
export type PartKind = 'car' | 'bogie' | 'pantograph' | 'doors' | 'hvac' | 'converter';
export interface Selection { kind: PartKind; car: number; bogie?: 0 | 1 }

const GAP = 0.8;
export const TRAIN_LENGTH = EMU8_CONSIST.reduce((s, c) => s + c.lengthM, 0) + GAP * (EMU8_CONSIST.length - 1);

export function carOffsets(): { def: CarDef; x: number }[] {
  // Car 1 at the +x end (direction of travel to the right)
  let x = TRAIN_LENGTH / 2;
  return EMU8_CONSIST.map((def) => {
    const cx = x - def.lengthM / 2;
    x -= def.lengthM + GAP;
    return { def, x: cx };
  });
}

const tempColour = (c: number) => {
  const t = Math.max(0, Math.min(1, (c - MECH.ambientC.value) / (MECH.bearingAlarmC.value - MECH.ambientC.value)));
  return new THREE.Color().setHSL(0.55 - 0.55 * t, 0.85, 0.5);
};

const isSel = (s: Selection | null, kind: PartKind, car: number, bogie?: number) =>
  !!s && s.kind === kind && s.car === car && (bogie === undefined || s.bogie === bogie);

function Pickable({ children, onPick, selected }: { children: (look: Look) => React.ReactNode; onPick?: () => void; selected: boolean }) {
  const [hover, setHover] = useState(false);
  if (!onPick) return <group>{children(selected ? 'selected' : 'normal')}</group>;
  return (
    <group
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onPick(); }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
    >
      {children(selected ? 'selected' : hover ? 'hover' : 'normal')}
    </group>
  );
}

// ---------- Part recipes (geometry is built once and shared) ----------
const bogieCommon = (): Solid[] => [...gear.frameSolids(), ...gear.axleBoxSolids(), ...gear.primarySolids(), ...gear.airSpringSolids(), ...gear.tractionRodSolids()];
const bogieMotor = () => [bogieCommon(), gear.motorSolids(), gear.gearboxSolids(), gear.brakeSolids(true)];
const bogieTrailer = () => [bogieCommon(), gear.brakeSolids(false)];
const wheelsetMotor = () => [gear.wheelsetSolids(), gear.gearSolids()];
const wheelsetTrailer = () => [gear.wheelsetSolids(), gear.discSolids()];

const louvre = (x: number, w: number, z: number) => Array.from({ length: 6 }, (_, i) => box(w, 0.03, 0.02, [x, 0.5 + i * 0.07, z], '#1c2225', { chamfer: 0 }));
const underMotor = () => [
  box(5.6, 0.62, 2.5, [0, 0.66, 0], '#4f5d66'), [-1, 1].flatMap((s) => [-1.9, 0, 1.9].flatMap((x) => louvre(x, 1.5, s * 1.262))),
  box(1.6, 0.5, 2.3, [-4, 0.7, 0], '#59666e'), cyl(0.2, 1.5, [4, 0.7, 0.7], 'x', '#7b868c'), cyl(0.2, 1.5, [4, 0.7, -0.7], 'x', '#7b868c'),
];
const underTrailer = () => [
  box(3.6, 0.66, 2.4, [-1.4, 0.64, 0], '#5b666d'), [-1, 1].flatMap((s) => louvre(-1.4, 3, s * 1.212)),
  box(2.0, 0.5, 2.3, [2.4, 0.7, 0], '#6d6a4c'), cyl(0.24, 1.8, [5, 0.68, 0.6], 'x', '#7b868c'), cyl(0.24, 1.8, [5, 0.68, -0.6], 'x', '#7b868c'),
];
const hvac = () => [
  box(4.0, 0.3, 2.0, [0, 0.1, 0], '#b9bfc2', { chamfer: 0.08 }),
  [-1.3, 0, 1.3].flatMap((x) => [cyl(0.42, 0.05, [x, 0.27, 0], 'y', '#2b3135', { seg: 28 }), cyl(0.44, 0.03, [x, 0.265, 0], 'y', '#8b9499', { finish: 'metal', seg: 28 }), box(0.8, 0.02, 0.05, [x, 0.3, 0], '#8b9499'), box(0.05, 0.02, 0.8, [x, 0.3, 0], '#8b9499')]),
];
const roofHV = () => [
  // vacuum circuit breaker, surge arrester and roof cable
  box(0.7, 0.18, 0.5, [-2.1, 0.09, 0.35], '#8b9499'), cyl(0.1, 0.5, [-2.1, 0.4, 0.35], 'y', '#7a3f28', { finish: 'ceramic' }),
  cyl(0.06, 0.45, [-1.5, 0.22, -0.4], 'y', '#7a3f28', { finish: 'ceramic' }), tube([[-0.9, 0.35, 0.3], [-1.5, 0.5, 0.35], [-2.1, 0.66, 0.35]], 0.018, '#c07a45', { finish: 'metal' }),
];
const doorLeaf = () => [box(DOOR.w / 2, DOOR.y1 - DOOR.y0, 0.04, [0, (DOOR.y0 + DOOR.y1) / 2, 0], '#dfe3e4', { chamfer: 0.012 }), box(0.4, 0.95, 0.05, [0, 2.42, 0], '#22323b', { finish: 'ceramic', chamfer: 0.012 }), box(DOOR.w / 2, 0.28, 0.046, [0, 1.48, 0], '#ee7a1c', { chamfer: 0 })];
const bellows = () => Array.from({ length: 6 }, (_, i) => box(0.09, 2.45, 2.2, [-0.36 + i * 0.145, 2.35, 0], i % 2 ? '#1a1d1f' : '#2b3033', { finish: 'rubber', chamfer: 0.04 }));
const cabFront = () => [box(0.5, 0.35, 0.4, [-0.25, 0.62, 0], '#2a3034'), [-1, 1].map((s) => box(1.2, 0.22, 0.05, [-1.4, 0.55, s * 1.1], '#2a3034'))].flat();
const headlamps = () => [-1, 1].map((s) => sphere(0.085, [-0.62, 1.98, s * 0.6], '#fff6e0', { finish: 'glow' }));
const taillamps = () => [-1, 1].map((s) => sphere(0.07, [-0.62, 1.98, s * 0.6], '#ff2a1a', { finish: 'glow' }));
const seat = () => [box(0.44, 0.12, 0.44, [0, 0.42, 0], '#2f6f8f'), box(0.12, 0.72, 0.44, [-0.22, 0.78, 0], '#2f6f8f'), box(0.08, 0.36, 0.3, [0, 0.18, 0], '#555c60')];
const seatBusiness = () => [box(0.5, 0.14, 0.54, [0, 0.42, 0], '#8a4b1e'), box(0.13, 0.8, 0.54, [-0.25, 0.82, 0], '#8a4b1e'), box(0.08, 0.36, 0.3, [0, 0.18, 0], '#555c60')];
const person = () => [box(0.26, 0.5, 0.36, [-0.06, 0.74, 0], '#e2a13a', { chamfer: 0.09 }), sphere(0.12, [-0.04, 1.14, 0], '#6b442c'), box(0.4, 0.13, 0.3, [0.12, 0.54, 0], '#39434a', { chamfer: 0.05 })];

const END = endGeometry();
const endMat = new THREE.MeshStandardMaterial({ color: '#c6cbcd', roughness: 0.6, side: THREE.DoubleSide });

function Wheelset({ x, spin, motored }: { x: number; spin: React.RefObject<number>; motored: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => { if (ref.current) ref.current.rotation.z = -spin.current; });
  return <group position={[x, gear.R, 0]} ref={ref}><Part make={motored ? wheelsetMotor : wheelsetTrailer} /></group>;
}

const PIVOT = 0.75;
/** Pantograph with linked arms: the head stays level and rises straight up to the contact wire. */
export function Pantograph({ raised, look = 'normal' }: { raised: boolean; look?: Look }) {
  const lower = useRef<THREE.Group>(null);
  const upper = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const { low, up, base } = gear.PANTO;
  const top = TRACK.wireH - 0.15 - BODY.roof - base;
  const h = useRef(raised ? top : 0.12);
  useFrame((_, dt) => {
    h.current += ((raised ? top : 0.12) - h.current) * Math.min(1, dt * 1.8);
    const H = h.current, X = 0.2, D = Math.hypot(X, H);
    const a = Math.atan2(H, X) + Math.acos(THREE.MathUtils.clamp((low * low + D * D - up * up) / (2 * low * D), -1, 1));
    const kx = PIVOT + low * Math.cos(a), ky = base + low * Math.sin(a);
    if (lower.current) lower.current.rotation.z = a - Math.PI;
    if (upper.current) { upper.current.position.set(kx, ky, 0); upper.current.rotation.z = Math.atan2(base + H - ky, PIVOT + X - kx); }
    head.current?.position.set(PIVOT + X, base + H, 0);
  });
  return (
    <group>
      <Part make={gear.pantoBase} look={look} />
      <group ref={lower} position={[PIVOT, base, 0]}><Part make={gear.pantoLower} look={look} /></group>
      <group ref={upper}><Part make={gear.pantoUpper} look={look} /></group>
      <group ref={head}><Part make={gear.pantoHead} look={look} /></group>
    </group>
  );
}

function Doors({ xs, open, look }: { xs: number[]; open: boolean; look: Look }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const k = useRef(open ? 1 : 0);
  useFrame((_, dt) => {
    k.current = THREE.MathUtils.clamp(k.current + (open ? dt : -dt) / 1.8, 0, 1);
    // Plug doors: move out first, then slide along the body
    const out = Math.min(1, k.current * 5) * 0.06, slide = Math.max(0, k.current - 0.12) / 0.88 * 0.66;
    refs.current.forEach((g, i) => {
      if (!g) return;
      const side = i % 4 < 2 ? -1 : 1, leaf = i % 2 ? 1 : -1;
      g.position.set(xs[Math.floor(i / 4)] + leaf * (DOOR.w / 4 + slide), 0, side * (BODY.w / 2 - 0.005 + out));
    });
  });
  return <>{xs.flatMap((x, d) => [0, 1, 2, 3].map((i) => <group key={`${x}${i}`} ref={(g) => { refs.current[d * 4 + i] = g; }}><Part make={doorLeaf} look={look} /></group>))}</>;
}

function Interior({ def, passengers }: { def: CarDef; passengers: number }) {
  const business = def.travelClass === 'Business';
  const seats = useMemo(() => {
    const zs = business ? [-1.05, -0.48, 0.48, 1.05] : [-1.15, -0.7, 0.24, 0.69, 1.14];
    const out: THREE.Matrix4[] = [];
    const x0 = -def.lengthM / 2 + 1.2, x1 = def.lengthM / 2 - (def.cab ? BODY.nose : 1.2);
    const pitch = Math.max(0.78, (x1 - x0 - 3.6) / Math.ceil(def.seats / zs.length));
    for (let x = x0; out.length < def.seats && x < x1; x += pitch) {
      if (Math.abs(Math.abs(x) - (def.lengthM / 2 - DOOR.offset)) < 1 && !(def.cab && x > 0)) continue;
      for (const z of zs) if (out.length < def.seats) out.push(at(x, BODY.floor, z));
    }
    return out;
  }, [def, business]);
  const people = useMemo(() => seats.filter((_, i) => (i * 37) % seats.length < (passengers / def.seats) * seats.length), [seats, passengers, def]);
  return <><Instances make={business ? seatBusiness : seat} at={seats} /><Instances make={person} at={people} /></>;
}

function Shell({ def, look, inspect, lights }: { def: CarDef; look: Look; inspect: boolean; lights: number }) {
  const geo = useMemo(() => bodyGeometry(def.lengthM, def.cab), [def]);
  const mat = useMemo(() => {
    const skin = carSkin(def.lengthM, def.cab, def.travelClass === 'Business', `CAR ${def.index}`);
    return new THREE.MeshPhysicalMaterial({ map: skin.map, roughnessMap: skin.rough, roughness: 1, metalness: 0.05, clearcoat: 0.5, clearcoatRoughness: 0.12, emissiveMap: skin.glow, side: THREE.DoubleSide });
  }, [def]);
  // Selection tints the whole body; otherwise only the windows glow, more strongly at night
  const active = look !== 'normal';
  mat.emissiveMap = active ? null : carSkin(def.lengthM, def.cab, def.travelClass === 'Business', `CAR ${def.index}`).glow;
  mat.emissive.set(active ? '#1fd1be' : '#ffffff');
  mat.emissiveIntensity = active ? (look === 'selected' ? 0.22 : 0.1) : lights;
  mat.transparent = inspect;
  mat.opacity = inspect ? 0.32 : 1;
  mat.depthWrite = !inspect;
  mat.needsUpdate = true;
  return (
    <>
      <mesh geometry={geo} material={mat} castShadow={!inspect} receiveShadow={!inspect} renderOrder={inspect ? 5 : 0} />
      {!inspect && <mesh geometry={END} material={endMat} position={[-def.lengthM / 2, 0, 0]} dispose={null} />}
      {!inspect && !def.cab && <mesh geometry={END} material={endMat} position={[def.lengthM / 2, 0, 0]} dispose={null} />}
    </>
  );
}

export function TrainModel({ train, inspect = false, sel = null, onPick, lateral, speedFactor = 1, lights = 0.08, count = 8 }: {
  train: TrainView; inspect?: boolean; sel?: Selection | null; onPick?: (s: Selection) => void;
  /** Sideways offset of the track at a distance from the train centre (used where the train crosses into a loop). */
  lateral?: (x: number) => number; speedFactor?: number; lights?: number;
  /** Show only the leading cars (used in teaching scenes). */
  count?: number;
}) {
  const cars = useMemo(() => carOffsets().slice(0, count), [count]);
  const spin = useRef(0);
  const groups = useRef<(THREE.Group | null)[]>([]);
  useFrame((_, dt) => {
    // Turn rate is capped so that fast wheels do not appear to stand still or run backwards
    spin.current = (spin.current + Math.min((train.speed * speedFactor) / gear.R, 18) * Math.min(dt, 0.1)) % (Math.PI * 200);
    if (lateral) groups.current.forEach((g, i) => {
      if (!g) return;
      const c = cars[i], d = c.def.lengthM / 2 - 3.8, za = lateral(c.x - d), zb = lateral(c.x + d);
      g.position.z = (za + zb) / 2;
      g.rotation.y = -Math.atan2(zb - za, 2 * d);
    });
  });
  const pick = (s: Selection) => (onPick ? () => onPick(s) : undefined);

  return (
    <group>
      {cars.map(({ def, x }, i) => {
        const cs = train.cars.find((c) => c.index === def.index)!;
        const L = def.lengthM, half = L / 2, n = def.index;
        const rear = def.cab && n !== 1;
        const flip: [number, number, number] = [0, rear ? Math.PI : 0, 0];
        const panto = train.pantographs.find((p) => p.car === n);
        const doorXs = def.cab ? [-half + DOOR.offset] : [-half + DOOR.offset, half - DOOR.offset];
        return (
          <group key={n} position={[x, 0, 0]} ref={(g) => { groups.current[i] = g; }}>
            <group rotation={flip}>
              {/* In inspection mode the see-through body does not block clicks on the parts inside */}
              <Pickable selected={isSel(sel, 'car', n)} onPick={inspect ? undefined : pick({ kind: 'car', car: n })}>
                {(look) => <Shell def={def} look={look} inspect={inspect} lights={lights} />}
              </Pickable>
              <Pickable selected={isSel(sel, 'doors', n)} onPick={pick({ kind: 'doors', car: n })}>
                {(look) => <Doors xs={doorXs} open={train.doorsOpen} look={look} />}
              </Pickable>
              {def.cab && <group position={[half, 0, 0]}><Part make={cabFront} /><Part make={rear ? taillamps : headlamps} shadow={false} /></group>}
              {inspect && <Interior def={def} passengers={cs.passengers} />}
            </group>
            <Pickable selected={isSel(sel, 'hvac', n)} onPick={pick({ kind: 'hvac', car: n })}>
              {(look) => <group position={[def.pantograph ? -3.5 : rear ? 3 : def.cab ? -3 : 0, BODY.roof - 0.02, 0]}><Part make={hvac} look={look} /></group>}
            </Pickable>
            {panto && (
              <Pickable selected={isSel(sel, 'pantograph', n)} onPick={pick({ kind: 'pantograph', car: n })}>
                {(look) => <group position={[half - 6.5, BODY.roof - 0.04, 0]}><Pantograph raised={panto.raised} look={look} /><Part make={roofHV} look={look} /></group>}
              </Pickable>
            )}
            <Pickable selected={isSel(sel, 'converter', n)} onPick={pick({ kind: 'converter', car: n })}>
              {(look) => <Part make={def.motored ? underMotor : underTrailer} look={look} />}
            </Pickable>
            {([0, 1] as const).map((b) => {
              const bx = b === 0 ? half - 3.8 : -half + 3.8;
              const showHeat = inspect || cs.hotAxle[b];
              const heat = tempColour(cs.bearingC[b]);
              return (
                <Pickable key={b} selected={isSel(sel, 'bogie', n, b)} onPick={pick({ kind: 'bogie', car: n, bogie: b })}>
                  {(look) => (
                    <group position={[bx, 0, 0]}>
                      <Part make={def.motored ? bogieMotor : bogieTrailer} look={look} />
                      <Wheelset x={-gear.WB / 2} spin={spin} motored={def.motored} />
                      <Wheelset x={gear.WB / 2} spin={spin} motored={def.motored} />
                      {showHeat && [-1, 1].flatMap((sx) => [-1, 1].map((s) => (
                        <mesh key={`${sx}${s}`} position={[(sx * gear.WB) / 2, gear.R, s * 1.19]} rotation={[Math.PI / 2, 0, 0]}>
                          <cylinderGeometry args={[0.16, 0.16, 0.04, 24]} />
                          <meshStandardMaterial color={heat} emissive={heat} emissiveIntensity={0.7} />
                        </mesh>
                      )))}
                    </group>
                  )}
                </Pickable>
              );
            })}
            {n < count && <group position={[-half - GAP / 2, 0, 0]}><Part make={bellows} /></group>}
          </group>
        );
      })}
    </group>
  );
}
