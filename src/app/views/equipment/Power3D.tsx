import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SUPPLY } from '../../../data/params';
import type { Snapshot } from '../../../engine/sim';
import { useApp } from '../../store';
import { Row, Tag, Value } from '../../ui/Value';
import { FLOW, PathFlow } from '../../three/Flow';
import { Label } from '../../three/Label';
import { box, tube, type Solid } from '../../three/geo';
import { Part } from '../../three/Part';
import * as pw from '../../three/power';
import * as tr from '../../three/Track';
import { BODY } from '../../three/carBody';
import { Pantograph } from '../train3d/TrainModel';
import { EquipmentView, type EquipScene, type V3 } from './EquipmentView';

const { TPS } = pw;
const G = tr.FORMATION;
// Substation current path, from the grid gantry to each outgoing feeder, and back from the rails
const HV: V3[] = [[-3, 9.5, TPS.gridZ + 0.8], [-3, TPS.hvY, TPS.breakerZ - 4], [-3, 6.1, TPS.breakerZ], [-1.5, 5.95, TPS.txZ - 0.9], [-1.5, 3.2, TPS.txZ - 0.4]];
const HV2: V3[] = HV.map(([x, y, z]) => [-x, y, z]);
const lv = (s: number, side: number): V3[] => [[s * 1.4, 3.2, TPS.txZ + 0.6], [s * 1.4, 5.4, 0], [s * 1.4, 5.1, TPS.busZ + s * 0.6], [side * 7 + s * 0.4, 5.1, TPS.busZ + s * 0.6], [side * 7 + s * 0.4, 3.6, TPS.busZ + 3.2], [side * 7 + s * 0.4, 5.4, TPS.busZ + 5.4], [side * 7 + s * 0.4, 7.2, TPS.gantryZ]];
const LV = { A1: lv(-1, -1), A2: lv(1, -1), B1: lv(-1, 1), B2: lv(1, 1) };
const RET: V3[] = [[0.1, 0.3, TPS.gantryZ], [0.1, 0.3, TPS.txZ + 3.4], [0.1, 2.5, TPS.txZ + 3], [0, 4.6, TPS.txZ + 1.4]];

// Overhead line, three masts and two spans
const M = [-50, 0, 50], ST = [0.2, -0.2, 0.2];
const ohl = {
  mast: () => M.map((x) => tr.mastPost(x)),
  arm: () => M.map((x, i) => tr.cantilever(x, ST[i])),
  ins: () => M.map((x) => tr.lineInsulators(x)),
  mess: () => [tr.messengerWire(-50, 0.2, -0.2), tr.messengerWire(0, -0.2, 0.2)],
  drop: () => [tr.droppers(-50, 0.2, -0.2), tr.droppers(0, -0.2, 0.2)],
  contact: () => [tr.contactWire(-50, 0.2, -0.2), tr.contactWire(0, -0.2, 0.2)],
  feeder: () => [tr.negativeFeeder(-50), tr.negativeFeeder(0), M.map((x) => tr.feederArm(x)[0])],
  earth: () => [tr.earthWire(-50), tr.earthWire(0)],
};
const roofDeck = (): Solid[] => [box(9, 0.14, 2.5, [0, BODY.roof - 0.07, 0], '#b9bfc2'), box(9.3, 0.5, 3.0, [0, BODY.roof - 0.4, 0], '#f1f2f0', { chamfer: 0.16 })];
/** A roof section runs under the wire so the contact point can be seen moving across the strip. */
function SweepingPantograph({ look }: { look: 'normal' | 'hover' | 'selected' | 'ghost' }) {
  const g = useRef<THREE.Group>(null);
  const spot = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const x = Math.sin(clock.elapsedTime * 0.24) * 14;
    if (g.current) g.current.position.x = x;
    const k = Math.abs(x + 0.95) / 50;
    spot.current?.position.set(0.95, tr.TRACK.wireH - 0.02, -0.2 + 0.4 * k);
  });
  return (
    <group ref={g}>
      <Label position={[0, 3.2, 1.7]} active={look === 'selected'}>Pantograph</Label>
      <Part make={roofDeck} look={look} />
      <group position={[0, BODY.roof - 0.02, 0]}><Pantograph raised look={look} /></group>
      <mesh ref={spot}><sphereGeometry args={[0.07, 12, 10]} /><meshBasicMaterial color="#ffb400" toneMapped={false} /></mesh>
    </group>
  );
}

