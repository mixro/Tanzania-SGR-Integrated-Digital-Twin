import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { EMU8 } from '../../../data/params';
import type { Snapshot } from '../../../engine/sim';
import { useApp } from '../../store';
import { box, cyl, plate, type Solid } from '../../three/geo';
import { ballastMaterial, FINISH_GHOST, FINISH_HOVER, FINISH_SELECTED, railHead, railSteel } from '../../three/materials';
import { Part, type Look } from '../../three/Part';
import * as gear from '../../three/runningGear';
import { at, BALLAST_TOP, FORMATION, Instances, RAIL_Z, railGeometry, sleeperClips, sleeperConcrete, TRACK } from '../../three/Track';
import { Row, Tag, Value } from '../../ui/Value';
import { corridor } from '../system3d/World';
import { EquipmentView, type EquipScene } from './EquipmentView';

const TINT = { ghost: FINISH_GHOST.matte };
/** Each layer stops earlier than the one below it, so the whole build-up can be seen. */
const X0 = -6, RAIL_END = 1.2, SLEEPER_END = 0.4;
const layer = (x1: number, top: number, bottom: number, half: number, slope: number, color: string) => (): Solid[] => {
  const d = top - bottom, foot = half + d * slope;
  return [plate([[-foot, bottom], [foot, bottom], [half, top], [-half, top]], x1 - X0, [(X0 + x1) / 2, 0, 0], color, { rot: [0, Math.PI / 2, 0], finish: 'matte' })];
};
const reach = { formation: 6, sub: 4.2, ballast: 2.4 };
const D = { sub: 0.3, form: 0.5 };
const subBallast = () => layer(reach.sub, FORMATION, FORMATION - D.sub, 3.2, 1.5, '#a08c70')();
const formation = () => layer(reach.formation, FORMATION - D.sub, FORMATION - D.sub - D.form, 4.3, 1.5, '#a5623f')();
const natural = () => [box(12.4, 0.5, 18, [0.1, FORMATION - D.sub - D.form - 0.25, 0], '#7d6a45', { finish: 'matte', chamfer: 0 })];
const drains = (): Solid[] => [-1, 1].flatMap((s) => {
  const y = FORMATION - D.sub - D.form, z = s * 6.7;
  return [plate([[-0.75, 0.42], [-0.62, 0.42], [-0.34, 0.08], [0.34, 0.08], [0.62, 0.42], [0.75, 0.42], [0.45, 0], [-0.45, 0]], 12, [0, y, z], '#c4c0b6', { rot: [0, Math.PI / 2, 0], finish: 'matte' }), box(12, 0.02, 0.6, [0, y + 0.13, z], '#5d8aa0', { finish: 'ceramic', chamfer: 0 })];
});
let tinted: THREE.MeshStandardMaterial | null = null;
const ballastTinted = () => {
  if (!tinted) { tinted = ballastMaterial().clone(); tinted.emissive.set('#1fd1be'); tinted.emissiveIntensity = 0.22; }
  return tinted;
};
const pad = () => sleeperClips();
const sleepersAt = Array.from({ length: Math.floor((SLEEPER_END + 0.6 - X0) / TRACK.sleeperSpacing) }, (_, i) => at(X0 + 0.4 + i * TRACK.sleeperSpacing));

