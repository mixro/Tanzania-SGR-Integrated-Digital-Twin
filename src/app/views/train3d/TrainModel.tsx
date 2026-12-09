import { useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { EMU8_CONSIST, MECH, type CarDef } from '../../../data/consist';
import type { TrainView } from '../../../engine/sim';

/**
 * Procedural, generic 8-car 25 kV EMU. Dimensions are ASSUMED and the styling is
 * deliberately neutral: this is an engineering representation, not a replica of
 * any manufacturer's or operator's livery.
 */
export type PartKind = 'car' | 'bogie' | 'pantograph' | 'doors' | 'hvac' | 'converter';
export interface Selection { kind: PartKind; car: number; bogie?: 0 | 1 }

export const BODY_W = 3.2;
const FLOOR = 1.15;
const ROOF = 4.0;
const GAP = 0.9;

export function carOffsets(): { def: CarDef; x: number }[] {
  // Car 1 at the +x end (direction of travel to the right)
  const total = EMU8_CONSIST.reduce((s, c) => s + c.lengthM, 0) + GAP * (EMU8_CONSIST.length - 1);
  let x = total / 2;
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

function Pickable({ children, onPick, selected, hoverable }: {
  children: (state: { hot: boolean }) => React.ReactNode; onPick: () => void; selected: boolean; hoverable: boolean;
}) {
  const [hover, setHover] = useState(false);
  return (
    <group
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onPick(); }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => { if (!hoverable) return; e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
    >
      {children({ hot: selected || hover })}
    </group>
  );
}

const highlight = (hot: boolean) => (hot ? { emissive: new THREE.Color('#3DD6C6'), emissiveIntensity: 0.55 } : { emissive: new THREE.Color('#000000'), emissiveIntensity: 0 });

function NoseGeometry({ length }: { length: number }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, FLOOR + 0.1);
    s.lineTo(0.25, FLOOR + 1.0);
    s.quadraticCurveTo(0.9, ROOF - 0.7, 2.6, ROOF - 0.12);
    s.lineTo(length, ROOF);
    s.lineTo(length, FLOOR);
    s.lineTo(0.15, FLOOR);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: BODY_W - 0.3, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.15, bevelSegments: 3, curveSegments: 16 });
    g.translate(0, 0, -(BODY_W - 0.3) / 2);
    return g;
  }, [length]);
  return <primitive object={geo} attach="geometry" />;
}

function Wheelset({ x, z0, rpm }: { x: number; z0: number; rpm: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.z -= (rpm / 60) * 2 * Math.PI * Math.min(dt, 0.1);
  });
  const r = MECH.wheelDiameterM.value / 2;
  return (
    <group position={[x, r, z0]} ref={ref}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 1.9, 12]} />
        <meshStandardMaterial color="#555b60" metalness={0.8} roughness={0.4} />
      </mesh>
      {[-0.75, 0.75].map((z) => (
        <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[r, r, 0.14, 24]} />
          <meshStandardMaterial color="#6b7176" metalness={0.85} roughness={0.35} />
        </mesh>
      ))}
      {/* spoke marker so rotation is visible */}
      <mesh position={[0, r * 0.55, 0.83]}>
        <boxGeometry args={[0.08, r * 0.9, 0.02]} />
        <meshStandardMaterial color="#c9d3d8" />
      </mesh>
    </group>
  );
}