// Autotransformer: connections to contact wire, rail and negative feeder
const AT_Z = -8;
const atLinks = {
  cat: () => [tube([[-0.65, G + 3.25, AT_Z + 0.35], [-1.6, 5.2, AT_Z + 2.4], [-2.4, 6.6, -3.2], [-2.4, 6.1, -0.05], [-2.4, 5.52, 0.02]], 0.022, '#e08a35', { finish: 'metal' })],
  rail: () => [tube([[0, G + 3.25, AT_Z + 0.35], [0.1, G + 3.4, AT_Z + 1.6], [0.1, 0.4, AT_Z + 2.4], [0.1, G + 0.05, AT_Z + 3], [0.1, G + 0.08, -2.2], [0.1, -0.12, -0.8]], 0.03, '#3f86c4', { finish: 'rubber' })],
  feed: () => [tube([[0.65, G + 3.25, AT_Z + 0.35], [1.6, 4.6, AT_Z + 1.4], [2.4, 6.4, -4.6], [2.4, 6.98, -4.1]], 0.022, '#8f79c9', { finish: 'metal' })],
};
const AT_FLOW: { rail: V3[]; feed: V3[]; cat: V3[]; railRun: V3[]; feedRun: V3[]; catRun: V3[] } = {
  railRun: [[42, 0.1, -0.75], [0.1, 0.1, -0.75]], rail: [[0.1, -0.1, -0.8], [0.1, G + 0.15, -2.2], [0.1, G + 0.15, AT_Z + 3], [0.1, 0.4, AT_Z + 2.4], [0, G + 3.2, AT_Z + 0.35]],
  feed: [[0.65, G + 3.25, AT_Z + 0.35], [1.6, 4.6, AT_Z + 1.4], [2.4, 6.4, -4.6], [2.4, 6.98, -4.1]], feedRun: [[2.4, 7, -4.1], [-45, 6.9, -4.1]],
  cat: [[-0.65, G + 3.25, AT_Z + 0.35], [-1.6, 5.2, AT_Z + 2.4], [-2.4, 6.6, -3.2], [-2.4, 5.5, 0]], catRun: [[-45, 5.52, 0], [42, 5.52, 0]],
};
const atTank = () => [pw.atTankSolids()];
const single = (f: () => Solid[]) => () => [f()];
const mk = { grid: single(pw.gridSolids), dis: single(pw.disconnectorSolids), cb: single(pw.hvBreakerSolids), tx: single(pw.transformerSolids), bus: single(pw.busbarSolids), feeder: single(pw.feederSolids), out: single(pw.outgoingSolids), room: single(pw.controlRoomSolids), ret: single(pw.returnSolids), fence: single(pw.fenceSolids) };

