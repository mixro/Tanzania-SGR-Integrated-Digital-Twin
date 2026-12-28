import { useEffect, useMemo, useRef, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import { CONSIST_PROVENANCE, EMU8_CONSIST, MECH } from '../../../data/consist';
import { EMU8 } from '../../../data/params';
import type { Snapshot, TrainView } from '../../../engine/sim';
import { wheelRpm } from '../../../engine/mechanical';
import { useApp } from '../../store';
import { GroundPlane } from '../../three/Ground';
import { groundMaterial } from '../../three/materials';
import { Outdoor, Stage } from '../../three/Stage';
import { FORMATION, OverheadLine, StraightTrack } from '../../three/Track';
import { Row, Tag, Value } from '../../ui/Value';
import { carOffsets, TrainModel, type Selection } from './TrainModel';

const PART_INFO: Record<Selection['kind'], { title: string; text: string }> = {
  car: { title: 'Car body', text: 'Passenger saloon. Load and class split per car are ASSUMED until TRC seating plans are available; the 589-seat total is published.' },
  bogie: { title: 'Bogie', text: 'Two wheelsets with primary and secondary suspension. Motor bogies carry two traction motors each. Axle-box colour shows simulated bearing temperature in inspection mode.' },
  pantograph: { title: 'Pantograph', text: 'Collects 25 kV from the overhead contact wire. One pantograph is raised in service; if it fails, the train lowers it and raises the other after an automatic changeover delay.' },
  doors: { title: 'Passenger doors', text: 'Two double-leaf sliding doors per side. Doors open only while the train dwells at a platform.' },
  hvac: { title: 'HVAC unit', text: 'Roof-mounted air conditioning, supplied from the auxiliary converter. Its share of the auxiliary load is an assumption.' },
  converter: { title: 'Underframe equipment', text: 'Motor cars: traction converter feeding the motors. Trailer cars: auxiliary converter, batteries and, on some designs, the main transformer.' },
};

const VIEWS = { whole: { pos: [134, 7, 24] as const, target: [92, 1.5, 0] as const } };

function Inspector({ t, sel, setSel }: { t: TrainView; sel: Selection | null; setSel: (s: Selection | null) => void }) {
  const command = useApp((s) => s.command);
  if (!sel) return <div className="hint">Click any part of the train: a car, bogie, pantograph, doors, roof HVAC unit or underframe equipment.</div>;
  const def = EMU8_CONSIST.find((c) => c.index === sel.car)!;
  const cs = t.cars.find((c) => c.index === sel.car)!;
  const info = PART_INFO[sel.kind];
  const motorCars = EMU8_CONSIST.filter((c) => c.motored).length;
  const panto = t.pantographs.find((p) => p.car === sel.car);
  return (
    <div>
      <h3 style={{ margin: '0 0 4px', fontSize: 15 }}>{info.title} · car {sel.car}{sel.bogie !== undefined ? ` · bogie ${sel.bogie + 1}` : ''}</h3>
      <div className="hint" style={{ marginBottom: 6 }}>{def.label} ({def.role}) <Tag p={CONSIST_PROVENANCE} />. {info.text}</div>
      {sel.kind === 'car' && <>
        <Row label="Passengers / seats"><Value v={cs.passengers} unit={`/ ${def.seats}`} p="SIMULATED" digits={0} /></Row>
        <Row label="Class"><span>{def.travelClass}<Tag p="ASSUMED" /></span></Row>
        <Row label="Car length"><Value v={def.lengthM} unit="m" p="ASSUMED" /></Row>
        <Row label="Car mass with load"><Value v={(EMU8.emptyMassT.value * 1000) / 8 / 1000 + (cs.passengers * EMU8.passengerMassKg.value) / 1000} unit="t" p="SIMULATED" /></Row>
      </>}
      {sel.kind === 'bogie' && <>
        <Row label="Wheel speed"><Value v={wheelRpm(t.speed)} unit="rpm" p="SIMULATED" digits={0} /></Row>
        <Row label="Wheel diameter"><Value v={MECH.wheelDiameterM.value} unit="m" p="ASSUMED" digits={2} /></Row>
        <Row label="Axle-box bearing temperature"><Value v={cs.bearingC[sel.bogie!]} unit="°C" p="SIMULATED" digits={0} /></Row>
        <Row label="Alarm threshold"><Value v={MECH.bearingAlarmC.value} unit="°C" p="ASSUMED" digits={0} /></Row>
        {def.motored && <Row label="Tractive effort per motor"><Value v={t.tractionForceKN / (motorCars * 4)} unit="kN" p="SIMULATED" /></Row>}
        {def.motored && <Row label="Traction motor temperature"><Value v={t.motorTempC} unit="°C" p="SIMULATED" digits={0} /></Row>}
        <Row label="Braking"><span>{t.brakeForceKN > 1 ? (def.motored && t.electricBrakeKN > 1 ? 'Electric (regenerative)' : 'Friction') : 'Released'}<Tag p="SIMULATED" /></span></Row>
        <div className="controls" style={{ marginTop: 8 }}>
          {cs.hotAxle[sel.bogie!]
            ? <button className="small" onClick={() => command({ type: 'clear-faults', trainId: t.id })}>Clear faults on {t.id}</button>
            : <button className="small" onClick={() => command({ type: 'fault', trainId: t.id, kind: 'hot-axle', car: sel.car, bogie: sel.bogie! })}>Simulate bearing defect</button>}
        </div>
      </>}
      {sel.kind === 'pantograph' && panto && <>
        <Row label="State"><span>{panto.faulty ? 'Faulty, lowered' : panto.raised ? 'Raised, in contact' : 'Lowered (standby)'}<Tag p="SIMULATED" /></span></Row>
        <Row label="Contact wire voltage"><Value v={panto.raised && t.energised && !t.inNeutralSection ? t.pantographKV : 0} unit="kV" p="SIMULATED" /></Row>
        <Row label="Line current"><Value v={panto.raised ? t.currentA : 0} unit="A" p="SIMULATED" digits={0} /></Row>
        <Row label="Changeover delay"><Value v={MECH.pantoChangeoverS.value} unit="s" p="ASSUMED" digits={0} /></Row>
        <div className="controls" style={{ marginTop: 8 }}>
          {panto.faulty
            ? <button className="small" onClick={() => command({ type: 'clear-faults', trainId: t.id })}>Clear faults on {t.id}</button>
            : <button className="small" onClick={() => command({ type: 'fault', trainId: t.id, kind: 'pantograph', car: sel.car })}>Simulate pantograph fault</button>}
        </div>
      </>}
      {sel.kind === 'doors' && <>
        <Row label="Doors"><span>{t.doorsOpen ? 'Open' : 'Closed and locked'}<Tag p="SIMULATED" /></span></Row>
        <Row label="Passengers in car"><Value v={cs.passengers} unit="" p="SIMULATED" digits={0} /></Row>
      </>}
      {sel.kind === 'hvac' && <>
        <Row label="Status"><span>{t.pantographUp && t.energised ? 'Running' : 'On battery / load shed'}<Tag p="SIMULATED" /></span></Row>
        <Row label="Share of auxiliary load"><Value v={(EMU8.auxiliaryMW.value * 1000) / 8} unit="kW" p="ASSUMED" digits={0} /></Row>
      </>}
      {sel.kind === 'converter' && <>
        {def.motored
          ? <Row label="Converter power"><Value v={(Math.max(0, t.powerMW - EMU8.auxiliaryMW.value) * 1000) / motorCars} unit="kW" p="SIMULATED" digits={0} /></Row>
          : <Row label="Auxiliary power"><Value v={(EMU8.auxiliaryMW.value * 1000) / 4} unit="kW" p="ASSUMED" digits={0} /></Row>}
        <Row label="Regenerated (this train)"><Value v={t.regenKWh} unit="kWh" p="SIMULATED" digits={0} /></Row>
      </>}
      <div style={{ marginTop: 8 }}><button className="small" onClick={() => setSel(null)}>Close</button></div>
    </div>
  );
}

function Occupancy({ t, onPick }: { t: TrainView; onPick: (car: number) => void }) {
  return (
    <div>
      <div className="hint" style={{ marginBottom: 6 }}>Coach occupancy by car (B = business class), car 1 leads. Loads <Tag p="SIMULATED" />, seat split <Tag p="ASSUMED" />.</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: 4 }}>
        {EMU8_CONSIST.map((c) => {
          const cs = t.cars.find((x) => x.index === c.index)!;
          const pct = cs.passengers / c.seats;
          const hot = Math.max(...cs.bearingC) >= MECH.bearingWarnC.value;
          return (
            <button key={c.index} onClick={() => onPick(c.index)} title={`Car ${c.index}: ${cs.passengers}/${c.seats} ${c.travelClass}`}
              aria-label={`Car ${c.index}, ${Math.round(pct * 100)}% occupied`} style={{ padding: 4, minHeight: 60, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', position: 'relative', overflow: 'hidden', borderColor: hot ? 'var(--high)' : undefined }}>
              <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${pct * 100}%`, background: 'color-mix(in srgb, var(--sim) 28%, transparent)' }} />
              <span style={{ position: 'relative', fontSize: 11, color: 'var(--quiet)' }}>{c.index}{c.travelClass === 'Business' ? 'B' : ''}</span>
              <span className="mono" style={{ position: 'relative', fontSize: 12 }}>{Math.round(pct * 100)}%</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function TrainTwin({ snap }: { snap: Snapshot }) {
  const selected = useApp((s) => s.selectedTrain);
  const select = useApp((s) => s.select);
  const paused = useApp((s) => s.paused);
  const t = snap.trains.find((x) => x.id === selected);
  const [inspect, setInspect] = useState(false);
  const [sel, setSel] = useState<Selection | null>(null);
  const controls = useRef<React.ComponentRef<typeof OrbitControls> | null>(null);
  const offsets = useMemo(carOffsets, []);

  useEffect(() => setSel(null), [selected]);

  const focusCar = (car: number | null) => {
    const c = controls.current;
    if (!c) return;
    const cam = c.object;
    if (car === null) {
      cam.position.set(...VIEWS.whole.pos);
      c.target.set(...VIEWS.whole.target);
    } else {
      const x = offsets.find((o) => o.def.index === car)!.x;
      cam.position.set(x + 15, 6, 23);
      c.target.set(x, 1.8, 0);
    }
    c.update();
  };

  const look = (pos: [number, number, number], target: [number, number, number]) => {
    const c = controls.current;
    if (!c) return;
    c.object.position.set(...pos);
    c.target.set(...target);
    c.update();
  };

  if (!t) {
    return <section className="panel"><h2>Train digital twin</h2><div className="hint">No train in service. Trains appear 10 minutes before departure; raise the simulation speed to reach the next one.</div></section>;
  }
  const motorCars = EMU8_CONSIST.filter((c) => c.motored).map((c) => c.index).join(', ');

  return (
    <div className="row">
      <section className="panel grow" aria-label="3D train model">
        <h2>
          <span>{t.id} · 3D digital twin <Tag p="SIMULATED" /></span>
          <span className="controls">
            <select aria-label="Select train" value={t.id} onChange={(e) => select(e.target.value)}>
              {snap.trains.map((x) => <option key={x.id} value={x.id}>{x.id}</option>)}
            </select>
            <button className={`small ${!inspect ? 'on' : ''}`} aria-pressed={!inspect} onClick={() => setInspect(false)}>Exterior</button>
            <button className={`small ${inspect ? 'on' : ''}`} aria-pressed={inspect} onClick={() => setInspect(true)}>Engineering inspection</button>
          </span>
        </h2>
        <div className="controls" style={{ marginBottom: 8 }}>
          <button className="small" onClick={() => focusCar(null)}>Whole train</button>
          <button className="small" onClick={() => look([offsets[0].x + 7.5, 1.1, 6.5], [offsets[0].x + 9.4, 0.7, 0])}>Bogie</button>
          <button className="small" onClick={() => look([offsets[2].x + 13, 7.6, 7], [offsets[2].x + 7, 4.8, 0])}>Pantograph</button>
          {EMU8_CONSIST.map((c) => <button key={c.index} className="small" onClick={() => focusCar(c.index)}>Car {c.index}</button>)}
        </div>
        <Stage label={`3D model of ${t.id}`} height={500} camera={{ pos: [...VIEWS.whole.pos], fov: 32 }} onMiss={() => setSel(null)}>
          <Outdoor shadowSize={115} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FORMATION, 0]} receiveShadow material={groundMaterial()}>
            <GroundPlane />
          </mesh>
          <TrainModel train={t} inspect={inspect} sel={sel} onPick={setSel} speedFactor={paused ? 0 : 1} />
          <StraightTrack length={280} />
          <OverheadLine from={-150} units={3} />
          <OrbitControls ref={controls} makeDefault target={[...VIEWS.whole.target]} maxPolarAngle={Math.PI / 2 - 0.02} minDistance={2.5} maxDistance={260} />
        </Stage>
        <div className="hint" style={{ marginTop: 8 }}>
          Engineering model of the 8-car 25 kV EMU: proportions and equipment layout are <Tag p="ASSUMED" /> until manufacturer drawings are available. Motor cars {motorCars}; pantographs on cars 3 and 6 <Tag p="ASSUMED" />.
          Wheels turn with simulated speed, doors open at platforms, the pantograph lowers on a fault. Drag to rotate, scroll to zoom.
          {inspect ? ' Inspection mode: the body is transparent, seats fill with the simulated passengers, and axle boxes are coloured by bearing temperature (blue cool, red hot).' : ''}
        </div>
      </section>
      <div className="side" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <section className="panel" aria-label="Component inspector">
          <h2>Component inspector</h2>
          <Inspector t={t} sel={sel} setSel={setSel} />
        </section>
        <section className="panel" aria-label="Train status">
          <h2>Running state</h2>
          <Row label="Speed"><Value v={t.speed * 3.6} unit="km/h" p="SIMULATED" digits={0} /></Row>
          <Row label="Power at pantograph"><Value v={t.powerMW} unit="MW" p="SIMULATED" digits={2} /></Row>
          <Row label="Pantograph voltage"><Value v={t.pantographUp && t.energised && !t.inNeutralSection ? t.pantographKV : 0} unit="kV" p="SIMULATED" /></Row>
          <Row label="Next station"><span>{t.nextStation ?? '—'}<Tag p="SIMULATED" /></span></Row>
          <div style={{ marginTop: 10 }}><Occupancy t={t} onPick={(car) => { setSel({ kind: 'car', car }); focusCar(car); }} /></div>
        </section>
      </div>
    </div>
  );
}