function Rails({ look }: { look: Look }) {
  const L = RAIL_END - X0;
  const g = useMemo(() => railGeometry(L), [L]), h = useMemo(() => railGeometry(L, true), [L]);
  const m = look === 'normal' ? null : look === 'selected' ? FINISH_SELECTED.metal : look === 'hover' ? FINISH_HOVER.metal : FINISH_GHOST.metal;
  const plain = useMemo(() => { const c = g.clone(); c.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 3).fill(0.4), 3)); return c; }, [g]);
  return <>{[-RAIL_Z, RAIL_Z].map((z) => <group key={z} position={[(X0 + RAIL_END) / 2, 0, z]}><mesh geometry={m ? plain : g} material={m ?? railSteel()} castShadow receiveShadow />{!m && <mesh geometry={h} material={railHead()} />}</group>)}</>;
}
function Ballast({ look }: { look: Look }) {
  const x1 = reach.ballast, top = TRACK.sleeperL / 2 + 0.35, foot = top + (BALLAST_TOP - FORMATION) * 1.5;
  const g = useMemo(() => {
    const s = new THREE.Shape([[-foot, FORMATION], [foot, FORMATION], [top, BALLAST_TOP], [-top, BALLAST_TOP]].map(([a, b]) => new THREE.Vector2(a, b)));
    const e = new THREE.ExtrudeGeometry(s, { depth: x1 - X0, bevelEnabled: false });
    e.rotateY(Math.PI / 2); e.translate(X0, 0, 0);
    const p = e.attributes.position, n = e.attributes.normal, uv = e.attributes.uv;
    for (let i = 0; i < p.count; i++) { const endWall = Math.abs(n.getX(i)) > 0.9; uv.setXY(i, (endWall ? p.getY(i) : p.getX(i)) / 1.4, (endWall ? p.getZ(i) : p.getZ(i) - Math.sign(p.getZ(i)) * p.getY(i)) / 1.4); }
    e.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(0.32), 3));
    return e;
  }, [foot, top, x1]);
  return <mesh geometry={g} material={look === 'ghost' ? TINT.ghost : look === 'normal' ? ballastMaterial() : ballastTinted()} castShadow receiveShadow />;
}
const Sleepers = ({ look }: { look: Look }) => (look === 'normal' ? <Instances make={sleeperConcrete} at={sleepersAt} shadow /> : <>{sleepersAt.map((m, i) => <group key={i} position={[m.elements[12], 0, 0]}><Part make={concrete} look={look} /></group>)}</>);
const concrete = () => sleeperConcrete();
const Clips = ({ look }: { look: Look }) => (look === 'normal' ? <Instances make={pad} at={sleepersAt} /> : <>{sleepersAt.map((m, i) => <group key={i} position={[m.elements[12], 0, 0]}><Part make={pad} look={look} /></group>)}</>);

const wheelset = () => [gear.wheelsetSolids()];
/** A rolling axle with the zone of pressure it creates in the layers below: narrow and strong at the top, wide and weak at depth. */
function LoadDemo() {
  const g = useRef<THREE.Group>(null), w = useRef<THREE.Group>(null);
  const cones = useMemo(() => {
    const lv: [number, number, number, number][] = [[-TRACK.railH, BALLAST_TOP - 0.12, 0.35, 0.95], [BALLAST_TOP - 0.12, FORMATION, 0.6, 0.6], [FORMATION, FORMATION - D.sub, 0.95, 0.4], [FORMATION - D.sub, FORMATION - D.sub - D.form, 1.3, 0.24]];
    return lv.map(([a, b, r, o]) => ({ geo: new THREE.CylinderGeometry(r, r + (a - b) * 0.7, a - b, 28, 1), y: (a + b) / 2, o }));
  }, []);
  useFrame(({ clock }) => {
    const x = -2.7 + Math.sin(clock.elapsedTime * 0.6) * 2.4;
    if (g.current) g.current.position.x = x;
    if (w.current) w.current.rotation.z = -x / gear.R;
  });
  return (
    <group ref={g}>
      <group ref={w} position={[0, gear.R, 0]}><Part make={wheelset} /></group>
      {[-RAIL_Z, RAIL_Z].flatMap((z) => cones.map((c, i) => <mesh key={`${z}${i}`} geometry={c.geo} position={[0, c.y, z]} scale={[1, 1, 0.9]} renderOrder={8}><meshBasicMaterial color={['#ff3b2f', '#ff7a2f', '#ffb52f', '#ffe08a'][i]} transparent opacity={c.o * 0.55} depthTest={false} depthWrite={false} /></mesh>))}
    </group>
  );
}
const post = () => [cyl(0.05, 1.2, [5.3, FORMATION - 0.2, 5.1], 'y', '#f3f3ee')];