export default function Power3D({ snap }: { snap: Snapshot }) {
  const command = useApp((s) => s.command);
  const active = useApp((s) => s.equip.electrical ?? 'tps');
  const setEquip = useApp((s) => s.setEquip);
  const tpsId = useApp((s) => s.equip.tps ?? 'TPS-1');
  const t = snap.network.tps.find((x) => x.id === tpsId) ?? snap.network.tps[0];
  const A = t.feeders.A, B = t.feeders.B;
  const back = t.powerMW < 0;
  const flowing = t.available;
  // Even an unloaded line is alive: the dots slow down with load but never stop while energised
  const rate = (back ? -1 : 1) * (1.2 + Math.min(4, Math.abs(t.powerMW) * 0.8));
  const mat = back ? FLOW.regen : FLOW.draw;
  const load = (side: 'A' | 'B') => snap.trains.filter((x) => x.mode !== 'finished' && x.chainage >= t.feeders[side].from && x.chainage < t.feeders[side].to).map((x) => x.id);
  const breaker = (side: 'A' | 'B') => {
    const f = t.feeders[side], trains = load(side);
    return (
      <>
        <Row label="State"><span>{f.closed ? 'Closed, section live' : 'OPEN, section dead'}<Tag p="SIMULATED" /></span></Row>
        <Row label="Section fed"><Value v={(f.to - f.from) / 1000} unit="km" p="ASSUMED" digits={0} /></Row>
        <Row label="Trains on this section"><span>{trains.length ? trains.join(', ') : 'None'}</span></Row>
        <div className="controls" style={{ marginTop: 8 }}><button className="small" onClick={() => command({ type: 'breaker', feederId: f.id, closed: !f.closed })}>{f.closed ? `Trip ${f.id}` : `Close ${f.id}`}</button></div>
      </>
    );
  };

  const substation: EquipScene = {
    id: 'tps', name: 'Substation', camera: { pos: [27, 17, 31], target: [0, 3, -4], fov: 36 }, shadow: 34,
    toolbar: <select aria-label="Substation" value={t.id} onChange={(e) => setEquip('tps', e.target.value)}>{snap.network.tps.map((x) => <option key={x.id} value={x.id}>{x.id}{x.available ? '' : ' (out)'}</option>)}</select>,
    parts: [
      { id: 'grid', name: 'Grid connection', make: mk.grid, tag: [0, 12.8, TPS.gridZ], zoom: 24, what: 'Overhead lines bring 220 kV three-phase power from the national grid. Each substation is supplied separately.', how: 'A train is a single-phase load, so the transformer connects between two of the three phases. Neighbouring substations normally use different phase pairs to share the load across the grid.', live: <Row label="Grid voltage"><Value v={SUPPLY.gridKV.value * snap.network.gridFactor} unit="kV" p="SIMULATED" digits={0} /></Row> },
      { id: 'dis', name: 'Disconnector', make: mk.dis, tag: [0, 6.4, TPS.breakerZ - 3.4], lift: 2.6, zoom: 17, what: 'A switch with a visible gap. It proves to staff that equipment is isolated before they work on it.', how: 'It cannot interrupt load current. The circuit breaker must open first, then the disconnector.' },
      { id: 'cb', name: 'Circuit breaker', make: mk.cb, tag: [0, 6.9, TPS.breakerZ], lift: 0.8, zoom: 17, what: 'Interrupts load and fault current within a few hundredths of a second.', how: 'Contacts part inside a sealed chamber of insulating gas, which blows out the arc.', live: <><Row label="Substation"><span>{t.available ? 'In service' : 'Out of service'}<Tag p="SIMULATED" /></span></Row><div className="controls" style={{ marginTop: 8 }}><button className="small" onClick={() => command({ type: 'tps', tpsId: t.id, available: !t.available })}>{t.available ? `Take ${t.id} out` : `Restore ${t.id}`}</button></div></> },
      { id: 'tx', name: 'Traction transformer', make: mk.tx, tag: [0, 6.6, TPS.txZ], lift: 0.6, zoom: 17, what: 'Steps 220 kV down to two 25 kV outputs of opposite polarity: +25 kV for the contact wire and -25 kV for the feeder.', how: 'The windings sit in oil. Fins and fans cool the oil, and the drum on top gives it room to expand. The centre tap of the output winding goes to the rails.', live: <><Row label="Power now"><Value v={t.powerMW} unit="MW" p="SIMULATED" digits={2} /></Row><Row label="Loading"><Value v={t.loading * 100} unit="%" p="SIMULATED" digits={0} /></Row><Row label="Rating"><Value v={SUPPLY.transformerMVA.value} unit="MVA" p="ASSUMED" digits={0} /></Row></> },
      { id: 'bus', name: '25 kV busbars', make: mk.bus, tag: [0, 6.1, TPS.busZ], zoom: 17, what: 'Rigid conductors that collect the transformer output and share it between the feeders. Copper is the contact-wire side, blue the negative-feeder side.', live: <Row label="Current"><Value v={t.currentA} unit="A" p="SIMULATED" digits={0} /></Row> },
      { id: 'fa', name: `Feeder breaker ${A.id}`, make: mk.feeder, pos: [TPS.feedX.A, 0, 0], tag: [-7, 4.6, TPS.busZ + 3.2], zoom: 12, what: 'Feeds the line towards Dar es Salaam. It trips by itself on a short circuit, for example when a tree touches the wire.', live: breaker('A') },
      { id: 'fb', name: `Feeder breaker ${B.id}`, make: mk.feeder, pos: [TPS.feedX.B, 0, 0], tag: [7, 4.6, TPS.busZ + 3.2], zoom: 12, what: 'Feeds the line towards Dodoma. Open it and trains on that section lose traction until it is closed again.', live: breaker('B') },
      { id: 'out', name: 'Outgoing feeders', make: mk.out, tag: [0, 8.8, TPS.gantryZ], lift: 1.2, zoom: 19, what: 'Gantries carry the two feeders to the overhead line. A neutral section in the line stops this substation being connected directly to the next one.' },
      { id: 'ret', name: 'Return current', make: mk.ret, tag: [0.1, 1.6, TPS.gantryZ - 2], zoom: 14, what: 'Current that has passed through the train comes back along the rails and into the transformer centre tap. A circuit is needed: without the return path no current flows.' },
      { id: 'room', name: 'Control building', make: mk.room, tag: [-13, 4.4, 4], lift: 1.8, zoom: 17, what: 'Holds protection relays, batteries and the SCADA link, so the control centre can see and operate every breaker remotely.' },
    ],
    extras: (
      <>
        <Part make={mk.fence} />
        <group position={[0, 1.15, 21]}><tr.StraightTrack length={220} clipLength={0} /><tr.OverheadLine from={-150} units={3} /></group>
        {flowing && <><PathFlow points={HV} rate={rate} material={mat} size={0.75} /><PathFlow points={HV2} rate={-rate} material={mat} size={0.75} /><PathFlow points={RET} rate={rate} material={FLOW.ret} size={0.75} /></>}
        {flowing && A.closed && <><PathFlow points={LV.A1} rate={rate} material={mat} size={0.75} /><PathFlow points={LV.A2} rate={-rate} material={FLOW.ret} size={0.75} /></>}
        {flowing && B.closed && <><PathFlow points={LV.B1} rate={rate} material={mat} size={0.75} /><PathFlow points={LV.B2} rate={-rate} material={FLOW.ret} size={0.75} /></>}
      </>
    ),
    overlay: <div className="hud hud-bl mono"><b>{t.powerMW.toFixed(1)}</b> MW<i />{Math.round(t.loading * 100)}% load<i />{!t.available ? 'out of service' : back ? 'returning to grid' : 'feeding the line'}</div>,
    note: <>Dots show direction of energy, not real speed: amber feeds the line, green returns regenerated energy, blue is the return path. Layout <Tag p="ASSUMED" />, simplified to one transformer.</>,
  };

  const overhead: EquipScene = {
    id: 'ohl', name: 'Overhead line', camera: { pos: [17, 8.2, 18], target: [1, 4.2, -0.8], fov: 44 }, ground: G, shadow: 35,
    parts: [
      { id: 'mast', name: 'Mast', make: ohl.mast, tag: [0, 1.6, -3.2], zoom: 11, what: 'Steel column that supports all wires. Masts stand about 50 m apart here, closer on curves.' },
      { id: 'arm', name: 'Cantilever', make: ohl.arm, tag: [0, 6.2, -1.7], zoom: 7, what: 'Hinged arm that holds the wires over the track. It swings slightly as the wires grow and shrink with temperature.' },
      { id: 'ins', name: 'Insulators', make: ohl.ins, tag: [0, 5.1, -2.9], zoom: 6, what: 'Keep the live arm and wires apart from the earthed mast. The ribs make a long path that rain and dust cannot easily bridge.' },
      { id: 'mess', name: 'Messenger wire', make: ohl.mess, tag: [9, 6.6, 0], zoom: 9, what: 'Carries the weight. It sags between masts like any hanging cable.' },
      { id: 'drop', name: 'Droppers', make: ohl.drop, tag: [18.7, 5.95, 0], zoom: 8, what: 'Vertical links of different lengths. They cancel out the sag, so the contact wire below stays level.' },
      { id: 'contact', name: 'Contact wire', make: ohl.contact, tag: [-9, 5.4, 0], zoom: 8, what: 'Grooved copper wire at 25 kV that the pantograph slides along.', how: 'It zigzags from side to side between masts. Watch the bright contact point move across the pantograph: this spreads the wear over the whole carbon strip.', live: <Row label="Lowest voltage at a train"><Value v={snap.totals.minPantographKV} unit="kV" p="SIMULATED" /></Row> },
      { id: 'feeder', name: 'Negative feeder', make: ohl.feeder, tag: [12, 7.3, -4.1], zoom: 10, what: 'Second conductor at 25 kV with opposite polarity. Together with the contact wire it carries power at 50 kV, which halves the current for the same power.' },
      { id: 'earth', name: 'Earth wire', make: ohl.earth, tag: [-14, 6.3, -3.3], zoom: 10, what: 'Bonds every mast to earth. If an insulator fails, it gives fault current a safe path so the breaker trips quickly.' },
      { id: 'panto', name: 'Pantograph', node: (look) => <SweepingPantograph look={look} />, ownTag: true, tag: [0, 4.4, 0], zoom: 27, what: 'Part of the train, shown here on a section of roof. It presses gently upwards and follows small changes in wire height.' },
    ],
    extras: <tr.StraightTrack length={150} />,
    note: <>Wire arrangement and dimensions are <Tag p="ASSUMED" />, typical of 2x25 kV main lines.</>,
  };

  const at: EquipScene = {
    id: 'at', name: 'Autotransformer', camera: { pos: [13, 9, 15], target: [0, 2.6, -4], fov: 40 }, ground: G, shadow: 32,
    parts: [
      { id: 'tank', name: 'Autotransformer', make: atTank, pos: [0, G, AT_Z], tag: [0, 3.9, AT_Z], zoom: 10, what: `One winding with three taps: contact wire, rail and negative feeder. Sites stand about every ${SUPPLY.atSpacingKm.value} km on this model.`, how: 'It forces the return current to leave the rails and go back through the feeder. Current then crosses the line at 50 kV between substation and autotransformer, and at 25 kV only near the train.' },
      { id: 'cat', name: 'Tap to contact wire', make: atLinks.cat, tag: [-2.6, 6.9, -2.6], zoom: 10, what: 'Connects one end of the winding to the contact wire at +25 kV.' },
      { id: 'rail', name: 'Tap to rail', make: atLinks.rail, tag: [0.1, 0.5, -3.4], zoom: 9, what: 'The centre tap is joined to the rails. The return current that arrives from the train is sucked out of the rails here.' },
      { id: 'feed', name: 'Tap to feeder', make: atLinks.feed, tag: [2.6, 6.6, -5.2], zoom: 10, what: 'Connects the other end of the winding to the negative feeder at -25 kV, which carries the return current to the substation.' },
    ],
    extras: (
      <>
        <tr.StraightTrack length={150} /><tr.OverheadLine from={-150} units={3} />
        <PathFlow points={AT_FLOW.catRun} rate={3} gap={2.4} material={FLOW.draw} size={0.6} /><PathFlow points={AT_FLOW.cat} rate={2} material={FLOW.draw} size={0.6} />
        <PathFlow points={AT_FLOW.railRun} rate={3} gap={2.4} material={FLOW.ret} size={0.6} /><PathFlow points={AT_FLOW.rail} rate={2} material={FLOW.ret} size={0.6} /><PathFlow points={AT_FLOW.feed} rate={2} material={FLOW.ret} size={0.6} /><PathFlow points={AT_FLOW.feedRun} rate={3} gap={2.4} material={FLOW.ret} size={0.6} />
      </>
    ),
    overlay: <div className="hud hud-tl"><strong>Substation to the left, train to the right</strong><span>Blue return current leaves the rails here and goes back through the feeder.</span></div>,
    note: <>Illustration of the principle. Positions are <Tag p="ASSUMED" />; the simulation represents the autotransformer system by its equivalent line impedance.</>,
  };
  const scenes = useMemo(() => [substation, overhead, at], [snap, tpsId]);
  return <EquipmentView title="Traction power in 3D" scenes={scenes} active={active} onScene={(id) => setEquip('electrical', id)} />;
}
