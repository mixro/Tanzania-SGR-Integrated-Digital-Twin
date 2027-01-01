import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SIGNALLING } from '../../../data/signalling';
import type { Snapshot } from '../../../engine/sim';
import { useApp } from '../../store';
import { chevron, Flow, FLOW } from '../../three/Flow';
import { box, cyl, tube, type Solid } from '../../three/geo';
import { Label } from '../../three/Label';
import { axleCounterSolids, baliseSolids, BTS_H, btsSolids, markerSolids, pointMachineSolids } from '../../three/lineside';
import { Part, type Look } from '../../three/Part';
import { FORMATION, OverheadLine, RAIL_Z, StraightTrack } from '../../three/Track';
import { Row, Tag, Value } from '../../ui/Value';
import { TrainModel, TRAIN_LENGTH } from '../train3d/TrainModel';
import { demoTrain } from './demoTrain';
import { EquipmentView, type EquipScene } from './EquipmentView';
import { motion, stageAt } from './timeline';

const mk = { axle: () => [axleCounterSolids()], balise: () => [baliseSolids()], marker: () => [markerSolids()], bts: () => [btsSolids()] };
const rack = (x: number, z: number, led: string): Solid[] => [
  box(0.7, 2.0, 0.6, [x, 1.15, z], '#2b3237'), box(0.62, 1.86, 0.03, [x, 1.15, z + 0.31], '#1a1f22', { chamfer: 0 }),
  ...Array.from({ length: 9 }, (_, i) => box(0.54, 0.13, 0.02, [x, 0.4 + i * 0.19, z + 0.33], i % 3 ? '#4a565d' : '#6b7880', { chamfer: 0 })),
  ...Array.from({ length: 18 }, (_, i) => box(0.025, 0.025, 0.015, [x - 0.2 + (i % 6) * 0.06, 0.4 + Math.floor(i / 6) * 0.57, z + 0.35], led, { finish: 'glow', chamfer: 0 })),
];
/** Equipment room with the front removed: interlocking, RBC, axle-counter evaluator and telecom racks. */
const room = () => [
  [box(8, 0.3, 4.4, [0, 0.0, 0], '#bdb9af', { finish: 'matte' }), box(8, 3, 0.18, [0, 1.6, -2.1], '#e6dfcf', { finish: 'matte' }), box(0.18, 3, 4.4, [-3.95, 1.6, 0], '#e6dfcf', { finish: 'matte' }), box(0.18, 3, 4.4, [3.95, 1.6, 0], '#e6dfcf', { finish: 'matte' }), box(8.6, 0.2, 3.2, [0, 3.2, -0.9], '#8a4a35', { finish: 'matte' }), box(1.1, 0.7, 0.5, [2.6, 2.5, 2.15], '#d9dddf')],
  rack(-2.8, -1.2, '#36f07c'), rack(-2.0, -1.2, '#36f07c'), rack(-0.6, -1.2, '#7fd8ff'), rack(0.2, -1.2, '#7fd8ff'), rack(1.6, -1.2, '#ffb400'), rack(2.7, -1.2, '#7fd8ff'),
  [box(7, 0.08, 0.35, [0, 2.55, -1.2], '#8b949a', { finish: 'metal' }), tube([[-3, 2.6, -1.2], [-1, 2.65, -1.15], [2.9, 2.6, -1.2]], 0.05, '#ee7a1c', { finish: 'rubber' })],
];
const bladeSolids = (): Solid[] => [-1, 1].flatMap((s) => [box(8, 0.13, 0.05, [4, -0.07, s * (RAIL_Z - 0.09)], '#c9ced2', { finish: 'metal', chamfer: 0.015 })]).concat([cyl(0.02, 1.5, [0.5, -0.14, 0], 'z', '#c9ced2', { finish: 'metal' }), cyl(0.02, 1.6, [0.5, -0.14, 1.4], 'z', '#c9ced2', { finish: 'metal' })]);
const machine = () => [pointMachineSolids()], blades = () => [bladeSolids()];
const POINT_X = 26;
const turnout = (x: number) => (x < POINT_X ? 0 : 5 * THREE.MathUtils.smoothstep(x, POINT_X, POINT_X + 90));
/** The switch blades move across every few seconds so the lock and detection cycle can be watched. */
function Points({ look }: { look: Look }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const c = (clock.elapsedTime % 9) / 9;
    const k = THREE.MathUtils.smoothstep(c, 0.4, 0.5) - THREE.MathUtils.smoothstep(c, 0.9, 1);
    if (g.current) { g.current.position.z = -0.05 + 0.1 * k; g.current.rotation.y = 0.006 - 0.012 * k; }
  });
  return <group position={[POINT_X, 0, 0]}><group ref={g}><Part make={blades} look={look} /></group><group position={[0.5, -0.06, 2.35]}><Part make={machine} look={look} /></group></group>;
}

