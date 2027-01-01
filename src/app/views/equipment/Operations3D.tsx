import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Snapshot } from '../../../engine/sim';
import { useApp } from '../../store';
import { chevron, Flow, FLOW } from '../../three/Flow';
import { GroundPlane } from '../../three/Ground';
import { groundMaterial } from '../../three/materials';
import { Label } from '../../three/Label';
import { Outdoor, Stage } from '../../three/Stage';
import { LOOP, loopZ, StationModel } from '../../three/Station';
import { FORMATION, OverheadLine, StraightTrack } from '../../three/Track';
import { Tag } from '../../ui/Value';
import { OrbitControls } from '@react-three/drei';
import { TrainModel, TRAIN_LENGTH } from '../train3d/TrainModel';
import { demoTrain } from './demoTrain';
import { motion, stageAt } from './timeline';

const LOOP_S = 46, STARTS = [0, 9, 13, 26, 33];
/** Front positions. Train A runs towards -x and uses the loop; train B runs towards +x on the main track. */
const A: [number, number][] = [[0, 700], [9, -105], [33, -105], [46, -1100]];
const B: [number, number][] = [[0, -1500], [13, -520], [30, 900], [46, 1700]];
const STEPS = [
  ['Train A is routed into the loop', 'The points at the far end are set for the loop. Train A slows down and leaves the main track.'],
  ['Train A stands clear', 'All of train A is inside the loop. The points return to the main track and lock.'],
  ['Train B passes', 'The main route is now free, so train B gets its movement authority and runs through at speed.'],
  ['The section is released', 'Axle counters prove that train B has left the single line behind it.'],
  ['Train A departs', 'Only now can train A receive authority to enter the single line that train B has just cleared.'],
];

function Crossing({ playing, onStep, jump }: { playing: boolean; onStep: (s: number) => void; jump: React.RefObject<number | null> }) {
  const a = useMemo(() => demoTrain(), []), b = useMemo(() => demoTrain(), []);
  const ga = useRef<THREE.Group>(null), gb = useRef<THREE.Group>(null);
  const t = useRef(0), fa = useRef(700), fb = useRef(-1500), step = useRef(-1);
  const authA = useRef<THREE.Group>(null), authB = useRef<THREE.Group>(null);
  // Local x of a train runs from its centre towards its front
  const latA = useMemo(() => (x: number) => -loopZ(fa.current + TRAIN_LENGTH / 2 - x), []);
  const o = useMemo(() => ({ v: new THREE.Vector3(), s: new THREE.Vector3(1.4, 1, 1.4), f: new THREE.Quaternion(), r: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)) }), []);
  useFrame((_, dt) => {
    if (jump.current !== null) { t.current = jump.current; jump.current = null; }
    if (playing) t.current = (t.current + Math.min(dt, 0.1)) % LOOP_S;
    const pa = motion(A, t.current), pb = motion(B, t.current), s = stageAt(STARTS, t.current);
    fa.current = pa.x; fb.current = pb.x;
    a.speed = playing ? Math.abs(pa.v) : 0; b.speed = playing ? pb.v : 0;
    a.doorsOpen = s > 0 && s < 4;
    ga.current?.position.setX(pa.x + TRAIN_LENGTH / 2);
    gb.current?.position.setX(pb.x - TRAIN_LENGTH / 2);
    if (authA.current) authA.current.visible = s === 0 || s === 4;
    if (authB.current) authB.current.visible = s === 2;
    if (s !== step.current) { step.current = s; onStep(s); }
  });
  return (
    <>
      <group ref={ga} rotation={[0, Math.PI, 0]}><TrainModel train={a} lateral={latA} /><Label position={[TRAIN_LENGTH / 2 - 20, 6.6, -LOOP.z]}>Train A</Label></group>
      <group ref={gb}><TrainModel train={b} /><Label position={[TRAIN_LENGTH / 2 - 20, 6.6, 0]}>Train B</Label></group>
      <group ref={authA}><Flow n={26} rate={2} material={FLOW.authority} geometry={chevron} place={(k, m) => { const lim = fa.current > -100 ? -110 : fa.current - 420; const x = fa.current - 4 + k * Math.min(0, lim - fa.current + 4); m.compose(o.v.set(x, 0.08, loopZ(x)), o.r, o.s); }} /></group>
      <group ref={authB}><Flow n={40} rate={3} material={FLOW.authority} geometry={chevron} place={(k, m) => m.compose(o.v.set(fb.current + 4 + k * 700, 0.08, 0), o.f, o.s)} /></group>
    </>
  );
}

/** Animated lesson: how two trains pass each other on a single-track railway. */
export default function Operations3D({ snap }: { snap: Snapshot }) {
  const setTab = useApp((s) => s.setTab);
  const [playing, setPlaying] = useState(true);
  const [step, setStep] = useState(0);
  const jump = useRef<number | null>(null);
  const waiting = snap.trains.filter((t) => t.held || (t.mode === 'dwell' && t.etcs.mode === 'SB')).map((t) => t.id);
  return (
    <section className="panel" aria-label="Crossing two trains, 3D lesson">
      <h2><span>How trains pass on a single track</span><button className="small" onClick={() => setTab('railway')}>See live trains in Railway 3D</button></h2>
      <div className="equip">
        <Stage label="Two trains crossing at a station loop" height="min(56vh, 460px)" camera={{ pos: [-172, 19, 38], fov: 40 }}>
          <Outdoor shadowSize={190} fog={[600, 3000]} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FORMATION, 0]} material={groundMaterial()} receiveShadow dispose={null}><GroundPlane w={5000} /></mesh>
          <StraightTrack length={3000} sleeperLength={1100} clipLength={0} />
          <OverheadLine from={-900} units={18} />
          <StationModel name="Crossing station" major={false} crowd={30} />
          <Crossing playing={playing} onStep={setStep} jump={jump} />
          <OrbitControls makeDefault target={[-75, 2, 3]} maxPolarAngle={Math.PI / 2 - 0.03} minDistance={12} maxDistance={600} />
        </Stage>
        <div className="equip-info">
          <div className="tour"><button className="small on" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button><span>Step {step + 1} of {STEPS.length}</span></div>
          <ol className="steps">{STEPS.map(([name, text], i) => (
            <li key={name} className={i === step ? 'on' : ''}><button onClick={() => { jump.current = STARTS[i] + 0.01; setStep(i); }}>{name}</button>{i === step && <p>{text}</p>}</li>
          ))}</ol>
          <div className="hint">In the simulation now: {waiting.length ? `${waiting.join(', ')} waiting for authority` : 'no train is waiting for authority'} <Tag p="SIMULATED" />. Loop layout <Tag p="ASSUMED" />.</div>
        </div>
      </div>
    </section>
  );
}