function Bogie({ x, car, bogie, motored, rpm, bearingC, hotAxle, sel, onPick, inspect }: {
  x: number; car: number; bogie: 0 | 1; motored: boolean; rpm: number; bearingC: number; hotAxle: boolean; sel: Selection | null; onPick: (s: Selection) => void; inspect: boolean;
}) {
  const heat = tempColour(bearingC);
  return (
    <Pickable selected={isSel(sel, 'bogie', car, bogie)} hoverable onPick={() => onPick({ kind: 'bogie', car, bogie })}>
      {({ hot }) => (
        <group position={[x, 0, 0]}>
          <mesh position={[0, 0.72, 0]}>
            <boxGeometry args={[3.0, 0.32, 2.1]} />
            <meshStandardMaterial color={motored ? '#3a4a55' : '#4a5258'} {...highlight(hot)} />
          </mesh>
          <Wheelset x={-1.25} z0={0} rpm={rpm} />
          <Wheelset x={1.25} z0={0} rpm={rpm} />
          {/* axle boxes, coloured by simulated bearing temperature in inspection mode */}
          {[-1.25, 1.25].flatMap((ax) => [-1.02, 1.02].map((z) => (
            <mesh key={`${ax}${z}`} position={[ax, MECH.wheelDiameterM.value / 2, z]}>
              <boxGeometry args={[0.32, 0.3, 0.22]} />
              <meshStandardMaterial color={inspect || hotAxle ? heat : '#2d3438'} emissive={inspect || hotAxle ? heat : '#000'} emissiveIntensity={inspect || hotAxle ? 0.35 : 0} />
            </mesh>
          )))}
          {motored && [-0.55, 0.55].map((mx) => (
            <mesh key={mx} position={[mx, 0.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.24, 0.24, 0.8, 16]} />
              <meshStandardMaterial color="#c98b2b" metalness={0.5} roughness={0.5} {...highlight(hot)} />
            </mesh>
          ))}
          {/* springs */}
          {[-0.9, 0.9].map((sx) => (
            <mesh key={sx} position={[sx, 0.98, 0]}>
              <cylinderGeometry args={[0.18, 0.18, 0.22, 12]} />
              <meshStandardMaterial color="#20262a" />
            </mesh>
          ))}
        </group>
      )}
    </Pickable>
  );
}

const ARM = 1.6;
const WIRE_H = ROOF + 2.3;
const RAISED_A = Math.asin((WIRE_H - (ROOF + 0.05) - 0.25 - 0.05) / (2 * ARM));

function Pantograph({ x, raised, faulty, onPick, selected }: { x: number; raised: boolean; faulty: boolean; onPick: () => void; selected: boolean }) {
  const lower = useRef<THREE.Group>(null);
  const upper = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const a = useRef(raised ? RAISED_A : 0.12);
  useFrame((_, dt) => {
    const target = raised ? RAISED_A : 0.12;
    a.current += (target - a.current) * Math.min(1, dt * 2.5);
    const t = a.current;
    const ex = 0.6 - ARM * Math.cos(t), ey = 0.25 + ARM * Math.sin(t);
    if (lower.current) lower.current.rotation.z = -t;
    if (upper.current) {
      upper.current.position.set(ex, ey, 0);
      upper.current.rotation.z = t;
    }
    if (head.current) head.current.position.set(0.6, 0.25 + 2 * ARM * Math.sin(t) + 0.05, 0);
  });
  const col = faulty ? '#ff7a6b' : '#d6dde1';
  return (
    <Pickable selected={selected} hoverable onPick={onPick}>
      {({ hot }) => (
        <group position={[x, ROOF + 0.05, 0]}>
          <mesh position={[0, 0.12, 0]}>
            <boxGeometry args={[1.8, 0.24, 1.4]} />
            <meshStandardMaterial color="#5b6670" {...highlight(hot)} />
          </mesh>
          <group ref={lower} position={[0.6, 0.25, 0]}>
            <mesh position={[-ARM / 2, 0, 0]}>
              <boxGeometry args={[ARM, 0.08, 0.08]} />
              <meshStandardMaterial color={col} {...highlight(hot)} />
            </mesh>
          </group>
          <group ref={upper}>
            <mesh position={[ARM / 2, 0, 0]}>
              <boxGeometry args={[ARM, 0.06, 0.06]} />
              <meshStandardMaterial color={col} {...highlight(hot)} />
            </mesh>
          </group>
          <group ref={head}>
            <mesh>
              <boxGeometry args={[0.14, 0.08, 1.9]} />
              <meshStandardMaterial color="#20262a" {...highlight(hot)} />
            </mesh>
          </group>
        </group>
      )}
    </Pickable>
  );
}