// ---------- Movement-authority story ----------
/** Length of the two-car demonstration train, m. */
const LEN = 52.5;
const LOOP_S = 24, STAGES = [0, 7, 11, 14], A0 = -120, B1 = 130;
const KEYS: [number, number][] = [[0, -190], [7, -7], [12.5, -7], [21, 230], [24, 380]];
const STORY = [
  ['Approaching', 'The RBC has given authority only as far as the marker board. Block B ahead is still occupied by another train.'],
  ['Waiting at the marker', 'The onboard computer has braked the train to a stand before the end of its authority.'],
  ['Block B is proved clear', 'The axle counters have counted out as many axles as they counted in. The interlocking tells the RBC the block is free.'],
  ['New movement authority', 'The RBC sends a longer authority over GSM-R. The train may proceed. Each balise it passes corrects its position.'],
];
const ribbon = new THREE.PlaneGeometry(1, 3.4).rotateX(-Math.PI / 2);
const GREEN = new THREE.MeshBasicMaterial({ color: '#1fae5c', transparent: true, opacity: 0.32, depthWrite: false });
const RED = new THREE.MeshBasicMaterial({ color: '#e0382c', transparent: true, opacity: 0.42, depthWrite: false });
const FLASH = new THREE.MeshBasicMaterial({ color: '#ffe14a', transparent: true, depthWrite: false, toneMapped: false });