function Profile({ snap }: { snap: Snapshot }) {
  const W = 1000, H = 190, L = corridor.length, st = corridor.stations;
  const X = (ch: number) => 34 + (ch / L) * (W - 60), Y = (m: number) => H - 38 - (m / 1200) * (H - 66);
  return (
    <section className="panel">
      <h2><span>Line profile, Dar es Salaam to Dodoma</span><span className="hint">Elevations <Tag p="ASSUMED" />, trains <Tag p="SIMULATED" /></span></h2>
      <div className="scroll">
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', minWidth: 720, display: 'block' }} role="img" aria-label="Height of the line above sea level at each station, with trains">
          {[0, 400, 800, 1200].map((m) => <g key={m}><line x1={34} x2={W - 26} y1={Y(m)} y2={Y(m)} stroke="var(--grid)" /><text x={28} y={Y(m) + 4} fontSize="11" fill="var(--quiet)" textAnchor="end">{m}</text></g>)}
          <path d={`M${X(0)},${Y(0)} ${st.map((s) => `L${X(s.chainage)},${Y(s.elevation)}`).join(' ')} L${X(L)},${Y(0)}Z`} fill="var(--sim)" opacity="0.14" />
          <path d={st.map((s, i) => `${i ? 'L' : 'M'}${X(s.chainage)},${Y(s.elevation)}`).join(' ')} fill="none" stroke="var(--sim)" strokeWidth="2" />
          {st.map((s, i) => <g key={s.id}><circle cx={X(s.chainage)} cy={Y(s.elevation)} r="3.5" fill="var(--panel)" stroke="var(--ink)" strokeWidth="1.4" /><text x={X(s.chainage)} y={H - (i % 2 ? 6 : 20)} fontSize="11.5" fill="var(--ink)" textAnchor={i === 0 ? 'start' : i === st.length - 1 ? 'end' : 'middle'}>{s.name}</text></g>)}
          {snap.trains.map((t) => <g key={t.id}><circle cx={X(t.chainage)} cy={Y(corridor.elevationAt(t.chainage)) - 9} r="5" fill="var(--warn)" /><text x={X(t.chainage)} y={Y(corridor.elevationAt(t.chainage)) - 18} fontSize="11" fill="var(--ink)" textAnchor="middle">{t.id}</text></g>)}
        </svg>
      </div>
      <div className="scroll" style={{ marginTop: 8 }}>
        <table>
          <thead><tr><th>Section</th><th>Length</th><th>Climb</th><th>Average gradient</th><th>Line speed</th></tr></thead>
          <tbody>{st.slice(0, -1).map((s, i) => {
            const n = st[i + 1], d = n.chainage - s.chainage, mid = (s.chainage + n.chainage) / 2;
            return <tr key={s.id}><td>{s.name} – {n.name}</td><td><Value v={d / 1000} unit="km" p="DERIVED" /></td><td><Value v={n.elevation - s.elevation} unit="m" p="ASSUMED" digits={0} /></td><td><Value v={((n.elevation - s.elevation) / d) * 1000} unit="‰" p="ASSUMED" /></td><td><Value v={corridor.lineSpeedAt(mid) * 3.6} unit="km/h" p={corridor.lineSpeedAt(mid) * 3.6 > 159 ? 'PUBLISHED' : 'ASSUMED'} digits={0} /></td></tr>;
          })}</tbody>
        </table>
      </div>
    </section>
  );
}