export function TrainModel({ train, inspect, sel, onPick }: { train: TrainView; inspect: boolean; sel: Selection | null; onPick: (s: Selection) => void }) {
  const cars = useMemo(carOffsets, []);
  const rpm = (train.speed / (Math.PI * MECH.wheelDiameterM.value)) * 60;
  const bodyOpacity = inspect ? 0.22 : 1;
  const body = { color: '#eef2f4', transparent: inspect, opacity: bodyOpacity, metalness: 0.2, roughness: 0.45, depthWrite: !inspect };

  return (
    <group>
      {cars.map(({ def, x }) => {
        const cs = train.cars.find((c) => c.index === def.index)!;
        const L = def.lengthM;
        const half = L / 2;
        const noseLen = 5.5;
        const frontCab = def.index === 1;
        const rearCab = def.index === EMU8_CONSIST.length;
        const bodyStart = rearCab ? -half + noseLen : -half;
        const bodyEnd = frontCab ? half - noseLen : half;
        const bodyLen = bodyEnd - bodyStart;
        const bodyMid = (bodyStart + bodyEnd) / 2;
        const doorXs = [-half + 4.2, half - 4.2];
        const panto = train.pantographs.find((p) => p.car === def.index);
        return (
          <group key={def.index} position={[x, 0, 0]}>
            {/* Car body */}
            <Pickable selected={isSel(sel, 'car', def.index)} hoverable={!inspect} onPick={() => onPick({ kind: 'car', car: def.index })}>
              {({ hot }) => (
                <group>
                  <RoundedBox args={[bodyLen, ROOF - FLOOR, BODY_W]} radius={0.22} smoothness={3} position={[bodyMid, (ROOF + FLOOR) / 2, 0]}>
                    <meshStandardMaterial key={inspect ? 'see-through' : 'solid'} {...body} {...highlight(hot)} />
                  </RoundedBox>
                  {frontCab && (
                    <mesh position={[half, 0, 0]} rotation={[0, Math.PI, 0]}>
                      <NoseGeometry length={noseLen} />
                      <meshStandardMaterial key={inspect ? 'see-through' : 'solid'} {...body} {...highlight(hot)} />
                    </mesh>
                  )}
                  {rearCab && (
                    <mesh position={[-half, 0, 0]}>
                      <NoseGeometry length={noseLen} />
                      <meshStandardMaterial key={inspect ? 'see-through' : 'solid'} {...body} {...highlight(hot)} />
                    </mesh>
                  )}
                  {/* window band and accent stripe (generic) */}
                  {[-1, 1].map((side) => (
                    <group key={side}>
                      <mesh position={[bodyMid, 2.95, side * (BODY_W / 2 + 0.005)]}>
                        <boxGeometry args={[bodyLen - 1, 0.75, 0.02]} />
                        <meshStandardMaterial key={inspect ? 'i' : 'e'} color="#1c2a33" transparent={inspect} opacity={inspect ? 0.3 : 1} metalness={0.6} roughness={0.15} />
                      </mesh>
                      <mesh position={[bodyMid, 1.75, side * (BODY_W / 2 + 0.006)]}>
                        <boxGeometry args={[bodyLen - 0.4, 0.22, 0.02]} />
                        <meshStandardMaterial key={inspect ? 'i' : 'e'} color="#1f6f9f" transparent={inspect} opacity={inspect ? 0.3 : 1} />
                      </mesh>
                    </group>
                  ))}
                </group>
              )}
            </Pickable>

            {/* Windscreens */}
            {frontCab && <mesh position={[half - 1.1, 3.35, 0]} rotation={[0, 0, -0.75]}><boxGeometry args={[1.2, 0.05, BODY_W - 0.8]} /><meshStandardMaterial color="#10181d" metalness={0.7} roughness={0.1} /></mesh>}
            {rearCab && <mesh position={[-half + 1.1, 3.35, 0]} rotation={[0, 0, 0.75]}><boxGeometry args={[1.2, 0.05, BODY_W - 0.8]} /><meshStandardMaterial color="#10181d" metalness={0.7} roughness={0.1} /></mesh>}

            {/* Doors: slide open while the train dwells */}
            <Pickable selected={isSel(sel, 'doors', def.index)} hoverable onPick={() => onPick({ kind: 'doors', car: def.index })}>
              {({ hot }) => (
                <group>
                  {doorXs.flatMap((dx) => [-1, 1].flatMap((side) => [-0.5, 0.5].map((leaf) => (
                    <mesh key={`${dx}${side}${leaf}`} position={[dx + leaf * (train.doorsOpen ? 1.5 : 0.6), 2.25, side * (BODY_W / 2 + 0.03)]}>
                      <boxGeometry args={[0.62, 2.0, 0.04]} />
                      <meshStandardMaterial color={train.doorsOpen ? '#3DD6C6' : '#9aa7ae'} {...highlight(hot)} />
                    </mesh>
                  ))))}
                </group>
              )}
            </Pickable>

            {/* Roof: HVAC */}
            <Pickable selected={isSel(sel, 'hvac', def.index)} hoverable onPick={() => onPick({ kind: 'hvac', car: def.index })}>
              {({ hot }) => (
                <mesh position={[def.pantograph ? -half / 2 - 1 : 0, ROOF + 0.25, 0]}>
                  <boxGeometry args={[4.2, 0.45, 2.2]} />
                  <meshStandardMaterial color="#8d989f" {...highlight(hot)} />
                </mesh>
              )}
            </Pickable>
            {panto && (
              <Pantograph x={half / 2} raised={panto.raised} faulty={panto.faulty} selected={isSel(sel, 'pantograph', def.index)} onPick={() => onPick({ kind: 'pantograph', car: def.index })} />
            )}

            {/* Underframe: traction converter on motor cars, auxiliary / transformer on trailers */}
            <Pickable selected={isSel(sel, 'converter', def.index)} hoverable onPick={() => onPick({ kind: 'converter', car: def.index })}>
              {({ hot }) => (
                <mesh position={[0, FLOOR - 0.35, 0]}>
                  <boxGeometry args={[def.motored ? 6 : 4.5, 0.6, 2.4]} />
                  <meshStandardMaterial color={def.motored ? '#2f6f8f' : '#5e6a72'} {...highlight(hot)} />
                </mesh>
              )}
            </Pickable>

            {/* Bogies */}
            {([0, 1] as const).map((b) => (
              <Bogie key={b} x={b === 0 ? half - 3.6 : -half + 3.6} car={def.index} bogie={b} motored={def.motored} rpm={rpm}
                bearingC={cs.bearingC[b]} hotAxle={cs.hotAxle[b]} sel={sel} onPick={onPick} inspect={inspect} />
            ))}

            {/* Gangway to the next car */}
            {def.index < EMU8_CONSIST.length && (
              <mesh position={[-half - GAP / 2, 2.4, 0]}>
                <boxGeometry args={[GAP + 0.1, 2.4, 2.0]} />
                <meshStandardMaterial color="#20262a" />
              </mesh>
            )}
          </group>
        );
      })}
      {/* Overhead contact wire (25 kV) */}
      <mesh position={[0, WIRE_H + 0.02, 0]}>
        <boxGeometry args={[260, 0.03, 0.03]} />
        <meshStandardMaterial color={train.energised && !train.inNeutralSection ? '#f2b84b' : '#555'} emissive={train.energised && !train.inNeutralSection ? '#f2b84b' : '#000'} emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

export function Track() {
  const sleepers = useMemo(() => Array.from({ length: 360 }, (_, i) => -135 + i * 0.75), []);
  return (
    <group>
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[280, 0.1, 6]} />
        <meshStandardMaterial color="#3b3a36" roughness={1} />
      </mesh>
      {[-0.7175, 0.7175].map((z) => (
        <mesh key={z} position={[0, 0.08, z]}>
          <boxGeometry args={[280, 0.15, 0.07]} />
          <meshStandardMaterial color="#9aa1a5" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      {sleepers.map((x) => (
        <mesh key={x} position={[x, 0.02, 0]}>
          <boxGeometry args={[0.26, 0.08, 2.6]} />
          <meshStandardMaterial color="#6d6a63" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}