function Story({ onStage, look, showLabel }: { onStage: (s: number) => void; look: Look; showLabel: boolean }) {
  const train = useMemo(() => demoTrain(), []);
  const g = useRef<THREE.Group>(null), blockA = useRef<THREE.Mesh>(null), blockB = useRef<THREE.Mesh>(null), flash = useRef<THREE.Mesh>(null), radio = useRef<THREE.Group>(null), ma = useRef<THREE.Group>(null);
  const front = useRef(-190), end = useRef(-1), stage = useRef(-1), t = useRef(0);
  const m4 = useMemo(() => ({ q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1), v: new THREE.Vector3(), big: new THREE.Vector3(1.3, 1.3, 1.3) }), []);
  useFrame((_, dt) => {
    t.current = (t.current + Math.min(dt, 0.1)) % LOOP_S;
    const s = stageAt(STAGES, t.current), p = motion(KEYS, t.current);
    if (s !== stage.current) { stage.current = s; onStage(s); }
    front.current = p.x; train.speed = p.v;
    end.current = s < 3 ? -2 : 330;
    const rear = p.x - LEN;
    if (g.current) g.current.position.x = p.x - TRAIN_LENGTH / 2;
    if (blockA.current) blockA.current.material = p.x > A0 && rear < 0 ? RED : GREEN;
    if (blockB.current) blockB.current.material = s < 2 || (p.x > 0 && rear < B1) ? RED : GREEN;
    if (radio.current) radio.current.visible = s === 3 && t.current < 18.5;
    if (ma.current) ma.current.visible = end.current - p.x > 6;
    if (flash.current) { const over = p.x > -9 && rear < -4; flash.current.visible = over && p.v > 0.5; flash.current.scale.setScalar(1 + (t.current * 6 % 1)); }
  });
  return (
    <group>
      <group ref={g}>
        <TrainModel train={train} count={2} />
        {showLabel && <Label position={[TRAIN_LENGTH / 2 - 14, 5.6, 0]} active={look === 'selected'}>Onboard ETCS</Label>}
      </group>
      <mesh ref={blockA} geometry={ribbon} position={[A0 / 2, 0.02, 0]} scale={[-A0 - 0.6, 1, 1]} dispose={null} />
      <mesh ref={blockB} geometry={ribbon} position={[B1 / 2, 0.02, 0]} scale={[B1 - 0.6, 1, 1]} dispose={null} />
      <mesh ref={flash} geometry={ribbon} material={FLASH} position={[-6.5, -0.1, 0]} scale={[1, 1, 0.3]} dispose={null} />
      <group ref={ma}><Flow n={16} rate={2} material={FLOW.authority} geometry={chevron} place={(k, m) => { const x = front.current + 3 + k * Math.min(150, Math.max(0, end.current - front.current - 3)); m.compose(m4.v.set(x, 0.07, 0), m4.q, m4.s); }} /></group>
      <group ref={radio}><Flow n={18} rate={7} material={FLOW.radio} place={(k, m) => { const x0 = front.current - 9; m.compose(m4.v.set(15 + (x0 - 15) * k, BTS_H - 1 + (4.2 - BTS_H) * k + Math.sin(k * Math.PI) * 6, -18 * (1 - k)), m4.q, m4.big); }} /></group>
      <Flow n={16} rate={3} material={FLOW.ret} place={(k, m) => m.compose(m4.v.set(-14 + 29 * k, FORMATION + 0.12, -11 - 7 * k), m4.q, m4.s)} />
    </group>
  );
}
export default function Signalling3D({ snap }: { snap: Snapshot }) {
  const setEquip = useApp((s) => s.setEquip);
  const [stage, setStage] = useState(0);
  const sig = snap.signalling;
  const free = sig.blocks.filter((b) => b.state === 'free').length;
  const down = sig.bts.filter((b) => !b.up).length;
  const live = snap.trains.filter((t) => t.mode !== 'finished');
  const scene: EquipScene = {
    id: 'lineside', name: 'Lineside', camera: { pos: [27, 12, 34], target: [2, 3, -3], fov: 42 }, ground: FORMATION, shadow: 45,
    parts: [
      { id: 'axle', name: 'Axle counter', make: mk.axle, pos: [0, 0, 0], tag: [0, 0.35, RAIL_Z + 0.6], zoom: 3.6, what: 'Sensors on the rail count every wheel that enters and leaves a block. When the counts match, the block is proved empty.', how: 'A magnetic field passes around the rail. A wheel flange disturbs it, and two sensors side by side also reveal the direction.', live: <><Row label="Blocks free"><Value v={free} unit={`of ${sig.blocks.length}`} p="SIMULATED" digits={0} /></Row><Row label="Failed"><Value v={sig.blocks.filter((b) => b.failed).length} p="SIMULATED" digits={0} /></Row></> },
      { id: 'balise', name: 'Balises', node: (l) => <>{[-8, -5].map((x) => <group key={x} position={[x, 0, 0]}><Part make={mk.balise} look={l} /></group>)}</>, tag: [-6.5, 0.4, 0], zoom: 4.4, what: 'Passive transponders between the rails. They need no cable: the passing train powers them by radio and reads a fixed message.', how: 'Between balises the train measures distance from its wheels, which slowly drifts. Each balise resets the error to a known position. Two in a row show the direction of travel.' },
      { id: 'marker', name: 'Stop marker', node: (l) => <group position={[0, 0, 2.9]}><Part make={mk.marker} look={l} /></group>, tag: [0, 3.1, 2.9], zoom: 7, what: 'Shows the driver where a block begins. ETCS Level 2 needs no lineside signals with lamps: the permitted speed appears on the screen in the cab.' },
      { id: 'onboard', name: 'Onboard ETCS', node: (l) => <Story onStage={setStage} look={l} showLabel />, ownTag: true, tag: [-20, 3, 0], zoom: 24, what: 'The computer in the train compares actual speed with a braking curve that ends at the limit of authority. If the driver is too fast, it warns and then applies the brakes.', live: <><Row label="Brake interventions so far"><Value v={sig.interventions} p="SIMULATED" digits={0} /></Row>{live.slice(0, 3).map((t) => <Row key={t.id} label={`${t.id} authority ahead`}><Value v={t.etcs.eoa === null ? null : Math.abs(t.etcs.eoa - t.chainage) / 1000} unit="km" p="SIMULATED" /></Row>)}</> },
      { id: 'points', name: 'Points and machine', node: (l) => <Points look={l} />, tag: [POINT_X, 0.8, 2.4], zoom: 8, what: 'Moving blades that send a train to the main track or the loop. An electric machine drives them, locks them, and reports their position.', how: 'The interlocking gives no authority over the points until they are detected locked in the right position.' },
      { id: 'room', name: 'Interlocking and RBC', node: (l) => <group position={[-14, FORMATION + 0.1, -11]}><Part make={room} look={l} /></group>, tag: [-14, 3.4, -10], zoom: 13, what: 'The interlocking makes sure routes never conflict. The Radio Block Centre (RBC) turns free routes into movement authorities, one for each train.', how: 'Both run on duplicated computers that check each other. If they disagree, the system goes to its safe state and trains stop.', live: <Row label="Train control"><span>{SIGNALLING.trainControl.value}<Tag p="PUBLISHED" sourceId="fs-engineering-sgr" /></span></Row> },
      { id: 'gsmr', name: 'GSM-R mast', make: mk.bts, pos: [15, FORMATION, -18], tag: [15, 12, -18], zoom: 34, what: 'Railway radio for voice and for ETCS data. Sites overlap, so a train always reaches at least one.', live: <><Row label="Sites working"><Value v={sig.bts.length - down} unit={`of ${sig.bts.length}`} p="SIMULATED" digits={0} /></Row><Row label="Spacing"><Value v={SIGNALLING.btsSpacingM.value / 1000} unit="km" p="ASSUMED" digits={0} /></Row></> },
    ],
    extras: <><StraightTrack length={700} sleeperLength={420} clipLength={70} /><StraightTrack length={300} sleeperLength={300} clipLength={0} lateral={turnout} /><OverheadLine from={-300} units={6} /></>,
    story: <div className="story" aria-live="polite"><span className="hint">Demonstration, step {stage + 1} of {STORY.length}</span><strong>{STORY[stage][0]}</strong><p>{STORY[stage][1]}</p></div>,
    overlay: <div className="hud hud-bl">Track colour: green free, red occupied. Chevrons: movement authority</div>,
    note: <>Demonstration with shortened blocks (real blocks in this model are about {SIGNALLING.blockLengthM.value / 1000} km). Equipment shapes and positions are <Tag p="ASSUMED" />.</>,
  };
  return <EquipmentView title="Signalling in 3D" scenes={[scene]} active="lineside" onScene={(id) => setEquip('signalling', id)} />;
}