export default function Civil3D({ snap }: { snap: Snapshot }) {
  const setEquip = useApp((s) => s.setEquip);
  const [load, setLoad] = useState(true);
  const axleT = (EMU8.emptyMassT.value + (EMU8.seats.value * EMU8.passengerMassKg.value) / 1000) / 32;
  const scene: EquipScene = {
    id: 'track', name: 'Track structure', camera: { pos: [8.6, 4.4, 8.2], target: [-0.4, -0.6, 0], fov: 38 }, ground: FORMATION - D.sub - D.form - 0.02, shadow: 14,
    toolbar: <button className={`small ${load ? 'on' : ''}`} aria-pressed={load} onClick={() => setLoad(!load)}>Load path</button>,
    parts: [
      { id: 'rail', name: 'Rail', node: (l) => <Rails look={l} />, tag: [0.9, 0.3, RAIL_Z], apart: [0, 1.5, 0], lift: 1.0, zoom: 4.6, what: `Steel rails guide and carry the train. Their inner faces are ${(TRACK.gauge * 1000).toLocaleString('en-GB')} mm apart: standard gauge.`, how: 'Rails are welded into long lengths without joints, which gives a smooth ride at 160 km/h. They also carry the return traction current.', live: <><Row label="Gauge"><Value v={1435} unit="mm" p="PUBLISHED" digits={0} sourceId="wikipedia-tz-sgr" /></Row><Row label="Rail section, model"><Value v={60} unit="kg/m" p="ASSUMED" digits={0} /></Row></> },
      { id: 'clip', name: 'Fastenings', node: (l) => <Clips look={l} />, tag: [-1.4, 0.15, RAIL_Z + 0.3], apart: [0, 1.0, 0], lift: 0.75, zoom: 3, what: 'Spring clips hold the rail down. A rubber pad under the rail softens vibration and insulates it electrically from the sleeper.' },
      { id: 'sleeper', name: 'Concrete sleepers', node: (l) => <Sleepers look={l} />, tag: [0.4, 0.05, -1.25], apart: [0, 0.6, 0], lift: 0.3, zoom: 4.6, what: 'Prestressed concrete beams keep the two rails at the right distance and spread the load into the ballast.', live: <Row label="Spacing"><Value v={TRACK.sleeperSpacing} unit="m" p="ASSUMED" /></Row> },
      { id: 'ballast', name: 'Ballast', node: (l) => <Ballast look={l} />, tag: [1.8, 0, 1.4], apart: [0, 0.2, 0], zoom: 5, what: 'Crushed hard rock with sharp edges that lock together. It holds the sleepers in place, drains rain, and can be repacked to correct the track level.', live: <Row label="Depth under sleeper"><Value v={TRACK.ballast} unit="m" p="ASSUMED" digits={2} /></Row> },
      { id: 'sub', name: 'Sub-ballast', node: (l) => <Part make={subPart} look={l} />, tag: [3.4, FORMATION + 0.15, 0.8], apart: [0, -0.15, 0], zoom: 6, what: 'Compacted gravel. It stops soil from being pumped up into the ballast and sheds water sideways.' },
      { id: 'form', name: 'Formation', node: (l) => <Part make={formPart} look={l} />, tag: [5.3, FORMATION - D.sub + 0.12, 1.2], apart: [0, -0.5, 0], zoom: 7, what: 'Earthwork compacted in layers to a strength that keeps the track from settling. Its height is chosen to keep gradients gentle and floods below the track.' },
      { id: 'drain', name: 'Side drains', node: (l) => <Part make={drainPart} look={l} />, tag: [2, FORMATION - 0.3, 6.7], apart: [0, -0.5, 0], zoom: 7, what: 'Channels lead rainwater away. Water is the main enemy of track: a wet formation loses strength and the track loses its level.' },
    ],
    extras: <><Part make={naturalPart} /><Part make={post} />{load && <LoadDemo />}</>,
    overlay: load ? <div className="hud hud-bl">Pressure under the wheels: red is strongest, yellow weakest</div> : undefined,
    note: <>Fully loaded, the model train puts about <Value v={axleT} unit="t" p="DERIVED" /> on each axle. The layers spread that load until the soil can carry it. Layer depths are <Tag p="ASSUMED" />.</>,
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <EquipmentView title="Track structure in 3D" scenes={[scene]} active="track" onScene={(id) => setEquip('civil', id)} />
      <Profile snap={snap} />
    </div>
  );
}
const subPart = () => [subBallast()], formPart = () => [formation()], drainPart = () => [drains()], naturalPart = () => natural();
