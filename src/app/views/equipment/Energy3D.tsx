import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { Snapshot } from '../../../engine/sim';
import { FLOW, PathFlow } from '../../three/Flow';
import { Label } from '../../three/Label';
import { Part, type Look } from '../../three/Part';
import { substationSolids, TPS } from '../../three/power';
import { FORMATION, OverheadLine, StraightTrack } from '../../three/Track';
import { Row, Tag, Value } from '../../ui/Value';
import { TrainModel, TRAIN_LENGTH } from '../train3d/TrainModel';
import { demoTrain } from './demoTrain';
import { EquipmentView, type EquipScene, type V3 } from './EquipmentView';

const sub = () => substationSolids();
const Z = -30, TAP: V3 = [0, 5.52, 0];
const FROM_GRID: V3[] = [[0, 12, Z + TPS.gridZ], [0, 6.5, Z + TPS.txZ], [-7, 5.5, Z + TPS.busZ], [-7, 8, Z + TPS.gantryZ], [-4, 7, -6], TAP];
const TO_A: V3[] = [TAP, [-35.4, 5.52, 0]], TO_B: V3[] = [TAP, [35.4, 5.52, 0]], A_TO_B: V3[] = [[-35.4, 5.52, 0], [35.4, 5.52, 0]];

type Mode = 'accelerate' | 'exchange' | 'return';
const MODES: { id: Mode; name: string; title: string; text: string }[] = [
  { id: 'accelerate', name: 'Accelerating', title: 'The grid supplies the train', text: 'Train B accelerates alone. All its power comes from the grid through the substation. Speeding up takes the most energy of any part of the journey.' },
  { id: 'exchange', name: 'Exchange', title: 'One train feeds another', text: 'Train A brakes while train B accelerates. The motors of A generate power that travels along the wire straight to B, so the grid supplies much less.' },
  { id: 'return', name: 'Return to grid', title: 'Energy goes back to the grid', text: 'Train A brakes and no other train needs power. The voltage at A rises slightly and the energy flows back through the transformer into the grid.' },
];

/** Demonstration trains stay in place while the ground markers of motion are the turning wheels. */
function Demo({ x, dir, look, name, glow }: { x: number; dir: 1 | -1; look: Look; name: string; glow: 'regen' | 'draw' | null }) {
  const train = useMemo(() => demoTrain(), []);
  const halo = useRef<THREE.Mesh>(null);
  train.speed = glow ? 12 : 0;
  useFrame(({ clock }) => { if (halo.current) halo.current.scale.z = 1 + 0.15 * Math.sin(clock.elapsedTime * 4); });
  return (
    <group position={[x, 0, 0]} rotation={[0, dir === 1 ? 0 : Math.PI, 0]}>
      <group position={[-TRAIN_LENGTH / 2 + 39, 0, 0]}><TrainModel train={train} count={3} /></group>
      {glow && <mesh ref={halo} position={[0, 0.03, 0]}><boxGeometry args={[78, 0.06, 5]} /><meshBasicMaterial color={glow === 'regen' ? '#36f07c' : '#ffb400'} transparent opacity={0.4} depthWrite={false} toneMapped={false} /></mesh>}
      <Label position={[0, 7.4, 0]} active={look === 'selected'}>{name}</Label>
    </group>
  );
}

export default function Energy3D({ snap }: { snap: Snapshot }) {
  const [mode, setMode] = useState<Mode>('exchange');
  const m = MODES.find((x) => x.id === mode)!;
  const k = snap.totals;
  const live = snap.trains.filter((t) => t.mode !== 'finished');
  const giving = live.filter((t) => t.powerMW < -0.05), taking = live.filter((t) => t.powerMW > 0.6);
  const share = k.trainEnergyKWh > 0 ? (k.trainRegenKWh / k.trainEnergyKWh) * 100 : null;
  const scene: EquipScene = {
    id: 'exchange', name: 'Energy exchange', camera: { pos: [16, 21, 66], target: [0, 3, -12], fov: 46 }, ground: FORMATION, shadow: 110,
    toolbar: <>{MODES.map((x) => <button key={x.id} className={`small ${x.id === mode ? 'on' : ''}`} aria-pressed={x.id === mode} onClick={() => setMode(x.id)}>{x.name}</button>)}</>,
    parts: [
      { id: 'sub', name: 'Substation', node: (l) => <group position={[0, FORMATION, Z]}><Part make={sub} look={l} /></group>, tag: [0, 13.5, Z - 8], zoom: 60, what: 'Balances the line. It supplies whatever the trains need beyond the energy they exchange, and passes any surplus back to the grid.', live: <><Row label="Energy taken from the grid"><Value v={k.tractionImportKWh / 1000} unit="MWh" p="SIMULATED" digits={2} /></Row><Row label="Returned to the grid"><Value v={k.exportKWh / 1000} unit="MWh" p="SIMULATED" digits={2} /></Row></> },
      { id: 'a', name: 'Train A, braking', node: (l) => <Demo x={-56} dir={-1} look={l} name="Train A" glow={mode === 'accelerate' ? null : 'regen'} />, ownTag: true, tag: [-50, 3, 0], zoom: 46, what: 'While braking, its motors act as generators and turn motion back into electricity.', how: 'Not all motion can be recovered: air drag, rolling resistance and losses in motors and converters take a share, and friction brakes finish the stop.', live: <Row label="Trains generating now"><span>{giving.length ? giving.map((t) => t.id).join(', ') : 'None'}<Tag p="SIMULATED" /></span></Row> },
      { id: 'b', name: 'Train B, accelerating', node: (l) => <Demo x={56} dir={1} look={l} name="Train B" glow={mode === 'return' ? null : 'draw'} />, ownTag: true, tag: [50, 3, 0], zoom: 46, what: 'Draws several megawatts for a few minutes until it reaches line speed. After that, power falls sharply.', live: <Row label="Trains under power now"><span>{taking.length ? taking.map((t) => t.id).join(', ') : 'None'}<Tag p="SIMULATED" /></span></Row> },
    ],
    extras: (
      <>
        <StraightTrack length={420} sleeperLength={300} clipLength={0} /><OverheadLine from={-250} units={5} />
        {mode === 'accelerate' && <><PathFlow points={FROM_GRID} rate={5} gap={3} material={FLOW.draw} size={2} /><PathFlow points={TO_B} rate={5} gap={3} material={FLOW.draw} size={2} /></>}
        {mode === 'exchange' && <><PathFlow points={A_TO_B} rate={5} gap={3} material={FLOW.regen} size={2} /><PathFlow points={FROM_GRID} rate={2} gap={6} material={FLOW.draw} size={1.6} /></>}
        {mode === 'return' && <><PathFlow points={TO_A} rate={-5} gap={3} material={FLOW.regen} size={2} /><PathFlow points={FROM_GRID} rate={-5} gap={3} material={FLOW.regen} size={2} /></>}
      </>
    ),
    story: <div className="story" aria-live="polite"><strong>{m.title}</strong><p>{m.text}</p>{share !== null && <Row label="Recovered so far, all trains"><Value v={share} unit="% of energy drawn" p="SIMULATED" digits={0} /></Row>}</div>,
    note: <>Principle shown with two short trains. Amber dots: energy from the grid. Green dots: energy recovered by braking. The figures beside it come from the running simulation.</>,
  };
  return <EquipmentView title="Regenerative braking in 3D" scenes={[scene]} active="exchange" onScene={() => undefined} />;
}
