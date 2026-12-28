import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { EMU8_CONSIST, MECH } from '../../../data/consist';
import { EMU8 } from '../../../data/params';
import { wheelRpm } from '../../../engine/mechanical';
import type { Snapshot } from '../../../engine/sim';
import { useApp } from '../../store';
import { BODY } from '../../three/carBody';
import { box, tube, type Solid } from '../../three/geo';
import { Part, type Look } from '../../three/Part';
import * as gear from '../../three/runningGear';
import * as tr from '../../three/Track';
import { Row, Tag, Value } from '../../ui/Value';
import { EquipmentView, type EquipScene } from './EquipmentView';

const one = (f: () => Solid[]) => () => [f()];
const mk = {
  frame: one(gear.frameSolids), box: one(gear.axleBoxSolids), primary: one(gear.primarySolids), air: one(gear.airSpringSolids),
  motor: one(gear.motorSolids), gearbox: one(gear.gearboxSolids), brake: () => [gear.brakeSolids(true)], rod: one(gear.tractionRodSolids),
  wheelset: () => [gear.wheelsetSolids(), gear.gearSolids()],
};
function Wheelsets({ look, speed }: { look: Look; speed: number }) {
  const a = useRef<THREE.Group>(null), b = useRef<THREE.Group>(null);
  useFrame((_, dt) => { for (const g of [a, b]) if (g.current) g.current.rotation.z -= Math.min(speed / gear.R, 14) * Math.min(dt, 0.1); });
  return <>{[a, b].map((r, i) => <group key={i} ref={r} position={[(i ? 1 : -1) * gear.WB / 2, gear.R, 0]}><Part make={mk.wheelset} look={look} /></group>)}</>;
}

const deck = (): Solid[] => [box(8, 0.5, 3.0, [0, BODY.roof - 0.33, 0], '#f1f2f0', { chamfer: 0.16 }), box(7.8, 0.1, 2.4, [0, BODY.roof - 0.08, 0], '#b9bfc2')];
const vcb = (): Solid[] => [box(0.7, 0.18, 0.5, [-2.3, 0.09, 0.45], '#8b9499'), ...[0.32, 0.58].flatMap((z) => [box(0.12, 0.5, 0.12, [-2.3, 0.42, z], '#7a3f28', { finish: 'ceramic', chamfer: 0.04 })]), box(0.2, 0.12, 0.44, [-2.3, 0.7, 0.45], '#c2c8cb', { finish: 'metal' })];
const cable = (): Solid[] => [tube([[-0.75, 0.34, 0.45], [-1.3, 0.6, 0.45], [-2.3, 0.77, 0.45]], 0.022, '#c07a45', { finish: 'metal' }), tube([[-2.3, 0.6, 0.45], [-2.9, 0.5, 0.45], [-3.3, 0.0, 0.45]], 0.03, '#1d2225', { finish: 'rubber' })];
const roofCircuit = () => [vcb(), cable()];
const wire = () => [tr.contactWire(-25, 0.25, -0.25), tr.messengerWire(-25, 0.25, -0.25), tr.droppers(-25, 0.25, -0.25)];

/** Same linkage as the train model, split so that each member can be selected. */
function PantoMember({ part, look, raised }: { part: 'base' | 'lower' | 'upper' | 'head'; look: Look; raised: boolean }) {
  const g = useRef<THREE.Group>(null);
  const { low, up, base } = gear.PANTO, X = 0.2, P = 0.75;
  const top = tr.TRACK.wireH - 0.15 - BODY.roof - base;
  const h = useRef(raised ? top : 0.12);
  useFrame((_, dt) => {
    h.current += ((raised ? top : 0.12) - h.current) * Math.min(1, dt * 1.6);
    if (!g.current || part === 'base') return;
    const H = h.current, D = Math.hypot(X, H);
    const a = Math.atan2(H, X) + Math.acos(Math.max(-1, Math.min(1, (low * low + D * D - up * up) / (2 * low * D))));
    const kx = P + low * Math.cos(a), ky = base + low * Math.sin(a);
    if (part === 'lower') { g.current.position.set(P, base, 0); g.current.rotation.z = a - Math.PI; }
    if (part === 'upper') { g.current.position.set(kx, ky, 0); g.current.rotation.z = Math.atan2(base + H - ky, P + X - kx); }
    if (part === 'head') g.current.position.set(P + X, base + H, 0);
  });
  const make = { base: gear.pantoBase, lower: gear.pantoLower, upper: gear.pantoUpper, head: gear.pantoHead }[part];
  return <group ref={g}><Part make={make} look={look} /></group>;
}

