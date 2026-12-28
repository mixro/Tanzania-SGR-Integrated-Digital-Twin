import { useRef, useState, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { Snapshot, TrainView } from '../../../engine/sim';
import { fmtTime, useApp, type Tab } from '../../store';
import { Outdoor, Stage, sunAt } from '../../three/Stage';
import { TRACK } from '../../three/Track';
import { Row, Tag, Value } from '../../ui/Value';
import { drivingPhase } from './phase';
import { corridor, trackZ, useSmoothChainage, World, type Layers, type Picked } from './World';

type View = 'chase' | 'side' | 'aerial' | 'track' | 'cab';
const VIEWS: { id: View; name: string }[] = [
  { id: 'chase', name: 'Follow' }, { id: 'side', name: 'Alongside' }, { id: 'aerial', name: 'Aerial' }, { id: 'track', name: 'Trackside' }, { id: 'cab', name: 'Driver' },
];
/** Camera and target from the front of the train; x is in the direction of travel. */
const ORBIT: Record<'chase' | 'side' | 'aerial', { pos: [number, number, number]; target: [number, number, number] }> = {
  chase: { pos: [34, 7.5, 19], target: [-14, 2.4, 0] },
  side: { pos: [-28, 4, 46], target: [-38, 3, 0] },
  aerial: { pos: [-150, 85, 120], target: [-20, 0, -8] },
};

function Rig({ view, train, line }: { view: View; train: TrainView; line: RefObject<number> }) {
  const { camera } = useThree();
  const controls = useRef<React.ComponentRef<typeof OrbitControls> | null>(null);
  const applied = useRef('');
  const post = useRef(0);
  const moved = useRef(false);
  const dir = train.direction;
  useFrame(() => {
    const inStation = corridor.stations.some((s) => Math.abs(s.chainage - line.current) < 190);
    const base = `${view}:${train.id}`;
    const key = `${base}:${view === 'chase' && inStation}`;
    // Move the camera when the view changes, and between platform and open line unless the student has moved it
    const newView = !applied.current.startsWith(`${base}:`);
    const fresh = newView || (applied.current !== key && !moved.current);
    if (newView) moved.current = false;
    applied.current = key;
    if (view === 'cab') {
      const z = trackZ(line.current - dir * 3, dir);
      camera.position.set(dir * 0.4, 2.7, z);
      camera.lookAt(dir * 60, 1.9, trackZ(line.current + dir * 60, dir));
    } else if (view === 'track') {
      // Stand beside the line and let the train pass, then move ahead of it again
      const x = post.current - line.current;
      if (fresh || x * dir < -300 || x * dir > 260) post.current = line.current + dir * (train.speed > 1 ? 210 : 26);
      camera.position.set(post.current - line.current, 1.5, 8.5);
      const d = THREE.MathUtils.clamp((post.current - line.current) * dir, -200, 0);
      camera.lookAt(dir * d, 2.2, 0);
    } else if (fresh && controls.current) {
      // At a platform, stand under the canopy next to the train
      const o = view === 'chase' && inStation ? { pos: [21, 2.9, trackZ(line.current, dir) + 4.4] as const, target: [-8, 2.2, trackZ(line.current, dir)] as const } : ORBIT[view];
      camera.position.set(o.pos[0] * dir, o.pos[1], o.pos[2]);
      controls.current.target.set(o.target[0] * dir, o.target[1], o.target[2]);
      controls.current.update();
    }
  });
  const orbit = view !== 'cab' && view !== 'track';
  return <OrbitControls ref={controls} onStart={() => { moved.current = true; }} enabled={orbit} makeDefault maxPolarAngle={Math.PI / 2 - 0.02} minDistance={6} maxDistance={420} />;
}

function Scene({ snap, train, view, layers, tod, onPick }: { snap: Snapshot; train: TrainView; view: View; layers: Layers; tod: number | null; onPick: (p: Picked) => void }) {
  const speed = useApp((s) => s.speed);
  const paused = useApp((s) => s.paused);
  const factor = paused ? 0 : speed;
  const line = useSmoothChainage(train, factor);
  const night = tod !== null && sunAt(tod).elev < 0.12;
  const focus = useRef(new THREE.Vector3(-train.direction * 35, 0, 0));
  focus.current.x = -train.direction * (view === 'cab' ? -50 : 35);
  return (
    <>
      <Outdoor tod={tod} shadowSize={95} fog={[500, 3600]} follow={focus} />
      <World snap={snap} train={train} line={line} factor={factor} layers={layers} lights={night ? 0.95 : 0.08} onPick={onPick} />
      {night && <pointLight position={[train.direction * 9, 3, 0]} color="#fff2d0" intensity={110} distance={90} decay={1.7} />}
      <Rig view={view} train={train} line={line} />
    </>
  );
}

const ABOUT: Record<Picked['kind'], { title: string; text: string; tab: Tab; go: string }> = {
  train: { title: 'Electric multiple unit', text: 'Motors are spread along the train under the floor, so there is no separate locomotive. One raised pantograph collects 25 kV for all cars.', tab: 'train', go: 'Open Train 3D' },
  station: { title: 'Station and crossing loop', text: 'The line is single track. Trains in opposite directions can pass only where a second track, the loop, exists. Here Dodoma-bound trains use the main track and Dar-bound trains the loop.', tab: 'operations', go: 'Open Operations' },
  tps: { title: 'Traction substation (TPS)', text: 'Takes 220 kV from the national grid and transforms it to 2x25 kV for the overhead line. Each feeder breaker supplies one side of the substation.', tab: 'electrical', go: 'Open Electrical' },
  at: { title: 'Autotransformer station', text: 'Links the contact wire, the rail and the negative feeder. It moves return current from the rails into the feeder, which cuts voltage drop and interference.', tab: 'electrical', go: 'Open Electrical' },
  neutral: { title: 'Neutral section', text: 'A dead, insulated length of overhead line that keeps two substations apart. Trains coast through it without drawing current.', tab: 'electrical', go: 'Open Electrical' },
  mast: { title: 'Overhead line', text: 'The messenger wire carries the contact wire through droppers so it stays level. The contact wire zigzags from mast to mast to spread wear across the pantograph strip.', tab: 'electrical', go: 'Open Electrical' },
  bts: { title: 'GSM-R base station', text: 'Carries voice and the ETCS data link. If a train loses this radio for too long, its movement authority can no longer be renewed and it stops.', tab: 'signalling', go: 'Open Signalling' },
  marker: { title: 'Block boundary', text: 'The blue marker shows where a train must stop without authority. Axle counters on the rail prove the block is empty, and yellow balises tell the train its exact position.', tab: 'signalling', go: 'Open Signalling' },
};

export default function Railway3D({ snap }: { snap: Snapshot }) {
  const { selectedTrain, select, setTab, speed, setSpeed } = useApp();
  const [view, setView] = useState<View>('chase');
  const [layers, setLayers] = useState<Layers>({ power: true, signalling: true, labels: true });
  const [clock, setClock] = useState(false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const t = snap.trains.find((x) => x.id === selectedTrain);
  if (!t) return <section className="panel"><h2>Railway in 3D</h2><div className="hint">No train in service. Trains appear 10 minutes before departure; start one from Operations or raise the simulation speed.</div></section>;

  const st = corridor.stations;
  const here = st.find((s) => Math.abs(s.chainage - t.chainage) < 300);
  const i = st.findIndex((s) => s.chainage > t.chainage);
  const place = here ? `${here.name} station` : i > 0 ? `${st[i - 1].name} – ${st[i].name}` : '';
  const phase = drivingPhase(t);
  const about = picked && ABOUT[picked.kind];
  const flip = (k: keyof Layers) => setLayers({ ...layers, [k]: !layers[k] });
  const feeding = t.energised && !t.inNeutralSection && t.pantographUp;

  return (
    <div className="row">
      <section className="panel grow" aria-label="Railway in 3D">
        <h2>
          <span>Railway in 3D · {t.id} <Tag p="SIMULATED" /></span>
          <span className="controls">
            <select aria-label="Follow train" value={t.id} onChange={(e) => { select(e.target.value); setPicked(null); }}>{snap.trains.map((x) => <option key={x.id} value={x.id}>{x.id} {x.direction === 1 ? '→ Dodoma' : '→ Dar es Salaam'}</option>)}</select>
          </span>
        </h2>
        <div className="controls" style={{ marginBottom: 8 }}>
          {VIEWS.map((v) => <button key={v.id} className={`small ${view === v.id ? 'on' : ''}`} aria-pressed={view === v.id} onClick={() => setView(v.id)}>{v.name}</button>)}
          <span className="ctl-sep" />
          <button className={`small ${layers.power ? 'on' : ''}`} aria-pressed={layers.power} onClick={() => flip('power')}>Power flow</button>
          <button className={`small ${layers.signalling ? 'on' : ''}`} aria-pressed={layers.signalling} onClick={() => flip('signalling')}>Signalling</button>
          <button className={`small ${layers.labels ? 'on' : ''}`} aria-pressed={layers.labels} onClick={() => flip('labels')}>Labels</button>
          <button className={`small ${clock ? 'on' : ''}`} aria-pressed={clock} onClick={() => setClock(!clock)} title="Light the scene for the simulated time of day">Real daylight</button>
        </div>
        <Stage label={`Railway in 3D following ${t.id}`} height="min(64vh, 600px)" camera={{ pos: [34, 7.5, 19], fov: 42 }} overlay={(
          <>
            <div className="hud hud-tl"><strong>{phase.name}</strong><span>{phase.text}</span></div>
            <div className="hud hud-bl mono"><b>{Math.round(t.speed * 3.6)}</b> km/h<i />{(t.chainage / 1000).toFixed(1)} km<i />{feeding ? t.pantographKV.toFixed(1) : '0.0'} kV<i />{t.powerMW.toFixed(1)} MW</div>
          </>
        )}>
          <Scene snap={snap} train={t} view={view} layers={layers} tod={clock ? snap.t : null} onPick={setPicked} />
        </Stage>
        <div className="legend" style={{ marginTop: 8 }}>
          <span><i style={{ background: '#ffb400', height: 6 }} />Current to the train</span><span><i style={{ background: '#36c06c', height: 6 }} />Regenerated power</span><span><i style={{ background: '#53b4ff', height: 6 }} />Return in rails and radio</span><span><i style={{ background: '#25d366', height: 6 }} />Movement authority</span>
        </div>
        {speed > 10 && <div className="hint" style={{ marginTop: 6 }}>Time runs at {speed}x, so the train appears far faster than in reality. <button className="small" onClick={() => setSpeed(1)}>Watch in real time</button></div>}
      </section>
      <div className="side" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <section className="panel" aria-label="Selected object">
          <h2>{about ? about.title : 'Click anything in the scene'}</h2>
          {about ? (
            <>
              <p className="explain">{about.text}</p>
              <div className="controls"><button className="small on" onClick={() => setTab(about.tab)}>{about.go}</button><button className="small" onClick={() => setPicked(null)}>Close</button></div>
            </>
          ) : <p className="explain">Select the train, a mast, a station, a substation, a radio tower or a block marker to see what it does and open its department.</p>}
        </section>
        <section className="panel" aria-label="Train now">
          <h2>What is happening now</h2>
          <Row label="Location"><span>{place}</span></Row>
          <Row label="Sim time"><span className="mono">{fmtTime(snap.t)}</span></Row>
          <Row label="Speed / permitted"><span><Value v={t.speed * 3.6} unit="/" p="SIMULATED" digits={0} /> <Value v={t.lineSpeed * 3.6} unit="km/h" p="ASSUMED" digits={0} /></span></Row>
          <Row label="Tractive effort"><Value v={t.tractionForceKN} unit="kN" p="SIMULATED" digits={0} /></Row>
          <Row label="Braking effort"><Value v={t.brakeForceKN} unit="kN" p="SIMULATED" digits={0} /></Row>
          <Row label="Gradient"><Value v={corridor.gradientAt(t.chainage) * 1000 * t.direction} unit="‰" p="ASSUMED" /></Row>
          <Row label="Authority ahead"><Value v={t.etcs.eoa === null ? null : Math.abs(t.etcs.eoa - t.chainage) / 1000} unit="km" p="SIMULATED" /></Row>
          <Row label="Radio site"><span>{t.etcs.radio ?? 'No coverage'}<Tag p="SIMULATED" /></span></Row>
        </section>
      </div>
      <div className="hint" style={{ flexBasis: '100%' }}>Positions of trains, stations, substations, radio sites and blocks come from the simulation. The scenery, station layouts and equipment shapes are <Tag p="ASSUMED" />, and the track is drawn straight and level. Overhead line height {TRACK.wireH} m <Tag p="ASSUMED" />.</div>
    </div>
  );
}
