import { useState } from 'react';
import { EMU8, PUBLISHED_ENERGY, PUBLISHED_TRAFFIC, SUPPLY } from '../../data/params';
import { SOURCES } from '../../data/sources';
import { TIMETABLE_PROVENANCE } from '../../data/timetable';
import { SCENARIOS, Simulation, type Snapshot } from '../../engine/sim';
import type { Provenance } from '../../engine/types';
import { fmtHM, useApp } from '../store';
import { Tag, Value } from '../ui/Value';
import { EnergyPanel, EventsPanel } from './Panels';
import { OneLine } from './OneLine';

export function OperationsView({ snap }: { snap: Snapshot }) {
  const selected = useApp((s) => s.selectedTrain);
  const select = useApp((s) => s.select);
  return (
    <div className="row">
      <section className="panel grow">
        <h2><span>Services</span><span>Timetable <Tag p={TIMETABLE_PROVENANCE} long /></span></h2>
        <div className="scroll">
          <table>
            <thead><tr><th>Train</th><th>Service</th><th>Direction</th><th>Status</th><th>Speed</th><th>Next station</th><th>ETA</th><th>Delay</th><th>Load</th></tr></thead>
            <tbody>
              {snap.trains.map((t) => (
                <tr key={t.id} className={t.id === selected ? 'sel' : ''} onClick={() => select(t.id)} style={{ cursor: 'pointer' }}>
                  <td className="mono">{t.id}</td><td className="mono">{t.serviceId}</td>
                  <td>{t.direction === 1 ? '→ Dodoma' : '→ Dar es Salaam'}</td>
                  <td>{t.mode}</td>
                  <td><Value v={t.speed * 3.6} unit="km/h" p="SIMULATED" digits={0} /></td>
                  <td>{t.nextStation ?? '—'}</td>
                  <td className="mono">{t.etaS !== undefined ? fmtHM(t.etaS) : '—'}</td>
                  <td><Value v={t.delayS / 60} unit="min" p="SIMULATED" digits={0} /></td>
                  <td><Value v={(t.passengers / EMU8.seats.value) * 100} unit="%" p="SIMULATED" digits={0} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {snap.trains.length === 0 && <div className="hint">No trains in service at this time. Increase the simulation speed to reach the next departure.</div>}
      </section>
      <div className="side" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <section className="panel">
          <h2>Published traffic</h2>
          <div className="kv"><span>Passengers, {PUBLISHED_TRAFFIC.period}</span><Value v={PUBLISHED_TRAFFIC.passengers.value / 1e6} unit="million" p="PUBLISHED" digits={2} sourceId="mot-budget-2026" /></div>
          <div className="kv"><span>Freight, same period</span><Value v={PUBLISHED_TRAFFIC.freightT.value} unit="t" p="PUBLISHED" digits={0} sourceId="mot-budget-2026" /></div>
          <div className="kv"><span>EMU fleet</span><Value v={PUBLISHED_TRAFFIC.fleetEmu.value} unit="sets" p="PUBLISHED" digits={0} sourceId="irj-hyundai-rotem" /></div>
          <div className="kv"><span>Electric locomotives (not simulated)</span><Value v={PUBLISHED_TRAFFIC.fleetLocos.value} unit="E6800" p="PUBLISHED" digits={0} sourceId="irj-hyundai-rotem" /></div>
        </section>
        <EventsPanel snap={snap} department="operations" />
      </div>
    </div>
  );
}

export function ElectricalView({ snap }: { snap: Snapshot }) {
  const command = useApp((s) => s.command);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section className="panel">
        <h2><span>Traction power one-line · 2x25 kV AT feeding</span>
          <span className="controls">{SCENARIOS.map((s) => <button key={s.id} className={`small ${snap.scenario === s.id ? 'on' : ''}`} title={s.description} onClick={() => command({ type: 'scenario', id: s.id })}>{s.name}</button>)}</span>
        </h2>
        <OneLine snap={snap} interactive />
      </section>
      <div className="row">
        <section className="panel grow">
          <h2>Traction substations</h2>
          <div className="scroll">
            <table>
              <thead><tr><th>TPS</th><th>Chainage</th><th>State</th><th>Power</th><th>Current</th><th>Loading</th><th>Energy in</th><th>Energy returned</th><th></th></tr></thead>
              <tbody>
                {snap.network.tps.map((t) => (
                  <tr key={t.id}>
                    <td className="mono">{t.id}</td>
                    <td><Value v={t.chainage / 1000} unit="km" p="ASSUMED" /></td>
                    <td>{t.available ? `A ${t.feeders.A.closed ? 'closed' : 'OPEN'} · B ${t.feeders.B.closed ? 'closed' : 'OPEN'}` : 'Out of service'}</td>
                    <td><Value v={t.powerMW} unit="MW" p="SIMULATED" digits={2} /></td>
                    <td><Value v={t.currentA} unit="A" p="SIMULATED" digits={0} /></td>
                    <td><Value v={t.loading * 100} unit="%" p="SIMULATED" digits={0} /></td>
                    <td><Value v={t.importKWh / 1000} unit="MWh" p="SIMULATED" digits={2} /></td>
                    <td><Value v={t.exportKWh / 1000} unit="MWh" p="SIMULATED" digits={2} /></td>
                    <td><button className="small" onClick={() => command({ type: 'tps', tpsId: t.id, available: !t.available })}>{t.available ? 'Take out' : 'Restore'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="hint" style={{ marginTop: 8 }}>
            Design reference: {SUPPLY.tpsCountDesign.value} TPS and {SUPPLY.atsCountDesign.value} AT substations for Dar es Salaam - Makutupora, {SUPPLY.gridKV.value} kV supply <Tag p="DESIGN" sourceId="trc-esia" />.
            This model places {SUPPLY.tpsCountCorridor.value} TPS on the simulated corridor <Tag p="ASSUMED" />, rated {SUPPLY.transformerMVA.value} MVA each <Tag p="ASSUMED" />. Network losses now <Value v={snap.network.lossesKW / 1000} unit="MW" p="SIMULATED" digits={2} />.
          </div>
        </section>
        <div className="side"><EventsPanel snap={snap} department="electrical" /></div>
      </div>
    </div>
  );
}

export function MechanicalView({ snap }: { snap: Snapshot }) {
  return (
    <section className="panel">
      <h2><span>Rolling stock condition</span><Tag p="SIMULATED" long /></h2>
      <div className="hint" style={{ marginBottom: 8 }}>Indicators are derived from the motion model, not from sensors. Open the Train 3D tab to inspect bogies, pantographs and doors, and to inject bearing or pantograph faults.</div>
      <div className="scroll">
        <table>
          <thead><tr><th>Train</th><th>Pantograph</th><th>Doors</th><th>Tractive effort</th><th>Brake effort (electric / total)</th><th>Traction motor temp.</th><th>Hottest axle box</th><th>Distance today</th></tr></thead>
          <tbody>
            {snap.trains.map((t) => (
              <tr key={t.id}>
                <td className="mono">{t.id}</td>
                <td>{t.pantographUp ? 'Up' : 'Down'}</td>
                <td>{t.doorsOpen ? 'Open' : 'Closed'}</td>
                <td><Value v={t.tractionForceKN} unit="kN" p="SIMULATED" digits={0} /></td>
                <td><Value v={t.electricBrakeKN} unit="/" p="SIMULATED" digits={0} /> <Value v={t.brakeForceKN} unit="kN" p="SIMULATED" digits={0} /></td>
                <td><Value v={t.motorTempC} unit="°C" p="SIMULATED" digits={0} /></td>
                <td><Value v={Math.max(...t.cars.flatMap((c) => c.bearingC))} unit="°C" p="SIMULATED" digits={0} /> car {t.cars.reduce((a, c) => (Math.max(...c.bearingC) > Math.max(...a.bearingC) ? c : a)).index}</td>
                <td><Value v={t.distanceM / 1000} unit="km" p="SIMULATED" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function SignallingView({ snap }: { snap: Snapshot }) {
  const L = snap.corridorLengthM;
  return (
    <section className="panel">
      <h2><span>Track occupancy (station-to-station blocks)</span><Tag p="SIMULATED" long /></h2>
      <div className="hint" style={{ marginBottom: 10 }}>Occupancy is derived from simulated train positions. Interlocking, signals, ETCS and GSM-R arrive in a later release.</div>
      <svg viewBox="-50 0 1080 100" role="img" aria-label="Block occupancy strip" style={{ width: '100%', height: 'auto' }}>
        {snap.blocks.map((b) => {
          const x0 = 20 + (b.fromCh / L) * 960, x1 = 20 + (b.toCh / L) * 960;
          const occ = b.occupiedBy.length > 0;
          return (
            <g key={b.id}>
              <rect x={x0 + 1} y={30} width={Math.max(1, x1 - x0 - 2)} height={16} rx={3} fill={occ ? '#f2b84b' : '#1f3a36'} stroke="#26333c" />
              {occ && <text x={(x0 + x1) / 2} y={22} fontSize={11} fill="#f2b84b" textAnchor="middle" className="mono">{b.occupiedBy.join(', ')}</text>}
              <line x1={x0} x2={x0} y1={26} y2={50} stroke="#e6edf0" />
              <text x={x0} y={66} fontSize={10} fill="#a7b4bc" textAnchor="middle" transform={`rotate(25 ${x0} 66)`}>{b.from}</text>
            </g>
          );
        })}
      </svg>
      <div className="scroll">
        <table>
          <thead><tr><th>Block</th><th>From</th><th>To</th><th>Length</th><th>State</th></tr></thead>
          <tbody>
            {snap.blocks.map((b) => (
              <tr key={b.id}><td className="mono">{b.id}</td><td>{b.from}</td><td>{b.to}</td><td><Value v={(b.toCh - b.fromCh) / 1000} unit="km" p="DERIVED" /></td><td>{b.occupiedBy.length ? `Occupied: ${b.occupiedBy.join(', ')}` : 'Clear'}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Calibration() {
  const [res, setRes] = useState<{ day: number; annual: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = () => {
    setBusy(true);
    setTimeout(() => {
      const s = new Simulation(1, 0);
      s.run(24 * 3600);
      const k = s.snapshot().totals;
      const day = (k.tractionImportKWh - k.exportKWh) / 1000;
      setRes({ day, annual: (day * 365) / 1000 });
      setBusy(false);
    }, 30);
  };
  const pub = PUBLISHED_ENERGY.tractionGWh.value;
  return (
    <section className="panel">
      <h2>Calibration against the published traction energy</h2>
      <div className="hint" style={{ marginBottom: 8 }}>Runs one full simulated weekday in your browser and scales it to a year. The published figure covers every TRC electric service on the line; this model simulates only the 10 EMU services in its timetable, so a gap is expected until the full timetable and locomotive-hauled and freight trains are added.</div>
      <button onClick={run} disabled={busy}>{busy ? 'Running a simulated day…' : 'Run 24-hour calibration'}</button>
      {res && (
        <div style={{ marginTop: 10 }}>
          <div className="kv"><span>Simulated traction energy, one weekday</span><Value v={res.day} unit="MWh" p="SIMULATED" /></div>
          <div className="kv"><span>Annualised (x 365)</span><Value v={res.annual} unit="GWh" p="SIMULATED" digits={2} /></div>
          <div className="kv"><span>Published, {PUBLISHED_ENERGY.period}</span><Value v={pub} unit="GWh" p="PUBLISHED" digits={2} sourceId="trc-ghg-2025" /></div>
          <div className="kv"><span>Model covers</span><Value v={(res.annual / pub) * 100} unit="% of published" p="DERIVED" digits={0} /></div>
        </div>
      )}
    </section>
  );
}

export function EnergyView({ snap }: { snap: Snapshot }) {
  return (
    <div className="row">
      <div className="half"><EnergyPanel snap={snap} /></div>
      <div className="half"><Calibration /></div>
    </div>
  );
}

const PARAM_GROUPS: [string, Record<string, { value: unknown; provenance: Provenance; note?: string; sourceId?: string }>][] = [
  ['EMU', EMU8],
  ['Traction supply', SUPPLY],
];

export function SourcesView() {
  return (
    <div className="row">
      <section className="panel half">
        <h2>Sources</h2>
        {SOURCES.map((s) => (
          <div key={s.id} className="kv" style={{ alignItems: 'flex-start', flexDirection: 'column' }}>
            <strong>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}</strong>
            <span className="hint">{s.publisher} · {s.date}{s.note ? ` · ${s.note}` : ''}</span>
          </div>
        ))}
      </section>
      <section className="panel half">
        <h2>Model parameters</h2>
        <div className="scroll">
          <table>
            <thead><tr><th>Group</th><th>Parameter</th><th>Value</th><th>Provenance</th></tr></thead>
            <tbody>
              {PARAM_GROUPS.flatMap(([g, obj]) => Object.entries(obj).map(([k, v]) => (
                <tr key={g + k} title={v.note}><td>{g}</td><td className="mono">{k}</td><td className="mono">{Array.isArray(v.value) ? v.value.join(', ') : String(v.value)}</td><td><Tag p={v.provenance} long sourceId={v.sourceId} /></td></tr>
              )))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