export default function Mechanical3D({ snap }: { snap: Snapshot }) {
  const selected = useApp((s) => s.selectedTrain);
  const command = useApp((s) => s.command);
  const paused = useApp((s) => s.paused);
  const active = useApp((s) => s.equip.mechanical ?? 'bogie');
  const setEquip = useApp((s) => s.setEquip);
  const [down, setDown] = useState(false);
  const [spin, setSpin] = useState(false);
  const t = snap.trains.find((x) => x.id === selected) ?? snap.trains[0];
  const motors = EMU8_CONSIST.filter((c) => c.motored).length * 4;
  const car = t?.cars.find((c) => c.index === 2);
  const v = spin ? 5 : t && !paused ? t.speed : 0;
  const hot = car?.hotAxle[0];

  const bogie: EquipScene = {
    id: 'bogie', name: 'Motor bogie', camera: { pos: [3.6, 2.0, 5.4], target: [0, 0.55, 0], fov: 36 }, ground: tr.FORMATION, shadow: 9,
    toolbar: <button className={`small ${spin ? 'on' : ''}`} aria-pressed={spin} onClick={() => setSpin(!spin)}>Turn wheels</button>,
    parts: [
      { id: 'wheel', name: 'Wheelset', node: (l) => <Wheelsets look={l} speed={v} />, tag: [1.25, 0.95, 0.76], apart: [0, 0, 0], lift: 0.1, zoom: 3.6, what: 'Two steel wheels pressed onto one axle, so they always turn together. The flange on the inside edge keeps the train on the rails.', how: 'The tread is slightly conical. On a curve the outer wheel rolls on a larger diameter and steers the axle without the flange touching.', live: <><Row label="Wheel speed"><Value v={t ? wheelRpm(t.speed) : null} unit="rpm" p="SIMULATED" digits={0} /></Row><Row label="Diameter, new"><Value v={MECH.wheelDiameterM.value} unit="m" p="ASSUMED" digits={2} /></Row></> },
      { id: 'box', name: 'Axle box', make: mk.box, tag: [-1.25, 0.55, 1.25], apart: [0, 0, 0.75], zoom: 3, what: 'Holds the bearing at the end of the axle. A failing bearing gets hot long before it breaks, which is why its temperature is watched.', live: car && t && <><Row label={`${t.id}, car 2, bogie 1`}><Value v={car.bearingC[0]} unit="°C" p="SIMULATED" digits={0} /></Row><Row label="Alarm at"><Value v={MECH.bearingAlarmC.value} unit="°C" p="ASSUMED" digits={0} /></Row><div className="controls" style={{ marginTop: 8 }}><button className="small" onClick={() => command(hot ? { type: 'clear-faults', trainId: t.id } : { type: 'fault', trainId: t.id, kind: 'hot-axle', car: 2, bogie: 0 })}>{hot ? 'Clear bearing defect' : 'Simulate bearing defect'}</button></div></> },
      { id: 'primary', name: 'Primary suspension', make: mk.primary, tag: [-1.25, 1.0, 1.05], apart: [0, 0.35, 0.75], lift: 0.45, zoom: 3, what: 'Coil springs between the axle boxes and the frame. They absorb the sharp shocks from rail joints and points.' },
      { id: 'frame', name: 'Bogie frame', make: mk.frame, tag: [0, 0.98, 0.35], apart: [0, 0.75, 0], lift: 1.0, zoom: 4.2, what: 'Welded H-shaped steel frame that ties everything together and carries motors and brakes.' },
      { id: 'air', name: 'Air springs', make: mk.air, tag: [0, 1.15, 1.05], apart: [0, 1.25, 0], lift: 0.55, zoom: 3.6, what: 'Rubber bellows filled with compressed air carry the car body. This is the secondary suspension.', how: 'A valve adds air as passengers board, so the floor stays level with the platform. The red cylinders beside them are dampers that stop the bogie from swaying at speed.' },
      { id: 'motor', name: 'Traction motors', make: mk.motor, tag: [0.66, 0.98, -0.3], apart: [0, 0.35, -1.7], lift: 0.95, zoom: 3.6, what: 'Three-phase motors, one for each axle, hung from the frame to keep the weight on the wheels low.', how: 'The converter under the car sets motor frequency to control speed. When braking it makes the motor run as a generator, so energy goes back to the line.', live: t && <><Row label="Pull of one motor"><Value v={t.tractionForceKN / motors} unit="kN" p="SIMULATED" /></Row><Row label="Motor temperature"><Value v={t.motorTempC} unit="°C" p="SIMULATED" digits={0} /></Row></> },
      { id: 'gearbox', name: 'Gearboxes', make: mk.gearbox, tag: [1.25, 0.95, 0.28], apart: [0, 0.1, 1.5], lift: 0.35, zoom: 3, what: 'Reduce the high motor speed to wheel speed and multiply the turning force.' },
      { id: 'brake', name: 'Friction brakes', make: mk.brake, tag: [-0.75, 0.92, 0.6], apart: [0, 0.2, 2.4], lift: 0.2, zoom: 3, what: 'Calipers squeeze pads on both sides of the wheel. They bring the train to its final stop and take over whenever electric braking is not available.', live: t && <><Row label="Electric braking"><Value v={t.electricBrakeKN} unit="kN" p="SIMULATED" digits={0} /></Row><Row label="Friction braking"><Value v={Math.max(0, t.brakeForceKN - t.electricBrakeKN)} unit="kN" p="SIMULATED" digits={0} /></Row></> },
      { id: 'rod', name: 'Traction rods', make: mk.rod, tag: [0, 1.05, 0], apart: [0, 1.65, 0], lift: 1.35, zoom: 3, what: 'Link the bogie to the car body. All pulling and braking force passes through them while the air springs carry only the weight.', live: <Row label="Highest total pull"><Value v={EMU8.maxTractiveEffortKN.value} unit="kN" p="ASSUMED" digits={0} /></Row> },
    ],
    extras: <tr.StraightTrack length={40} />,
    note: <>Use "Take apart" to see how the bogie is assembled. Generic motor bogie; shapes and sizes are <Tag p="ASSUMED" />. Wheels turn with the selected train{t ? ` (${t.id})` : ''}.</>,
  };

  const p = t?.pantographs.find((x) => x.raised) ?? t?.pantographs[0];
  const raised = !down && (t ? t.pantographUp : true);
  const R0 = BODY.roof - 0.02;
  const panto: EquipScene = {
    id: 'panto', name: 'Pantograph', camera: { pos: [5.2, 6.3, 5.0], target: [0, 4.7, 0], fov: 36 }, ground: tr.FORMATION, shadow: 12,
    toolbar: <button className="small" onClick={() => setDown(!down)}>{down ? 'Raise' : 'Lower'}</button>,
    parts: [
      { id: 'head', name: 'Collector head', node: (l) => <PantoMember part="head" look={l} raised={raised} />, pos: [0, R0, 0], tag: [0.95, 5.85, 0.6], zoom: 3.4, what: 'Two carbon strips slide along the contact wire. Carbon is softer than copper, so the cheap strip wears instead of the wire.', how: 'The horns at the ends curve down, so a wire cannot hook under the head.', live: t && <><Row label="Contact voltage"><Value v={t.energised && t.pantographUp && !t.inNeutralSection ? t.pantographKV : 0} unit="kV" p="SIMULATED" /></Row><Row label="Current"><Value v={t.pantographUp ? t.currentA : 0} unit="A" p="SIMULATED" digits={0} /></Row></> },
      { id: 'upper', name: 'Upper arm', node: (l) => <PantoMember part="upper" look={l} raised={raised} />, pos: [0, R0, 0], tag: [0.2, 5.35, -0.3], zoom: 4, what: 'Light frame that lets the head follow fast, small changes in wire height.' },
      { id: 'lower', name: 'Lower arm', node: (l) => <PantoMember part="lower" look={l} raised={raised} />, pos: [0, R0, 0], tag: [0.1, 4.75, 0.2], zoom: 4, what: 'Heavier arm pushed up by an air bellows. Loss of air pressure lowers the pantograph by gravity, which is the safe state.' },
      { id: 'base', name: 'Base and insulators', node: (l) => <PantoMember part="base" look={l} raised={raised} />, pos: [0, R0, 0], tag: [0.75, 4.05, 0.75], zoom: 4, what: 'The whole pantograph is live at 25 kV. It stands on ribbed insulators that separate it from the roof.' },
      { id: 'vcb', name: 'Main circuit breaker', make: roofCircuit, pos: [0, R0, 0], tag: [-2.3, 4.85, 0.45], zoom: 3.6, what: 'Connects the pantograph to the transformer under the floor. It opens before each neutral section and on any fault.', live: t && p && <><Row label="Pantograph in use"><span>Car {p.car}{p.faulty ? ', faulty' : ''}<Tag p="SIMULATED" /></span></Row><div className="controls" style={{ marginTop: 8 }}><button className="small" onClick={() => command(p.faulty || t.pantographs.some((x) => x.faulty) ? { type: 'clear-faults', trainId: t.id } : { type: 'fault', trainId: t.id, kind: 'pantograph', car: p.car })}>{t.pantographs.some((x) => x.faulty) ? 'Clear pantograph fault' : 'Simulate pantograph fault'}</button></div></> },
    ],
    extras: <><Part make={deck} /><Part make={wire} /></>,
    note: <>Lowering here only moves this model. A simulated pantograph fault acts on the running train. Shapes <Tag p="ASSUMED" />.</>,
  };
  const scenes = useMemo(() => [bogie, panto], [snap, down, spin, paused, selected]);
  return <EquipmentView title="Rolling stock in 3D" scenes={scenes} active={active} onScene={(id) => setEquip('mechanical', id)} />;
}
